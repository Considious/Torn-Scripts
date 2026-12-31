(function installEventsPda(global) {
'use strict';
const api = global.SLINK_PDA_PLUGIN_API;
if (!api) throw new Error('SLINK PDA plugin API is unavailable.');
const ID = 'events';
const {SCOPE,CACHE_MS,CALENDAR_URL,HALLOWEEN_GUIDE_URL:GUIDE_URL,HALLOWEEN_GUIDE_EVENT,
 HALLOWEEN_UPGRADE_ORDER:UPGRADE_ORDER,HALLOWEEN_SKIPPED_UPGRADES:SKIPPED,HALLOWEEN_RELICS:RELICS,
 eventRows,mergeCalendars,timestampMs,selectEvent,halloweenBasketRank:basketRank,
 halloweenRecommendations:recommendations,isHalloweenEvent:isHalloween}=global.SLINK_EVENTS;
const OVERLAY_ID = 'slink-pda-halloween-upgrade-guide';
const STYLE_ID = 'slink-pda-halloween-upgrade-guide-style';
const enabled=()=>api.moduleMonitoringEnabled?.(ID)!==false;
let heartbeat=null,unsubscribe=null;
let busy=false,error='',observer=null,scanTimer=null,lastSignature='';

let selectedId='';
let christmas=null,christmasQueue=Promise.resolve();
function christmasOwner(){
 const owner=String(api.accountId?.()||'');
 if(!api.hasScope(SCOPE)||!/^[1-9]\d*$/.test(owner))throw Error('Verify your SLINK account before recording seasonal history.');
 return owner;
}
const christmasKey=owner=>'slink.pda.events.christmas.v1:'+owner;
function christmasRead(owner){
 const history=api.core.browserCache.read(christmasKey(owner),{});
 const preferences=api.settings('christmas',{}).accounts?.[owner];
 return global.SLINK_CHRISTMAS.history({...history,settings:preferences});
}
function christmasChange(input){
 const owner=christmasOwner();
 const operation=christmasQueue.then(async()=>{
  if(!enabled()||owner!==christmasOwner())throw Error('Events is paused or the SLINK account changed.');
  const key=christmasKey(owner);
  const current=christmasRead(owner);
  const shared=api.missionPrices?.(),qol=api.cache('pageTools',{}),catalog=shared?.length?shared:
    String(qol.owner)===owner?qol.catalog?.items:null;
  const result=global.SLINK_CHRISTMAS.apply(current,input,cache().calendar,catalog);
  if(result.duplicate)return result;
  if(['settings','collection-edit','collection-observe'].includes(input.type)){
   const config=api.settings('christmas',{});
   const previous=config.accounts;
   config.accounts={...previous,[owner]:result.state.settings};
   try{await api.save();}catch(error){config.accounts=previous;throw error;}
  }else{
   const {records,sessions,daily}=result.state;
   if(!api.core.browserCache.write(key,{records,sessions,daily}))throw Error('Could not save seasonal history. PDA browser storage may be full or unavailable.');
  }
  return result;
 });
 christmasQueue=operation.catch(()=>{});
 return operation;
}
function christmasController(){
 if(!global.SLINK_CHRISTMAS_UI)return null;
 return christmas||=global.SLINK_CHRISTMAS_UI.create({
  calendar:()=>cache().calendar,
  active:()=>enabled()&&api.hasScope(SCOPE)&&global.SLINK_PDA_PAGE_ACTIVITY.eligible(),
  collect:true,
  load:()=>christmasRead(christmasOwner()),
  change:input=>{
   const locks=global.navigator?.locks;
   return locks?locks.request(christmasKey(christmasOwner()),()=>christmasChange(input)):christmasChange(input);
  },
  copy:text=>api.copyText(text),
  sound:()=>api.playAlertTone?.(),
  react:signal=>global.SLINK_CHRISTMAS_COMPANION?.(signal)
 });
}
function mountChristmas(root){
 const controller=christmasController();
 if(!controller)return;
 const panel=document.createElement('article');
 panel.className='card wide';
 const style=document.createElement('style');
 style.textContent='.slink-pda-christmas{min-width:0;overflow-wrap:anywhere}.slink-pda-christmas nav,.slink-pda-christmas form{display:flex;gap:6px;flex-wrap:wrap}.slink-pda-christmas label{display:block}.slink-pda-christmas input{max-width:100%}';
 const content=document.createElement('div');
 content.className='slink-pda-christmas';
 panel.append(style,content);root.append(panel);
 controller.mount(content);
}
function settings(){return api.settings(ID,{})}
function guideCalendar(){const halloween={...HALLOWEEN_GUIDE_EVENT};return{at:Date.now(),events:[halloween],nextId:halloween.id,next:halloween}}
function cache(){const current=api.cache(ID,{fetchedAt:0,calendar:null});if(!current.calendar?.events?.length)current.calendar=guideCalendar();return current}
function selectedEvent(calendar){return selectEvent(calendar,selectedId);}
function dateTime(timestamp){if(!Number(timestamp))return'Schedule not published';return new Intl.DateTimeFormat(undefined,{timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(Number(timestamp)))+' TCT'}
function countdown(timestamp){const ms=Number(timestamp)-Date.now();if(!Number(timestamp)||ms<=0)return'';const days=Math.floor(ms/86400000),hours=Math.floor((ms%86400000)/3600000),minutes=Math.ceil((ms%3600000)/60000);return days?days+'d '+hours+'h':hours?hours+'h '+minutes+'m':minutes+'m'}
let activeBasket=null;
let helperHidden=false;
function basketVisible(element){
return Boolean(element?.isConnected&&element.getClientRects().length&&global.getComputedStyle(element).visibility!=='hidden');
}
function readBasketDom(){
const basket=[...document.querySelectorAll('.use-halloween-basket')].find(basketVisible);
const container=basket?.querySelector('.item-cont'),grid=container?.querySelector('.updates-grid'),wrapper=grid?.querySelector('.updates-grid-slides-wrapper');
const nameNode=basket?.closest('li[data-item]')?.querySelector('span.name,.name');
if(!nameNode||!container||!grid||!wrapper)return null;
return{basket,container,grid,wrapper,rank:basketRank(nameNode.textContent),upgrades:[...wrapper.querySelectorAll('.basket-update[data-basket-action="upgrade"][data-upgradeid]')].map(button=>({upgradeId:Number(button.dataset.upgradeid),name:button.querySelector('.update-name')?.textContent||'',unlocked:button.classList.contains('unlocked'),disabled:Boolean(button.disabled||button.closest('.updates-grid-slide')?.classList.contains('disabled'))}))};
}
function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${OVERLAY_ID}{position:relative!important;inset:auto!important;display:block;clear:both;box-sizing:border-box;min-width:0;max-width:100%;margin:6px 0;padding:7px 9px;border:1px solid #ff8a00;border-radius:7px;background:#17120d;color:#f5f5f5;font:12px/1.35 Arial,sans-serif}
      #${OVERLAY_ID} .slink-halloween-head{display:flex;align-items:start;justify-content:space-between;gap:9px;flex-wrap:wrap}
      #${OVERLAY_ID} h3{margin:0;color:#ffb347;font-size:13px}#${OVERLAY_ID} p{margin:2px 0 0;color:#ccc}
      #${OVERLAY_ID} .slink-halloween-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#${OVERLAY_ID} .slink-halloween-actions a{color:#8dd4ff}#${OVERLAY_ID} button{min-height:30px;padding:3px 8px;border:1px solid #777;border-radius:5px;background:#29231b;color:#eee;font:inherit;cursor:pointer}
      #${OVERLAY_ID} ol{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:5px;margin:6px 0 0;padding:0;list-style:none}
      #${OVERLAY_ID} li{display:grid;grid-template-columns:24px minmax(0,1fr);gap:5px;align-items:start;padding:5px;border:1px solid #555;border-radius:5px;background:#24201b;min-width:0}
      #${OVERLAY_ID} li[data-current="true"]{border-color:#ff8a00;box-shadow:inset 3px 0 #ff8a00}
      #${OVERLAY_ID} li[data-disabled="true"]{opacity:.8}#${OVERLAY_ID} .slink-step{font-weight:900;color:#ffb347}
      #${OVERLAY_ID} small{display:block;color:#aaa}#${OVERLAY_ID} .slink-state{display:block;font-size:11px;font-weight:700;color:#9ee493}
      #${OVERLAY_ID} li[data-disabled="true"] .slink-state{color:#ffd166}
    `;
    (document.head || document.documentElement).append(style);
  }
function resetBasketSession(){
document.getElementById(OVERLAY_ID)?.remove();
lastSignature='';activeBasket=null;helperHidden=false;
}
function scanBasket(){
if(!enabled()||!global.SLINK_PDA_PAGE_ACTIVITY.eligible())return;
const snapshot=/\/items?\.php$/i.test(global.location.pathname)?readBasketDom():null;
if(!snapshot){resetBasketSession();return;}
if(snapshot.basket!==activeBasket){resetBasketSession();activeBasket=snapshot.basket;}
if(helperHidden)return;
const guide=recommendations(snapshot.upgrades,3),signature=JSON.stringify([snapshot.rank,snapshot.upgrades.map(item=>[item.upgradeId,item.unlocked,item.disabled])]);
if(signature===lastSignature&&document.getElementById(OVERLAY_ID))return;
lastSignature=signature;ensureStyle();
let overlay=document.getElementById(OVERLAY_ID);
if(!overlay){
overlay=document.createElement('section');overlay.id=OVERLAY_ID;
overlay.addEventListener('click',event=>{
if(!event.target.closest('[data-slink-hide-helper]'))return;
event.preventDefault();event.stopPropagation();helperHidden=true;overlay.remove();
});
}
if(overlay.parentElement!==snapshot.container||overlay.nextElementSibling!==snapshot.grid)snapshot.container.insertBefore(overlay,snapshot.grid);
overlay.innerHTML='<div class="slink-halloween-head"><div><h3>SLINK Halloween Guide</h3><p>'+api.escapeHtml(snapshot.rank||'Halloween Basket')+' · '+guide.completedCount+'/'+guide.total+' complete</p></div><div class="slink-halloween-actions"><a href="'+GUIDE_URL+'">Full guide</a><button type="button" data-slink-hide-helper>Hide helper</button></div></div>'+(guide.complete?'<p><strong>Normal guide path complete.</strong></p>':'<ol>'+guide.recommendations.map(upgrade=>'<li data-current="'+String(upgrade.current)+'" data-disabled="'+String(upgrade.disabled)+'"><span class="slink-step">#'+upgrade.step+'</span><span><strong>'+api.escapeHtml(upgrade.name)+'</strong><small>'+upgrade.cost.toLocaleString()+' treats'+(upgrade.note?' · '+api.escapeHtml(upgrade.note):'')+'</small><span class="slink-state">'+(upgrade.disabled?'Locked—evolve basket':upgrade.current?'Next':'Then')+'</span></span></li>').join('')+'</ol>');
}
function scheduleScan(){if(!enabled()||scanTimer||!global.SLINK_PDA_PAGE_ACTIVITY.eligible())return;scanTimer=global.SLINK_PDA_PAGE_ACTIVITY.defer(()=>{scanTimer=null;scanBasket()},80)}
function halloweenCard(){return'<article class="card wide"><div class="card-head"><div><h2>Halloween basket guide</h2><span class="muted">Exact tested progression from the linked community guide</span></div>'+api.actionLink('Open guide',GUIDE_URL)+'</div><div class="grid">'+UPGRADE_ORDER.map(upgrade=>'<div class="card"><strong>'+upgrade.step+'. '+api.escapeHtml(upgrade.name)+'</strong>'+(upgrade.optional?'<span class="muted">Optional</span>':'')+'</div>').join('')+'</div><p><strong>Normal path skips:</strong> '+SKIPPED.map(api.escapeHtml).join(', ')+'.</p><h3>Relics</h3>'+RELICS.map(relic=>'<p><strong>'+api.escapeHtml(relic.name)+'</strong><br><span class="muted">'+api.escapeHtml(relic.effect)+'</span></p>').join('')+'</article>'}
function render(){if(api.shouldRender&&!api.shouldRender(ID))return;const root=api.root(ID);if(!root)return;if(!enabled()){root.textContent='Events is paused. Resume it in Access.';return;}if(!api.hasScope(SCOPE)){root.innerHTML=api.lockedModule(SCOPE,'Events');return}const current=cache(),calendar=current.calendar,selected=selectedEvent(calendar);if(!calendar?.events?.length||!selected){root.innerHTML='<div class="grid"><article class="card wide"><div class="card-head"><div><h2>Torn Events</h2><span class="muted">Official Torn calendar data with personal start times when available.</span></div><button type="button" data-events-refresh>'+(busy?'Checking…':'Refresh')+'</button></div>'+(error?api.moduleMessage(error,'error'):'')+'<p>Refresh to load Torn’s current event calendar.</p></article></div>';bind(root);mountChristmas(root);return}root.innerHTML='<div class="grid"><article class="card wide"><div class="card-head"><div><h2>Torn Events</h2><span class="muted">Updated '+api.relativeTime(current.fetchedAt)+' · every published event plus year-round preparation guides</span></div><button type="button" data-events-refresh>'+(busy?'Checking…':'Refresh')+'</button></div>'+(error?api.moduleMessage(error,'error'):'')+'<label>Choose event<select data-events-select style="width:100%;min-height:44px;margin-top:5px">'+calendar.events.map(event=>'<option value="'+api.escapeHtml(event.id)+'" '+(event.id===selected.id?'selected':'')+'>'+api.escapeHtml(event.name)+' · '+(event.guideOnly?'guide available year-round':api.escapeHtml(event.state==='unscheduled'?'schedule not published':event.state))+'</option>').join('')+'</select></label></article><article class="card wide"><div class="card-head"><div><h2>'+api.escapeHtml(selected.name)+'</h2><span class="muted">'+api.escapeHtml(selected.state)+(selected.personalized?' · personalized Torn start time':'')+'</span></div>'+api.actionLink('Open Torn calendar',CALENDAR_URL)+'</div><div class="stats"><div><strong>'+api.escapeHtml(dateTime(selected.startAt))+'</strong><span>Starts'+(selected.startAt>Date.now()?' · '+api.escapeHtml(countdown(selected.startAt)):'')+'</span></div><div><strong>'+api.escapeHtml(dateTime(selected.endAt))+'</strong><span>Ends</span></div><div><strong>'+calendar.events.filter(event=>!event.guideOnly).length+'</strong><span>Published events</span></div></div>'+(selected.description?'<p>'+api.escapeHtml(selected.description)+'</p>':'')+'</article>'+(isHalloween(selected)?halloweenCard():'<article class="card wide"><h2>Event guide in progress</h2><p>Event-specific preparation and SLINK best practices will be added here without guessing at unfinished guidance.</p></article>')+'</div>';bind(root);mountChristmas(root)}
function bind(root){if(root.dataset.eventsBound==='true')return;root.dataset.eventsBound='true';api.listen(root,'click',async event=>{if(event.target.closest('[data-events-refresh]'))await refresh(true)});root.addEventListener('change',event=>{const select=event.target.closest('[data-events-select]');if(!select)return;selectedId=String(select.value||'');render()})}
async function refresh(force=false){const current=cache();if(!enabled()||busy)return current.calendar;if(!force&&current.calendar?.schemaVersion===2&&Date.now()-Number(current.fetchedAt||0)<CACHE_MS){render();return current.calendar}busy=true;error='';render();try{await api.ensurePermission(false);if(!enabled())return current.calendar;if(!api.hasScope(SCOPE))throw new Error('Your SLINK account does not have '+SCOPE+' permission.');const[tornResult,userResult]=await Promise.allSettled([api.tornJson('/v2/torn/calendar','SLINK PDA events calendar'),api.tornJson('/v2/user/calendar','SLINK PDA personal event times')]);if(tornResult.status==='rejected'&&userResult.status==='rejected')throw tornResult.reason;const calendar=mergeCalendars(tornResult.status==='fulfilled'?tornResult.value:{},userResult.status==='fulfilled'?userResult.value:{});if(!calendar.events.length)throw new Error('Torn returned no calendar events.');current.calendar=calendar;current.fetchedAt=Date.now();christmas?.sync();christmas?.render();await api.save();return calendar}catch(caught){error=api.errorMessage(caught);throw caught}finally{busy=false;render()}}
function syncBasketObservation(){
christmas?.sync();
observer?.disconnect();global.SLINK_PDA_PAGE_ACTIVITY.cancel(scanTimer);scanTimer=null;
if(!enabled())return;
// The basket cannot exist outside Items. Do not subscribe to every attack,
// chat animation and page-style change on all the other Torn pages.
if(!/^\/items?\.php$/i.test(global.location?.pathname||'')){
if(activeBasket)resetBasketSession();return;
}
if(!global.SLINK_PDA_PAGE_ACTIVITY.eligible())return;
if(observer&&document.body){observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','disabled','style','hidden','aria-hidden','aria-expanded']});scheduleScan();}
}
function start(){if(!enabled()||heartbeat!==null)return;if(['/dump.php','/christmas_town.php'].includes(global.location?.pathname)&&api.hasScope(SCOPE))void christmasController()?.refresh();unsubscribe=global.SLINK_PDA_PAGE_ACTIVITY.subscribe(syncBasketObservation);if(api.hasScope(SCOPE))void refresh(false).catch(()=>undefined);heartbeat=global.setInterval(()=>{if(enabled()&&api.hasScope(SCOPE)&&(cache().calendar?.schemaVersion!==2||Date.now()-Number(cache().fetchedAt||0)>=CACHE_MS))void refresh(false).catch(()=>undefined)},60000);if(!observer&&document.body){observer=new MutationObserver(mutations=>{if(!global.SLINK_PDA_PAGE_ACTIVITY.eligible())return;if(mutations.every(mutation=>mutation.target?.closest?.('#'+OVERLAY_ID+',#slink-pda-dashboard-host')))return;if(activeBasket&&!basketVisible(activeBasket))resetBasketSession();scheduleScan()});global.addEventListener('hashchange',syncBasketObservation);global.addEventListener('popstate',syncBasketObservation);syncBasketObservation();}}
function stop(){
christmas?.stop();christmas=null;
if(heartbeat!==null)global.clearInterval(heartbeat);heartbeat=null;
if(typeof unsubscribe==='function')unsubscribe();unsubscribe=null;
observer?.disconnect();observer=null;
global.SLINK_PDA_PAGE_ACTIVITY.cancel(scanTimer);scanTimer=null;
global.removeEventListener('hashchange',syncBasketObservation);global.removeEventListener('popstate',syncBasketObservation);
resetBasketSession();
}
api.register({id:ID,title:'Events',shortTitle:'Events',scope:SCOPE,render,refresh,start,stop,test:Object.freeze({eventRows,mergeCalendars,selectedEvent,timestampMs,basketRank,recommendations,isHalloween,UPGRADE_ORDER})});
})(globalThis);


