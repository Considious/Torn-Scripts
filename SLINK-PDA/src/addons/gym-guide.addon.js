(function(g){
  'use strict';
  const stats=['strength','speed','defense','dexterity'];
  const rules=[
    ['Balboas Gym',"Cha Cha's",['defense','dexterity'],['strength','speed']],
    ['Frontline Fitness',"Cha Cha's",['strength','speed'],['defense','dexterity']],
    ['Gym 3000',"George's",['strength']],['Mr. Isoyamas',"George's",['defense']],
    ['Total Rebound',"George's",['speed']],['Elites',"George's",['dexterity']]
  ];
  const exact=v=>typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim().replaceAll(',',''))?Number(v.trim().replaceAll(',','')):null;
  const whole=n=>Math.ceil(n).toLocaleString();
  function assess(values,prerequisites){
    const known=stats.every(k=>Number.isFinite(values[k])&&values[k]>0);
    return rules.map(([name,prereq,main,other])=>{
      const gate=prerequisites[prereq]??null;
      if(!known)return {name,prereq,gate,met:null,gap:null};
      const sum=keys=>keys.reduce((n,k)=>n+values[k],0);
      const target=1.25*(other?sum(other):Math.max(...stats.filter(k=>k!==main[0]).map(k=>values[k])));
      const gap=Math.max(0,target-sum(main));
      return {name,prereq,gate,met:gap===0,gap,main};
    });
  }
  // Vladar's empirical training model. Dots and energy cost come from Torn v2.
  const factors={strength:[1600,1700,700],speed:[1600,2000,1350],defense:[2100,-600,1500],dexterity:[1800,1500,1000]};
  function estimate(key,value,happy,energy,gym,bonus=1){
    const cost=gym?.energy_cost,dots=gym?.modifiers?.[key];
    if(![cost,dots,value,happy,bonus].every(Number.isFinite)||cost<1||dots<=0||value<0||happy<0)return null;
    const [a,b,spread]=factors[key],scale=dots*cost*bonus/200000;
    const round=n=>Math.round(n*1e4)/1e4;
    function gain(v,h,delta){
      const excess=Math.max(0,v-5e7);
      const base=excess?5e7+excess/(8.77635*Math.log10(v)):v;
      const mood=round(1+0.07*round(Math.log1p(h/250)));
      return scale*(base*mood+8*h**1.05+a*(1-(h/99999)**2)+b+delta);
    }
    const one=gain(value,happy,0);
    const count=Number.isFinite(energy)&&energy>=0&&energy<=99999?Math.floor(energy/cost):null;
    function batch(sign){
      let sum=0;
      for(let i=0;i<count;i++)sum+=gain(value+sum,Math.max(0,happy-cost*i*(0.5-sign*0.1)),sign*spread);
      return sum;
    }
    return {one,count,total:count===null?null:(batch(-1)+batch(1))/2};
  }
  function bonuses(perks,key){
    if(!Array.isArray(perks?.faction))return null;
    let factor=1,faction=1;
    const sources=[];
    for(const [source,lines] of Object.entries(perks)){
      if(!Array.isArray(lines))continue;
      for(const line of lines){
        const text=String(line).toLowerCase().replaceAll('defence','defense');
        const match=text.match(/\+\s*(\d+(?:\.\d+)?)\s*%/);
        if(!match||!/\bgym gains?\b/.test(text))continue;
        if(stats.some(s=>text.includes(s))&&!text.includes(key))continue;
        const multiplier=1+Number(match[1])/100;
        factor*=multiplier;
        if(source==='faction')faction*=multiplier;
        sources.push(source+' +'+match[1]+'%');
      }
    }
    return {factor,faction,sources};
  }
  let catalogue;
  async function snapshot(api,needBars){
    const [list,user,bars]=await Promise.all([
      catalogue||api('/v2/torn/gyms').then(r=>r.gyms),
      api('/v2/user/perks').catch(()=>null),
      needBars?api('/v2/user/bars').then(r=>r.bars).catch(()=>null):null
    ]);
    if(!Array.isArray(list)||!list.length)throw Error('No gym catalogue');
    catalogue=list;
    return {gyms:list.map(({name,energy_cost,modifiers})=>({name,energy_cost,modifiers})),
      perks:Object.fromEntries(stats.map(k=>[k,bonuses(user?.perks,k)])),
      happy:bars?.happy?.current,energy:bars?.energy?.current};
  }
  g.SLINK_GYM_GUIDE=Object.freeze({assess,exact,estimate,bonuses,snapshot});
  if(!g.document||!(location.pathname==='/gym.php'||g.SLINK_GYM_MOCK))return;
  const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const normalize=v=>String(v??'').toLowerCase().replaceAll('’',"'").trim();
  const host=g.SLINK_GYM_HOST,pda=g.SLINK_PDA_PLUGIN_API;
  async function load(needBars){
    if(host)return host.load(needBars);
    if(!pda)return g.SLINK_EXTENSION.core.messaging.send('qol.gymPreview',{needBars});
    const session=await pda.ensurePermission(false);
    const id=String(session?.userId??session?.user_id??'');
    const allowed=()=>id&&String(pda.accountId())===id&&pda.hasScope('slink.adhd.alerts')&&pda.moduleMonitoringEnabled?.('page-tools')!==false;
    if(!allowed())throw Error();
    const data=await snapshot(path=>pda.tornJson(path,'SLINK gym'),needBars);
    if(!allowed())throw Error();
    return data;
  }
  function bar(key){
    return document.querySelector('[class*="bar__"][class*="'+key+'__"] :is([class*="bar-value___"],[class*="barValue___"])');
  }
  const readBar=node=>exact(node?.textContent.split('/')[0]);
  const pct=factor=>Number(((factor-1)*100).toFixed(2))+'%';
  const fmt=n=>n.toLocaleString(undefined,{maximumFractionDigits:2});
  const notes=new Map(),inputs=new WeakMap();
  let data,busy=false,failed=false;
  const refresh=make('button','Refresh gains');
  refresh.type='button';
  refresh.style.cssText='font-size:12px;padding:3px 7px;margin:2px 0';
  refresh.onclick=()=>{if(!busy){data=null;failed=false;clearNotes();schedule();}};
  function clearNotes(){for(const note of notes.values())note.remove();notes.clear();}
  async function preview(){
    const root=document.querySelector('#gymroot'),logo=root?.querySelector('img[class*="logo_"]');
    if(!logo?.alt){clearNotes();refresh.remove();return;}
    if(busy)return;
    const energy=readBar(bar('energy')),happy=readBar(bar('happy'));
    if(!data&&!busy&&!failed){
      busy=true;
      refresh.disabled=true;
      try{data=await load(energy===null||happy===null);if(!data?.gyms)throw Error();}
      catch{failed=true;}
      finally{busy=false;refresh.disabled=false;schedule();}
      return;
    }
    const gym=data?.gyms?.find(v=>normalize(v.name)===normalize(logo.alt));
    if(failed||!gym||energy===null||happy===null||!data?.perks?.strength){
      if(refresh.parentNode!==root)root.prepend(refresh);
      refresh.title=failed?'Gym data unavailable. Check page tools and API permissions.':'Refresh gym perks and missing bars from Torn.';
    }else refresh.remove();
    const used=new Set();
    for(const key of stats){
      const row=root.querySelector('ul[class*="properties_"] li[class*="'+key+'_"]');
      const desc=row?.querySelector('[class*="description_"]');
      if(!desc)continue;
      const value=exact(row.querySelector('[class*="propertyValue_"]')?.textContent);
      const perk=data?.perks?.[key];
      const prior=notes.get(desc);
      const signature=JSON.stringify([key,value,happy,energy,gym?.name,perk?.factor]);
      if(prior?.isConnected&&inputs.get(prior)===signature){used.add(desc);continue;}
      const result=estimate(key,value,happy??data?.happy,energy??data?.energy,gym,perk?.factor);
      if(!result&&(!gym||!gym.modifiers?.[key]))continue;
      used.add(desc);
      let note=notes.get(desc);
      if(!note){
        note=make('div');note.dataset.slinkGymGain=key;
        note.style.cssText='font-size:11px;line-height:1.3;text-align:center;white-space:pre-line;overflow-wrap:anywhere;margin:3px 0';
        notes.set(desc,note);
      }
      inputs.set(note,signature);
      const label=perk?'Steadfast '+pct(perk.faction)+' · Total '+pct(perk.factor):'Base only · perks unavailable';
      const gain=result?'Est. +'+fmt(result.one)+' / train'+(result.count===null?'':'\n+'+fmt(result.total)+' for '+result.count+(result.count===1?' train':' trains')):'Estimate unavailable';
      if(note.textContent!==label+'\n'+gain){
        const title=make('strong',label);
        title.style.color='var(--slt-positive,light-dark(#266528,#8bd48b))';
        note.replaceChildren(title,'\n'+gain);
      }
      note.title=[...(perk?.sources||[]),'Estimate for all available energy. Actual gains vary.'].join(' · ');
      if(note.parentNode!==desc)desc.append(note);
    }
    for(const [desc,note] of notes)if(!used.has(desc)){note.remove();notes.delete(desc);}
  }
  let mounted,queued=false;
  function mount(root){
    const box=make('details'),heading=make('summary','SLINK Gym progress'),progress=make('p'),gyms=make('ul');globalThis.SLINK_TORN_COMPONENTS?.card(box);
    
    box.append(heading,progress,gyms,make('small','Based on the stats and gym information Torn shows on this page. Torn makes the final eligibility decision.'));
    globalThis.SLINK_HELP?.nativeEntry(box,'page-tools.gym');
    const anchor=root.querySelector('[class*="notificationText__"]')?.closest('[class*="notification__"]');
    if(anchor)anchor.after(box);else root.prepend(box);
    let previous='';
    const observer=new MutationObserver(records=>{if(records.some(r=>!box.contains(r.target)))schedule();});
    const render=()=>{
      if(!box.open||document.hidden)return;
      const values=Object.fromEntries(stats.map(k=>[k,exact(root.querySelector('[class*="'+k+'___"] [class*="propertyTitle___"] [class*="propertyValue___"]')?.textContent)]));
      const gymButtons=Array.from(root.querySelectorAll('[class*="gymButton_"]'));
      const label=n=>normalize(n.getAttribute('aria-label')||n.title||n.querySelector('[class*="gymName_"]')?.textContent||n.textContent);
      const prereqs={};
      for(const name of ["Cha Cha's","George's","Last Round"]){
        const match=gymButtons.find(n=>label(n).includes(normalize(name)));
        const classes=Array.from(match?.classList||[]);
        if(classes.some(c=>/^(?:active|owned|unlocked)_/.test(c)))prereqs[name]=true;
        else if(classes.some(c=>/^locked_/.test(c)))prereqs[name]=false;
      }
      const next=gymButtons.find(n=>Array.from(n.classList).some(c=>/^inProgress_/.test(c)));
      const pct=next?.querySelector('[class*="percentage_"]')?.textContent.trim().match(/^(\d+(?:\.\d+)?)\s*%$/)?.[1];
      const nextName=next?.querySelector('[class*="gymName_"]')?.textContent.trim()||next?.getAttribute('aria-label')||'Next gym';
      const headline=pct!==undefined&&Number(pct)<=100?nextName+' — '+pct+'% toward unlock.':'Torn isn’t showing next-gym progress here. Open the gym list to check.';
      const report=assess(values,prereqs).map(x=>{
        const gate=x.gate===true?x.prereq+' unlocked':x.gate===false?x.prereq+' still locked':x.prereq+' unlock not verified';
        const balance=x.met===null?'stat balance unknown':x.met?'stat balance met':'needs about '+whole(x.gap)+' more '+x.main.join(' + ')+' at current other stats';
        return x.name+': '+(x.gate===true&&x.met?'Meets listed requirements · ':'')+balance+' · '+gate;
      });
      report.push('Sports Science Lab: '+(prereqs['Last Round']===true?'Last Round unlocked':prereqs['Last Round']===false?'Last Round still locked':'Last Round unlock not verified')+' · Xanax and Ecstasy count not shown here.');
      const signature=JSON.stringify([headline,report]);if(signature===previous)return;previous=signature;
      progress.textContent=headline;gyms.replaceChildren(...report.map(s=>make('li',s)));
    };
    box.ontoggle=()=>{if(box.open){observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','aria-label','title']});render();}else observer.disconnect();};
    return {root,box,render,dispose(){observer.disconnect();box.remove();}};
  }
  function sync(){
    queued=false;if(document.hidden||host?.signal.aborted)return;
    if(host||pda||g.SLINK_EXTENSION)void preview();
    if(host)return;
    const root=document.querySelector('#gymroot');
    if(root&&mounted?.root===root&&mounted.box.isConnected){mounted.render();return;}
    mounted?.dispose();mounted=root?mount(root):null;
  }
  function schedule(){if(!queued&&!document.hidden){queued=true;requestAnimationFrame(sync);}}
  function start(){
    const observer=new MutationObserver(records=>{
      if(records.some(r=>r.target.nodeType===1?r.target.closest('#gymroot,[class*="bar__"]')||r.target.querySelector?.('#gymroot'):r.target.parentElement?.closest('#gymroot,[class*="bar__"]')))schedule();
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['alt']});
    host?.signal.addEventListener('abort',()=>{observer.disconnect();refresh.remove();clearNotes();document.removeEventListener('visibilitychange',schedule);},{once:true});
    document.addEventListener('visibilitychange',schedule);sync();
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})(globalThis);
