/* SLINK QoL helpers. Independent implementation; feature inspiration:
 * Mephiles/TornTools contributors (quick items, custom links, item information).
 * No TornTools implementation or data tables are copied here.
 * Blood compatibility here describes Torn game mechanics, not medical advice. */
(function(global){
  'use strict';
  const BLOOD=['A+','A-','B+','B-','AB+','AB-','O+','O-'];
  const SPECIAL=['heal-exit','heal-max','blood-heal','blood-hospital','points-energy','points-nerve'];
  const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function blood(value){const s=String(value||'').toUpperCase().replace(/\s/g,'').replace(/−/g,'-');return BLOOD.includes(s)?s:null;}
  function compatible(donor,recipient){
    donor=blood(donor);recipient=blood(recipient);if(!donor||!recipient)return null;
    const d=donor.slice(0,-1),r=recipient.slice(0,-1);
    return (d==='O'||d===r||r==='AB')&&(donor.endsWith('-')||recipient.endsWith('+'));
  }
  function safeUrl(value){try{const u=new URL(String(value||''),'https://www.torn.com');return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
  const wheelModules = Object.freeze({
    'page-tools':'Page tools', war:'War', market:'Market', racing:'Racing',
    museums:'Museums', company:'Company', chat:'Chat', calculator:'Calculator', 'magic-8-ball':'Magic 8 Ball'
  });
  const wheelLocations = Object.freeze({
    '/index.php':'Home', '/item.php':'Items', '/city.php':'City', '/properties.php':'Properties',
    '/factions.php':'Faction', '/travelagency.php':'Travel Agency', '/imarket.php':'Item Market',
    '/shops.php?step=bitsnbobs':"Bits 'n' Bobs", '/shops.php?step=pharmacy':'Pharmacy',
    '/shops.php?step=bigals':'Big Al’s', '/shops.php?step=jewelry':'Jewelry'
  });
  function wheelIcon(value){
    return typeof value==='string'&&/^assets\/stickers\/(?:gobfather|jack-o-slink|saint-slick)\/[a-z0-9-]+\.[a-f0-9]{64}\.(?:png|gif|webp)$/.test(value)?value:'';
  }
  function wheelHotkey(value){
    const key=typeof value?.key==='string'?value.key.toLowerCase():'';
    const {ctrl=false,alt=false,shift=false,meta=false}=value||{};
    if(!/^[a-z0-9]$/.test(key)||![ctrl,alt,shift,meta].every(x=>typeof x==='boolean')||!(ctrl||alt||meta))return null;
    // PDA's existing dashboard shortcut is shared across both clients for consistent bindings.
    return key==='s'&&alt&&shift&&!ctrl&&!meta?null:{key,ctrl,alt,shift,meta};
  }
  function normalizeWheel(input){
    const text=(value,max)=>String(value??'').trim().slice(0,max);
    function slot(raw, nested=false){
      if(!raw)return null;
      const name=text(raw.name,40),icon=nested?'':wheelIcon(raw.icon),type=raw.type;
      if(type==='wheel'&&!nested)return {type,name:name||'Links',icon,slots:six(raw.slots,true)};
      if(type==='module'&&Object.hasOwn(wheelModules,raw.target))return {type,name,icon,target:raw.target};
      if((type==='saved'||type==='chat')&&text(raw.target,80))return {type,name,icon,target:text(raw.target,80)};
      if(type==='link'&&typeof raw.target==='string'&&raw.target.trim()){
        const target=safeUrl(raw.target.trim());
        if(target)return {type,name,icon,target};
      }
      return null;
    }
    const six=(list,nested=false)=>Array.from({length:6},(_,index)=>slot(list?.[index],nested));
    return {enabled:input?.enabled===true,hotkey:wheelHotkey(input?.hotkey),slots:six(input?.slots)};
  }
  function normalize(input={}){
    const favorites=[];const seen=new Set();
    for(const row of Array.isArray(input.favorites)?input.favorites:[]){
      const source=row?.source==='armory'?'armory':'inventory',id=String(row?.id||'');
      if(!(SPECIAL.includes(id)||/^[1-9]\d{0,6}$/.test(id))||source==='inventory'&&id.startsWith('points-'))continue;
      const key=source+':'+id;if(seen.has(key))continue;seen.add(key);
      favorites.push({id,source,name:String(row.name||id).slice(0,100)});if(favorites.length>=40)break;
    }
    const links=[],ids=new Set();
    for(const row of Array.isArray(input.links)?input.links:[]){
      const href=safeUrl(row?.href),id=String(row?.id||'').slice(0,80);if(!href||!id||ids.has(id))continue;ids.add(id);
      links.push({id,href,name:String(row.name||'Link').slice(0,60),newTab:row.newTab===true});if(links.length>=30)break;
    }
    return {enabled:input.enabled!==false,timers:input.timers!==false,hideBazaarDescription:input.hideBazaarDescription===true,quickItems:input.quickItems!==false,customLinks:input.customLinks!==false,effects:input.effects!==false,values:input.values!==false,
      bloodType:blood(input.bloodType),favorites,links,wheel:normalizeWheel(input.wheel),version:1};
  }
  function favoriteKey(row){return row.source+':'+row.id;}
  function addFavorite(settings,row){const next=normalize(settings);if(!next.favorites.some(x=>favoriteKey(x)===favoriteKey(row)))next.favorites.push(row);return normalize(next);}
  function move(rows,key,offset,keyFn=row=>row.id){const next=rows.slice(),i=next.findIndex(row=>keyFn(row)===key);if(i<0)return next;const j=clamp(i+offset,0,next.length-1);next.splice(j,0,next.splice(i,1)[0]);return next;}
  function perkText(value){
    if(typeof value==='string')return [value];if(Array.isArray(value))return value.flatMap(perkText);
    if(!value||typeof value!=='object')return [];
    if(typeof value.description==='string')return [value.description];
    if(typeof value.name==='string'&&typeof value.value==='number')return [value.name+' '+value.value+'%'];
    return Object.values(value).flatMap(perkText);
  }
  function bonuses(response){
    const source=response?.perks??response;const known=Array.isArray(source?.faction)&&Array.isArray(source?.education);
    const out={medical:known?0:null,candy:known?0:null,alcohol:known?0:null,energy:known?0:null,energyMultiplier:1,alcoholMultiplier:1,candyMultiplier:1,verified:known,unresolved:[]};
    for(const text of perkText(source)){
      const s=text.toLowerCase(),n=s.match(/(\d+(?:\.\d+)?)\s*%/);
      let kind=/medical(?: item)? effectiveness/.test(s)?'medical':/happy.*candy|candy.*(?:effect|happy)/.test(s)?'candy':/nerve.*alcohol|alcohol.*(?:effect|nerve)/.test(s)?'alcohol':/energy.*(?:can|drink)|(?:can|drink).*energy/.test(s)?'energy':null;
      if(!kind)continue;
      if(kind!=='medical'&&/doubl/.test(s)){out[kind+'Multiplier']=2;continue;}
      if(n&&/increase|gain|extra|effect|boost|bonus/.test(s)&&out[kind]!==null)out[kind]+=Number(n[1]);
      else if(!n && /(?:medical(?: item)? effectiveness|(?:energy drink|candy|alcohol) effects?)\s*$/i.test(s)&&/gain|increase|boost|bonus/i.test(s)){out[kind]=null;out.unresolved.push(text);}
    }
    return out;
  }
  function effect(item,bonus={}){
    const text=String(item.effect||item.description||'').replace(/<[^>]*>/g,' '),name=String(item.name||''),category=String(item.type||'');
    const b=blood(name.match(/Blood Bag\s*:\s*(AB|A|B|O)\s*([+-])/i)?.slice(1).join(''));
    const med=text.match(/Reduces hospital time by\s*(\d+(?:\.\d+)?)\s*(?:mins?|minutes?)\s*and restores\s*(\d+(?:\.\d+)?)%\s*life[\s\S]*?Increases medical cooldown by\s*(\d+(?:\.\d+)?)\s*(?:mins?|minutes?)/i);
    // Official Torn Medical/Hospital wiki base values. All require the verified effectiveness bonus.
    const base=med?[Number(med[1]),Number(med[2]),Number(med[3])]:b?[120,30,30]:/^Small First Aid Kit$/i.test(name)?[20,5,10]:/^First Aid Kit$/i.test(name)?[40,10,15]:/^Morphine$/i.test(name)?[70,15,20]:null;
    if(base){const known=finite(bonus.medical)!==null,m=1+(bonus.medical||0)/100;return {kind:'medical',blood:b,verified:known,minutes:base[0]*m,lifePercent:base[1]*m,cooldown:base[2],label:known?`${+(base[1]*m).toFixed(2)}% life · ${+(base[0]*m).toFixed(2)}m hospital · ${base[2]}m cooldown`:`${base[1]}% life · ${base[0]}m hospital (base)`};}
    const normalized=text.replace(/\u00a0/g,' ').replace(/(?:^|[.;])\s*\+\s*(?=\d)/g,' gives ').replace(/(increases?|restores?|gives?|provides?)\s+(energy|nerve|happiness|happy)\s+by\s+(\d+(?:\.\d+)?)/gi,'$1 $3 $2');
    const specs=[['energy',/(?:increases?|restores?|gives?|provides?|gains?)\s*(\d+(?:\.\d+)?)\s*energy/i,'energy',/energy.?drink/i.test(category)||/^Can of /i.test(name)],['alcohol',/(?:increases?|restores?|gives?|provides?|gains?)\s*(\d+(?:\.\d+)?)\s*nerve/i,'nerve',/alcohol/i.test(category)],['candy',/(?:increases?|restores?|gives?|provides?|gains?)\s*(\d+(?:\.\d+)?)\s*(?:happiness|happy)/i,'happy',/candy/i.test(category)]];
    for(const [kind,re,unit,applicable]of specs){const match=normalized.match(re);if(match&&applicable){const known=finite(bonus[kind])!==null,value=Number(match[1])*(1+(bonus[kind]||0)/100)*(bonus[kind+'Multiplier']||1);return {kind,verified:known,value:known?value:null,label:known?`${+value.toFixed(2)} ${unit}${value>Number(match[1])?' (incl. bonus)':''}`:`${match[1]} ${unit} (base)`};}}
    return text?{kind:'description',verified:false,label:text.slice(0,220)}:null;
  }
  function chooseBlood(items,type,hospitalize=false,source='inventory'){
    if(!blood(type))return {error:'Set your Torn blood type before using a blood shortcut.'};
    let candidates=items.filter(item=>item.quantity>0&&item.effect?.blood&&compatible(item.effect.blood,type)===!hospitalize);
    if(!candidates.length)return {error:hospitalize?'No known incompatible blood bag is available.':'No compatible blood bag is available.'};
    // Preserve universal O bags when another valid choice exists. Never sacrifice compatibility.
    if(source==='armory'&&candidates.some(x=>!x.effect.blood.startsWith('O')))candidates=candidates.filter(x=>!x.effect.blood.startsWith('O'));
    candidates.sort((a,b)=>(finite(a.price)??Infinity)-(finite(b.price)??Infinity)||b.quantity-a.quantity||Number(a.id)-Number(b.id));
    return {item:candidates[0],warning:hospitalize?'This uses an INCOMPATIBLE blood bag to hospitalize your Torn character.':''};
  }
  // Bounded integer shortest-path planner. Scores cooldown first, then overshoot, price and clicks.
  // Returns only the next item. It never executes the remaining plan automatically.
  function healPlan(items,{mode,type,missingLife,hospitalMinutes,maxCooldown=Infinity}={}){
    const needed=mode==='heal-exit'?finite(hospitalMinutes):finite(missingLife);
    if(needed===null)return {error:mode==='heal-exit'?'Current hospital time is unavailable.':'Current life is unavailable.'};
    if(needed<=0)return {error:mode==='heal-exit'?'You are not in hospital.':'Your life is already full.'};
    const list=items.filter(x=>x.quantity>0&&x.effect?.kind==='medical'&&x.effect.verified&&(!x.effect.blood||compatible(x.effect.blood,type)===true));
    if(!list.length)return {error:'No verified usable medical items. Load bonuses and your current medical list first.'};
    const unit=mode==='heal-exit'?'minutes':'lifePercent',scale=10,goal=Math.ceil(needed*scale),limit=goal+Math.ceil(Math.max(...list.map(x=>x.effect[unit]))*scale);
    if(limit>30000)return {error:'Hospital time is outside the supported planner range. Use a medical item directly.'};
    let states=new Map([[0,{cooldown:0,cost:0,ids:[],counts:{}}]]),operations=0;
    for(let i=0;i<list.length;i++){
      const item=list[i],gain=Math.floor(item.effect[unit]*scale),count=Math.min(Math.floor(item.quantity),Math.ceil(goal/gain)+1,100);
      if(gain<=0)continue;
      const prior=[...states];
      for(const [sum,state]of prior)for(let n=1;n<=count;n++){
        if(++operations>100000)return {error:'This medical plan is unusually large. Choose an item directly; nothing was used.'};
        const total=sum+n*gain;if(total>limit)break;
        const cooldown=state.cooldown+n*item.effect.cooldown;if(cooldown>maxCooldown)break;
        const candidate={cooldown,cost:state.cost+n*(finite(item.price)??1e12),ids:[...state.ids,...Array(n).fill(item.id)],counts:{...state.counts,[item.id]:n}};
        const old=states.get(total);if(!old||cooldown<old.cooldown||cooldown===old.cooldown&&(candidate.cost<old.cost||candidate.cost===old.cost&&candidate.ids.length<old.ids.length))states.set(total,candidate);
      }
      if(states.size>30001)return {error:'Medical planning limit reached. Use a medical item directly.'};
    }
    const solutions=[...states].filter(([sum])=>sum>=goal).sort((a,b)=>a[1].cooldown-b[1].cooldown||a[0]-b[0]||a[1].cost-b[1].cost||a[1].ids.length-b[1].ids.length);
    if(!solutions.length)return {error:'Available items/cooldown cannot meet this target.'};
    const [sum,plan]=solutions[0];return {item:list.find(x=>x.id===plan.ids[0]),...plan,totalGain:sum/scale};
  }
  function catalog(body){const raw=body?.items;const rows=Array.isArray(raw)?raw:Object.entries(raw||{}).map(([id,row])=>({...row,id:row.id||id}));return rows.filter(x=>x&&Number(x.id)>0).map(x=>({id:String(x.id),name:String(x.name||''),type:String(x.type||''),effect:(Array.isArray(x.effect)?perkText(x.effect).join(' '):String(x.effect||x.description||'')).slice(0,1400),price:finite(x.value?.market_price??x.market_value??x.marketPrice??x.price),shopSellPrice:finite(x.shopSellPrice)}));}
  function versionCompare(a,b){const parse=v=>/^\d+(?:\.\d+){1,3}$/.test(String(v||''))?String(v).split('.').map(Number):null;const x=parse(a),y=parse(b);if(!x||!y)return null;for(let i=0;i<4;i++){const n=(x[i]||0)-(y[i]||0);if(n)return Math.sign(n);}return 0;}
  const inventoryHeader='.title.left:has(> .name-wrap)';
  const inventoryQuantity='.title.left > .name-wrap > .qty';
  const decorations='.slink-qol-add,.slink-qol-effect,.slink-qol-info,.slink-qol-value';

  // Read the current page and render item information. Hosts own observers,
  // focus, persistence and the trusted user gesture required for item use.
  function createItemView({doc,node,button,mutate,state}) {
    const Q=global.SLINK_QOL;
    function quantity(row,inventory=false){
      const raw=inventory
        ?row.querySelector(inventoryQuantity)||row.querySelector('.qty,[data-qty],.quantity')
        :row.querySelector('.qty,[data-qty],[class*="quantity"]');
      const text=raw?.dataset.qty||raw?.textContent||row.dataset.qty||row.dataset.quantity;
      const match=String(text||'').replace(/,/g,'').match(/\d+/);
      return match?Number(match[0]):null;
    }
    function readRows(source){
      const {scope,metadata,bonus}=state();
      const out=[];const selectors=source==='inventory'?'li[data-item][data-category],li[data-id][data-category]':'.armoury-tabs .item-list>li,#faction-armoury-tabs ~ .armoury-tabs .item-list>li';
      for(const row of scope?.querySelectorAll(selectors)||[]){
        if(row.closest('.slink-qol')||!row.getClientRects().length)continue;
        const id=String(source==='inventory'?row.dataset.item||row.dataset.id:row.querySelector('[data-itemid]')?.dataset.itemid||row.dataset.itemid||'');if(!/^[1-9]\d*$/.test(id))continue;
        const meta=metadata.get(id),name=meta?.name||Array.from(row.querySelector('.name .bold,.name-wrap .name,.name,[data-name]')?.childNodes||[]).filter(n=>!n.matches?.(decorations)).map(n=>n.textContent).join('').trim()||'Item '+id;
        const category=String(row.dataset.category||meta?.type||'');
        const usable=/medical|drug|candy|alcohol|energy.?drink|booster|supply.?pack/i.test(category)||/Blood Bag|First Aid Kit|Morphine/.test(name);
        const q=quantity(row,source==='inventory'),item={...meta,id,name,quantity:q,source,usable,row};item.effect=Q.effect({...meta,name,type:meta?.type||category},bonus);out.push(item);
      }
      return out;
    }
    function setPreview(element,text,title){
      if(element.textContent!==text)element.textContent=text;
      if(element.title!==title)element.title=title;
    }
    function decorate(source,rows){
      const {config,bonus}=state();
      const inventory=source==='inventory';
      for(const item of rows){
        const row=item.row, header=inventory?row.querySelector(inventoryHeader):null;
        const nameWrap=header?.querySelector(':scope > .name-wrap');
        const nameNode=header||row.querySelector('.name,.name-wrap,[data-name]');
        const favorite=config.favorites.some(f=>f.source===source&&f.id===item.id);
        let action=row.querySelector('.slink-qol-add');
        if(!config.quickItems||!item.usable||!nameNode)action?.remove();
        else {
          if(!action){action=button('',()=>mutate(s=>s.favorites.some(f=>f.source===source&&f.id===item.id)
            ? {...s,favorites:s.favorites.filter(f=>f.source!==source||f.id!==item.id)} : Q.addFavorite(s,{source,id:item.id,name:item.name})),
            {class:'slink-qol-add slink-page-action'});}
          if(action.parentNode!==nameNode){
            if(nameWrap)nameWrap.after(action);
            else nameNode.insertBefore(action,nameNode.querySelector(':scope > .slink-qol-effect,:scope > .slink-qol-value'));
          }
          const label=(favorite?'Remove ':'Add ')+item.name+(favorite?' from':' to')+' SLINK Quick Use';
          if(action.textContent!==(favorite?'★':'☆'))action.textContent=favorite?'★':'☆';
          if(action.getAttribute('aria-label')!==label){action.setAttribute('aria-label',label);action.title=label;action.setAttribute('aria-pressed',String(favorite));}
        }
        let effect=row.querySelector('.slink-qol-effect');
        const value=config.effects&&item.effect?.kind!=='description'?item.effect?.label:'';
        if(value&&nameNode){
          effect||=node('small',undefined,{class:'slink-qol-effect slink-page-note'});
          if(effect.parentNode!==nameNode){
            if(nameWrap)(action?.parentNode===header?action:nameWrap).after(effect);
            else nameNode.insertBefore(effect,nameNode.querySelector(':scope > .slink-qol-value'));
          }
          const compact=inventory?value.replace('m hospital','m hosp').replace('m cooldown','m CD').replace(' (incl. bonus)',''):value;
          let title=value.replace('m hospital',' minutes of hospital time').replace('m cooldown',' minutes of cooldown').replace('incl. bonus','includes bonus');
          if(item.effect.kind==='medical'&&item.effect.verified&&bonus.medical>0)title+=' (includes medical effectiveness bonuses)';
          setPreview(effect,compact,inventory?title:'');
        }
        else effect?.remove();
        const priceClass=inventory?'slink-qol-value':'slink-qol-info';
        let info=row.querySelector(inventory?'.slink-qol-value':':scope > .slink-qol-info');
        const priceParent=inventory&&nameNode?nameNode:row;
        if(!config.values||Q.finite(item.price)===null||item.quantity===null){info?.remove();continue;}
        const each='$'+Math.round(item.price).toLocaleString();
        const total='$'+Math.round(item.price*item.quantity).toLocaleString();
        const title=`Market estimate ${each} each · ${total} total`;
        info||=node(inventory?'span':'small',undefined,{class:priceClass+(inventory?' slink-page-positive':' slink-page-note')});
        if(info.parentNode!==priceParent)priceParent.append(info);
        const text=inventory?(item.quantity===1?each:each+' | '+total):title;
        setPreview(info,text,inventory?title:'');
      }
    }
    function renderTrade(scope){
      const {metadata,config}=state();
      for(const row of scope.querySelectorAll('.cont .color1 .desc > li,.trade-items li[data-item],.trade-items li[data-itemid]')){
        let info=row.querySelector(':scope>.slink-qol-info');if(!config.values){info?.remove();continue;}
        const name=row.querySelector('.name')?.textContent.trim(),id=String(row.dataset.item||row.dataset.itemid||row.querySelector('[data-itemid]')?.dataset.itemid||'');
        const matches=id?[metadata.get(id)].filter(Boolean):[...metadata.values()].filter(x=>x.name===name);
        const item=matches.length===1?matches[0]:null,q=quantity(row);
        if(!item||q===null||Q.finite(item.price)===null){info?.remove();continue;}
        if(!info){info=node('small',undefined,{class:'slink-qol-info slink-page-note'});row.append(info);}const text=`Market estimate: $${Math.round(item.price*q).toLocaleString()} · ${q.toLocaleString()} × $${Math.round(item.price).toLocaleString()}`;if(info.textContent!==text)info.textContent=text;
      }
    }
    function readLife(){const el=doc.querySelector('#barLife,[id^="barLife"],[aria-label^="Life:"]');const text=[el?.textContent,el?.getAttribute('title'),el?.getAttribute('aria-label')].join(' ');const m=text.replace(/,/g,'').match(/(\d+)\s*\/\s*(\d+)/);return m&&+m[2]>0?100*(1-+m[1]/+m[2]):null;}
    function currentHospital(){const el=doc.querySelector('#sidebar [title*="Hospital" i] [data-time],#sidebar [data-time][title*="Hospital" i],#sidebar [data-state="hospital"]');const until=Number(el?.dataset.time||el?.dataset.until);if(until>Date.now()/1000)return (until*1000-Date.now())/60000;return null;}
    function medicalSignature(value){return JSON.stringify([value?.life?.current,value?.life?.maximum,value?.status?.state,value?.status?.until]);}
    return {quantity,readRows,decorate,renderTrade,readLife,currentHospital,medicalSignature};
  }

  const hideMinutes=[5,60,180,720], refreshMinutes=[10,30,60,180,720,'daily'];
  const floor=600000,day=86400000;
  function weaverState(raw={},now=Date.now()){
    const hidden={},hiddenAt={};
    for(const [id,end] of Object.entries(raw?.hidden||{}))
      if(/^[1-9]\d{0,9}$/.test(id)&&Number.isSafeInteger(end)&&end>now){
        hidden[id]=end;
        const start=raw?.hiddenAt?.[id];
        if(Number.isSafeInteger(start)&&start>0&&start<end)hiddenAt[id]=start;
      }
    return {hidden,hiddenAt,duration:hideMinutes.includes(raw?.duration)?raw.duration:0,
      schedule:refreshMinutes.includes(raw?.schedule)?raw.schedule:0,
      since:Number(raw?.since)||0,last:Number(raw?.last)||0,lastExit:Number(raw?.lastExit)||0};
  }
  function weaverDue(state){
    if(!state.schedule)return Infinity;
    const anchor=Math.max(state.last,state.since);
    return Math.max(state.last+floor,state.schedule==='daily'?
      (Math.floor(anchor/day)+1)*day:anchor+state.schedule*60000);
  }
  // The host supplies the authenticated owner. A caller never supplies a POST target.
  function weaverService({owner,read,write,post,enabled=()=>true,clock=Date.now}){
    let queue=Promise.resolve();
    async function handle({action='read',value,seller,remember}={}){
      const id=Number(await owner());
      if(!Number.isSafeInteger(id)||id<=0)throw Error('Verify your SLINK identity.');
      const raw=await read(id),now=clock(),state=weaverState(raw,now);
      const exit=action==='exit',send=exit||action==='tick'||action==='manual';
      if(action==='hide'&&hideMinutes.includes(value)&&/^[1-9]\d{0,9}$/.test(String(seller))){
        state.hidden[seller]=now+value*60000;
        state.hiddenAt[seller]=now;
        if(remember===true)state.duration=value;
      }else if(action==='duration'&&(!value||hideMinutes.includes(value)))state.duration=value||0;
      else if(action==='schedule'&&(value===0||refreshMinutes.includes(value))){
        if(state.schedule!==value){state.schedule=value;state.since=now;}
      }else if(action==='restore'){state.hidden={};state.hiddenAt={};}
      else if(send){
        if(exit){
          // A passive attempt never consumes the independent departure allowance.
          if(!state.schedule||(state.lastExit&&now<state.lastExit+floor)||!await enabled(id))return state;
          state.lastExit=now;
        }else if(action==='tick'&&(now<weaverDue(state)||!await enabled(id)))return state;
        if(!exit&&state.last&&now<state.last+floor)throw Error('Wait '+Math.ceil((state.last+floor-now)/60000)+' min before refreshing again.');
        state.last=now;
      }else if(action==='read')return state;
      else throw Error('Invalid Weaver setting.');
      if(Number(await owner())!==id)throw Error('Account changed.');
      await write(id,state);
      if(send){
        if(Number(await owner())!==id)throw Error('Account changed.');
        const reply=await post('https://weav3r.dev/api/bazaar/refresh',{method:'POST',credentials:'omit',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({playerId:id})});
        if(reply?.error||reply?.success===false)throw Error('Weaver declined the refresh.');
      }
      return state;
    }
    return input=>{
      const task=queue.then(()=>handle(input));
      queue=task.catch(()=>{});
      return task;
    };
  }
  function ownBazaar(url){
    return url.origin==='https://www.torn.com'&&
      (url.pathname==='/bazaar.php'||(url.pathname==='/page.php'&&url.searchParams.get('sid')==='bazaar'))&&
      ![...url.searchParams.keys()].some(k=>/^(userid|xid|id)$/i.test(k))&&
      !/[?&](userid|xid|id)=/i.test(url.hash)&&
      /^(?:#\/?|#\/(?:add|manage)(?:[/?].*)?)?$/i.test(url.hash);
  }
  // Hosts report transitions per tab. Switching focus never ends a visit.
  function weaverVisits(call){
    const inside=new Set();
    return (tab,own)=>{
      if(own){inside.add(tab);return;}
      if(inside.delete(tab))void call({action:'exit'}).catch(()=>{});
    };
  }
  function watchWeaver(call){
    if(!global.chrome?.runtime?.id&&global.location?.origin==='https://www.torn.com'&&global.top===global.self){
      const visit=weaverVisits(call);
      const sync=()=>visit(1,ownBazaar(new URL(global.location.href)));
      let reload=false;
      global.navigation?.addEventListener('navigate',event=>{
        reload=event.navigationType==='reload';
        event.signal?.addEventListener('abort',()=>{reload=false},{once:true});
      });
      global.navigation?.addEventListener('currententrychange',sync);
      for(const type of ['hashchange','popstate','pageshow'])global.addEventListener(type,sync);
      global.addEventListener('pagehide',event=>{
        if(event.isTrusted&&!reload)visit(1,false);
        reload=false;
      });
      sync();
    }
    let busy=false;
    async function tick(){
      if(busy||global.document?.hidden)return;
      busy=true;
      try{await call({action:'tick'});}catch{}finally{busy=false;}
    }
    global.document?.addEventListener('visibilitychange',tick);
    if(!global.setInterval)return;
    global.setInterval(tick,60000);
    void tick();
  }
  function ownBazaarButton(doc,call){
    let control;
    return function update(active){
      if(!active||!doc.location){control?.remove();return;}
      const url=new URL(doc.location.href);
      const own=ownBazaar(url)&&/^#\/(add|manage)([/?]|$)/i.test(url.hash);
      const anchor=own&&doc.querySelector('#bazaarRoot,[id*="bazaar-root"],[data-testid="bazaar"],.content-wrapper,#mainContainer');
      if(!anchor){control?.remove();return;}
      if(control?.isConnected)return;
      control=doc.createElement('button');
      control.type='button';control.textContent='Refresh my bazaar on Weaver';
      control.style.cssText='margin:5px;padding:5px 9px;color:#a8efff;background:#172935;border:1px solid #53798a;border-radius:5px';
      control.onclick=async event=>{
        if(!event.isTrusted||control.disabled)return;
        const b=control;b.disabled=true;
        try{await call({action:'manual'});b.textContent='Weaver refresh requested';}
        catch(e){b.textContent=e.message||'Refresh failed';}
        finally{b.disabled=false;}
      };
      anchor.prepend(control);
    };
  }
    function drawWeaver(manager,node,button,call){
      const group=node('fieldset'),message=node('small','Loading…',{role:'status'});
      group.append(node('legend','Weaver bazaars'),message);
      group.style.cssText='min-width:0;margin:6px 0;display:flex;flex-wrap:wrap;align-items:center;gap:6px';
      manager.append(group);
      const update=async input=>{
        group.disabled=true;
        try{
          const state=await call(input);
          if(!group.isConnected)return;
          const label=v=>v==='daily'?'Daily at reset (00:00 TCT)':v<60?v+' min':v===60?'1 hour':v/60+' hours';
          function select(key,title,choices,empty){
            const row=node('label',title+' '),menu=node('select');
            for(const v of [0,...choices])menu.append(node('option',v?label(v):empty,{value:String(v)}));
            menu.value=String(state[key]);
            menu.onchange=()=>update({action:key,value:menu.value==='daily'?'daily':Number(menu.value)});
            row.style.cssText='display:grid;gap:3px;min-width:0';menu.style.maxWidth='100%';row.append(menu);group.insertBefore(row,message);
          }
          group.replaceChildren(node('legend','Weaver bazaars'),message);
          select('duration','Hide seller for',hideMinutes,'Ask every time');
          select('schedule','Auto-refresh my bazaar',refreshMinutes,'Off');
          const count=Object.keys(state.hidden).length;
          if(count)group.insertBefore(button('Restore hidden ('+count+')',()=>update({action:'restore'})),message);
          group.insertBefore(button('Refresh my bazaar now',()=>update({action:'manual'})),message);
          message.style.display='block';
          message.textContent=(input.action==='manual'?'Refresh requested. ':'')+'Refresh sends your player ID to Weaver. Auto-refresh also runs when you leave your own bazaar, once per 10 min, and restarts the schedule.';
        }catch(error){message.textContent=error.message||'Weaver settings unavailable.';}
        finally{group.disabled=false;}
      };
      void update({action:'read'});
    }
  global.SLINK_QOL=Object.freeze({drawWeaver,weaverState,weaverDue,weaverService,ownBazaar,weaverVisits,watchWeaver,ownBazaarButton,hideMinutes,refreshMinutes,createItemView,inventoryQuantity,decorations,BLOOD,SPECIAL,finite,blood,compatible,safeUrl,normalize,normalizeWheel,wheelIcon,wheelHotkey,wheelLocations,wheelModules,favoriteKey,addFavorite,move,bonuses,effect,chooseBlood,healPlan,catalog,versionCompare});
})(globalThis);
