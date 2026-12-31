// ==UserScript==
// @name         SLINK PDA Dashboard
// @namespace    Considious [3853023]
// @version      0.4.318
// @description  Mobile-first SLINK dashboard for Torn PDA with Combat, Efficiency, Quality of Life, and shared permissions.
// @author       Considious [3853023]
// @updateURL    https://assets.sharedliveintelligencenetwork.app/pda/dashboard.user.js
// @downloadURL  https://assets.sharedliveintelligencenetwork.app/pda/dashboard.user.js
// @match        https://www.torn.com/*
// @grant        GM_addElement
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @connect      api.kalends.dev
// @connect      api.torn.com
// @connect      assets.sharedliveintelligencenetwork.app
// @connect      api.giphy.com
// @connect      chatsticker.com
// @connect      ffscouter.com
// @connect      weav3r.dev
// @connect      slink-ranked-gear-preview.richard-johnson554.workers.dev
// @connect      yata.yt
// @connect      prombot.co.uk
// @connect      torn-intel.com
// @connect      droqsdb.com
// @connect      slinkyleveling.richard-johnson554.workers.dev
// @connect      slinkcontributionworker.richard-johnson554.workers.dev
// @connect      slinkwarworker.richard-johnson554.workers.dev
// @connect      slinkmuggingworker.richard-johnson554.workers.dev
// @run-at       document-end
// ==/UserScript==
// Restore colors only. The runtime below still waits for DOMContentLoaded.
(function restoreTornPalette() {
  if (globalThis.location?.hostname !== 'www.torn.com' || globalThis.location.protocol !== 'https:') return;
  try {
    const stored = globalThis.localStorage?.getItem('slink-pda-dashboard:torn-palette:v1');
    if (!stored || stored.length > 256) return;
    const palette = JSON.parse(stored);
    const color = /^(?:#[a-f0-9]{3,8}|rgba?\([\d.,%\s]+\)|hsla?\([\d.,%\s]+\))$/i;
    if (![palette?.background, palette?.surface, palette?.text].every(value =>
      typeof value === 'string' && value.length <= 64 && color.test(value)
    ) || !Number.isInteger(palette.opacity) || palette.opacity < 0 || palette.opacity > 100) return;
    function paint() {
      const root = document.documentElement;
      if (!root || document.body?.classList?.contains('mediawiki') || document.getElementById('slink-torn-page-theme')) return;
      const style = document.createElement('style');
      style.id = 'slink-torn-page-theme';
      const scope = 'html[data-slink-torn-palette-preview]:not(:has(body.mediawiki))';
      style.textContent = scope + '{background-color:' + palette.background + '!important;}' +
        scope + ' body{background-color:' + palette.background + '!important;color:' + palette.text +
        '!important;--default-bg-panel-color:color-mix(in srgb,' + palette.surface + ' ' + palette.opacity +
        '%,transparent)!important;--default-content-panel-color:' + palette.text +
        '!important;--default-color:' + palette.text + '!important;}';
      (document.head || root).appendChild(style);
      root.setAttribute('data-slink-torn-palette-preview', '');
    }
    if (document.documentElement) paint();
    else if (globalThis.MutationObserver) {
      const observer = new MutationObserver(() => {
        if (!document.documentElement) return;
        observer.disconnect();
        paint();
      });
      observer.observe(document, {childList:true});
    }
  } catch {}
})();
(async()=>{'use strict';
observeStartupCapability('launcher-entry');
watchStartupReadiness();
globalThis.addEventListener?.('flutterInAppWebViewPlatformReady',()=>{
 observeStartupCapability('platform-ready-event');
 watchStartupReadiness();
},{once:true});
if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
observeStartupCapability('dom-ready');
watchStartupReadiness();
const r=String('###PDA-APIKEY###').trim(),o='slink-pda-runtime-load-error',a='slink-pda-dashboard-host',n='slink-pda-dashboard:data:v1',s='slink-pda-dashboard:data:mirror:v1',i='slink-pda-dashboard:own-battle-stats:v1',l='slink-pda-dashboard:ui:v1',c='slink-pda-dashboard:alert-snoozes:v1',u='slink-pda-dashboard:targets:v1',d=new Set([n,i,l,c,u]),f='slink-pda-dashboard:runtime-cache:v1:main',g='slink-pda-dashboard:runtime-cache-retry:v1';let w=null;const residentBridge=globalThis.__SLINK_PDA_STORAGE_BRIDGE__;const m=residentBridge?.protocol===1&&residentBridge.document===document&&typeof residentBridge.channel==='string'?residentBridge.channel:'slink-pda-storage-write:'+(globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random());
function distSanitize(error){
 // Keep transport wording, never bodies, headers, URLs or opaque tokens.
 const value=typeof error==='string'?error:error?.message;
 return String(value||'').slice(0,1000)
  .replace(/\b(?:authorization|cookie|set-cookie|api[-_ ]?key|token|password|credential|secret)\b[\s"']*[:=]\s*[^\r\n]*/gi,'[redacted credential]')
  .replace(/(?:https?|wss?):\/\/[^\s<>"']+/gi,'[url]')
  .replace(/\bBearer\s+\S+/gi,'[redacted credential]')
  .replace(/\b[A-Za-z0-9+/=_-]{16,}\b/g,word=>/^(?:ERR_[A-Z_]+|SocketException|HandshakeException|ClientException|PlatformException)$/.test(word)?word:'[redacted]')
  .replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240);
}
function describeStorageCapability(){
 const describe=read=>{
  try{
   const value=read();
   return {present:value!=null,get:typeof value?.get==='function',set:typeof value?.set==='function'};
  }catch{return {present:null,get:null,set:null};}
 };
 return {
  injected:describe(()=>typeof PDA_storage==='undefined'?undefined:PDA_storage),
  global:describe(()=>globalThis.PDA_storage),
  factoryAvailable:typeof globalThis.__pdaStorageFactory==='function'
 };
}
function observeStartupCapability(phase){
 const now=Date.now();
 const started=observeStartupCapability.started??=now;
 const samples=observeStartupCapability.samples??=[];
 if(now-started>30000||samples.some(sample=>sample.phase===phase))return;
 samples.push({phase,elapsedMs:now-started,readyState:document.readyState??null,
  visibility:document.visibilityState??null,mainFrame:globalThis.top?globalThis.top===globalThis:null,
  storage:describeStorageCapability()});
}
function watchStartupReadiness(){
 const ready=globalThis.__PDA_platformReadyPromise;
 if(typeof ready?.then!=='function'||watchStartupReadiness.promise===ready)return;
 watchStartupReadiness.promise=ready;
 Promise.resolve(ready).then(
  ()=>observeStartupCapability('platform-ready'),
  ()=>observeStartupCapability('platform-rejected')
 );
}
function showFailure(error){
 if(clearStartupFailureIfReady())return;
 const raw=error?.diagnostic;
 const fields=['code','classification','summary','launcherVersion','releaseId','revision','bundle','expectedBytes',
  'transport','attempt','elapsedMs','httpStatus','verifiedBundles','totalBundles','cachedRuntimeAvailable',
  'fallbackOrRetryAttempted','startupPhase','bootstrapRecord','nativeBridgeAvailable','storageLockWaitMs',
  'startupAttemptId','lockAcquisitionStatus','lockOwnerInstance','lockOwnerCategory','lockOperationId',
  'lockClientId','pendingStorageOperationCount','nativeBridgeMethod','nativeBridgeOperationElapsedMs',
  'storageBackend','pageVisibility','lastNativeOperationCategory','startupStepElapsedMs','capabilityDiscoveryElapsedMs',
  'outstandingOperationUnresolved','distributionChannel','runtimeRevision','transportAttempts',
  'revisionRejectionReason','hostname','pathname','connectCspViolation','transportAvailability',
  'nativeBridgeReadiness','lifecycle','pdaVersion','platform','cacheCheck','cachedRuntimeRecoveryAttempted',
  'cachedRuntimeRecoveryResult','cachedRuntimeRecoveryFailure','distributionRecovery','settingsFailure'];
 const diagnostic={
  code:'SLINK_RUNTIME_LOAD', failedAt:new Date().toISOString(),
  launcherVersion:'0.4.318',distributionChannel:compiledManifestUrl.includes('/preview/')?'preview':'main',
  distributionManifest:{hostname:new URL(compiledManifestUrl).hostname,pathname:new URL(compiledManifestUrl).pathname},
  ...(typeof distSnapshot==='function'?distSnapshot():{})
 };
 for(const field of fields)if(raw?.[field]!==undefined)diagnostic[field]=raw[field];
 diagnostic.message=distSanitize(error)||'Unknown startup error';
 const capability=describeStorageCapability();
 diagnostic.storageCapability=capability;
 diagnostic.capabilityTimeline=[...(observeStartupCapability.samples||[])];
 diagnostic.manualRetryCount=showFailure.manualRetryCount||0;
 const distribution=diagnostic.distributionRecovery||diagnostic;
 const manifest=distribution.code==='SLINK_DIST_MANIFEST_FAILED';
 const capabilities=[capability.injected,capability.global];
 const storageSupported=capabilities.some(candidate=>candidate.get&&candidate.set);
 const missingInterface=diagnostic.settingsFailure==='interface-unavailable'&&!storageSupported;
 const reason=missingInterface?(capabilities.some(candidate=>candidate.present)
   ?'SLINK_STORAGE_INTERFACE_INCOMPLETE':'SLINK_STORAGE_INTERFACE_MISSING')
  :diagnostic.settingsFailure==='read-failed'?'SLINK_SETTINGS_READ_FAILED'
  :diagnostic.settingsFailure==='record-unreadable'?'SLINK_SETTINGS_RECORD_UNREADABLE'
  :diagnostic.classification||diagnostic.code;
 if(diagnostic.settingsFailure)diagnostic.classification=reason;
 const lines=[];
 const endpoint=distribution.hostname&&distribution.pathname?distribution:diagnostic.distributionManifest;
 lines.push('Cloudflare endpoint '+endpoint.hostname+endpoint.pathname);
 for(const item of distribution.transportAttempts||[]){
  const outcome=item.httpStatus!=null?'HTTP '+item.httpStatus:
   item.classification==='response-received'?'HTTP status unavailable':'No HTTP response';
  const detail=distSanitize(item.underlyingError)||item.classification;
  lines.push(item.transport+' · '+item.elapsedMs+' ms · '+outcome+(detail?' · '+detail:'')+
   (item.networkHint?' ['+item.networkHint.toUpperCase()+']':''));
 }
 if(distribution.connectCspViolation)lines.push('Torn page policy blocked browser fetch.');
 const readiness=distribution.nativeBridgeReadiness,available=distribution.transportAvailability,view=distribution.lifecycle;
 if(readiness)lines.push('Native bridge '+readiness.promise+' · handler '+(readiness.callHandler?'available':'unavailable')+
  (readiness.nativeHttpStalled?' · earlier native HTTP call still pending':''));
 if(available)lines.push('Available: '+(Object.entries(available).filter(([,value])=>value).map(([key])=>
  ({fetch:'fetch',nativeHttp:'native HTTP',gmHttp:'userscript HTTP',nativeStorage:'native storage'})[key]).join(', ')||'none'));
 if(view?.visibility||view?.activePdaTab!=null||diagnostic.platform||diagnostic.pdaVersion){
  lines.push([view?.visibility,view?.activePdaTab==null?null:view.activePdaTab?'active tab':'inactive tab',
   diagnostic.platform,diagnostic.pdaVersion?'PDA '+diagnostic.pdaVersion:null].filter(Boolean).join(' · '));
 }
 if(distribution.cacheCheck){
  const cacheLabels={'verified':'verified','unavailable':'no verified copy','verification-failed':'verification failed',
   'browser-cache-unavailable':'browser cache unavailable'};
  const recoveryLabels={'succeeded':'fallback started','failed':'fallback failed','already-running':'runtime already running',
   'unavailable':'fallback could not start'};
  lines.push('Cached runtime: '+(cacheLabels[distribution.cacheCheck]||'unknown')+
   (recoveryLabels[distribution.cachedRuntimeRecoveryResult]?' · '+recoveryLabels[distribution.cachedRuntimeRecoveryResult]:''));
 }
 if(diagnostic.bootstrapRecord)lines.push('Startup record '+diagnostic.bootstrapRecord+
  (diagnostic.outstandingOperationUnresolved?' · native operation still pending':''));
 lines.push('Launcher '+diagnostic.launcherVersion+' · '+reason);
 const title=missingInterface?'Torn PDA did not provide a usable storage interface.':
  manifest&&diagnostic===distribution?'SLINK could not reach the distribution manifest.':
  diagnostic.bundle?'Could not load '+diagnostic.bundle+'. '+diagnostic.message:diagnostic.message;
 const storageRecovery=diagnostic.startupPhase==='bootstrap';
 const advice=reason==='SLINK_STORAGE_LOCK_WAIT'?'Another operation may hold the settings lock. Let any pending save finish, then tap Retry. If the wait persists, fully close and reopen PDA.':
  missingInterface?'Reload this Torn page to try a fresh SLINK startup. If the interface is still unavailable, open Torn in a new full PDA tab.':
  storageRecovery?'Saved settings must be read before the dashboard can open. Tap Retry after storage responds. If this continues, copy the report and reopen PDA after any pending save finishes.':
  diagnostic.bootstrapRecord&&diagnostic.outstandingOperationUnresolved?'Return to this Torn tab and let the pending storage call finish before retrying.':
  manifest?'Check the connection and return to the active Torn tab before retrying.':'Tap Retry to try loading SLINK again.';
 console.error('SLINK PDA runtime failed to load:',diagnostic);
 const previousPanel=document.getElementById(o);
 const restoreFocus=previousPanel?.contains?.(document.activeElement);
 const panel=document.createElement('details');
 panel.id=o;
 panel.open=Boolean(previousPanel?.open);
 panel.style.cssText='position:fixed;right:10px;bottom:36px;z-index:2147483647;box-sizing:border-box;max-width:min(420px,calc(100vw - 20px));max-height:45vh;overflow:auto;border:1px solid #8a686e;border-radius:8px;background:#21191b;color:#fff;font:13px/1.4 system-ui;overflow-wrap:anywhere';
 const summary=document.createElement('summary');
 summary.textContent='SLINK unavailable';
 summary.style.cssText='cursor:pointer;padding:9px 12px;font-weight:600';
 const detail=document.createElement('div');
 detail.style.cssText='padding:0 12px 12px';
 const heading=document.createElement('strong');heading.textContent=title;
 const report=document.createElement('div');report.style.cssText='white-space:pre-wrap;margin:8px 0';report.textContent=lines.join('\n');
 const help=document.createElement('p');help.textContent=advice+' Keep your saved data and API keys private. Do not clear storage or reinstall to troubleshoot. In read-only recovery, reconnect and reload before editing. If the problem continues, review the report for sensitive details before sharing it with Considious [3853023].';help.style.margin='8px 0';
 const action=document.createElement('button');
 action.type='button';
 action.id=missingInterface?'slink-pda-runtime-reload':'slink-pda-runtime-retry';
 action.textContent=missingInterface?'Reload Torn page':'Retry';
 action.addEventListener('click',async()=>{
  if(action.disabled||copy.disabled)return;
  action.disabled=true;
  if(missingInterface){globalThis.location.reload();return;}
  showFailure.manualRetryCount=(showFailure.manualRetryCount||0)+1;
  action.textContent='Retrying…';
  try{await loadRuntime(true);}finally{
   action.disabled=false;
   action.textContent='Retry';
  }
 });
 const copy=document.createElement('button');copy.type='button';copy.id='slink-pda-runtime-diagnostic-copy';copy.textContent='Copy report';
 copy.style.marginInlineStart='8px';
 const selectable=document.createElement('textarea');selectable.hidden=true;selectable.readOnly=true;
 selectable.setAttribute('aria-label','Startup diagnostics');selectable.rows=6;
 selectable.style.cssText='box-sizing:border-box;width:100%;margin-top:6px';
 let cloudflareCheck;
 copy.addEventListener('click',async()=>{
  if(copy.disabled||action.disabled)return;
  copy.disabled=true;
  copy.textContent='Preparing report…';
  const text=async()=>{
   if(typeof distCheckCloudflare==='function'){
    cloudflareCheck??=distCheckCloudflare();
    try{diagnostic.cloudflareManifestCheck=await cloudflareCheck;}
    catch{diagnostic.cloudflareManifestCheck={classification:'Cloudflare manifest check unavailable',httpStatus:null};}
    const result=diagnostic.cloudflareManifestCheck;
    const status=result.httpStatus!=null?'HTTP '+result.httpStatus:result.classification==='native HTTP unavailable'?
     'Native HTTP unavailable':'No HTTP response';
    report.textContent=lines.concat('Cloudflare manifest · native HTTP · '+(result.elapsedMs==null?'':result.elapsedMs+' ms · ')+status+
     (result.manifestValid===true?' · valid manifest':'')+
     (result.underlyingError?' · '+result.underlyingError:'')).join('\n');
   }
   diagnostic.capabilityTimeline=[...(observeStartupCapability.samples||[])];
   diagnostic.manualRetryCount=showFailure.manualRetryCount||0;
   return JSON.stringify(diagnostic,null,2);
  };
  // Reserve the clipboard write during the click. Some WebViews require
  // user activation before an asynchronous native HTTP check can finish.
  const result=text(),clipboard=globalThis.navigator?.clipboard;
  try{
   if(clipboard?.write&&typeof globalThis.ClipboardItem==='function'){
    const blob=result.then(report=>new Blob([report],{type:'text/plain'}));
    try{await clipboard.write([new ClipboardItem({'text/plain':blob})]);}
    catch{await clipboard.writeText(await result);}
   }else await clipboard.writeText(await result);
   copy.textContent='Report copied';
  }catch{
   selectable.value=await result;selectable.hidden=false;selectable.focus();selectable.select();
   copy.textContent='Select and copy report';
  }finally{copy.disabled=false;}
 });
 for(const element of [heading,report,help,action,copy,selectable])detail.appendChild(element);
 // Only fixed flags and bounded numbers cross the page event boundary.
 if(typeof globalThis.CustomEvent==='function'&&globalThis.crypto?.randomUUID){
  const number=value=>Number.isSafeInteger(value)&&value>=0&&value<=86400000?value:0;
  const snapshot=()=>({
   version:'0.4.318',flags:Number(missingInterface)+2*Number(!!diagnostic.settingsFailure)+
    4*Number(!!diagnostic.outstandingOperationUnresolved)+8*Number(!!diagnostic.nativeBridgeAvailable)+
    16*Number(manifest)+32*Number(!!diagnostic.cachedRuntimeRecoveryAttempted)+
    64*Number(!!diagnostic.fallbackOrRetryAttempted)+128*Number(!!diagnostic.storageLockWaitMs),
   wait:number(diagnostic.storageLockWaitMs),pending:number(diagnostic.pendingStorageOperationCount),
   elapsed:number(diagnostic.elapsedMs),status:number(diagnostic.httpStatus),retry:number(diagnostic.manualRetryCount)
  });
  const announce=new CustomEvent('slink:lab:startup:1',{detail:snapshot(),cancelable:true});
  if(!globalThis.dispatchEvent(announce)){
   const send=document.createElement('button');
   send.type='button';send.textContent='Send diagnostics';send.style.marginInlineStart='8px';
   send.addEventListener('click',()=>{
    if(send.disabled)return;
    const id=crypto.randomUUID();
    send.disabled=true;send.textContent='Sending…';
    const finish=ok=>{
     clearTimeout(timer);globalThis.removeEventListener('slink:lab:ack:1',ack);
     send.textContent=ok?'Diagnostics sent':'Submission unconfirmed';
     send.disabled=ok;
    };
    const ack=e=>{if(e.detail?.id===id)finish(e.detail.ok===true);};
    const timer=setTimeout(()=>finish(false),45000);
    globalThis.addEventListener('slink:lab:ack:1',ack);
    globalThis.dispatchEvent(new CustomEvent('slink:lab:report:1',{detail:{id,...snapshot()}}));
   });
   detail.appendChild(send);
  }
 }
 panel.appendChild(summary);
 panel.appendChild(detail);
 previousPanel?.remove();
 (document.body||document.documentElement).appendChild(panel);
 if(restoreFocus)summary.focus();
}
function isRecord(value){return Boolean(value&&'object'==typeof value&&!Array.isArray(value))}function hasData(value){return Boolean(isRecord(value)&&Object.keys(value).length)}function savedAt(value){return Math.max(0,Number(isRecord(value)?value._savedAt||value.savedAt:0)||0)}function writeMirror(value){
 if(!hasData(value))return null;
 try{
  const local=globalThis.localStorage;
  if(!local)return 'Browser recovery storage is unavailable.';
  const source=JSON.stringify({schema:1,savedAt:savedAt(value),data:value});
  if(local.getItem(s)!==source)local.setItem(s,source);
  return null;
 }catch(error){
  return error?.name==='QuotaExceededError'?'Browser storage is full. The saved settings could not be copied to the browser recovery mirror.':'The browser recovery mirror could not be updated.';
 }
}
function browserRecord(key){
 try{
  const text=globalThis.localStorage?.getItem(key);
  return text?JSON.parse(text.startsWith('GMV2_')?text.slice(5):text):null;
 }catch{return null;}
}
async function readPersistedData(native=nativeStorage(),nativeExpected=false){
 readPersistedData.failed=false;readPersistedData.warning=null;readPersistedData.failure=null;
 const saved=browserRecord(s),mirror=isRecord(saved?.data)?saved.data:saved;
 function unavailable(reason){
  readPersistedData.failure=reason;
  readPersistedData.backend='read-only';
  // Only an existing settings snapshot can open the dashboard in recovery.
  // Never migrate a browser value or turn an unreadable record into defaults.
  const supported=!Object.hasOwn(saved||{},'data')||saved.schema===1;
  if((nativeExpected||native)&&supported&&isRecord(mirror)&&isRecord(mirror.settings)&&hasData(mirror)){
   readPersistedData.warning='Read-only recovery. Showing a saved copy that may be out of date. Changes will not be saved. Reload Torn to reconnect.';
   return mirror;
  }
  return null;
 }
 if(nativeExpected&&!native)return unavailable('interface-unavailable');
 async function read(store){
  try{
   const primary=await gmRead(n,null,store);
   if(primary!=null&&!isRecord(primary))return unavailable('record-unreadable');
   if(isRecord(primary)&&(store||hasData(primary))){
    readPersistedData.backend=store?'pda':'browser';
    readPersistedData.warning=writeMirror(primary);
    return primary;
   }
  }catch(error){
   readPersistedData.failed=true;
   readPersistedData.warning=store?'PDA settings could not be read. Retry after restarting PDA.':
    'Browser settings could not be read. Review browser storage before retrying.';
  }
  if(readPersistedData.failed)return unavailable('read-failed');
  if(store&&hasData(mirror))return unavailable('record-unreadable');
  readPersistedData.backend=store?'pda':'browser';
  if(!store&&!readPersistedData.failed&&hasData(mirror)){
   try{await gmWrite(n,mirror,null);}
   catch(error){readPersistedData.warning=error.message;}
  }
  return isRecord(mirror)?mirror:{};
 }
 return native?native.transaction(read,'bootstrap-settings'):read(null);
}
function expectsNativeStorage(){
 return typeof globalThis.PDA_evaluateJavascript==='function'||
  String(globalThis.GM_info?.scriptHandler||'').startsWith('GMforPDA');
}
async function collectBootstrap(){
 // A deadline does not cancel PDA work. Reuse the same bootstrap on Retry,
 // including its lock, until it settles; never interpret a timeout as empty data.
 if(collectBootstrap.pending)return collectBootstrap.pending;
 collectBootstrap.backend='read-only';
 const step=async(label,run)=>{
  collectBootstrap.status={record:label,started:Date.now(),pending:true};
  try{return await run();}finally{collectBootstrap.status.pending=false;}
 };
 const task=(async()=>{
  // PDA uses a shared native bridge. Avoid overlapping these startup requests.
  const discoveryStarted=Date.now();
  let native=nativeStorage();
  const expected=expectsNativeStorage();
  if(expected&&!native){
   await step('native bridge',async()=>{
    for(let attempt=0;attempt<5&&!native;attempt++){
     await new Promise(resolve=>globalThis.setTimeout(resolve,100));
     native=nativeStorage();
    }
   });
  }
  const capabilityDiscoveryElapsedMs=Date.now()-discoveryStarted;
  // Public stock definitions are disposable. Use the IndexedDB result when
  // it arrives during startup and let Alerts refresh missing data later.
  let catalog;
  if(native){
   collectBootstrap.stockCatalogRead??=stockCatalogTransaction().catch(()=>null).finally(()=>{collectBootstrap.stockCatalogRead=null;});
   void collectBootstrap.stockCatalogRead.then(cached=>{catalog=cached;});
  }
  const nativeData=await step('settings',()=>{
   collectBootstrap.status.capabilityDiscoveryElapsedMs=capabilityDiscoveryElapsedMs;
   return readPersistedData(native,expected);
  });
  if(readPersistedData.backend==='read-only'){
   if(nativeData){
    // Skip the remaining native reads and target migration for this document.
    return {[n]:nativeData,[i]:nativeData.caches?.ownBattleStats||null,[l]:{},[c]:{},
     [u]:{ops:[],error:'Targets are unavailable during read-only recovery.'},
     storageBackend:'read-only',storageWarning:readPersistedData.warning,
     settingsFailure:readPersistedData.failure,storageWriteEvent:m};
   }
   throw Object.assign(Error('Saved settings could not be verified.'),{code:'SLINK_SETTINGS_UNAVAILABLE',settingsFailure:readPersistedData.failure});
  }
  const readableStore=native;
  const stats=await step('battle stats',()=>gmRead(i,null,readableStore));
  let targets;
  try{targets=await step('targets',()=>targetJournal({},native));}
  catch{targets={ops:[],error:'Target storage is unavailable. Reload to retry; saved targets have not been changed.'};}
  const localStats=browserRecord(i);
  const ownStats=[stats,localStats,nativeData?.caches?.ownBattleStats].filter(value=>isRecord(value)&&Number(value.total)>0).sort((a,b)=>Number(b.checkedAt||0)-Number(a.checkedAt||0))[0]||null;
  const ui=await step('window preferences',()=>gmRead(l,{},readableStore));
  const snoozes=await step('alert snoozes',()=>gmRead(c,{},readableStore));
  const data=catalog?hydrateStockCatalog(nativeData,catalog):nativeData;
  collectBootstrap.backend=readPersistedData.backend;
  return {[n]:data,[i]:ownStats,[u]:targets,storageBackend:readPersistedData.backend,storageWarning:readPersistedData.warning,storageAutoRecovery:nativeStorage.automaticRecovery||null,storageWriteEvent:m,[l]:ui,[c]:snoozes};
 })();
 collectBootstrap.pending=task;
 // New collections may refresh data only after all earlier work has settled.
 const clear=()=>{if(collectBootstrap.pending===task)collectBootstrap.pending=null;};
 task.then(clear,clear);
 return task;
}function nativeStorage(){
 const supported=value=>!!value&&typeof value.get==='function'&&typeof value.set==='function';
 const injected=typeof PDA_storage==='undefined'?null:PDA_storage;
 const bridge=[injected,globalThis.PDA_storage].find(supported);
 if(!bridge)return null;
 const bridgeState=nativeStorage.bridgeState||={durable:[],active:null};
 const bridgeLocks=globalThis.navigator?.locks;
 function pumpBridge(){
  if(bridgeState.active)return;
  const job=bridgeState.durable.shift();
  if(!job)return;
  bridgeState.active=job;
  const run=()=>{
   const ready=globalThis.__PDA_platformReadyPromise;
   if(!ready){
    job.started=Date.now();
    return job.bridge[job.method](...job.args);
   }
   return Promise.resolve(ready).then(()=>{
    if(typeof globalThis.flutter_inappwebview?.callHandler!=='function'){
     throw Object.assign(Error('PDA storage bridge is unavailable in this view.'),{code:'SLINK_NATIVE_BRIDGE_UNAVAILABLE'});
    }
    job.started=Date.now();
    return job.bridge[job.method](...job.args);
   });
  };
  Promise.resolve().then(()=>bridgeLocks?.request?bridgeLocks.request('slink-pda-native-bridge-v1',run):run()).then(job.resolve,job.reject).finally(()=>{
   bridgeState.active=null;
   pumpBridge();
  });
 }
 function bridgeCall(method,args){
  return new Promise((resolve,reject)=>{
   bridgeState.durable.push({method,args,bridge,resolve,reject});
   pumpBridge();
  });
 }
 const methods=['get','getMany','loadAll','list','usage','set','setMany','delete'].filter(method=>typeof bridge[method]==='function');
 const store=Object.fromEntries(methods.map(method=>[method,(...args)=>bridgeCall(method,args)]));
 const key=value=>{if(typeof value!=='string'||!value)throw Error('SLINK storage requires a non-empty key.');return value};
 const castError=error=>/type ['"]Null['"] is not a subtype of type ['"]String['"]/i.test(String(error?.code||error?.message||error));
 const rowTooBig=error=>/Row too big to fit into CursorWindow|SQLiteBlobTooBigException/i.test([error?.code,error?.message,String(error)].join(' '));
 const recoverableRead=error=>rowTooBig(error)||(castError(error)&&error.code===error.message);
 const canSegment=()=>!!globalThis.navigator?.locks?.request&&!!globalThis.crypto?.subtle?.digest&&typeof store.getMany==='function'&&typeof store.setMany==='function'&&typeof store.list==='function';
 // Automatic repair requires a committed native checkpoint with verified parts.
 // Legacy records without one still require the explicit Access rebuild.
 const selector=n+':manual-recovery:v2',legacySelector=n+':manual-recovery:v1',prefix=n+':manual-recovery:v2:record:',legacyPrefix=n+':manual-recovery:v1:record:';
 async function selectedRecord(){
  if(!nativeStorage.selection)nativeStorage.selection=(async()=>{
   if(typeof store.list!=='function')return n;
   const names=await store.list();if(!Array.isArray(names))throw Error('PDA native record listing could not be read.');
   const selected=names.includes(selector)?selector:names.includes(legacySelector)?legacySelector:null;if(!selected)return n;
   const value=await store.get(selected,null);
   if(!isRecord(value)||value.schema!==1||typeof value.record!=='string'||!value.record.startsWith(prefix)&&!value.record.startsWith(legacyPrefix)||!/^[a-zA-Z0-9:_-]+$/.test(value.record.slice(value.record.startsWith(prefix)?prefix.length:legacyPrefix.length)))throw Error('The native recovery selection is unreadable. Saved records have not been changed.');
   return value.record;
  })().catch(error=>{nativeStorage.selection=null;throw error;});
  return nativeStorage.selection;
 }
 const segmented=value=>isRecord(value)&&value.$slinkNativeParts===1;
 const webLocks=globalThis.navigator?.locks;
 const coordinationUnavailable=()=>Error('This WebView cannot coordinate segmented native saving safely. Original records were not replaced. [SLINK_STORAGE_COORDINATION_UNAVAILABLE]');
 const lock=(run,category='settings-maintenance')=>{
  if(!webLocks?.request)throw coordinationUnavailable();
  const name='slink-pda-recovered-settings-v2';
  const status=category==='bootstrap-settings'?collectBootstrap.status:null;
  const started=Date.now();
  const ownerInstance=nativeStorage.instance||=(globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random());
  const owner={id:ownerInstance+':'+(nativeStorage.lockSequence=(nativeStorage.lockSequence||0)+1),instance:ownerInstance,category,started};
  const controller=status&&typeof globalThis.AbortController==='function'?new globalThis.AbortController():null;
  if(status){
   Object.assign(status,{category:'waiting-for-settings-lock',lockWaitMs:0,lockStarted:started,lockState:'queued',cancelQueued:()=>controller?.abort()});
   Promise.resolve().then(()=>webLocks.query?.()).then(snapshot=>{
    const held=snapshot?.held?.find(lock=>lock.name===name);
    if(status.lockState==='queued'&&held?.clientId)status.lockClientId=held.clientId;
    if(status.lockState==='queued'&&nativeStorage.lockOwner)status.lockOwner=nativeStorage.lockOwner;
   }).catch(()=>{});
  }
  const acquired=async()=>{
   if(controller?.signal.aborted)throw Object.assign(Error('The queued settings lock request was cancelled. Tap Retry to try again.'),{code:'SLINK_STORAGE_LOCK_CANCELLED'});
   owner.acquired=Date.now();nativeStorage.lockOwner=owner;
   if(status){Object.assign(status,{lockWaitMs:Date.now()-started,category:'read',lockState:'acquired',lockOwner:owner});delete status.lockStarted;}
   try{return await run();}finally{
    nativeStorage.lastLock={...owner,released:Date.now()};
    if(nativeStorage.lockOwner===owner)nativeStorage.lockOwner=null;
    if(status)status.lockState='released';
   }
  };
  return controller?webLocks.request(name,{signal:controller.signal},acquired):webLocks.request(name,acquired);
 };
 function coordinate(run,category){
  if(webLocks?.request)return lock(run,category);
  const next=(nativeStorage.pending||Promise.resolve()).then(run);
  nativeStorage.pending=next.catch(()=>{});
  return next;
 }
 const digest=async text=>[...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
 const invalidParts=message=>Object.assign(Error(message),{code:'SLINK_NATIVE_SEGMENTS_INVALID'});
 function validateParts(header){if(!segmented(header)||!['a','b'].includes(header.bank)||!Number.isSafeInteger(header.count)||header.count<1||header.count>65536||!Number.isSafeInteger(header.length)||header.length<1||!/^[a-f0-9]{64}$/.test(header.sha256||''))throw invalidParts('Recovered settings have an invalid native segment header. Saved records were not cleared.');}
 async function readParts(record,header){
  validateParts(header);const cached=nativeStorage.partsCache?.get(record);if(cached?.header===JSON.stringify(header))return JSON.parse(cached.source);let source='';
  for(let offset=0;offset<header.count;offset+=4){
   const keys=Array.from({length:Math.min(4,header.count-offset)},(_,index)=>record+':part:'+header.bank+':'+(offset+index));
   const values=await store.getMany(keys);
   for(const name of keys){if(typeof values?.[name]!=='string')throw invalidParts('A recovered settings segment is missing. Keep this page open; no settings were cleared.');source+=values[name];}
  }
  if(source.length!==header.length||await digest(source)!==header.sha256)throw invalidParts('Recovered settings segments did not pass verification. Keep this page open; no settings were cleared.');
  (nativeStorage.partsCache ||= new Map()).set(record,{header:JSON.stringify(header),source});return JSON.parse(source);
 }
 function quotaFailure(operation,error){
  const pattern=/\b(?:GlobalQuotaExceeded|QuotaExceeded)\b/i;
  const code=String(error?.code??'').match(pattern)?.[0]||String(error?.message??error).match(pattern)?.[0];
  if(!code)return null;
  const shared=code.toLowerCase()==='globalquotaexceeded';
  const validBytes=value=>Number.isSafeInteger(value)&&value>=0;
  const usage={...validBytes(error?.used)&&{used:error.used},...validBytes(error?.quota)&&{quota:error.quota}};
  nativeStorage.lastQuotaFailure={scope:shared?'global':'script',code,operation,...usage,at:Date.now()};
  const mib=bytes=>(bytes/1048576).toFixed(2);
  const limits=[
   usage.used===undefined?'':mib(usage.used)+' MiB attempted',
   usage.quota===undefined?'':mib(usage.quota)+' MiB limit'
  ].filter(Boolean);
  const detail=limits.length?' ('+limits.join(', ')+')':'';
  const message=shared
   ?"Torn PDA's shared userscript storage quota exceeded"+detail+". Review storage used by installed scripts in PDA Dev Tools → Storage, then retry. [SLINK_STORAGE_GLOBAL_FULL]"
   :"SLINK's Torn PDA storage quota exceeded"+detail+". Increase SLINK's limit in PDA Dev Tools → Storage, then retry. [SLINK_STORAGE_FULL]";
  return Object.assign(new Error(message+' ('+code+')',{cause:error}),{code,...usage,nativeQuota:true});
 }
 async function withNativeQuota(operation,write){
  try{return await write();}catch(error){throw quotaFailure(operation,error)||error;}
 }
 async function writeParts(record,value){
  return withNativeQuota('segmented settings write',()=>writePartsInner(record,value));
 }
 async function writeSettingsBank(record,bank,source,generation){
  const count=Math.ceil(source.length/48000);
  for(let offset=0;offset<count;offset+=4){
   const parts=Object.fromEntries(Array.from({length:Math.min(4,count-offset)},(_,index)=>[record+':part:'+bank+':'+(offset+index),source.slice((offset+index)*48000,(offset+index+1)*48000)]));
   const before=await store.getMany(Object.keys(parts)),changed=Object.fromEntries(Object.entries(parts).filter(([key,value])=>before?.[key]!==value));
   if(Object.keys(changed).length){await store.setMany(changed);const saved=await store.getMany(Object.keys(changed));for(const [name,text]of Object.entries(changed))if(saved?.[name]!==text)throw Error('PDA did not retain a new settings segment. The previous saved bank remains selected.');}
  }
  return {$slinkNativeParts:1,bank,count,length:source.length,sha256:await digest(source),generation};
 }
 async function writePartsInner(record,value){
  const old=await store.get(record,null),bank=segmented(old)&&old.bank==='a'?'b':'a',source=JSON.stringify(value);
  if(segmented(old)){
   const prior=JSON.stringify(await readParts(record,old));
   // No-op saves must not rotate banks or destroy the last distinct checkpoint.
   if(prior===source){await saveCheckpoint(record,old);return;}
   await saveCheckpoint(record,old);
  }
  // Write the inactive bank and verify its header before changing the old bank.
  const header=await writeSettingsBank(record,bank,source,(Number.isSafeInteger(old?.generation)&&old.generation>=0?old.generation:0)+1);
  await store.set(record,header);
  const saved=await store.get(record,null);if(JSON.stringify(saved)!==JSON.stringify(header))throw Error('PDA did not confirm the segmented settings save. Keep this page open; original records were not cleared.');
  (nativeStorage.partsCache ||= new Map()).set(record,{header:JSON.stringify(saved),source});
  await saveCheckpoint(record,saved);
 }
 const checkpointKey=(record,bank)=>record+':checkpoint:'+bank;
 async function saveCheckpoint(record,header){
  validateParts(header);const name=checkpointKey(record,header.bank),signature=JSON.stringify(header);
  if(nativeStorage.checkpointCache?.get(name)===signature)return true;
  try{
   const previous=await store.get(name,null);
   if(previous?.schema!==1||previous.record!==record||JSON.stringify(previous.header)!==signature){
    const checkpoint={schema:1,record,header,committedAt:Date.now()};await store.set(name,checkpoint);
    if(JSON.stringify(await store.get(name,null))!==JSON.stringify(checkpoint))throw Error('Checkpoint was not acknowledged.');
   }
   (nativeStorage.checkpointCache ||= new Map()).set(name,signature);
   nativeStorage.checkpointStatus='verified';return true;
  }catch(error){quotaFailure('settings checkpoint',error);nativeStorage.checkpointStatus='unavailable';return false;}
 }
 async function automaticallyRecoverLocked(record){
  if(!canSegment()||typeof store.delete!=='function')return false;
   nativeStorage.selection=null;if(await selectedRecord()!==record)return true;
   const names=await store.list(),checkpoints=[];
   // Never read loadAll or adopt arbitrary mirrors/orphaned recovery roots.
   for(const bank of ['a','b']){
    const name=checkpointKey(record,bank);if(!names.includes(name))continue;
    try{const cp=await store.get(name,null);if(cp?.schema!==1||cp.record!==record||cp.header?.bank!==bank)continue;validateParts(cp.header);checkpoints.push(cp);}catch{}
   }
   if(!checkpoints.length)return false;
   let currentHeader=null;
   const knownFailure=error=>recoverableRead(error)||error?.code==='SLINK_NATIVE_SEGMENTS_INVALID';
   // Two independent requested-key reads must confirm the failure. A network,
   // quota, timeout or readable replacement can never authorize deletion.
   for(const batch of [true,false]){
    try{
     currentHeader=batch?(await store.getMany([record]))?.[record]:await store.get(record,null);
     if(currentHeader===null||currentHeader===undefined)continue;
     if(!segmented(currentHeader))return false;
     nativeStorage.partsCache?.delete(record);await readParts(record,currentHeader);return true;
    }catch(error){if(!knownFailure(error))return false;}
   }
   checkpoints.sort((a,b)=>(Number(b.header.generation)||0)-(Number(a.header.generation)||0)||(Number(b.committedAt)||0)-(Number(a.committedAt)||0));
   let verified=null,value=null;
   for(const cp of checkpoints){try{nativeStorage.partsCache?.delete(record);const candidate=await readParts(record,cp.header);if(!isRecord(candidate)||!isRecord(candidate.settings))continue;verified=cp;value=candidate;break;}catch{}}
   if(!verified)return false;
   // Keep checkpoint metadata and BOTH banks intact. Only the confirmed broken
   // header is deleted; the validated native snapshot is never removed.
   try{
    if(names.includes(record)){await store.delete(record);if((await store.list()).includes(record))throw Error('Header deletion was not acknowledged.');}
    await store.set(record,verified.header);
    const restored=await store.get(record,null);if(JSON.stringify(restored)!==JSON.stringify(verified.header))throw Error('Restored header was not acknowledged.');
    nativeStorage.partsCache?.delete(record);if(JSON.stringify(await readParts(record,restored))!==JSON.stringify(value))throw Error('Restored settings did not match the checkpoint.');
   }catch(error){
    nativeStorage.partsCache?.delete(record);
    const quota=quotaFailure('automatic settings recovery',error);
    throw new Error('SLINK could not finish automatic storage repair. The verified checkpoint is retained; keep this page open and retry saving or reload once. [SLINK_STORAGE_AUTORECOVERY_FAILED]'+(quota?' '+quota.message:''),{cause:quota||error});
   }
   const report={status:'recovered',restoredAt:Date.now(),generation:Number(verified.header.generation)||0,usedPrevious:!currentHeader||verified!==checkpoints[0]||Number(currentHeader?.generation)>Number(verified.header.generation)};
   nativeStorage.automaticRecovery=report;nativeStorage.segmentFailure=null;
   if(typeof m==='string')try{globalThis.document?.dispatchEvent(new CustomEvent(m+':repaired',{detail:JSON.stringify(report)}));}catch{}
   return true;
 }
 async function recoverSettings(value,confirmed){return lock(async()=>{
  return recoverSettingsLocked(value,confirmed);
 });}
 async function recoverSettingsLocked(value,confirmed){
  if(confirmed!==true||!isRecord(value)||!isRecord(value.settings))throw Error('Settings recovery must be confirmed manually from Access.');
  if(typeof store.list!=='function')throw Error('This PDA storage version does not support safe settings recovery.');
  nativeStorage.selection=null;
  const previous=await selectedRecord();
  const names=await store.list();if(!names.includes(previous))throw Error('The original settings record is not listed. Recovery was not started.');
  for(const read of [async()=>{const result=(await store.getMany([previous]))?.[previous];return segmented(result)?readParts(previous,result):result;},async()=>{const result=await store.get(previous,null);return segmented(result)?readParts(previous,result):result;}]){
   let failure;try{await read();}catch(error){failure=error;}
   if(!failure||!castError(failure)||failure.code!==failure.message)throw Error('Recovery is only available for the confirmed native Null/String settings-read failure. No selection was changed. For an oversized row use Delete unreadable records and rebuild.');
  }
  return installRecoveredSettings(value);
 }
 async function installRecoveredSettings(value,originalPreserved=true){
  const record=prefix+(globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random().toString(36).slice(2));
  const snapshot=JSON.parse(JSON.stringify(value));
  await writeParts(record,snapshot);
  const selection={schema:1,record};
  await withNativeQuota('settings recovery selection',()=>store.set(selector,selection));
  if(JSON.stringify(await store.get(selector,null))!==JSON.stringify(selection))throw Error('PDA did not confirm the recovery selection. Keep this page open and copy a storage report; do not clear saved data.');
  nativeStorage.selection=Promise.resolve(record);
  return {recovered:true,originalPreserved};
 }
 async function resetSettings(value,confirmed){
  if(confirmed!==true||!isRecord(value)||!isRecord(value.settings))throw Error('Deleting unreadable settings requires explicit confirmation from Access.');
  const snapshot=JSON.parse(JSON.stringify(value));
  if(typeof store.delete!=='function'||typeof store.list!=='function')throw Error('PDA native deletion is unavailable. No data was removed.');
  return lock(async()=>{
   nativeStorage.selection=null;const selected=await selectedRecord();nativeStorage.partsCache?.delete(selected);
   const read=async(record,batch)=>{const value=batch?(await store.getMany([record]))?.[record]:await store.get(record,null);return segmented(value)?readParts(record,value):value;};
   const unreadable=async record=>{for(const batch of [true,false]){try{await read(record,batch);return false;}catch(error){if(!recoverableRead(error))return false;}}return true;};
   if(!await unreadable(selected))throw Error('The selected settings record does not have a confirmed native Null/String or oversized-row read failure. Nothing was deleted.');
   const names=await store.list(),roots=names.filter(name=>name===n||[prefix,legacyPrefix].some(start=>name.startsWith(start)&&!/:[p]art:/.test(name.slice(start.length))&&/^[a-zA-Z0-9:_-]+$/.test(name.slice(start.length))));
   const broken=[];for(const record of roots){nativeStorage.partsCache?.delete(record);if(await unreadable(record))broken.push(record);}
   if(!broken.includes(selected))throw Error('The selected settings failure changed during the check. Nothing was deleted.');
   const removing=new Set(broken);
   for(const record of broken)for(const bank of ['a','b'])if(names.includes(checkpointKey(record,bank)))removing.add(checkpointKey(record,bank));
   for(const name of names)for(const record of broken)if(name.startsWith(record+':part:')&&/^[ab]:[0-9]+$/.test(name.slice((record+':part:').length)))removing.add(name);
   for(const name of [selector,legacySelector])if(names.includes(name)){const pointer=await store.get(name,null);if(broken.includes(pointer?.record))removing.add(name);}
   let deleted=0;
   try{for(const name of removing){await store.delete(name);deleted++;}const remaining=await store.list();if([...removing].some(name=>remaining.includes(name)))throw Error('PDA did not confirm every requested deletion.');}
   catch{throw Error('PDA could not confirm deletion of the unreadable settings records. Rebuilding was stopped before writing a replacement. Keep this page open and copy a storage report. [SLINK_STORAGE_RESET_DELETE_FAILED]');}
   nativeStorage.selection=null;nativeStorage.segmentFailure=null;for(const record of broken)nativeStorage.partsCache?.delete(record);
   try{return {...await installRecoveredSettings(snapshot,false),deleted};}
   catch(error){throw Error('Unreadable records were deleted, but the clean replacement was NOT confirmed. Your current settings remain on this page; do not close it. '+String(error?.message||error)+' [SLINK_STORAGE_RESET_REBUILD_FAILED]');}
  });
 }
 const failed=(operation,error)=>new Error('PDA native storage '+operation+' failed: '+String(error?.message||error?.code||error||'No acknowledgement'));
 async function readManyOnce(keys,allowFullStore){
  keys.forEach(key);
  try {
   const values=typeof store.getMany==='function'?await store.getMany(keys):Object.fromEntries(await Promise.all(keys.map(async k=>[k,await store.get(k,null)])));
   if(!isRecord(values)||keys.some(k=>!Object.hasOwn(values,k)))throw Error('PDA returned an incomplete storage result.');
   return values;
  }catch(error){
   if(rowTooBig(error)){
    const kind=keys.every(k=>k===n)?'settings':keys.every(k=>k.startsWith(prefix)||k.startsWith(legacyPrefix))?'recovered settings':'requested records';
    const failure=failed('read',Error("Android cannot read one oversized SLINK record. This is not the phone's free space. Keep this page open, review your settings, then use Access → Storage troubleshooting → Delete unreadable records and rebuild. This deletes confirmed unreadable settings and saves the settings on this page in smaller records. [SLINK_STORAGE_ROW_TOO_LARGE]"));
    failure.message+=' [SLINK_NATIVE_READ: record='+kind+'; batch=RowTooBig; single=not retried; all=not attempted]';throw failure;
   }
   // On this exact bridge cast, read a single requested record through
   // the documented single-key API. A full-store read must not be the only
   // recovery path: one unreadable unrelated record can make loadAll fail.
   if(castError(error)){
    let singleError;
    if(keys.length===1){
     try{return {[keys[0]]:await store.get(keys[0],null)};}
     catch(retry){singleError=retry;}
    }
    let allError;
    if(allowFullStore&&typeof store.loadAll==='function'&&!keys.some(k=>k.startsWith(prefix)||k.startsWith(legacyPrefix))&&(typeof f!=='string'||!keys.includes(f))){
     try{const all=await store.loadAll();if(!isRecord(all))throw Error('PDA returned an unreadable storage result.');return Object.fromEntries(keys.map(k=>[k,all[k]??null]));}
     catch(retry){allError=retry;}
    }
    const describe=value=>!value?'unavailable':castError(value)?'Null/String':'other failure';
    const kind=keys.every(k=>k===n)?'settings':keys.every(k=>k.startsWith(prefix)||k.startsWith(legacyPrefix))?'recovered settings':keys.every(k=>k===i)?'battle stats':keys.every(k=>k===l)?'window preferences':keys.every(k=>k===c)?'alert snoozes':'requested records';
    const failure=failed(allError?'loadAll read':'read',allError||singleError||error);
    failure.message+=' [SLINK_NATIVE_READ: record='+kind+'; batch='+describe(error)+'; single='+(keys.length===1?describe(singleError):'not attempted for bulk read')+'; all='+describe(allError)+']';
    throw failure;
   }
   throw failed('read',error);
  }
 }
 async function getManyLegacy(keys,allowFullStore=true){
  try{return await readManyOnce(keys,allowFullStore);}
  catch(first){
   if(!castError(first))throw first;
   // A native bridge cast can be temporary. Retry only reads, with a finite
   // budget, before the write circuit decides the store is unavailable.
   // The broad loadAll compatibility read above is never repeated here.
   for(const delay of [200,800]){
    if(typeof globalThis.setTimeout==='function')await new Promise(resolve=>globalThis.setTimeout(resolve,delay));
    try{
     const values=typeof store.getMany==='function'?await store.getMany(keys):Object.fromEntries(await Promise.all(keys.map(async k=>[k,await store.get(k,null)])));
     if(!isRecord(values)||keys.some(k=>!Object.hasOwn(values,k)))throw Error('PDA returned an incomplete storage result.');
     return values;
    }catch(retry){if(!castError(retry))throw failed('read retry',retry);}
   }
   // Read-only, once per exhausted read. Do not clear, rewrite, migrate or
   // switch stores when the existing primary record cannot be inspected.
   let listing='unavailable';
   if(typeof store.list==='function')try{
    const names=await store.list();
    listing=Array.isArray(names)&&names.every(name=>typeof name==='string')?(keys.every(k=>names.includes(k))?'requested records listed':'requested records not all listed'):'invalid result';
   }catch(error){listing=castError(error)?'Null/String':'other failure';}
   first.message+=' [SLINK_NATIVE_RECOVERY: targeted retries=2; list='+listing+']';
   throw first;
  }
 }
 async function readTargetRecords(keys){
  const records={};
  const batchSize=32;
  for(let offset=0;offset<keys.length;offset+=batchSize){
   const batch=keys.slice(offset,offset+batchSize);
   // A supported targeted read must not fall back to the whole database
   // when the bridge rejects one batch.
   const values=await getManyLegacy(batch,false);
   for(const key of batch){
    if(values?.[key]==null)throw Error('Target journal read incomplete.');
    records[key]=values[key];
   }
  }
  return records;
 }
 async function getManyLocked(keys,allowAutomatic=true){
  const selected=keys.includes(n)?await selectedRecord():n;
  const physical=keys.map(k=>k===n?selected:k);let values;
  try{values=await getManyLegacy(physical);}
  catch(error){if(!allowAutomatic||keys.length!==1||keys[0]!==n||!await automaticallyRecoverLocked(selected))throw error;return getManyLocked(keys,false);}
  if(allowAutomatic&&keys.length===1&&keys[0]===n&&values[selected]==null&&await automaticallyRecoverLocked(selected))return getManyLocked(keys,false);
  const out={};for(let index=0;index<keys.length;index++){
   const value=values[physical[index]];
   if(keys[index]===n&&selected!==n&&value==null)throw Error('The selected native settings record is missing.');
   if(keys[index]===n&&segmented(value)){
    try{
     if(!webLocks?.request)throw coordinationUnavailable();
     const header=await store.get(selected,null);
     out[keys[index]]=await readParts(selected,header);
     nativeStorage.segmentFailure=null;
    }catch(error){if(allowAutomatic&&keys.length===1&&keys[0]===n&&await automaticallyRecoverLocked(selected))return getManyLocked(keys,false);nativeStorage.segmentFailure=castError(error)&&error.code===error.message?{record:selected,kind:'Null/String',stage:'native-response'}:null;const wrapped=failed('recovered settings segment read',error);wrapped.message+=' [SLINK_NATIVE_READ: record=recovered settings; batch='+(castError(error)?'Null/String':'other failure')+'; single=segment read; all=not attempted]';throw wrapped;}
   }else out[keys[index]]=value;
  }return out;
 }
 async function setManyLocked(values,expectedSelection){
  const logicalKeys=Object.keys(values);
  const selected=logicalKeys.includes(n)?await selectedRecord():n;
  if(logicalKeys.includes(n)&&canSegment()){
   if(expectedSelection!==undefined&&selected!==expectedSelection)throw Error('SLINK storage was migrated on another page. Retry saving so SLINK can merge the latest settings; no saved record was overwritten. [SLINK_STORAGE_SELECTION_CHANGED]');
   if(selected.startsWith(prefix))await writeParts(selected,values[n]);
   else {
    // A readable legacy record can migrate on a normal save.
    if(selected===n)await getManyLegacy([selected]);else await store.get(selected,null);
    await installRecoveredSettings(values[n]);
   }
   values=Object.fromEntries(logicalKeys.filter(k=>k!==n).map(k=>[k,values[k]]));
   if(!Object.keys(values).length)return;
  }else if(logicalKeys.includes(n)&&selected!==n&&selected.startsWith(prefix)){
   throw Error('This WebView cannot coordinate segmented native saving safely. Update PDA; earlier saved records were not replaced. [SLINK_STORAGE_COORDINATION_UNAVAILABLE]');
  }else if(logicalKeys.includes(n)&&JSON.stringify(values[n]).length>48000){
   throw Error('SLINK needs coordinated small-record saving for these settings, but this WebView does not provide it. Update PDA before retrying. No oversized record was written. [SLINK_STORAGE_COORDINATION_UNAVAILABLE]');
  }else if(selected!==n)values=Object.fromEntries(logicalKeys.map(k=>[k===n?selected:k,values[k]]));
  if(!isRecord(values))throw Error('SLINK storage requires a record.');
  const keys=Object.keys(values);keys.forEach(key);
  try{
   if(typeof store.setMany==='function')await store.setMany(values);
   else for(const k of keys)await store.set(k,values[k]);
  }catch(error){
   if(castError(error)&&typeof store.setMany==='function'){
    // Retry only this structural bridge error with explicit single-key writes.
    // Quota/network errors do not trigger retries or another storage backend.
    try{for(const k of keys)await store.set(k,values[k]);}
    catch(retry){throw quotaFailure('single-key write',retry)||failed('single-key write',retry);}
   }else throw quotaFailure('native write',error)||failed('write',error);
  }
  // The optional downloaded-code cache is disposable and can be large. Verify
  // user records, not an extra full cache read on every page startup.
  if(typeof f==='string'&&keys.every(k=>k===f))return;
  const targetWrite=typeof u==='string'&&keys.length>0&&keys.every(k=>k.startsWith(u+':op:'));
  const saved=targetWrite?await readTargetRecords(keys):await getManyLegacy(keys);
  for(const k of keys)if(JSON.stringify(saved[k])!==JSON.stringify(values[k]))throw Error('PDA native storage did not retain the '+(k===n?'settings':k===i?'battle stats':k===l?'window preferences':k===c?'alert snoozes':'target record')+' write. Keep this page open and retry; existing stored data was not cleared.');
 }
 const scoped={
  get:async(k,fallback)=>{key(k);return (await getManyLocked([k]))[k]??fallback;},
  set:(k,value)=>{key(k);return setManyLocked({[k]:value});},
  getMany:getManyLocked,setMany:setManyLocked,readTargetRecords,
  ...(typeof store.list==='function'?{list:()=>store.list()}:{}),
  ...(typeof store.loadAll==='function'?{loadAll:()=>store.loadAll()}:{}),
  ...(typeof store.delete==='function'?{delete:async k=>store.delete(key(k)===n?await selectedRecord():k)}:{})
 };
 function transaction(run,category='settings-transaction'){
  return coordinate(()=>{
   // A different page may have migrated or reset the settings selection.
   nativeStorage.selection=null;
   return run(scoped);
  },category);
 }
 async function setMany(values){
  const selected=Object.hasOwn(values,n)&&canSegment()?await selectedRecord():undefined;
  return transaction(()=>setManyLocked(values,selected));
 }
 return {
  ...scoped,
  transaction,
  get:(k,fallback)=>k===n?transaction(()=>scoped.get(k,fallback)):scoped.get(k,fallback),
  getMany:keys=>keys.includes(n)?transaction(()=>scoped.getMany(keys)):scoped.getMany(keys),
  set:(k,value)=>{key(k);return setMany({[k]:value});},
  setMany,recoverSettings,resetSettings,
  async diagnose(){
   function diagnosticRead(run){
    let timer;
    return Promise.race([Promise.resolve().then(run),new Promise((_,reject)=>{
     timer=globalThis.setTimeout(()=>reject(Object.assign(Error('Diagnostic read timed out.'),{diagnosticTimeout:true})),2000);
    })]).finally(()=>globalThis.clearTimeout(timer));
   }
   let active;
   try{active=await diagnosticRead(selectedRecord);}
   catch(error){
    if(error.diagnosticTimeout)return{nativeAvailable:true,status:'operation-still-pending',reads:{selection:{status:'timeout'}}};
    active=n;
   }
   const report={nativeAvailable:true,manualRecoveryVersion:3,manualResetVersion:2,automaticRecoveryVersion:1,automaticRecovery:nativeStorage.automaticRecovery||null,checkpointStatus:nativeStorage.checkpointStatus||'not-created',lastQuotaFailure:nativeStorage.lastQuotaFailure||null,coordinationAvailable:canSegment(),selectedRecord:active===n?'original':'recovered',reads:{}};
   const type=value=>value===null?'null':Array.isArray(value)?'array':typeof value;
   for(const [name,run,summarize]of [
    ['settingsBatch',async()=>({[n]:(await store.getMany([active]))?.[active]}),value=>({resultType:type(value),recordPresent:value?.[n]!=null,segmented:segmented(value?.[n]),...(segmented(value?.[n])?{segmentCount:value[n].count,serializedCharacters:value[n].length}:{})})],
    ['settingsSingle',()=>store.get(active,null),value=>({resultType:type(value),recordPresent:value!=null,segmented:segmented(value)})],
    ['list',()=>store.list(),value=>({resultType:type(value),keyCount:Array.isArray(value)?value.length:null,settingsListed:Array.isArray(value)?value.includes(active):null})],
    ['usage',()=>store.usage(),value=>({usedBytes:Number.isFinite(value?.used)?value.used:null,quotaBytes:Number.isFinite(value?.quota)?value.quota:null})]
   ]){
    const method={settingsBatch:'getMany',settingsSingle:'get'}[name]||name;if(typeof store[method]!=='function'){report.reads[name]={status:'unavailable'};continue;}
    try{const value=await diagnosticRead(run);report.reads[name]={status:'ok',...summarize(value)};}
    catch(error){report.reads[name]={status:error.diagnosticTimeout?'timeout':'failed',kind:rowTooBig(error)?'RowTooBig':castError(error)?'Null/String':/QuotaExceeded/i.test(String(error.code||''))?'quota':'other',stage:rowTooBig(error)||typeof error.code==='string'&&error.code===error.message?'native-response':'bridge-or-helper-rejection'};if(error.diagnosticTimeout)break;}
   }
   report.recoveryActive=active!==n;
   report.segmentReadFailure=nativeStorage.segmentFailure?.record===active?{kind:nativeStorage.segmentFailure.kind,stage:nativeStorage.segmentFailure.stage}:null;
   const failures=['Null/String','RowTooBig'];
   const repairable=report.coordinationAvailable&&report.reads.list?.settingsListed===true&&((report.reads.settingsBatch?.stage==='native-response'&&failures.includes(report.reads.settingsBatch?.kind)&&report.reads.settingsSingle?.stage==='native-response'&&failures.includes(report.reads.settingsSingle?.kind))||report.segmentReadFailure?.stage==='native-response');
   report.canRecoverSettings=repairable&&((report.reads.settingsBatch?.kind==='Null/String'&&report.reads.settingsSingle?.kind==='Null/String')||report.segmentReadFailure?.kind==='Null/String');
   report.canResetSettings=repairable&&typeof store.delete==='function';
   return report;
  },
  ...(scoped.delete?{delete:k=>transaction(()=>scoped.delete(k))}:{})
 };
}async function targetJournal(request={},store=nativeStorage()){
 if(store?.transaction&&!request.readOnly&&request.ops?.length){
  return store.transaction(scoped=>targetJournal(request,scoped));
 }
 const prefix=u+':op:';
 async function read(){
  let records;
  if(store){
   if(typeof store.list==='function'){
    const keys=(await store.list()).filter(key=>key.startsWith(prefix));
    records=await store.readTargetRecords(keys);
   }else{
    if(typeof store.loadAll!=='function')throw Error('Native target storage enumeration unavailable.');
    records=await store.loadAll();
   }
  }else{
   records={};
   const local=globalThis.localStorage;
   if(!local||typeof local.key!=='function')throw Error('Target storage unavailable.');
   for(let index=0;index<local.length;index++){
    const key=local.key(index);
    if(key?.startsWith(prefix))records[key]=JSON.parse(local.getItem(key));
   }
  }
  if(!isRecord(records))throw Error('Target journal read failed.');
  const entries=Object.entries(records).filter(([key])=>key.startsWith(prefix));
  if(entries.some(([key,value])=>!isRecord(value)||value.schema!==1||key!==prefix+value.id))throw Error('Target journal is damaged or unsupported.');
  return Object.fromEntries(entries);
 }
 const existing=await read(),pending={};
 const operations=request.readOnly?[]:request.ops||[];
 for(const op of operations){
  if(!isRecord(op)||op.schema!==1||!/^[a-zA-Z0-9:_-]{1,160}$/.test(op.id||'')||!['seed','add','patch','remove','migration'].includes(op.kind))throw Error('Invalid target operation.');
  const key=prefix+op.id;
  if(existing[key]&&JSON.stringify(existing[key])!==JSON.stringify(op))throw Error('Target operation identity collision.');
  if(!existing[key])pending[key]=op;
 }
 const hasPending=Object.keys(pending).length>0;
 if(hasPending){
  if(store)await store.setMany(pending);
  else for(const [key,op] of Object.entries(pending))globalThis.localStorage.setItem(key,JSON.stringify(op));
 }
 const saved=hasPending?await read():existing;
 for(const op of operations){
  if(JSON.stringify(saved[prefix+op.id])!==JSON.stringify(op))throw Error('Target journal write was not retained.');
 }
 return {ops:Object.values(saved)};
}
function mergeChanges(e,current,t){if(JSON.stringify(e)===JSON.stringify(current))return t;if(!isRecord(e)||!isRecord(current)||!isRecord(t))return current;const r={...t};for(const key of new Set([...Object.keys(e),...Object.keys(current)]))['__proto__','constructor','prototype'].includes(key)||(Object.hasOwn(current,key)?r[key]=mergeChanges(e[key],current[key],t[key]):Object.hasOwn(e,key)&&delete r[key]);return r}async function gmRead(key,fallback=null,store=nativeStorage()){
 if(store){
  const value=await store.get(key,null);
  if(value!=null)return value;
 }
 let legacy;
 try{legacy=typeof globalThis.GM_getValue==='function'?await globalThis.GM_getValue(key,fallback):fallback;}
 catch(error){if(d.has(key))throw error;return fallback;}
 if(d.has(key)&&!isRecord(legacy))legacy=browserRecord(key)??legacy;
 if(!store||!isRecord(legacy)||!Object.keys(legacy).length||!d.has(key))return legacy;
 async function migrate(scoped){
  const current=await scoped.get(key,null);
  if(current!=null)return current;
  await scoped.set(key,legacy);
  return legacy;
 }
 return store.transaction?store.transaction(migrate):migrate(store);
}
// Store public stock definitions separately. The Alerts snapshot also
// contains personal data and stays on the existing native path.
function publicStockCatalog(value){
 if(!Number.isSafeInteger(value?.at)||value.at<=0||value.at>Date.now()+300000)return null;
 const stocks=Array.isArray(value.data)?value.data:value.data?.stocks;
 if(!Array.isArray(stocks)||stocks.length>512)return null;
 const rows=[];
 for(const stock of stocks){
  const id=Number(stock?.id);
  if(!Number.isSafeInteger(id)||id<=0||typeof stock.name!=='string'||stock.name.length>160||
     typeof stock.acronym!=='string'||stock.acronym.length>24||typeof stock.bonus?.passive!=='boolean')return null;
  rows.push({id,name:stock.name,acronym:stock.acronym,bonus:{passive:stock.bonus.passive}});
 }
 return {at:value.at,data:{stocks:rows}};
}
function hydrateStockCatalog(data,cached){
 const native=data.caches?.stockCatalog;
 if(Object.hasOwn(data.caches||{},'stockCatalog')&&(!publicStockCatalog(native)||native.at>=cached.at))return data;
 return {...data,caches:{...data.caches,stockCatalog:cached}};
}
function stockCatalogTransaction(candidate=null){
 return new Promise(resolve=>{
  let db,tx,settled=false;
  const finish=value=>{
   if(settled)return;
   settled=true;clearTimeout(timer);db?.close();resolve(value);
  };
  function abort(){
   try{tx?.abort();}catch{}
   finish(null);
  }
  const timer=setTimeout(abort,650);
  try{
   const indexedDB=globalThis.indexedDB;
   if(!indexedDB){finish(null);return;}
   const open=indexedDB.open(f+':public-data:v1',1);
   open.onblocked=open.onerror=()=>finish(null);
   open.onupgradeneeded=()=>{
    if(settled){try{open.transaction.abort();}catch{}return;}
    open.result.createObjectStore('catalogs');
   };
   open.onsuccess=()=>{
    db=open.result;
    if(settled){db.close();return;}
    try{
     tx=db.transaction('catalogs',candidate?'readwrite':'readonly');
     let saved=null;
     tx.oncomplete=()=>finish(saved);
     tx.onerror=tx.onabort=()=>finish(null);
     const store=tx.objectStore('catalogs'),read=store.get('stockCatalog');
     read.onsuccess=()=>{
      if(settled)return;
      try{
       saved=publicStockCatalog(read.result);
       if(candidate&&(!saved||candidate.at>saved.at)){
        store.put(candidate,'stockCatalog');
        saved=candidate;
       }
      }catch{abort();}
     };
    }catch{abort();}
   };
  }catch{finish(null);}
 });
}
async function persistStockCatalog(value,current,submitted){
 const selected=publicStockCatalog(value.caches?.stockCatalog);
 const pending=publicStockCatalog(submitted.caches?.stockCatalog);
 const previous=publicStockCatalog(current?.caches?.stockCatalog);
 const latest=[selected,pending,previous].reduce((best,row)=>row&&(!best||row.at>best.at)?row:best,null);
 if(!latest||!await stockCatalogTransaction(latest))return null;
 if(!selected)return value;
 const caches={...value.caches};
 delete caches.stockCatalog;
 return {...value,caches};
}
async function gmWrite(key,value,store=nativeStorage()){
 if(store){await store.set(key,value);return;}
 if(typeof globalThis.GM_setValue!=='function')throw Object.assign(Error('Browser storage unavailable.'),{code:'SLINK_BROWSER_STORAGE_UNAVAILABLE'});
 try{await globalThis.GM_setValue(key,value);}
 catch(error){
  if(error?.name==='QuotaExceededError')throw Object.assign(Error('Browser storage is full. Review browser storage and retry saving.'),{code:'SLINK_BROWSER_STORAGE_QUOTA'});
  throw error;
 }
 if(typeof globalThis.GM_getValue==='function'&&JSON.stringify(await globalThis.GM_getValue(key,null))!==JSON.stringify(value)){
  throw Object.assign(Error('Browser storage write was not retained. Settings are available on this page. [SLINK_BROWSER_STORAGE_NOT_RETAINED]'),{code:'SLINK_BROWSER_STORAGE_NOT_RETAINED'});
 }
}
function validBundle(value){return Boolean(isRecord(value)&&1===value.schema&&[2,3].includes(value.storageProtocol)&&'string'==typeof value.runtimeSource&&value.runtimeSource.length>1e3&&Array.isArray(value.addonSources)&&value.addonSources.every(source=>'string'==typeof source&&source.length>100))}
// Cloudflare distribution.
const compiledManifestUrl = 'https://assets.sharedliveintelligencenetwork.app/pda/manifest.json';
const DIST_DOWNLOAD_TIMEOUT_MS=30000;
const DIST_RETRY_DELAYS_MS=[500,1500];
const DIST_CACHE_NAME='slink-pda-distribution-v1';
const DIST_MAX_CACHE_ENTRIES=32;
const DIST_CACHE_TIMEOUT_MS=750;
const distStalledNative=new Set();
const DIST_LAUNCHER_VERSION='0.4.318';
const distInFlight=new Map();
const manifestInFlight=new Map();
let distReadyPromise,distReadyState='unavailable',distResumed=false,distLastPolicyViolation=-Infinity;
let visibilityEpoch=0;
let pageSuspended=false, deferredStart=false, deferredForce=false, foregroundWait, signalForeground, eventTabState;
let distributionFetchBlocked=false;
function launcherVisible(){
 const tab=eventTabState||globalThis.__tornpda?.tab?.state;
 return !pageSuspended&&globalThis.document?.visibilityState!=='hidden'&&tab?.isWebViewVisible!==false&&
  (typeof tab?.isOnScreen==='boolean'?tab.isOnScreen:tab?.isActiveTab!==false);
}
function waitForForeground(){
 if(launcherVisible())return;
 foregroundWait||=new Promise(resolve=>{signalForeground=resolve;});
 return foregroundWait;
}
function resumeLauncher(){
 if(!launcherVisible())return;
 signalForeground?.();foregroundWait=null;signalForeground=null;
 if(deferredStart){
  const force=deferredForce;deferredStart=false;deferredForce=false;
  return loadRuntime(force);
 }
}
function distStart(){
 const key='__SLINK_PDA_DISTRIBUTION_DOCUMENT__';
 if(globalThis[key]===globalThis.document)return false;
 globalThis[key]=globalThis.document;
 let wasVisible=launcherVisible();
 const onVisibility=()=>{
  const visible=launcherVisible();
  if(visible&&!wasVisible){
   observeStartupCapability('foreground');
   watchStartupReadiness();
  }
  if(wasVisible&&!visible)visibilityEpoch++;
  wasVisible=visible;
  return resumeLauncher();
 };
 const suspend=()=>{pageSuspended=true;wasVisible=false;};
 globalThis.addEventListener?.('pageshow',event=>{if(event.persisted)distResumed=true;pageSuspended=false;return onVisibility();});
 globalThis.addEventListener?.('pagehide',suspend);
 globalThis.addEventListener?.('tornpda:tabState',event=>{eventTabState=event.detail;return onVisibility();});
 globalThis.document?.addEventListener?.('visibilitychange',onVisibility);
 globalThis.document?.addEventListener?.('freeze',suspend);
 globalThis.document?.addEventListener?.('resume',()=>{pageSuspended=false;return onVisibility();});
 globalThis.document?.addEventListener?.('securitypolicyviolation',event=>{
  if(distPolicyMatch(event,compiledManifestUrl)){distLastPolicyViolation=Date.now();distributionFetchBlocked=true;}
 });
 distSnapshot();
 return true;
}
function distSnapshot(){
 const ready=typeof __PDA_platformReadyPromise==='undefined'?globalThis.__PDA_platformReadyPromise:__PDA_platformReadyPromise;
 if(ready!==distReadyPromise){
  distReadyPromise=ready;
  distReadyState=ready&&typeof ready.then==='function'?'pending':'unavailable';
  if(distReadyState==='pending')Promise.resolve(ready).then(
   ()=>{if(distReadyPromise===ready)distReadyState='resolved';},
   ()=>{if(distReadyPromise===ready)distReadyState='rejected';}
  );
 }
 const bridge=globalThis.flutter_inappwebview,doc=globalThis.document;
 const storage=describeStorageCapability();
 const tab=eventTabState||globalThis.__tornpda?.tab?.state,ua=String(globalThis.navigator?.userAgent||'');
 const pdaVersion=String(globalThis.__tornpda?.version||ua.match(/Torn[ -]?PDA[ /]v?([0-9.]+)/i)?.[1]||'');
 return {transportAvailability:{fetch:typeof globalThis.fetch==='function',nativeHttp:typeof globalThis.PDA_httpGet==='function',
  gmHttp:typeof globalThis.GM_xmlhttpRequest==='function',nativeStorage:[storage.injected,storage.global].some(candidate=>candidate.get&&candidate.set)},
  nativeBridgeReadiness:{promise:distReadyState,callHandler:typeof bridge?.callHandler==='function',
   platformReady:typeof bridge?._platformReady==='boolean'?bridge._platformReady:null,nativeHttpStalled:distStalledNative.size>0},
  lifecycle:{readyState:doc?.readyState??null,visibility:doc?.visibilityState??null,focused:doc?.hasFocus?.()??null,
   online:globalThis.navigator?.onLine??null,bfcacheResumed:distResumed,activePdaTab:typeof tab?.isActiveTab==='boolean'?tab.isActiveTab:null,
   pdaWebViewVisible:typeof tab?.isWebViewVisible==='boolean'?tab.isWebViewVisible:null,
   pdaOnScreen:typeof tab?.isOnScreen==='boolean'?tab.isOnScreen:null},
  pdaVersion:/^\d+(?:\.\d+){1,3}$/.test(pdaVersion)?pdaVersion:null,
  platform:/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iOS':null};
}
function distStatus(value){
 const status=Number(value);
 return Number.isInteger(status)&&status>=100&&status<=599?status:null;
}
function distNetworkHint(message,csp){
 if(csp||/content security policy|connect-src/i.test(message))return 'csp';
 if(/\bcors\b|access-control-allow-origin/i.test(message))return 'cors';
 if(/certificate|\btls\b|\bssl\b|handshake/i.test(message))return 'tls';
 if(/name_not_resolved|host lookup|\bdns\b|enotfound|resolve host/i.test(message))return 'dns';
 return null;
}
function distPolicyMatch(event,url){
 if(event.disposition==='report'||event.effectiveDirective!=='connect-src')return false;
 try{
  const blocked=new URL(event.blockedURI),target=new URL(url);
  return blocked.origin===target.origin&&(blocked.pathname===target.pathname||blocked.pathname==='/');
 }catch{return false;}
}
function distError(code,message,details={}){const error=new Error(message);error.code=code;Object.assign(error,details);return error;}
function distTransports(url){
 const publicDistribution=(()=>{try{return new URL(url).origin===new URL(compiledManifestUrl).origin;}catch{return false;}})();
 const native=typeof globalThis.PDA_httpGet==='function';
 const transports=[];
 // In PDA, GM_xmlhttpRequest(GET) delegates to PDA_httpGet. Do not retry the
 // same stalled bridge under a second name; public distribution supports CORS.
 if(native)transports.push(['PDA_httpGet',globalThis.PDA_httpGet.bind(globalThis)]);
 if(!native&&typeof globalThis.GM_xmlhttpRequest==='function')transports.push(['GM_xmlhttpRequest',globalThis.GM_xmlhttpRequest.bind(globalThis)]);
 if(typeof globalThis.fetch==='function'&&!(publicDistribution&&distributionFetchBlocked))transports.push(['fetch',globalThis.fetch.bind(globalThis)]);
 return transports;
}
async function distRequest(url,name,transport,timeoutMs=DIST_DOWNLOAD_TIMEOUT_MS,onSuccess){
 const started=Date.now();let timer,settled=false,nativePending=false,cancel=()=>{};
 let observedStatus=null,csp=false;
 const doc=globalThis.document;
 const policyViolation=event=>{if(distPolicyMatch(event,url)){csp=true;distributionFetchBlocked=true;}};
 const nativeRequest={};
 if(name==='PDA_httpGet'&&distStalledNative.size)throw distError('SLINK_DIST_NATIVE_BUSY','PDA HTTP is still responding to an earlier request.',{transport:name});
 const timeout=new Promise((_,reject)=>{timer=globalThis.setTimeout(()=>{if(settled)return;settled=true;if(nativePending)distStalledNative.add(nativeRequest);try{cancel();}catch{}reject(distError('SLINK_DIST_TIMEOUT','Download timed out after '+Math.round(timeoutMs/1000)+' seconds.',{transport:name,elapsed:Date.now()-started}));},timeoutMs);});
 const operation=(async()=>{
  let text;
  if(name==='PDA_httpGet'){
   nativePending=true;
   let response;
   try{response=await transport(url,{});}finally{nativePending=false;distStalledNative.delete(nativeRequest);}
   observedStatus=distStatus(response?.status??response?.statusCode);
   text=String(response?.data??response?.responseText??'');
   if(response?.error||!observedStatus&&response?.statusText&&!text){
    throw distError('SLINK_DIST_TRANSPORT_FAILED','PDA_httpGet failed.',{transport:name,status:observedStatus,
     underlyingError:distSanitize(response.error)||distSanitize(response.statusText)||null});
   }
  }else if(name==='GM_xmlhttpRequest'){
   text=await new Promise((resolve,reject)=>{let handle;try{handle=transport({method:'GET',url,timeout:timeoutMs,anonymous:true,withCredentials:false,onload:r=>r.status>=200&&r.status<300?resolve(String(r.responseText||'')):reject(distError('SLINK_DIST_HTTP_ERROR','HTTP '+r.status,{transport:name,status:r.status,retryAfter:r.responseHeaders||''})),onerror:()=>reject(distError('SLINK_DIST_TRANSPORT_FAILED','Network request failed.',{transport:name})),ontimeout:()=>reject(distError('SLINK_DIST_TIMEOUT','Download timed out after '+Math.round(timeoutMs/1000)+' seconds.',{transport:name})),onabort:()=>reject(distError('SLINK_DIST_TIMEOUT','Download was cancelled.',{transport:name}))});}catch(error){reject(error);}cancel=()=>handle?.abort?.();});
  }else{
   const controller=typeof AbortController==='function'?new AbortController():null;cancel=()=>controller?.abort();
   doc?.addEventListener?.('securitypolicyviolation',policyViolation);
   const response=await transport(url,{credentials:'omit',cache:'no-store',signal:controller?.signal});observedStatus=distStatus(response.status);
   if(!response.ok)throw distError('SLINK_DIST_HTTP_ERROR','HTTP '+observedStatus,{transport:name,status:observedStatus,retryAfter:response.headers?.get?.('Retry-After')});
   text=await response.text();
  }
  if(observedStatus!==null&&(observedStatus<200||observedStatus>=300))throw distError('SLINK_DIST_HTTP_ERROR','HTTP '+observedStatus,{transport:name,status:observedStatus});
  if(settled)throw distError('SLINK_DIST_TIMEOUT','Late response ignored after timeout.',{transport:name,elapsed:Date.now()-started});
  if(!String(text).trim())throw distError('SLINK_DIST_NETWORK_ERROR','The server returned an empty bundle.',{transport:name});
  settled=true;onSuccess?.(observedStatus);return String(text);
 })();
 try{return await Promise.race([operation,timeout]);}
 catch(error){
  if(error?.transport===name){
   error.status??=observedStatus;
   error.networkHint=distNetworkHint(error.underlyingError||'',csp);
   throw error;
  }
  const underlyingError=distSanitize(error);
  throw distError('SLINK_DIST_TRANSPORT_FAILED','The download transport failed before returning a usable response.',{
   transport:name,status:observedStatus,elapsed:Date.now()-started,underlyingError:underlyingError||null,
   networkHint:distNetworkHint(underlyingError,csp),networkFailureClass:error?.name==='TypeError'?'TypeError':error?.name==='AbortError'?'AbortError':'Error'
  });
 }finally{globalThis.clearTimeout(timer);if(name==='fetch')doc?.removeEventListener?.('securitypolicyviolation',policyViolation);}
}
function distTransient(error){return !error?.status||error.status===408||error.status===429||error.status>=500||error.code==='SLINK_DIST_TIMEOUT'||error.code==='SLINK_DIST_NETWORK_ERROR'||error.code==='SLINK_DIST_TRANSPORT_FAILED'||error.code==='SLINK_DIST_SIZE_MISMATCH'||error.code==='SLINK_DIST_CHECKSUM_MISMATCH';}
function distRetryDelay(error,attempt){if(error?.status===429){const raw=String(error.retryAfter||'').match(/(?:^|\r?\n)retry-after:\s*([^\r\n]+)/i)?.[1]||error.retryAfter;const seconds=Number(raw);if(Number.isFinite(seconds))return Math.min(5000,Math.max(0,seconds*1000));const date=Date.parse(raw||'');if(Number.isFinite(date))return Math.min(5000,Math.max(0,date-Date.now()));}return DIST_RETRY_DELAYS_MS[attempt]||0;}
async function distFetch(url,timeoutMs=12000,verify,onSuccess){
 distSnapshot();
 const transports=distTransports(url);
 if(!transports.length)throw distError('SLINK_DIST_TRANSPORT_FAILED','No supported download transport is available.');
 const started=Date.now(),deadline=started+timeoutMs,transportAttempts=[];
 const limit=verify?3:Math.max(2,transports.length);
 let lastError;
 for(let index=0;index<limit;index++){
  const [name,transport]=transports[index%transports.length];
  if(name==='fetch'&&distributionFetchBlocked)continue;
  if(name==='PDA_httpGet'&&distStalledNative.size)continue;
  if(index>=transports.length){
   const delay=Math.min(distRetryDelay(lastError,index-transports.length),Math.max(0,deadline-Date.now())/4);
   if(delay)await new Promise(resolve=>globalThis.setTimeout(resolve,delay));
  }
  if(!launcherVisible())throw distError('SLINK_STARTUP_DEFERRED','Waiting for the foreground Torn tab.');
  const remaining=deadline-Date.now();
  if(remaining<=0)break;
  const attemptStart=Date.now();
  let httpStatus=null;
  try{
   const source=await distRequest(url,name,transport,Math.ceil(remaining/(limit-index)),status=>{httpStatus=status;});
   if(verify)await verify(source,name);
   onSuccess?.({transport:name,classification:'response-received',elapsedMs:Date.now()-attemptStart,httpStatus},transportAttempts);
   return source;
  }catch(error){
   if(error.code==='SLINK_DIST_NATIVE_BUSY')continue;
   error.status??=httpStatus;
   if(name==='fetch'&&error.networkHint==='csp')distributionFetchBlocked=true;
   lastError=error;
   transportAttempts.push({transport:name,classification:error.code,elapsedMs:Date.now()-attemptStart,httpStatus:distStatus(error.status),
    networkFailureClass:error.networkFailureClass??null,underlyingError:error.underlyingError??null,networkHint:error.networkHint??null});
   Object.assign(error,{attempt:transportAttempts.length,elapsed:Date.now()-started,transportAttempts});
   // An alternate transport can still work after an HTTP failure. Retry
   // the same transport only when the failure was transient.
   if(index>=transports.length-1&&!distTransient(error))throw error;
  }
 }
 if(!lastError)throw distError('SLINK_DIST_TRANSPORT_FAILED','No download transport became available.',{attempt:0,transportAttempts});
 lastError.failureCode=lastError.code;
 lastError.code='SLINK_DIST_RETRIES_EXHAUSTED';
 throw lastError;
}
let distCacheOpen, cacheUnavailable=false;
async function cacheOperation(run,ms=DIST_CACHE_TIMEOUT_MS){
 if(cacheUnavailable||!globalThis.caches)return null;
 try{return await boundStartup(run(),ms);}
 catch{cacheUnavailable=true;return null;}
}
function distCache(){
 return distCacheOpen||=globalThis.caches.open(DIST_CACHE_NAME);
}
async function distCached(url,bundle){
 const cache=await distCache();if(!cache)return null;
 const valid=async key=>{
  const response=await cache.match(key);
  if(!response)return null;
  const source=await response.text();
  return new TextEncoder().encode(source).byteLength===bundle.bytes&&await stageDigest(source)===bundle.sha256?source:null;
 };
 const current=await valid(url);
 if(current!==null)return current;
 const filename=new URL(url).pathname.split('/').pop();
 for(const key of await cache.keys()){
  if(key.url===url||!new URL(key.url).pathname.endsWith('/'+filename))continue;
  const source=await valid(key);
  if(source!==null){void cacheOperation(()=>distSave(url,source));return source;}
 }
 return null;
}
async function distSave(url,source){const cache=await distCache();if(!cache)return;await cache.put(url,new Response(source,{headers:{'Content-Type':'text/plain;charset=utf-8'}}));const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-DIST_MAX_CACHE_ENTRIES)))await cache.delete(key);}
async function distDownload(url,bundle){
 if(distInFlight.has(url))return distInFlight.get(url);
 const task=(async()=>{
  const prior=await cacheOperation(()=>distCached(url,bundle));
  if(prior!==null)return prior;
  const source=await distFetch(url,DIST_DOWNLOAD_TIMEOUT_MS,async(source,transport)=>{
   const size=new TextEncoder().encode(source).byteLength;
   if(size!==bundle.bytes)throw distError('SLINK_DIST_SIZE_MISMATCH','Bundle size did not match the manifest.',{transport,expected:bundle.bytes,actual:size});
   if(await stageDigest(source)!==bundle.sha256)throw distError('SLINK_DIST_CHECKSUM_MISMATCH','Bundle SHA-256 did not match the manifest.',{transport});
  });
  void cacheOperation(()=>distSave(url,source));
  return source;
 })().finally(()=>distInFlight.delete(url));
 distInFlight.set(url,task);
 return task;
}
function manifestDiagnostic(error,code){
  const {hostname,pathname}=new URL(compiledManifestUrl);
  const attempts=error?.transportAttempts||[];
  const connectCspViolation=distLastPolicyViolation>=Date.now()-(error?.elapsed||0)-100;
  if(connectCspViolation){
   for(const attempt of attempts)if(attempt.transport==='fetch'&&!attempt.httpStatus)attempt.networkHint='csp';
  }
  return {code,classification:error?.failureCode||error?.code||'SLINK_DIST_NETWORK_ERROR',
   summary:'Check the connection, return to the active Torn tab and tap Retry. If it persists, copy diagnostics.',
   launcherVersion:DIST_LAUNCHER_VERSION,startupAttemptId:globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__?.startupAttemptId,
   hostname,pathname,connectCspViolation,...distSnapshot(),bundle:'manifest.json',transport:error?.transport||null,
   transportAttempts:attempts,attempt:error?.attempt??0,elapsedMs:error?.elapsed||0,httpStatus:distStatus(error?.status),
   verifiedBundles:0,totalBundles:0,fallbackOrRetryAttempted:Boolean(error?.attempt>1)};
}
async function readSourceManifest(timeoutMs=0){
 const key=compiledManifestUrl;
 let request=manifestInFlight.get(key);
 if(!request){
  let receipt,attempts;
  request=distFetch(compiledManifestUrl+'?t='+Date.now(),timeoutMs||12000,undefined,(response,prior)=>{
   receipt=response;attempts=[...prior,response];
  }).then(text=>({text,receipt,attempts})).finally(()=>manifestInFlight.delete(key));
  manifestInFlight.set(key,request);
 }
 let response;
 try{response=await request;}catch(error){
  error.diagnostic=manifestDiagnostic(error,'SLINK_DIST_MANIFEST_FAILED');
  throw error;
 }
 try{return parseDistributionManifest(response.text);}catch(error){
  error.diagnostic=manifestDiagnostic({code:'SLINK_DIST_MANIFEST_INVALID',transport:response.receipt?.transport,
   status:response.receipt?.httpStatus,attempt:response.attempts?.length,transportAttempts:response.attempts},'SLINK_DIST_MANIFEST_INVALID');
  throw error;
 }
}
function parseDistributionManifest(text){
 let manifest;
 try{manifest=JSON.parse(text);}catch{throw Error('The SLINK distribution manifest was not valid JSON.');}
 if(manifest?.mode!=='compiled'||manifest.schema!==1||![2,3].includes(manifest.storageProtocol)||
    typeof manifest.revision!=='string'||!/^sha256-[a-f0-9]{64}$/.test(manifest.revision)||
    typeof manifest.releaseId!=='string'||!/^sha256-[a-f0-9]{64}$/.test(manifest.releaseId)||
    (manifest.clientVersion!==undefined&&typeof manifest.clientVersion!=='string')||
    !Array.isArray(manifest.bundles)||manifest.bundles.length>32){
  throw Error('The SLINK distribution manifest is incomplete or incompatible.');
 }
 let runtime=0,addons=0;
 for(const bundle of manifest.bundles){
  const isRuntime=bundle?.kind==='runtime';
  const expected=isRuntime?'runtime-'+(++runtime)+'.min.js.part':'addons-'+(++addons)+'.min.js';
  if((isRuntime&&addons)||(bundle?.kind!=='runtime'&&bundle?.kind!=='addon')||
     bundle.path!==expected||!Number.isSafeInteger(bundle.bytes)||bundle.bytes<1||
     typeof bundle.sha256!=='string'||!runtimeDigestPattern.test(bundle.sha256)){
   throw Error('The SLINK distribution manifest contains an invalid bundle entry.');
  }
 }
 if(!runtime||!addons)throw Error('The SLINK distribution manifest is missing runtime or add-on bundles.');
 return manifest;
}
async function distCheckCloudflare(){
 const url=compiledManifestUrl;
 const {hostname,pathname}=new URL(url);
 const transport='PDA_httpGet',start=Date.now();
 const result={hostname,pathname,transport,httpStatus:null};
 if(typeof globalThis.PDA_httpGet!=='function')return {...result,classification:'native HTTP unavailable'};
 try{
  const response=await distRequest(url,transport,globalThis.PDA_httpGet.bind(globalThis),4000,status=>{result.httpStatus=status;});
  try{parseDistributionManifest(response);}catch(error){
   return {...result,classification:'SLINK_DIST_MANIFEST_INVALID',manifestValid:false,
    elapsedMs:Date.now()-start,underlyingError:distSanitize(error)};
  }
  return {...result,classification:'response received',manifestValid:true,elapsedMs:Date.now()-start};
 }catch(error){
  return {...result,classification:error.code,elapsedMs:Date.now()-start,httpStatus:distStatus(error.status),
   underlyingError:error.underlyingError??null,networkHint:error.networkHint??null};
 }
}
function distRecovery(error,cached,cacheCheck,result,fallback){
 const diagnostic=error?.diagnostic;
 if(!diagnostic?.code?.startsWith('SLINK_DIST_'))return;
 Object.assign(diagnostic,{cachedRuntimeAvailable:Boolean(cached),cacheCheck,
  cachedRuntimeRecoveryAttempted:['succeeded','failed'].includes(result),cachedRuntimeRecoveryResult:result});
 if(fallback)diagnostic.cachedRuntimeRecoveryFailure=distSanitize(fallback);
 const report=Object.freeze({...diagnostic});
 globalThis.__SLINK_PDA_DISTRIBUTION_DIAGNOSTIC__=report;
 if(fallback&&typeof fallback==='object')fallback.diagnostic={...fallback.diagnostic,distributionRecovery:report};
}
function cachedDistributionParts(cached,runtimeCount){
 if(!validBundle(cached))return [];
 const source=cached.runtimeSource,parts=[];
 let offset=0;
 // Reconstruct the same download boundaries without storing a second copy of the runtime.
 for(let index=1;index<runtimeCount;index++){
  let end=Math.floor(index*source.length/runtimeCount);
  const next=source.charCodeAt(end);
  if(next>=0xdc00&&next<=0xdfff)end++;
  parts.push(source.slice(offset,end));
  offset=end;
 }
 return [...parts,source.slice(offset),...cached.addonSources];
}
// AND-65. The signed descriptor binds the compiled PDA revision to both
// immutable objects. Only the runtime cache is involved in this handoff.
async function mobileDescriptor(manifest){
 const {payload,signature}=manifest.mobile;
 if(typeof payload!=='string'||payload.length>16384||typeof signature!=='string'||signature.length>128)
  throw Error('Invalid mobile release envelope');
 const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
 const key=await globalThis.crypto.subtle.importKey('spki',bytes('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEMc7VJ1tbtgpuqNbM0hBeRDnSrUaaWdWftzVuog8y8hBlCTknQgPOuvzuR5xjPx7Z9OTvyCB9D226jQwOd6UkPg=='),
  {name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await globalThis.crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),new TextEncoder().encode(payload)))
  throw Error('Untrusted mobile release');
 const {split,revision,channel,bridge}=JSON.parse(payload);
 if(channel!=='slink-android-debug-v1'||bridge!==1||split?.schema!==1||!Number.isSafeInteger(revision)||revision<1||
    split.compiled!==manifest.revision||split.protocol!==manifest.storageProtocol||!runtimeDigestPattern.test(split.pdaFiles))
  throw Error('Incompatible mobile release');
 for(const ref of [split.core,split.pda]){
  if(!runtimeDigestPattern.test(ref?.sha256)||!Number.isSafeInteger(ref.bytes)||ref.bytes<1||ref.bytes>4194304)
   throw Error('Invalid mobile object');
 }
 return {split,revision};
}
async function mobileBundle(manifest,descriptor,parts){
 if(!Array.isArray(parts)||parts.length<2||parts.length>256||parts.some(s=>typeof s!=='string'))throw Error('Invalid mobile parts');
 const signature=await stageDigest(parts.join('\n;\n'));
 if(signature!==descriptor.split.pdaFiles)throw Error('Mobile assembly failed verification');
 const [runtimeSource,...addonSources]=parts;
 const bundle={schema:1,manifest,storageProtocol:manifest.storageProtocol,revision:manifest.revision,
  clientVersion:manifest.clientVersion,signature,runtimeSource,addonSources,mobileRevision:descriptor.revision,savedAt:Date.now()};
 if(!validBundle(bundle))throw Error('Incomplete mobile runtime');
 return bundle;
}
async function fetchMobile(manifest,cached){
 const descriptor=await mobileDescriptor(manifest);
 const index=await cacheOperation(async()=>readRuntimeIndex(await workingCache()));
 if(descriptor.revision<Math.max(index?.floor||0,cached?.mobileRevision||0))throw Error('Older mobile release');
 const read=async ref=>{
  const path=ref.sha256+'.json';
  const url=new URL('/android/shared/'+path,compiledManifestUrl);
  return JSON.parse(await distDownload(url.href,{...ref,path}));
 };
 const [core,recipes]=await Promise.all([read(descriptor.split.core),read(descriptor.split.pda)]);
 if(!Array.isArray(core)||!Array.isArray(recipes)||recipes.length>256)throw Error('Invalid mobile recipe');
 let remaining=12582912;
 const parts=recipes.map(recipe=>{
  if(!Array.isArray(recipe)||recipe.length>4096)throw Error('Invalid mobile entry');
  return recipe.map(slot=>{
   const text=Number.isSafeInteger(slot)?core[slot]:slot;
   if(typeof text!=='string'||(remaining-=text.length)<0)throw Error('Invalid mobile part');
   return text;
  }).join('');
 });
 return mobileBundle(manifest,descriptor,parts);
}
async function fetchBundle(manifest,cached){
 if(!globalThis.crypto?.subtle)throw Error('SLINK cannot verify distribution files because SHA-256 is unavailable.');
 manifest=manifest||await readSourceManifest();
 if(manifest.mobile)return fetchMobile(manifest,cached);
 const releaseRoot=new URL('releases/'+manifest.releaseId+'/',compiledManifestUrl);
 const sources=new Array(manifest.bundles.length);
 const runtimeCount=manifest.bundles.filter(bundle=>bundle.kind==='runtime').length;
 const cachedParts=cachedDistributionParts(cached,runtimeCount);
 const encoder=new TextEncoder();
 const matches=async(source,bundle)=>typeof source==='string'&&
  encoder.encode(source).byteLength===bundle.bytes&&await stageDigest(source)===bundle.sha256;
 let nextIndex=0,failed=false;
 await Promise.all(Array.from({length:Math.min(2,sources.length)},async()=>{
  while(!failed&&nextIndex<sources.length){
   const index=nextIndex++;
   const bundle=manifest.bundles[index];
   try{
    if(await matches(cachedParts[index],bundle)){
     sources[index]=cachedParts[index];
     continue;
    }
    const source=await distDownload(new URL(bundle.path,releaseRoot).href,bundle);
    sources[index]=source;
   }catch(error){
    failed=true;
    const code=error?.failureCode||error?.code||'SLINK_DIST_NETWORK_ERROR';
    const {hostname,pathname}=new URL(bundle.path,releaseRoot);
    const diagnostic={code:error?.code||code,classification:code,launcherVersion:DIST_LAUNCHER_VERSION,startupAttemptId:globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__?.startupAttemptId,
     hostname,pathname,...distSnapshot(),
     releaseId:manifest.releaseId,revision:manifest.revision,bundle:bundle.path,expectedBytes:bundle.bytes,
     transport:error?.transport||null,transportAttempts:error?.transportAttempts||[],attempt:error?.attempt??0,elapsedMs:error?.elapsed||0,httpStatus:error?.status||null,
     verifiedBundles:sources.filter(source=>typeof source==='string').length,totalBundles:sources.length,
     cachedRuntimeAvailable:Boolean(cached),fallbackOrRetryAttempted:Boolean(error?.attempt>1)};
    diagnostic.summary=String(error?.message||'Bundle download failed.').replace(/([?&](?:key|api_key|token)=)[^&#\s]+/gi,'$1[redacted]').slice(0,300);
    error.diagnostic=diagnostic;
    error.message='SLINK could not finish downloading '+bundle.path+'. '+diagnostic.verifiedBundles+' of '+diagnostic.totalBundles+' bundles verified. '+(error?.message||'Download failed.')+' '+diagnostic.attempt+' attempt'+(diagnostic.attempt===1?'':'s')+' made.';
    throw error;
   }
  }
 }));
 const runtimeSource=sources.slice(0,runtimeCount).join('');
 const addonSources=sources.slice(runtimeCount);
 const signature=await stageDigest([runtimeSource,...addonSources].join('\n;\n'));
 if(manifest.revision!=='sha256-'+signature)throw Error('SLINK distribution '+manifest.releaseId+' did not match its assembled SHA-256 revision.');
 const bundle={schema:1,manifest,storageProtocol:manifest.storageProtocol,revision:manifest.revision,
  clientVersion:manifest.clientVersion,signature,runtimeSource,addonSources,savedAt:Date.now()};
 if(!validBundle(bundle))throw Error('SLINK distribution '+manifest.releaseId+' did not contain a complete runtime.');
 return bundle;
}
async function waitUntilReady(){
 const deadline=Date.now()+20_000;
 while(Date.now()<deadline){
  if(clearStartupFailureIfReady())return;
  await new Promise(resolve=>globalThis.setTimeout(resolve,100));
 }
 throw new Error('Runtime did not signal readiness within 20 seconds.');
}
function clearStartupFailureIfReady(){
 const host=document.getElementById(a);
 if(host?.dataset?.slinkReady!=='true'||host.dataset.slinkAddonsReady!=='true')return false;
 document.getElementById(o)?.remove();
 return true;
}
async function executeBrowserSource(source){
 const add=typeof GM_addElement==='function'?GM_addElement:globalThis.GM?.addElement?.bind(globalThis.GM);
 if(typeof add!=='function')throw Error('Desktop userscript execution requires GM_addElement support. Update this script and use a userscript manager that supports it. [SLINK_BROWSER_EXECUTION_UNAVAILABLE]');
 const eventName=m+':browser',executionEvent=m+':executed';
 const request=typeof GM_xmlhttpRequest==='function'?GM_xmlhttpRequest:globalThis.GM_xmlhttpRequest;
 const notify=typeof GM_notification==='function'?GM_notification:globalThis.GM_notification;
 const menu=typeof GM_registerMenuCommand==='function'?GM_registerMenuCommand:globalThis.GM_registerMenuCommand;
 const allowed=new Set(['https://assets.sharedliveintelligencenetwork.app','https://api.torn.com','https://ffscouter.com','https://weav3r.dev','https://yata.yt','https://prombot.co.uk:8443','https://torn-intel.com','https://droqsdb.com','https://api.giphy.com','https://chatsticker.com','https://slinkcontributionworker.richard-johnson554.workers.dev','https://slinkyleveling.richard-johnson554.workers.dev','https://slinkwarworker.richard-johnson554.workers.dev','https://slinkmuggingworker.richard-johnson554.workers.dev']);
 // Keep GM privileges in the installed userscript context. The page receives
 // only this bounded service transport, not unrestricted GM APIs.
 if(!executeBrowserSource.bound){
  executeBrowserSource.bound=true;
  const reply=value=>document.dispatchEvent(new CustomEvent(eventName+':ack',{detail:JSON.stringify(value)}));
  document.addEventListener(eventName,event=>{
   let job;try{job=JSON.parse(String(event.detail||''));}catch{return;}
   if(!job||typeof job.id!=='number')return;
   if(job.action==='menu'){
    if(typeof menu==='function'&&['Open SLINK PDA Dashboard','Reset SLINK PDA layout'].includes(job.title))menu(job.title,()=>reply({id:job.id,event:'click'}));
    return;
   }
   if(job.action==='notify'){
    if(typeof notify==='function')notify({...job.options,onclick:()=>reply({id:job.id,event:'click'})});
    return;
   }
   if(job.action!=='http'||typeof request!=='function')return reply({id:job.id,error:'Userscript HTTP transport is unavailable.'});
   let url;try{url=new URL(job.url);}catch{return reply({id:job.id,error:'Invalid SLINK service URL.'});}
   const method=String(job.method||'GET').toUpperCase();
   if(!allowed.has(url.origin)||url.username||url.password||!['GET','POST'].includes(method)||(method==='POST'&&!url.hostname.endsWith('.workers.dev')))return reply({id:job.id,error:'SLINK blocked an unsupported service request.'});
   try{request({method,url:url.href,headers:job.headers||{},data:job.data,anonymous:true,timeout:30000,
    onload:r=>reply({id:job.id,response:{status:r.status,statusText:r.statusText||'',responseText:r.responseText||'',responseHeaders:r.responseHeaders||''}}),
    onerror:()=>reply({id:job.id,error:'The userscript manager could not reach the service.'}),
    ontimeout:()=>reply({id:job.id,timeout:true,error:'The service request timed out.'})});}catch{reply({id:job.id,error:'The userscript manager rejected the service request before an HTTP response was received. [SLINK_BROWSER_REQUEST_FAILED]'});}
  });
 }
 // Installed only in the browser execution branch. Native PDA execution and
 // its scoped storage/HTTP objects are untouched.
 const prelude='globalThis.SLINK_PDA_BROWSER_TRANSPORT||=('+function(name){
  const pending=new Map();let sequence=0;
  document.addEventListener(name+':ack',event=>{let reply;try{reply=JSON.parse(String(event.detail||''));}catch{return;}const job=pending.get(reply.id);if(!job)return;if(reply.event==='click'){job.click?.();return;}clearTimeout(job.timer);pending.delete(reply.id);if(reply.error)(reply.timeout?job.options.ontimeout:job.options.onerror)?.({error:reply.error});else job.options.onload?.(reply.response);});
  const send=job=>document.dispatchEvent(new CustomEvent(name,{detail:JSON.stringify(job)}));
  return {
   request(options){const id=++sequence,job={options,timer:setTimeout(()=>{pending.delete(id);options.ontimeout?.();},31000)};pending.set(id,job);send({id,action:'http',method:options.method,url:options.url,headers:options.headers,data:options.data});return {abort(){clearTimeout(job.timer);pending.delete(id);}};},
   menu(title,click){const id=++sequence;pending.set(id,{click});send({id,action:'menu',title});},
   notify(options){const id=++sequence;pending.set(id,{click:options.onclick,timer:setTimeout(()=>pending.delete(id),Math.max(1000,Math.min(60000,Number(options.timeout)||12000))+1000)});send({id,action:'notify',options:{title:String(options.title||''),text:String(options.text||''),tag:options.tag,timeout:options.timeout,silent:options.silent}});}
  };
 }.toString()+')('+JSON.stringify(eventName)+');';
 const code='try {\n'+prelude+'\n'+source+'\ndocument.dispatchEvent(new CustomEvent('+JSON.stringify(executionEvent)+',{detail:JSON.stringify({ok:true})}));\n}catch(error){document.dispatchEvent(new CustomEvent('+JSON.stringify(executionEvent)+',{detail:JSON.stringify({ok:false,message:String(error.message||error)})}));}\n//# sourceURL=SLINK_PDA_Browser_Bundle.js';
 await new Promise((resolve,reject)=>{
  let node;const finish=error=>{clearTimeout(timer);document.removeEventListener(executionEvent,done);node?.remove?.();error?reject(error):resolve();};
  const done=event=>{let result;try{result=JSON.parse(String(event.detail||''));}catch{return;}finish(result.ok?null:Error('SLINK browser runtime failed: '+result.message));};
  const timer=setTimeout(()=>finish(Error('The userscript manager did not confirm runtime execution. [SLINK_BROWSER_EXECUTION_UNCONFIRMED]')),20000);
  document.addEventListener(executionEvent,done);
  try{Promise.resolve(add('script',{textContent:code})).then(element=>{node=element;if(!node)finish(Error('The userscript manager could not insert the SLINK runtime. [SLINK_BROWSER_EXECUTION_UNAVAILABLE]'));else node.remove?.();},finish);}catch(error){finish(error);}
 });
}
async function executeBundle(e){globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__={...globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__,launcherVersion:'0.4.318',distributionChannel:compiledManifestUrl.includes('/preview/')?'preview':'main',revision:e.revision};const t=document.getElementById(a),runtimeReady='true'===t?.dataset?.slinkReady;if(clearStartupFailureIfReady())return;t&&(t.dataset.slinkAddonsReady='false');const sources=['globalThis.__SLINK_PDA_ADDONS_READY__=false;'];if(!runtimeReady){startupMark('storage-start');const bootstrap=await startupPhase('bootstrap',()=>collectBootstrap(),8000);startupMark('storage-end');
if(bootstrap.storageBackend==='read-only'&&!e.runtimeSource.includes('SLINK_READ_ONLY_SNAPSHOT')){
 throw Object.assign(Error('Connect to download the SLINK recovery update.'),{startupPhase:'bootstrap',code:'SLINK_RECOVERY_UPDATE_REQUIRED'});
}
await waitForForeground();collectBootstrap.recoveryActive=false;const t='globalThis.__SLINK_PDA_BOOTSTRAP__='+JSON.stringify({...bootstrap,sourceRevision:e.revision,clientVersion:e.clientVersion})+';';sources.push(t+'\n'+e.runtimeSource.split('###PDA-APIKEY###').join(r)+'\n//# sourceURL=SLINK_PDA_Direct_Runtime.js\n')}e.addonSources.forEach((source,e)=>{sources.push(source.split('###PDA-APIKEY###').join(r)+'\n//# sourceURL=SLINK_PDA_Direct_Addon_'+(e+1)+'.js\n')}),sources.push(`globalThis.__SLINK_PDA_ADDONS_READY__=true;\n(() => {\nconst slinkReadyHost=document.getElementById(${JSON.stringify(a)});\nif(slinkReadyHost){
 slinkReadyHost.dataset.slinkAddonsReady='true';
 // Evaluation can finish after the launcher's readiness deadline.
 if(slinkReadyHost.dataset.slinkReady==='true')document.getElementById(${JSON.stringify(o)})?.remove();
}\n})();`),await startupPhase('bridge-evaluate',()=>async function(source){'function'==typeof globalThis.PDA_evaluateJavascript?await globalThis.PDA_evaluateJavascript(source):await executeBrowserSource(source)}(sources.join('\n;\n')),8000),await startupPhase('runtime-readiness',()=>waitUntilReady(),20000);startupMark('ready');}
let startupPhaseName='idle';
async function startupPhase(name,run,timeoutMs){
 const epoch=typeof visibilityEpoch==='number'?visibilityEpoch:0;
 startupPhaseName=name;const started=Date.now();let timer,unresolved=true;
 const operation=Promise.resolve().then(run);
 operation.then(()=>{unresolved=false;},()=>{unresolved=false;});
 try{return await Promise.race([operation,new Promise((_,reject)=>{timer=globalThis.setTimeout(()=>{
  const status=name==='bootstrap'?collectBootstrap.status:null;
  const record=status?.record;
  const queued=status?.lockState==='queued';
  const message=name==='bootstrap'?'PDA has not finished loading saved data'+(record?' ('+record+')':'')+'. '+(queued?'The settings lock is busy. Tap Retry.':'If PDA stays unresponsive, fully close and reopen PDA.'):name==='bridge-evaluate'?'PDA has not confirmed runtime execution. Reload this page before retrying.':'SLINK has not signalled runtime readiness. Reload this page before retrying.';
  reject(Object.assign(Error(message),{startupTimeout:true}));
  if(queued)status.cancelQueued?.();
 },timeoutMs);})]);}
 catch(error){
  if((name==='bridge-evaluate'&&error.name==='SyntaxError'||name==='runtime-readiness'&&!clearStartupFailureIfReady())&&launcherVisible()&&epoch===visibilityEpoch)
   error.confirmedRuntimeDefect=true;
  error.startupPhase=name;error.code=error.code||'SLINK_STARTUP_'+name.toUpperCase().replace(/-/g,'_')+'_FAILED';
  const previous=globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__||{},status=name==='bootstrap'?collectBootstrap.status:null;
  const bridgeAvailable=!!nativeStorage();
  let classification=error.code;
  if(status?.lockState==='queued')classification='SLINK_STORAGE_LOCK_WAIT';
  else if(name==='bootstrap'&&unresolved)classification=bridgeAvailable?'SLINK_STORAGE_NATIVE_STALLED':'SLINK_STORAGE_BROWSER_STALLED';
  const summary=error.startupTimeout||error.settingsFailure?error.message:name==='bootstrap'?'PDA could not read the '+(status?.record||'bootstrap')+' record. Reopen PDA and retry.':name==='bridge-evaluate'?'PDA could not start the verified SLINK runtime. Reopen this page and retry.':'SLINK did not finish initializing. Reopen this page and retry.';
  error.diagnostic={launcherVersion:previous.launcherVersion,distributionChannel:previous.distributionChannel,revision:previous.revision,startupAttemptId:previous.startupAttemptId,code:error.code,classification,startupPhase:name,
   bootstrapRecord:status?.record??null,nativeBridgeAvailable:bridgeAvailable,settingsFailure:error.settingsFailure,
   lastNativeOperationCategory:error.settingsFailure==='interface-unavailable'?null:
    name==='bootstrap'?(status?.category||'read'):name==='bridge-evaluate'?'javascript-evaluation':'readiness',
   storageLockWaitMs:status?.lockStarted?Date.now()-status.lockStarted:status?.lockWaitMs??null,
   startupStepElapsedMs:Date.now()-(status?.started??started),capabilityDiscoveryElapsedMs:status?.capabilityDiscoveryElapsedMs??null,
   lockAcquisitionStatus:status?.lockState,lockOwnerInstance:status?.lockOwner?.instance,lockOwnerCategory:status?.lockOwner?.category,
   lockOperationId:status?.lockOwner?.id,lockClientId:status?.lockClientId,
   pendingStorageOperationCount:nativeStorage.bridgeState?.durable.length||0,
   nativeBridgeMethod:nativeStorage.bridgeState?.active?.method,
   nativeBridgeOperationElapsedMs:nativeStorage.bridgeState?.active?.started?Date.now()-nativeStorage.bridgeState.active.started:null,
   storageBackend:collectBootstrap.backend, pageVisibility:globalThis.document?.visibilityState,
   outstandingOperationUnresolved:unresolved&&status?.lockState!=='queued',summary};
  globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__=error.diagnostic;
  if(!error.startupTimeout)error.message=summary;
  throw error;
 }finally{globalThis.clearTimeout(timer);}
}
function startupMark(phase){try{globalThis.performance?.mark?.('slink-pda:'+phase);}catch{}}
const updateHint=f+':pending',updateCheck=f+':checked',rejectedRevision=f+':rejected';

const sessionGet=k=>{try{return globalThis.sessionStorage?.getItem(k)||'';}catch{return '';}};
const sessionSet=(k,v)=>{try{if(v)globalThis.sessionStorage?.setItem(k,v);else globalThis.sessionStorage?.removeItem(k);}catch{}};
function boundStartup(task,ms){let timer;return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Optional startup cache timed out.')),ms);})]).finally(()=>clearTimeout(timer));}
async function stageDigest(text){
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
const runtimeDigestPattern=/^[a-f0-9]{64}$/;
const runtimeIndexUrl=compiledManifestUrl+'?slink-working=2';
const runtimeBodyUrl=release=>compiledManifestUrl+'?slink-code='+release;
const browserRuntimeCache='slink-pda-working-runtimes-v2';
let workingCacheOpen;
const workingCache=()=>workingCacheOpen||=globalThis.caches.open(browserRuntimeCache);
const releasePattern=/^sha256-[a-f0-9]{64}$/;
const noticeUrl=compiledManifestUrl+'?slink-recovery=1';
async function readNotice(cache){
 const stored=await cache.match(noticeUrl);
 if(!stored)return null;
 try{
  const {failed,target,reason,at,pending}=JSON.parse(await stored.text());
  if(typeof target==='string'&&releasePattern.test(target)&&typeof failed==='string'&&releasePattern.test(failed)&&['syntax','timeout','cache','download'].includes(reason)&&Number.isSafeInteger(at))
   return {failed,target,reason,at,pending:pending===true};
 }catch{}
 return null;
}
async function saveNotice(event,clear=false){
 await cacheOperation(async()=>{
  const cache=await workingCache();
  const write=async()=>{
   if(clear){
    const prior=await readNotice(cache);
    if(prior?.at!==event.at||prior.failed!==event.failed)return;
   }
   await cache.put(noticeUrl,new Response(JSON.stringify({...event,pending:!clear})));
  };
  const locks=globalThis.navigator?.locks;
  if(locks?.request)await locks.request('slink-pda-runtime-cache-v1',write);else await write();
 });
}
function offerRecovery(event,bundle,index){
 const restored=runtimeIdentity(bundle.manifest);
 if(!event?.pending||event.target!==restored||restored===event.failed||!releasePattern.test(restored)||document.getElementById('slink-recovery-notice'))return;
 const ua=globalThis.navigator?.userAgent||'';
 const report=JSON.stringify({platform:'pda',reason:event.reason,failed:event.failed,restored,host:DIST_LAUNCHER_VERSION,
  at:event.at,readyAt:Date.now(),engine:Number(/Chrome\/(\d{1,4})/.exec(ua)?.[1]||0),previous:!!index.previous,os:Number(/Android (\d{1,3})/.exec(ua)?.[1]||0)},null,2);
 const card=document.createElement('section');
 card.id='slink-recovery-notice';card.setAttribute('role','dialog');card.setAttribute('aria-label','SLINK recovered');
 card.style.cssText='position:fixed;bottom:12px;left:3%;width:94%;max-width:420px;box-sizing:border-box;max-height:80vh;overflow:auto;background:#111820;color:white;border:1px solid #21c8de;padding:14px;border-radius:10px;z-index:2147483647;font:15px/1.4 sans-serif';
 function add(tag,text){
  const el=document.createElement(tag);el.textContent=text;card.appendChild(el);return el;
 }
 function action(label,fn){
  const el=add('button',label);el.type='button';el.style.cssText='padding:10px;margin:4px;color:white;background:#16435a;border:1px solid #21c8de;border-radius:6px';
  el.addEventListener('click',e=>{if(e.isTrusted)fn();});return el;
 }
 add('div','SLINK recovered. Version '+event.failed.slice(7,17)+' failed. Returned to the last working version '+restored.slice(7,17)+'.');
 const status=add('div','Share diagnostics with SLINK for review? No account details, keys or page content are included.');
 const close=action('Dismiss',()=>{card.remove();void saveNotice(event,true);});
 const review=action('Review report',()=>{
  review.remove();
  const preview=add('pre',report);preview.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;color:white';
  action('Copy report',async()=>{
   try{await navigator.clipboard.writeText(report);status.textContent='Copied.';}catch{status.textContent='Select the report to copy it.';}
  });
  const send=action('Send report',async()=>{
   if(send.disabled)return;
   send.disabled=close.disabled=true;
   status.textContent='Sending…';
   try{
    const result=await boundStartup((async()=>{
     const response=await fetch('https://slinkcontributionworker.richard-johnson554.workers.dev/api/runtime-recovery/v1',{
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{'Content-Type':'application/json'},body:report});
     if(response.status!==201)throw Error();
     return (await response.json()).receipt;
    })(),12000);
    if(typeof result!=='string'||!/^[a-f0-9]{16}$/.test(result))throw Error();
    status.textContent='Sent for review · '+result;send.remove();close.textContent='Done';
    void saveNotice(event,true);
   }catch{status.textContent='Delivery unconfirmed. Retry or copy the report.';send.disabled=false;}
   finally{close.disabled=false;}
  });
 });
 document.body.appendChild(card);
}
async function readRuntimeIndex(cache){
 const response=await cache.match(runtimeIndexUrl);
 if(!response)return {};
 const text=await response.text();
 let value;
 try{value=JSON.parse(text);}catch{return {};}
 const index=Object.fromEntries(['active','previous'].filter(key=>releasePattern.test(value?.[key])).map(key=>[key,value[key]]));
 if(Number.isSafeInteger(value?.floor))index.floor=value.floor;
 if(index.active&&value?.entry?.releaseId===index.active)index.entry=value.entry;
 return index;
}
async function verifyWorkingRuntime(entry,release){
 let manifest;
 try{manifest=parseDistributionManifest(JSON.stringify(entry?.manifest));}catch{return null;}
 if(manifest.mobile){
  if(manifest.releaseId!==release||entry.releaseId!==release||entry.revision!==manifest.revision)return null;
  try{return await mobileBundle(manifest,await mobileDescriptor(manifest),entry.parts);}catch{return null;}
 }
 if(manifest.releaseId!==release||entry.releaseId!==release||entry.revision!==manifest.revision||
    !Array.isArray(entry.parts)||entry.parts.length!==manifest.bundles.length)return null;
 const encoder=new TextEncoder(),runtime=[],addons=[];
 for(const [index,descriptor] of manifest.bundles.entries()){
  const source=entry.parts[index];
  if(typeof source!=='string'||encoder.encode(source).byteLength!==descriptor.bytes||
     await stageDigest(source)!==descriptor.sha256)return null;
  (descriptor.kind==='runtime'?runtime:addons).push(source);
 }
 const runtimeSource=runtime.join(''),signature=await stageDigest([runtimeSource,...addons].join('\n;\n'));
 if('sha256-'+signature!==manifest.revision)return null;
 const bundle={schema:1,manifest,revision:manifest.revision,
  storageProtocol:manifest.storageProtocol,clientVersion:manifest.clientVersion,signature,runtimeSource,addonSources:addons};
 return validBundle(bundle)?bundle:null;
}
async function readWorkingRuntime(cache,release){
 const response=await cache.match(runtimeBodyUrl(release));
 if(!response)return null;
 let entry;
 try{entry=JSON.parse(await response.text());}catch{return null;}
 return verifyWorkingRuntime(entry,release);
}
async function findWorkingRuntime(index){
 return cacheOperation(async()=>{
  if(index.entry){
   const bundle=await verifyWorkingRuntime(index.entry,index.active);
   if(bundle)return bundle;
  }
  const cache=await workingCache();
  for(const release of new Set([index.active,index.previous])){
   if(!releasePattern.test(release))continue;
   const bundle=await readWorkingRuntime(cache,release);
   if(bundle)return bundle;
  }
  return null;
 },2000);
}
async function publishWorkingRuntime(bundle,observed){
 const lock=globalThis.navigator?.locks;
 if(cacheUnavailable||!globalThis.caches)return;
 const manifest=bundle.manifest,release=manifest.releaseId;
 const parts=bundle.mobileRevision?[bundle.runtimeSource,...bundle.addonSources]:cachedDistributionParts(bundle,manifest.bundles.filter(part=>part.kind==='runtime').length);
 const entry={releaseId:release,revision:manifest.revision,manifest,parts};
 const floor=Math.max(observed.floor||0,bundle.mobileRevision||0);
 if(bundle.mobileRevision&&bundle.mobileRevision<floor)return;
 if(!lock?.request){
  // Publish the complete verified entry atomically on WebViews without Web Locks.
  await cacheOperation(async()=>{
   const cache=await workingCache(),current=await readRuntimeIndex(cache);
   if(cacheUnavailable||!launcherVisible()||current.active!==observed.active||!await verifyWorkingRuntime(entry,release))return;
   if(current.floor>floor)return;
   if(current.entry&&current.active!==release&&await verifyWorkingRuntime(current.entry,current.active))
    await cache.put(runtimeBodyUrl(current.active),new Response(JSON.stringify(current.entry)));
   const previous=current.active&&current.active!==release&&await readWorkingRuntime(cache,current.active)?current.active:current.previous;
   await cache.put(runtimeIndexUrl,new Response(JSON.stringify({active:release,entry,previous,floor})));
   if(current.previous&&current.previous!==previous&&current.previous!==release)await cache.delete(runtimeBodyUrl(current.previous));
   const saved=await readRuntimeIndex(cache);
   await verifyWorkingRuntime(saved.entry,release);
  },2500);
  return;
 }
 // Reuse the existing cache-only lock. A timed-out put keeps this lock until it settles.
 await cacheOperation(()=>lock.request('slink-pda-runtime-cache-v1',async()=>{
  if(cacheUnavailable||!launcherVisible())return;
  const cache=await workingCache(),current=await readRuntimeIndex(cache);
  if(cacheUnavailable||current.active!==observed.active)return;
  if(current.active===release&&await readWorkingRuntime(cache,release))return;
  if(cacheUnavailable)return;
  await cache.put(runtimeBodyUrl(release),new Response(JSON.stringify(entry)));
  if(cacheUnavailable||!await readWorkingRuntime(cache,release)||cacheUnavailable)return;
  if(current.floor>floor)return;
  if(current.entry&&current.active!==release&&await verifyWorkingRuntime(current.entry,current.active))
   await cache.put(runtimeBodyUrl(current.active),new Response(JSON.stringify(current.entry)));
  const previous=current.active&&current.active!==release&&await readWorkingRuntime(cache,current.active)?current.active:current.previous;
  await cache.put(runtimeIndexUrl,new Response(JSON.stringify({active:release,previous,floor})));
  if((await readRuntimeIndex(cache)).active!==release)return;
  const retained=runtimeBodyUrl(release);
  const prefix=runtimeBodyUrl('');
  for(const request of await cache.keys()){
   if(request.url.startsWith(prefix)&&releasePattern.test(request.url.slice(prefix.length))&&request.url!==retained&&request.url!==runtimeBodyUrl(previous)){
    await cache.delete(request.url);
   }
  }
 }),2500);
}
// A format upgrade can have the same compiled revision as its fallback.
function runtimeIdentity(manifest){
 return manifest?.mobile?manifest.releaseId:manifest?.revision;
}
function alreadyLoaded(manifest,bundle){
 return manifest.revision===bundle?.revision&&(!manifest.mobile||!!bundle.mobileRevision);
}
async function stageUpdate(current){
 const now=Date.now();
 if(!launcherVisible()||now-(Number(sessionGet(updateCheck))||0)<300000)return;
 sessionSet(updateCheck,String(now));
 try{
  const manifest=await readSourceManifest(4000);
  if(!launcherVisible()||alreadyLoaded(manifest,current)||runtimeIdentity(manifest)===sessionGet(rejectedRevision))return;
  if(!cacheUnavailable&&globalThis.caches)await fetchBundle(manifest,current);
  sessionSet(updateHint,JSON.stringify({from:current.revision,manifest}));
 }catch(error){distRecovery(error,current,'verified','already-running');}
}
let retryBundle;
function loadRuntime(force=false){
 if(w)return w;
 if(clearStartupFailureIfReady())return;
 if(!launcherVisible()){
  deferredStart=true;deferredForce||=force;
  globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__={launcherVersion:DIST_LAUNCHER_VERSION,startupPhase:'deferred',...distSnapshot()};
  return;
 }
 const startupAttemptId=globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random();
 w=(async()=>{
  globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__={startupAttemptId,launcherVersion:DIST_LAUNCHER_VERSION,distributionChannel:compiledManifestUrl.includes('/preview/')?'preview':'main',startupPhase:'cache-read'};
  const index=await cacheOperation(async()=>readRuntimeIndex(await workingCache()))||{};
  let notice=await cacheOperation(async()=>readNotice(await workingCache()));
  const quarantine=notice&&['syntax','timeout'].includes(notice.reason);
  if(quarantine)sessionSet(rejectedRevision,notice.failed);
  const recovering=Boolean(retryBundle);
  let cached=retryBundle||await findWorkingRuntime(index);
  const rejected=quarantine?notice.failed:sessionGet(rejectedRevision);
  if(!force&&rejected&&runtimeIdentity(cached?.manifest)===rejected){
   cached=index.previous&&index.previous!==cached.manifest.releaseId?await cacheOperation(async()=>readWorkingRuntime(await workingCache(),index.previous),2000):null;
   if(runtimeIdentity(cached?.manifest)===rejected)cached=null;
  }
  let staged;
  try{
   const hint=JSON.parse(sessionGet(updateHint));
   if(hint.from===cached?.revision)staged=parseDistributionManifest(JSON.stringify(hint.manifest));
  }catch{}
  const retry=sessionGet(g);
  const cacheCheck=cached?'verified':cacheUnavailable?'browser-cache-unavailable':index.active?'verification-failed':'unavailable';
  let selected=cached,downloadError,attempted;
  if(retry)sessionSet(g,'');
  // Older runtimes can write browser settings outside the launcher bridge.
  // Refresh them once, retaining their offline path for healthy native reads.
  const needsGuard=cached&&!cached.runtimeSource.includes('SLINK_READ_ONLY_SNAPSHOT');
  if(needsGuard)staged=null;
  if(!retryBundle&&(!cached||needsGuard||!retry&&(force||staged&&!alreadyLoaded(staged,cached)))){
   try{
    await waitForForeground();
    const manifest=!force&&staged||await readSourceManifest();
    if(!force&&runtimeIdentity(manifest)===rejected)throw Error('The current SLINK release did not start on the last attempt.');
    attempted=runtimeIdentity(manifest);
    selected=alreadyLoaded(manifest,cached)?cached:await fetchBundle(manifest,cached);
   }catch(error){
    if(error.code==='SLINK_STARTUP_DEFERRED'||!launcherVisible()){
     deferredStart=true;deferredForce||=force;
     globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__.startupPhase='deferred';
     return;
    }
    downloadError=error;
    if(!cached){distRecovery(error,null,cacheCheck,'unavailable');return showFailure(error);}
   }
  }
  try{
   await waitForForeground();
   await executeBundle(selected);
  }catch(error){
   if(error.startupPhase==='bootstrap'){
    observeStartupCapability('bootstrap-failed');
    retryBundle=selected;
   }
   else if(cached&&runtimeIdentity(cached.manifest)!==runtimeIdentity(selected.manifest)){sessionSet(updateHint,'');sessionSet(updateCheck,String(Date.now()));}
   if(downloadError)distRecovery(downloadError,cached,cacheCheck,'failed',error);
   if(error.confirmedRuntimeDefect===true&&cached===selected&&index.previous&&index.active===selected.manifest.releaseId&&!retry){
    cached=await cacheOperation(async()=>readWorkingRuntime(await workingCache(),index.previous),2000);
   }
   if(cached&&runtimeIdentity(cached.manifest)!==runtimeIdentity(selected.manifest)&&error.confirmedRuntimeDefect===true&&!retry){
    await saveNotice({failed:runtimeIdentity(selected.manifest),target:runtimeIdentity(cached.manifest),reason:error.startupPhase==='bridge-evaluate'?'syntax':'timeout',at:Date.now()});
    sessionSet(rejectedRevision,runtimeIdentity(selected.manifest));sessionSet(updateHint,'');sessionSet(g,'1');
    if(sessionGet(g)==='1'){globalThis.location.reload();return;}
   }
   return showFailure(error);
  }
  retryBundle=null;
  sessionSet(updateHint,'');
  if(force&&runtimeIdentity(selected.manifest)===sessionGet(rejectedRevision))sessionSet(rejectedRevision,'');
  if(force&&notice?.failed===runtimeIdentity(selected.manifest)){
   await cacheOperation(async()=>(await workingCache()).delete(noticeUrl));
   notice=null;
  }
  if(selected===cached){
   const failed=downloadError&&attempted||index.previous&&index.previous===cached.manifest.releaseId&&index.active;
   if(failed&&failed!==runtimeIdentity(cached.manifest)&&failed!==notice?.failed&&!quarantine){
    notice={failed,target:runtimeIdentity(cached.manifest),reason:downloadError?'download':'cache',at:Date.now(),pending:true};
    await saveNotice(notice);
   }
   try{offerRecovery(notice,cached,index);}catch{}
  }
  if(downloadError){distRecovery(downloadError,cached,cacheCheck,'succeeded');return;}
  if(recovering||selected!==cached){
   sessionSet(updateCheck,String(Date.now()));
   void publishWorkingRuntime(selected,index);
  }else void stageUpdate(selected);
 })().finally(()=>{w=null;if(deferredStart&&launcherVisible())resumeLauncher();});
 return w;
}
if(typeof distStart==='function'&&!distStart())return;
collectBootstrap.backend='read-only';
collectBootstrap.recoveryActive=true;
!function(){let e=Promise.resolve();const resident=globalThis.__SLINK_PDA_STORAGE_BRIDGE__;if(resident?.protocol===1&&resident.document===document&&resident.channel===m)return;
let storagePaused=false,nativeOutstanding=false,storageReadFailure='';
const storageLabel=()=>nativeStorage()?"PDA's native storage":"The userscript's storage";
const pausedStorageError=()=>new Error(storageLabel()+(nativeOutstanding
 ? " is still not responding. Further saves are paused, not queued. Keep this page open; retry local saving only after storage responds. [SLINK_STORAGE_NATIVE_STALLED]"
 : " failed. Automatic saves are paused; your changes remain on this page. Use Retry saving local changes in Access to try again. [SLINK_STORAGE_PAUSED]")+(storageReadFailure?' '+storageReadFailure:''));
function runStorageJob(run){
 if(storagePaused)return Promise.reject(pausedStorageError());
 nativeOutstanding=true;storageReadFailure='';
 const operation=Promise.resolve().then(run);
 return new Promise((resolve,reject)=>{
  let expired=false;
  const timer=setTimeout(()=>{
   expired=true;storagePaused=true;
   reject(new Error(storageLabel()+" did not complete this save within 25 seconds. Further saves are paused, not queued. [SLINK_STORAGE_NATIVE_TIMEOUT]"));
  },25000);
  operation.then(value=>{
   clearTimeout(timer);nativeOutstanding=false;
   if(expired)storagePaused=false;
   resolve(value);
  },error=>{
   clearTimeout(timer);nativeOutstanding=false;
   const readContext=String(error?.message||error).match(/\[SLINK_NATIVE_(?:READ|RECOVERY):[^\]]*\]/g);
   if(error?.nativeQuota)storageReadFailure=error.message;
   else if(readContext)storageReadFailure=readContext.join(' ');
   if(expired||/type ['"]Null['"] is not a subtype of type ['"]String['"]|QuotaExceeded|quota exceeded|Row too big|SLINK_STORAGE_ROW_TOO_LARGE|SLINK_STORAGE_AUTORECOVERY_FAILED/i.test(String(error?.message||error)))storagePaused=true;
   reject(error);
  });
 });
}
const acknowledge=(payload,e,t='',value,phase)=>{try{document.dispatchEvent(new CustomEvent(m+':ack',{detail:JSON.stringify({id:payload.id,ok:e,backend:nativeStorage()?'pda':'browser',error:t,value:value,phase:phase})}))}catch{}};document.addEventListener(m,event=>{let payload;try{payload=JSON.parse(String(event?.detail||''))}catch{return}if(isRecord(payload)&&payload.action==='diagnose'&&typeof payload.id==='string'){
 const reply=report=>document.dispatchEvent(new CustomEvent(m+':diagnostic',{detail:JSON.stringify({id:payload.id,report})}));
 if(nativeOutstanding||nativeStorage.bridgeState?.active){reply({nativeAvailable:!!nativeStorage(),status:'operation-still-pending'});return;}
 const store=nativeStorage();if(!store){reply({nativeAvailable:false});return;}
 void store.diagnose().then(reply,()=>reply({nativeAvailable:true,status:'diagnostic-failed'}));return;
}if(isRecord(payload)&&['recover-settings','reset-settings'].includes(payload.action)&&typeof payload.id==='string'){
 const reply=(ok,error='',result=null)=>document.dispatchEvent(new CustomEvent(m+':recovered',{detail:JSON.stringify({id:payload.id,ok,error,result})}));
 if(collectBootstrap.recoveryActive||collectBootstrap.backend==='read-only'){reply(false,'Settings must be reconciled before recovery can change native records.');return;}
 if(nativeOutstanding){reply(false,'A native save is still pending. Recovery cannot run concurrently.');return;}
 const store=nativeStorage();if(!store){reply(false,'Native storage is unavailable.');return;}
 nativeOutstanding=true;
 // Join the existing queue, including jobs already waiting when recovery began.
 e=e.catch(()=>{}).then(()=>payload.action==='reset-settings'?store.resetSettings(payload.value,payload.confirmed):store.recoverSettings(payload.value,payload.confirmed)).then(result=>{storagePaused=false;storageReadFailure='';reply(true,'',result);},error=>{reply(false,String(error?.message||error));}).finally(()=>{nativeOutstanding=false;});return;
}
 async function applyStoragePayload(payload,store){
  if(payload.key===u)return targetJournal(payload.value,store);
  if(payload.remove){
   if(store){
    if(typeof store.delete!=='function')throw Error('Storage delete unavailable.');
    await store.delete(payload.key);
   }else{
    if(typeof globalThis.GM_deleteValue!=='function')throw Error('Storage delete unavailable.');
    await globalThis.GM_deleteValue(payload.key);
   }
   try{globalThis.localStorage?.removeItem(s);}catch{}
   return;
  }
  const current=await gmRead(payload.key,null,store);
  if(payload.key===i&&Number(current?.checkedAt||0)>Number(payload.value?.checkedAt||0))return;
  let value=payload.value;
  if(payload.key===n&&isRecord(current)&&isRecord(payload.base)){
   const settings=mergeChanges(payload.base.settings,value.settings,current.settings||{});
   const targetList=mergeChanges(payload.base.targetList,value.caches?.targetList||{},current.caches?.targetList||{});
   const latest=savedAt(current)>savedAt(value)?current:value;
   value={...latest,settings,caches:{...latest.caches,targetList},_savedAt:Math.max(savedAt(current),savedAt(value))+1};
  }else if(savedAt(current)>savedAt(value))return;
  if(payload.base?.protected&&current)for(const key of Object.keys(payload.base.protected)){
   value[key]=mergeChanges(payload.base.protected[key],payload.value[key],Object.hasOwn(current,key)?current[key]:value[key]);
  }
  if(store&&payload.key===n){
   const migrated=await persistStockCatalog(value,current,payload.value);
   if(migrated){
    value=migrated;
    // A cache-only save can finish after IndexedDB commits. Comparing the
    // full durable payload still sends migration and ordinary edits to PDA.
    if(isRecord(current)&&JSON.stringify({...current,_savedAt:0})===JSON.stringify({...value,_savedAt:0}))return;
   }
  }
  await gmWrite(payload.key,value,store);
  if(payload.key===n){
   const warning=writeMirror(value);
   try{document.dispatchEvent(new CustomEvent(m+':mirror-status',{detail:JSON.stringify({warning})}));}catch{}
  }
 }
 if(isRecord(payload)&&payload.action==='retry'){
  if(!nativeOutstanding)storagePaused=false;
  return;
 }
 if(!isRecord(payload)||!d.has(payload.key)||(payload.remove&&payload.key!==n)||(!payload.remove&&!isRecord(payload.value)))return;
 if(storagePaused){acknowledge(payload,false,pausedStorageError().message);return;}
 if(payload.protocol===2)acknowledge(payload,false,'',undefined,'queued');
 e=e.catch(()=>{}).then(()=>runStorageJob(async()=>{
  if(payload.protocol===2)acknowledge(payload,false,'',undefined,'working');
  const native=nativeStorage();
  const backend=collectBootstrap.backend;
  if(collectBootstrap.recoveryActive||backend==='read-only'||backend==='pda'&&!native||backend==='browser'&&native){
   throw Error('PDA storage availability changed. Keep this page open to preserve pending changes, then reopen SLINK when PDA responds. [SLINK_STORAGE_BACKEND_CHANGED]');
  }
  return native?native.transaction(store=>applyStoragePayload(payload,store),'user-save'):applyStoragePayload(payload,null);
 })).then(value=>acknowledge(payload,true,'',value),error=>acknowledge(payload,false,String(error?.message||error?.code||'Storage write failed')));
});Object.defineProperty(globalThis,'__SLINK_PDA_STORAGE_BRIDGE__',{value:Object.freeze({protocol:1,document,channel:m}),configurable:true});}(),await loadRuntime()})();
