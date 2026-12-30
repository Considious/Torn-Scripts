(function(){
  'use strict';
  const routes={friends:'friends',enemies:'enemies',targets:'targets',hospital:'hospital patients',jail:'jail inmates',userlist:'users',abroad:'people abroad'};
  const route=()=>{
    if(location.pathname==='/factions.php')return 'faction-members';
    if(location.pathname==='/hospitalview.php')return 'hospital';
    if(location.pathname==='/jailview.php')return 'jail';
    const q=new URLSearchParams(location.search),type=q.get('type');
    if(location.pathname==='/index.php'&&q.get('page')==='people')return 'abroad';
    if(['/shops.php','/bigalgunshop.php'].includes(location.pathname))return 'city-shop';
    if(location.pathname==='/travelagency.php')return 'travel-stock';
    if(location.pathname!=='/page.php')return '';
    if(['travel','travelagency'].includes(q.get('sid')?.toLowerCase()))return 'travel-stock';
    if(q.get('sid')?.toLowerCase()==='userlist')return 'userlist';
    return q.get('sid')==='list'&&['friends','enemies','targets'].includes(type)?type:'';
  };
  if(!route())return;
  const hostSelector=':is(.faction-info-wrap .members-list,.tableWrapper,.userlist-wrapper,[class*="stockTableWrapper___"],.buy-items-wrap .items-list)';
  const rosterBody=':is(.table-body,ul,.users-list,.user-info-list-wrap)';
  const normalize=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
  const make=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
  const button=(label,fn)=>{const n=make('button',label);n.type='button';n.onclick=fn;return n;};
  const marker='data-slink-faction-filtered';
  const sortMarker='data-slink-roster-sorted';
  const metrics={level:'Level',ff:'Fair Fight',stats:'Battle-stat estimate'};
  const activities=['Online','Idle','Offline'];
  const states=['Okay','Hospital','Jail','Abroad','Traveling','Unknown'];
  const specials=['Fedded','Fallen','New Player','In Company','Is Donator','Is Recruit'];
  const numeric=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
  // Torn's native status icon IDs, cross-checked against TornTools' selector reference.
  const flagIds=[[70],[77],[72],[21,22,23,24,25,26,27,73,83],[3,4],[81]];
  const pda=globalThis.SLINK_PDA_PLUGIN_API;
  const ext=globalThis.SLINK_EXTENSION;
  const lookup=ids=>pda?.factionMemberIntel?pda.factionMemberIntel(ids):ext?.core.messaging?.send('factionMembers.cachedIntel',{ids})||{};
  let mounted,queued=false;
  const shops=new Map();
  const sheet=make('style');
  sheet.textContent=`${hostSelector} [${marker}="hide"]{display:none!important}${hostSelector} [${marker}="mask"]{visibility:hidden!important;pointer-events:none!important}${hostSelector} ${rosterBody}[${sortMarker}]{display:flex!important;flex-direction:column;align-items:stretch}${hostSelector} ${rosterBody}[${sortMarker}] > li{order:var(--slink-roster-order,0)}`;
  // FFScouter exposes exact values on faction rows, and formats list badges
  // with two decimal places for FF or a compact magnitude for stat estimates.
  function visibleIntel(row){
    const estimate=(value)=>{
      const m=/^([\d,]+(?:\.\d+)?)\s*([kmbtq]?)$/i.exec(String(value??'').trim());
      return m?numeric(Number(m[1].replaceAll(',',''))*({k:1e3,m:1e6,b:1e9,t:1e12,q:1e15}[m[2].toLowerCase()]||1)):null;
    };
    const score=value=>{const n=numeric(value);return n>=1?n:null;};
    let ff=score(row.dataset.ffValue),stats=estimate(row.dataset.estValue);
    const exact=stats>0?stats:null;
    for(const n of row.querySelectorAll('.ffscouter-bubble,.ffscouter-cell,.tt-stats-estimate,[data-slink-chat-ff],[data-slink-combat-ff],[data-battle-stats-estimate]')){
      const raw=n.textContent.trim();
      const mode=n.closest('[data-ffscouter-col-display]')?.dataset.ffscouterColDisplay;
      const cell=n.classList.contains('ffscouter-cell');
      if(n.classList.contains('ffscouter-bubble')){
        if(/^\d+\.\d{2}$/.test(raw))ff=score(raw)??ff;
        else if(/[\d]\s*[kmbtq]$/i.test(raw)||/^\d{3,}$/.test(raw))stats=estimate(raw)??stats;
      }else if(cell&&mode==='fair_fight'||n.matches('[data-slink-chat-ff],[data-slink-combat-ff]'))ff=score(raw)??ff;
      else if(cell&&mode==='battle_stats'||n.classList.contains('tt-stats-estimate'))stats=estimate(raw.replace(/^(?:est(?:imated)?\.?\s*)?(?:battle\s*)?stats(?:\s+estimate)?\s*:?\s*/i,''))??stats;
      stats=estimate(n.dataset.battleStatsEstimate)??stats;
    }
    return {ff,stats,exact};
  }
  // FFScouter sometimes shows only FF in the DOM. Reuse the exact estimate
  // it already loaded for these players, without opening any API connection.
  async function scouterStats(ids){
    const idb=globalThis.indexedDB,name='FFSV3-cache';
    if(!ids.length||!idb)return {};
    try{
      if(idb.databases&&!(await idb.databases()).some(db=>db.name===name))return {};
      return await new Promise(resolve=>{
        const open=idb.open(name);
        open.onupgradeneeded=()=>open.transaction.abort();
        open.onerror=open.onblocked=()=>resolve({});
        open.onsuccess=()=>{
          const db=open.result,found={};
          try{
            const tx=db.transaction('cache','readonly'),store=tx.objectStore('cache');
            tx.oncomplete=()=>{db.close();resolve(found);};
            tx.onabort=()=>{db.close();resolve({});};
            for(const id of ids){
              const request=store.get(Number(id));
              request.onsuccess=()=>{
                const row=request.result;
                if(!row||String(row.player_id)!==id||row.no_data||!(row.expiry>Date.now()))return;
                const selected=Object.hasOwn(row.available_estimates||{},row.source)?row.available_estimates[row.source]:null;
                const n=numeric(selected?.bs_estimate??row.bs_estimate);
                if(n>0)found[id]=n;
              };
            }
          }catch{db.close();resolve({});}
        };
      });
    }catch{return {};}
  }
  function rowData(row){
    const level=numeric(row.querySelector('.level .value,.lvl:not(.ffscouter-cell),.level:not(.ffscouter-cell),[class*="level__"],[data-label="level"]')?.textContent.trim().match(/^(?:level\s*)?(\d+)$/i)?.[1]);
    const state=normalize((row.querySelector('.status .ellipsis')||row.querySelector('.status > :last-child')||row.querySelector('.status'))?.textContent);
    const activity=row.querySelector('[class*="userOnlineStatusIcon___"],[data-activity],[class*="userStatus"],.online,.idle,.offline,[title="Online" i],[title="Idle" i],[title="Offline" i],[aria-label="Online" i],[aria-label="Idle" i],[aria-label="Offline" i]');
    const statusLabel=row.querySelector('[class*="userStatusWrap"][aria-label]')?.getAttribute('aria-label');
    const explicit=statusLabel?.match(/\bis (online|idle|offline)\s*$/i)?.[1]||
      row.querySelector('path[fill*="userStatus"]')?.getAttribute('fill')?.match(/#userStatus(Online|Idle|Offline)\)/i)?.[1];
    const desc=explicit||[activity?.dataset.activity,activity?.getAttribute('alt'),activity?.title,activity?.closest('[aria-label]')?.getAttribute('aria-label'),activity?.getAttribute('class'),row.querySelector('#iconTray li')?.title].join(' ');
    const icons=Array.from(row.querySelectorAll('.icons [title],.icons [aria-label],.user-icons [title],[data-icon][title]'),n=>normalize(n.title||n.getAttribute('aria-label')));
    const iconIds=new Set(Array.from(row.querySelectorAll('li[id^="icon"]'),n=>Number(/^icon(\d+)/.exec(n.id)?.[1])));
    const time=row.querySelector('.info-wrap .time'),last=time?.lastChild?.textContent||'';
    const duration=(/\d\s*(?:h|m|s)\b/i.test(last)?last:time?.textContent)||'';
    const units=[...duration.matchAll(/(\d+)\s*(d(?:ays?)?|h(?:ours?)?|m(?:in(?:utes?)?)?|s(?:ec(?:onds?)?)?)(?![a-z])/gi)];
    const minutes=units.length?units.reduce((sum,m)=>sum+Number(m[1])*({d:1440,h:60,m:1,s:1/60}[m[2][0].toLowerCase()]),0):null;
    const revive=row.querySelector('.revive');
    return {level,minutes,revive:revive?(revive.matches('.reviveNotAvailable,[disabled],[aria-disabled="true"]')?'no':'yes'):'',
      activity:activities.find(v=>new RegExp('(?:^|[^a-z])'+v+'(?:[^a-z]|$)','i').test(desc))||'Unknown',
      state:/^okay\b/.test(state)?'Okay':/^hospital\b/.test(state)?'Hospital':/^jail\b/.test(state)?'Jail':/^travel/.test(state)?'Traveling':/^(abroad|in (?!hospital\b|jail\b))/.test(state)?'Abroad':'Unknown',
      flags:new Set(specials.filter((_,i)=>flagIds[i].some(id=>iconIds.has(id))||icons.some(icon=>[/fed(?:ded|eral jail)/,/fallen/,/new player/,/company/,/donator|subscriber/,/recruit/][i].test(icon))))};
  }
  function mount(host,kind){
    const faction=kind==='faction-members',noun=faction?'members':routes[kind];
    const nativeControls=['friends','enemies','targets'].includes(kind);
    const timed=kind==='hospital'||kind==='jail',abroad=kind==='abroad',directory=timed||abroad||kind==='userlist';
    const listMetrics={...metrics,...(timed?{minutes:'Time left (min)'}:{})};
    const key='slink-native-list-filter:'+kind+':v1';
    const read=()=>{try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}};
    const saved=read();
    let active=saved.active===true, listObserver, frame=0, previous=new Set(), requested='', intel={}, exactStats={}, generation=0, sortedBody=null, sortedRows=new Set();
    let rowCache=new WeakMap(), sizeBody=null, shownCount=0, tall=false;
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
      const entry=entries.find(item=>item.target===sizeBody);
      if(entry){tall=(entry.borderBoxSize?.[0]?.blockSize??entry.contentRect.height)>=450;back.hidden=shownCount<15||!tall;}
    }):null;
    const box=make('div');globalThis.SLINK_TORN_COMPONENTS?.card(box);
    const controls=make('div');
    const search=make('input');search.type='search';search.placeholder='Name or player ID';search.maxLength=60;search.setAttribute('aria-label','Filter '+noun+' by name or ID');
    const role=make('select');role.setAttribute('aria-label','Faction role');
    const status=make('span');status.setAttribute('role','status');
    search.value=typeof saved.query==='string'?saved.query.slice(0,60):'';
    let selected=typeof saved.role==='string'?saved.role.slice(0,100):'';
    const fields={};
    const choose=(id,label,options)=>{
      const field=make('select');field.setAttribute('aria-label',label);
      for(const [value,caption] of options){const o=make('option',caption);o.value=value;field.append(o);}
      field.value=options.some(o=>o[0]===saved[id])?saved[id]:'';
      field.addEventListener('change',schedule);fields[id]=field;return field;
    };
    const activity=choose('activity','Activity',[['','Any activity'],...[...activities,'Unknown'].map(v=>[v,v])]);
    const state=choose('state','Status',[['','Any status'],...states.map(v=>[v,v])]);
    const revive=choose('revive','Revive availability',[['','Any revive status'],['yes','Revive available'],['no','Revive unavailable']]);
    const sort=choose('sort','Sort '+noun,[['','Torn order'],...Object.entries(listMetrics).flatMap(([id,v])=>[[id+'-desc',v+' ↓'],[id+'-asc',v+' ↑']])]);
    const ranges=Object.entries(listMetrics).map(([id,label])=>{
      const group=make('span');group.className='sl-range';group.append(make('b',label));
      for(const bound of ['min','max']){
        const field=make('input');field.type='number';field.min='0';field.step='any';field.placeholder=bound;field.setAttribute('aria-label',label+' '+bound);
        const k=id+bound;field.value=numeric(saved[k])??'';field.addEventListener('input',schedule);fields[k]=field;group.append(field);
      }
      return group;
    });
    const special=make('details'), summary=make('summary','Special flags');
    special.append(summary,...specials.map(flag=>{
      const l=make('label',flag+' ');l.style.display='block';l.append(choose(flag,flag,[['','Either'],['yes','Yes'],['no','No']]));return l;
    }));
    const toggle=button('',()=>{active=!active;try{localStorage.setItem(key,JSON.stringify({...read(),active}));}catch{}configure();});
    const back=button('Back to filters',()=>{toggle.scrollIntoView({block:'center'});toggle.focus({preventScroll:true});});
    back.hidden=true;
    const reset=button('Reset',()=>{search.value='';selected='';checks.forEach(c=>c.checked=false);Object.values(fields).forEach(f=>f.value='');schedule();});
    const preset=button('Save preset',()=>{
      try{localStorage.setItem(key,JSON.stringify({active,activities:picked(),query:search.value,role:selected,...Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.value]))}));status.textContent='Preset saved. '+status.textContent.replace(/^Preset saved\. /,'');}
      catch{status.textContent='Could not save the preset on this device.';}
    });
    search.addEventListener('input',schedule);
    role.addEventListener('change',()=>{selected=role.value;schedule();});
    if(!faction)selected='';
    const activityGroup=make('div');
    activityGroup.className='sl-activity';
    activityGroup.setAttribute('role','group');
    activityGroup.setAttribute('aria-label','Player activity');
    const checks=activities.map(value=>{
      const label=make('label'),input=make('input');
      input.type='checkbox';input.value=value;
      input.checked=Array.isArray(saved.activities)&&saved.activities.includes(value);
      input.onchange=schedule;label.append(input,' '+value);activityGroup.append(label);
      return input;
    });
    const picked=()=>checks.filter(c=>c.checked).map(c=>c.value);
    const layout=make('style');
    layout.textContent=`
      .sl-list-tools{display:grid;gap:7px 14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,163px),1fr));font-size:12px;align-items:end}
      .sl-list-tools>*{min-width:0}
      .sl-list-tools .sl-range{display:grid;grid-template-columns:1fr 1fr;gap:3px 5px}
      .sl-list-tools .sl-range b{grid-column:1/-1;font-weight:600}
      .sl-list-tools :is(select,input:not([type=checkbox]),button){font-size:12px;min-block-size:25px;padding:2px 5px;border-radius:4px}
      .sl-list-tools :is(select,input:not([type=checkbox])){width:100%;min-width:0;box-sizing:border-box}
      .sl-list-tools .sl-activity,.sl-list-tools footer{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;grid-column:1/-1}
      .sl-list-tools .sl-activity label{display:inline-flex;align-items:center;gap:4px;min-height:26px;cursor:pointer}
      .sl-list-tools .sl-activity input{width:14px;height:14px;margin:0}
      .sl-list-tools [role=status]{margin-inline-start:auto}
      @media(pointer:coarse){.sl-list-tools :is(select,input:not([type=checkbox]),button,.sl-activity label){min-block-size:34px}}
    `;
    controls.className='sl-list-tools';
    const footer=make('footer');footer.append(reset,preset,status);
    controls.append(...(nativeControls?[activityGroup]:[search,activity]),...(faction?[role]:[]),...(faction||abroad?[state]:[]),...(kind==='hospital'?[revive]:[]),sort,...ranges,...(faction||abroad||kind==='userlist'?[special]:[]),footer);
    const header=make('div');header.className='slink-page-toolbar';header.append(make('strong',faction?'Faction member filters':'Player filters'),toggle);
    box.append(layout,header,controls);controls.style.marginTop='6px';host.before(box);host.after(back);

    globalThis.SLINK_HELP?.nativeEntry(header,'page-tools.filters');
    if(faction)globalThis.SLINK_FACTION_CSV?.attach(box,{name:'Export visible members',file:'slink-faction-members.csv',produce:()=>host.isConnected?globalThis.SLINK_FACTION_CSV.native(host,false):''});
    function clear(){for(const row of previous)row.removeAttribute(marker);previous.clear();}
    function clearSort(){
      sortedBody?.removeAttribute(sortMarker);sortedBody=null;
      for(const row of sortedRows)row.style.removeProperty('--slink-roster-order');
      sortedRows.clear();
    }
    function render(){
      frame=0;if(!active)return;
      const listSelector=faction?'.table-body, ul':timed||abroad?'.users-list':directory?'.user-info-list-wrap':'ul';
      const candidates=[...(host.matches(listSelector)?[host]:[]),...host.querySelectorAll(listSelector)];
      const body=candidates.find(list=>Array.from(list.children).some(row=>row.matches('li')&&row.querySelector('a[href*="profiles.php?XID="]')))||candidates[0];
      function readEntry(row){
        if(rowCache.has(row))return rowCache.get(row);
        const a=row.querySelector('a[href*="profiles.php?XID="]');
        if(!a||row.querySelector('.ajax-preloader,.ajax-placeholder')){rowCache.set(row,null);return null;}
        const id=new URL(a.href,location.href).searchParams.get('XID')||'';
        const name=Array.from(row.querySelectorAll('a[href*="profiles.php?XID="]')).find(link=>link.textContent.trim())?.textContent||a.title;
        const position=row.querySelector('.position .ellipsis,.position')?.textContent.trim()||'';
        const value={row,id,name,position,...rowData(row)};rowCache.set(row,value);return value;
      }
      const [metric,dir]=sort.value.split('-');
      const range=Object.fromEntries(Object.keys(listMetrics).map(id=>[id,['min','max'].map(bound=>numeric(fields[id+bound].value))]));
      const needFF=metric==='ff'||range.ff.some(v=>v!==null),needStats=metric==='stats'||range.stats.some(v=>v!==null);
      const missing=new Set(),missingEstimates=new Set(),scouterRows=[];
      const entries=Array.from(body?.children||[]).filter(row=>row.matches('li')).map(readEntry).filter(Boolean).map(entry=>{
        const live=needFF||needStats?visibleIntel(entry.row):{};
        if(/^[1-9]\d{0,9}$/.test(entry.id)){
          if(needFF&&live.ff==null)missing.add(entry.id);
          if(needStats&&live.exact==null){
            missingEstimates.add(entry.id);
            if(live.ff!=null||entry.row.querySelector('.ffscouter-marker-wrapper,.ffscouter-gauge'))scouterRows.push(entry.id);
          }
        }
        return {...entry,ff:live.ff??numeric(intel[entry.id]?.ff),stats:live.exact??exactStats[entry.id]??live.stats??null};
      });
      const rows=entries.map(entry=>entry.row);
      if(needFF||needStats){
        const ids=[...missing].slice(0,200), estimates=[...missingEstimates].slice(0,200);
        const signature=[ids.slice().sort(),estimates.slice().sort(),scouterRows.sort()].map(x=>x.join(',')).join('|');
        if(signature!==requested){
          requested=signature;
          const request=++generation;
          if(ids.length)Promise.resolve().then(()=>lookup(ids)).then(data=>{if(active&&request===generation){intel=data||{};schedule();}},()=>{});
          if(estimates.length)scouterStats(estimates).then(data=>{if(active&&request===generation){exactStats=data;schedule();}});
        }
      }
      const roles=[...new Set(entries.map(e=>e.position).filter(Boolean).concat(selected||[]))].sort((a,b)=>a.localeCompare(b));
      const options=['',...roles];
      if(options.length!==role.options.length||options.some((v,i)=>role.options[i].value!==v)){
        role.replaceChildren(...options.map(value=>{const o=make('option',value||'All roles');o.value=value;return o;}));
      }
      role.value=selected;
      const selectedActivity=picked();
      const query=nativeControls?'':normalize(search.value), idQuery=query.replace(/^\[|\]$/g,'');
      const virtual=body?.matches('[class*="virtual"],[data-virtualized="true"]');
      const next=new Set();
      const matches=[];
      for(const e of entries){
        const match=(!query||(/^\d+$/.test(idQuery)?e.id===idQuery:normalize(e.name).includes(query)))&&(!selected||selected===e.position)
          &&(nativeControls?!selectedActivity.length||selectedActivity.includes(e.activity):!activity.value||e.activity===activity.value)&&(!(faction||abroad)||!state.value||e.state===state.value)
          &&(kind!=='hospital'||!revive.value||e.revive===revive.value)
          &&(!(faction||abroad||kind==='userlist')||specials.every(flag=>!fields[flag].value||(fields[flag].value==='yes')===e.flags.has(flag)))
          &&Object.entries(range).every(([k,[min,max]])=>[min,max].every(v=>v===null)||(e[k]!==null&&(min===null||e[k]>=min)&&(max===null||e[k]<=max)));
        if(match){matches.push(e);e.row.removeAttribute(marker);}
        else{e.row.setAttribute(marker,virtual||e.row.matches('[class*="virtual"],[style*="position: absolute"]')?'mask':'hide');next.add(e.row);}
      }
      for(const row of previous)if(!next.has(row))row.removeAttribute(marker);
      previous=next;
      const canSort=body&&rows.length&&!virtual&&!rows.some(row=>row.matches('[class*="virtual"],[style*="position: absolute"]'));
      if(!metric||!canSort||sortedBody!==body)clearSort();
      if(metric&&canSort){
        matches.sort((a,b)=>a[metric]===null?b[metric]===null?0:1:b[metric]===null?-1:(a[metric]-b[metric])*(dir==='desc'?-1:1));
        const nextSorted=new Set(matches.map(e=>e.row));
        for(const row of sortedRows)if(!nextSorted.has(row))row.style.removeProperty('--slink-roster-order');
        // Keep React's native rows and handlers mounted. Only their visual order changes.
        matches.forEach(({row},i)=>row.style.setProperty('--slink-roster-order',String(i-matches.length)));
        sortedRows=nextSorted;sortedBody=body;body.setAttribute(sortMarker,'');
      }
      const shown=matches.length;
      shownCount=shown;
      if(sizeBody!==body){resize?.disconnect();sizeBody=body;tall=false;if(body)resize?.observe(body);}
      back.hidden=shown<15||!body||(resize?!tall:body.getBoundingClientRect().height<450);
      const message=(!rows.length?`No loaded ${noun} to filter.`:shown===0?`No matches among ${rows.length} loaded ${noun}.`:`${shown} of ${rows.length} loaded ${noun}`)+(metric==='ff'||metric==='stats'||range.ff.some(v=>v!==null)||range.stats.some(v=>v!==null)?' · Uses shown values and FFScouter estimates; missing values remain unknown.':'')+(metric&&rows.length&&!canSort?' · Sorting unavailable in this list layout.':'');
      if(status.textContent!==message)status.textContent=message;
    }
    function schedule(){if(active&&!frame)frame=requestAnimationFrame(render);}
    function stop(){listObserver?.disconnect();resize?.disconnect();sizeBody=null;rowCache=new WeakMap();cancelAnimationFrame(frame);frame=0;generation++;requested='';intel={};exactStats={};back.hidden=true;clearSort();clear();}
    function configure(){
      stop();
      controls.hidden=!active;controls.style.display=active?'grid':'none';
      toggle.textContent=active?(faction?'Hide member filter':'Hide '+noun+' filter'):'Filter '+noun;toggle.setAttribute('aria-expanded',String(active));
      if(!active)return;
      if(!sheet.isConnected)document.head.append(sheet);
      listObserver=new MutationObserver(records=>{
        for(const {target} of records)for(let node=target.nodeType===1?target:target.parentElement;node&&node!==host;node=node.parentElement)rowCache.delete(node);
        // A detached/reinserted row may have changed while it was outside the observer.
        for(const {addedNodes} of records)for(const node of addedNodes)if(node.nodeType===1){
          rowCache.delete(node);if(!node.matches('li'))for(const row of node.querySelectorAll('li'))rowCache.delete(row);
        }
        schedule();
      });listObserver.observe(host,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','class','title','alt','aria-label','fill','data-activity','data-label','data-icon','id','disabled','aria-disabled','data-ff-value','data-est-value','data-battle-stats-estimate','data-ffscouter-col-display']});
      schedule();
    }
    configure();
    return {host,box,kind,dispose(){stop();box.remove();back.remove();}};
  }
  function mountShop(host,travel){
    const box=make('div'), fields=make('div'), status=make('span');globalThis.SLINK_TORN_COMPONENTS?.card(box);
    fields.style.cssText='display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0';
    status.setAttribute('role','status');
    const input=(type,label)=>{const el=make('input');el.type=type;el.placeholder=label;el.setAttribute('aria-label',label);if(type==='number'){el.min='0';el.style.width='7em';}el.addEventListener('input',schedule);return el;};
    const name=input('search','Item name'),price=input('number','Max price'),stock=input('number','Minimum stock');
    name.maxLength=80;
    const category=make('select');category.setAttribute('aria-label','Item type');category.addEventListener('change',schedule);
    const key='slink-native-shop-filter:v1:'+(travel?'travel':location.pathname+':'+(new URLSearchParams(location.search).get('step')||''));
    let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
    for(const [el,id] of [[name,'name'],[price,'price'],[stock,'stock']])if(typeof saved[id]==='string')el.value=saved[id].slice(0,80);
    let active=saved.active===true,observer,frame=0,marked=new Set(),type=travel&&typeof saved.type==='string'?saved.type.slice(0,80):'';
    const toggle=button('Filter items',()=>{active=!active;try{const old=JSON.parse(localStorage.getItem(key)||'{}')||{};localStorage.setItem(key,JSON.stringify({...old,active}));}catch{}configure();});
    fields.append(name,...(travel?[category]:[]),price,stock,button('Reset',()=>{name.value=price.value=stock.value=type='';try{localStorage.setItem(key,JSON.stringify({active}));}catch{}schedule();}),button('Save preset',()=>{
      try{localStorage.setItem(key,JSON.stringify({active:true,name:name.value,price:price.value,stock:stock.value,type}));status.textContent='Preset saved.';}
      catch{status.textContent='Could not save the preset on this device.';}
    }),status);
    const header=make('div');header.className='slink-page-toolbar';header.append(make('strong',travel?'Travel stock filters':'Shop filters'),toggle);box.append(header,fields);host.before(box);
    globalThis.SLINK_HELP?.nativeEntry(header,'page-tools.shops');
    function clear(){for(const row of marked)row.removeAttribute(marker);marked.clear();}
    function configure(){
      fields.hidden=!active;fields.style.display=active?'flex':'none';toggle.textContent=active?'Hide item filter':'Filter items';toggle.setAttribute('aria-expanded',String(active));
      if(active){if(!sheet.isConnected)document.head.append(sheet);observer=new MutationObserver(schedule);observer.observe(host,{childList:true,subtree:true,characterData:true});schedule();}
      else{observer?.disconnect();cancelAnimationFrame(frame);frame=0;clear();}
    }
    function schedule(){if(active&&!frame)frame=requestAnimationFrame(render);}
    const number=(v,re)=>{const m=v?.trim().match(re);return m?numeric(m[1].replaceAll(',','')):null;};
    function render(){
      frame=0;if(!active)return;
      const items=[];
      for(const row of host.children){
        if(!row.matches('li')||row.querySelector('[class*="buyPanel___"]'))continue;
        const item=travel?row.querySelector('[class*="itemName___"]'):row.querySelector('.item[itemid],.item-desc');
        if(!item)continue;
        const cells=travel?Array.from(row.querySelector('[class*="row___"]')?.children||[]):[];
        const cell=(label)=>cells.find(el=>normalize(el.textContent).startsWith(label+' ')||normalize(el.textContent).startsWith(label+':'))?.textContent;
        const text=(travel?item.textContent:(item.querySelector('.name,.item-name')?.textContent||item.getAttribute('title')||item.textContent)).trim();
        const cost=travel?(cell('cost')||cells.find(el=>el.textContent.trim().startsWith('$'))?.textContent):row.querySelector('.price')?.firstChild?.textContent;
        const quantity=travel?cell('stock'):row.querySelector('.instock')?.textContent;
        items.push({row,name:text,type:(cell('type')||'').trim().replace(/^type\s*:?\s*/i,''),price:number(cost,/^(?:cost\s*:?\s*)?\$?([\d,]+)/i),stock:number(quantity,/^(?:stock\s*:?\s*)?([\d,]+)/i)});
      }
      const types=['',...new Set(items.map(i=>i.type).filter(Boolean).sort())];
      if(travel&&(types.length!==category.options.length||types.some((v,i)=>category.options[i].value!==v))){
        category.replaceChildren(...types.map(v=>{const o=make('option',v||'All types');o.value=v;return o;}));
      }
      if(travel)category.value=types.includes(type)?type:'';
      const q=normalize(name.value),max=numeric(price.value),min=numeric(stock.value),next=new Set();
      for(const i of items)if((q&&!normalize(i.name).includes(q))||(category.value&&i.type!==category.value)||(max!==null&&(i.price===null||i.price>max))||(min!==null&&(i.stock===null||i.stock<min))){i.row.setAttribute(marker,'hide');next.add(i.row);}
      for(const row of marked)if(!next.has(row))row.removeAttribute(marker);
      marked=next;
      const message=items.length?`${items.length-next.size} of ${items.length} loaded items`:'No loaded items to filter.';
      if(status.textContent!==message)status.textContent=message;
    }
    category.addEventListener('change',()=>{type=category.value;});
    configure();
    return {box,dispose(){active=false;cancelAnimationFrame(frame);observer?.disconnect();for(const row of marked)row.removeAttribute(marker);box.remove();}};
  }
  function sync(){
    queued=false;
    if(document.hidden)return;
    const kind=route(),shopSelector=kind==='travel-stock'?'[class*="stockTableWrapper___"]':kind==='city-shop'?'.buy-items-wrap .items-list':'';
    const lists=new Set(shopSelector?document.querySelectorAll(shopSelector):[]);
    for(const [node,ui] of shops)if(!lists.has(node)||!ui.box.isConnected){ui.dispose();shops.delete(node);}
    for(const node of lists)if(!shops.has(node))shops.set(node,mountShop(node,kind==='travel-stock'));
    const host=kind&&!shopSelector?document.querySelector(kind==='faction-members'?'.faction-info-wrap .members-list':kind==='userlist'?'.userlist-wrapper:has(.user-info-list-wrap)':['hospital','jail','abroad'].includes(kind)?'.userlist-wrapper:has(.users-list)':'.tableWrapper:has(a[href*="profiles.php?XID="])'):null;
    if(mounted&&mounted.host===host&&mounted.kind===kind&&mounted.box.isConnected)return;
    mounted?.dispose();mounted=host?mount(host,kind):null;
  }
  function scheduleMount(){if(!queued&&!document.hidden){queued=true;requestAnimationFrame(sync);}}
  const start=()=>{
    const root=document.querySelector('#mainContainer')||document.querySelector('#mainwrap')||document.body;
    new MutationObserver(()=>{if(!mounted?.host.isConnected||!mounted.box.isConnected||mounted.kind!==route())scheduleMount();}).observe(root,{childList:true,subtree:true});
    window.addEventListener('popstate',scheduleMount);window.addEventListener('hashchange',scheduleMount);
    document.addEventListener('visibilitychange',scheduleMount);sync();
  };
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})();
