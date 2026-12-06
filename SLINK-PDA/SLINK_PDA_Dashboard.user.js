// ==UserScript==
// @name         SLINK PDA Dashboard
// @namespace    Considious [3853023]
// @version      0.4.308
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
// @connect      slink-chat-central-test.richard-johnson554.workers.dev
// @connect      slink-faction-node-46978-test.richard-johnson554.workers.dev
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
// @run-at       document-start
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
if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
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
function showFailure(error){
 if(clearStartupFailureIfReady())return;
 const raw=error?.diagnostic;
 const fields=['code','classification','summary','launcherVersion','releaseId','revision','bundle','expectedBytes',
  'transport','attempt','elapsedMs','httpStatus','verifiedBundles','totalBundles','cachedRuntimeAvailable',
  'fallbackOrRetryAttempted','startupPhase','bootstrapRecord','nativeBridgeAvailable','storageLockWaitMs',
  'startupAttemptId','lockAcquisitionStatus','lockOwnerInstance','lockOwnerCategory','lockOperationId',
  'lockClientId','pendingStorageOperationCount','nativeBridgeMethod','nativeBridgeOperationElapsedMs',
  'storageBackend','pageVisibility','lastNativeOperationCategory','nativeOperationElapsedMs',
  'outstandingOperationUnresolved','distributionChannel','runtimeRevision','transportAttempts',
  'revisionRejectionReason','hostname','pathname','connectCspViolation','transportAvailability',
  'nativeBridgeReadiness','lifecycle','pdaVersion','platform','cacheCheck','cachedRuntimeRecoveryAttempted',
  'cachedRuntimeRecoveryResult','cachedRuntimeRecoveryFailure','distributionRecovery'];
 const diagnostic={
  code:'SLINK_RUNTIME_LOAD', failedAt:new Date().toISOString(),
  launcherVersion:'0.4.308',distributionChannel:'main',
  distributionManifest:{hostname:new URL(compiledManifestUrl).hostname,pathname:new URL(compiledManifestUrl).pathname},
  ...(typeof distSnapshot==='function'?distSnapshot():{})
 };
 for(const field of fields)if(raw?.[field]!==undefined)diagnostic[field]=raw[field];
 diagnostic.message=distSanitize(error)||'Unknown startup error';
 const distribution=diagnostic.distributionRecovery||diagnostic;
 const manifest=distribution.code==='SLINK_DIST_MANIFEST_FAILED';
 const reason=diagnostic.classification||diagnostic.code;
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
   'native-metadata-unavailable':'native metadata could not be read'};
  const recoveryLabels={'succeeded':'fallback started','failed':'fallback failed','already-running':'runtime already running',
   'unavailable':'fallback could not start'};
  lines.push('Cached runtime: '+(cacheLabels[distribution.cacheCheck]||'unknown')+
   (recoveryLabels[distribution.cachedRuntimeRecoveryResult]?' · '+recoveryLabels[distribution.cachedRuntimeRecoveryResult]:''));
 }
 if(diagnostic.bootstrapRecord)lines.push('Startup record '+diagnostic.bootstrapRecord+
  (diagnostic.outstandingOperationUnresolved?' · native operation still pending':''));
 lines.push('Launcher '+diagnostic.launcherVersion+' · '+reason);
 const title=manifest&&diagnostic===distribution?'SLINK could not reach the distribution manifest.':
  diagnostic.bundle?'Could not load '+diagnostic.bundle+'. '+diagnostic.message:diagnostic.message;
 const advice=diagnostic.bootstrapRecord&&diagnostic.outstandingOperationUnresolved?'Return to this Torn tab and let the pending storage call finish before retrying.':
  manifest?'Check the connection and return to the active Torn tab before retrying.':'Tap Retry to try loading SLINK again.';
 console.error('SLINK PDA runtime failed to load:',diagnostic);
 document.getElementById(o)?.remove();
 const panel=document.createElement('section');
 panel.id=o;
 panel.setAttribute('aria-label','SLINK startup error');
 panel.style.cssText='position:fixed;right:10px;bottom:36px;z-index:2147483647;box-sizing:border-box;width:min(480px,calc(100vw - 20px));max-height:65vh;overflow:auto;padding:12px;border:2px solid #9c3939;border-radius:8px;background:#21191b;color:#fff;font:13px/1.4 system-ui;overflow-wrap:anywhere';
 const heading=document.createElement('strong');heading.textContent=title;heading.setAttribute('role','alert');
 const report=document.createElement('div');report.style.cssText='white-space:pre-wrap;margin:8px 0';report.textContent=lines.join('\n');
 const help=document.createElement('p');help.textContent=advice;help.style.margin='8px 0';
 const retry=document.createElement('button');retry.type='button';retry.id='slink-pda-runtime-retry';retry.textContent='Retry';
 retry.addEventListener('click',()=>{panel.remove();return loadRuntime(true);});
 const copy=document.createElement('button');copy.type='button';copy.id='slink-pda-runtime-diagnostic-copy';copy.textContent='Copy report';
 copy.style.marginInlineStart='8px';
 const selectable=document.createElement('textarea');selectable.hidden=true;selectable.readOnly=true;
 selectable.setAttribute('aria-label','Startup diagnostics');selectable.rows=6;
 selectable.style.cssText='box-sizing:border-box;width:100%;margin-top:6px';
 let cloudflareCheck;
 copy.addEventListener('click',async()=>{
  if(copy.disabled)return;
  copy.disabled=true;retry.disabled=true;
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
  }finally{retry.disabled=false;copy.disabled=false;}
 });
 for(const element of [heading,report,help,retry,copy])panel.appendChild(element);
 panel.appendChild(selectable);
 (document.body||document.documentElement).appendChild(panel);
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
 readPersistedData.failed=false;readPersistedData.warning=null;
 const saved=browserRecord(s),mirror=isRecord(saved?.data)?saved.data:saved;
 async function read(store){
  try{
   const primary=await gmRead(n,null,store);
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
  if((store&&(readPersistedData.failed||hasData(mirror)))||(nativeExpected&&!store)){
   readPersistedData.backend='read-only';
   readPersistedData.warning||='PDA settings are unavailable. Reopen this page after PDA responds to enable saving.';
   return isRecord(mirror)?mirror:{};
  }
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
 const step=async(label,run)=>{
  collectBootstrap.status={record:label,started:Date.now(),pending:true};
  try{return await run();}finally{collectBootstrap.status.pending=false;}
 };
 const task=(async()=>{
  // PDA uses a shared native bridge. Avoid overlapping these startup requests.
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
  // Public stock definitions are disposable. Use the IndexedDB result when
  // it arrives during startup and let Alerts refresh missing data later.
  let catalog;
  if(native){
   collectBootstrap.stockCatalogRead??=stockCatalogTransaction().catch(()=>null).finally(()=>{collectBootstrap.stockCatalogRead=null;});
   void collectBootstrap.stockCatalogRead.then(cached=>{catalog=cached;});
  }
  const nativeData=await step('settings',()=>readPersistedData(native,expected));
  collectBootstrap.backend=readPersistedData.backend;
  const readableStore=readPersistedData.backend==='read-only'?null:native;
  const stats=await step('battle stats',()=>gmRead(i,null,readableStore));
  let targets;
  try{targets=await step('targets',()=>readPersistedData.backend==='read-only'?{ops:[],error:'Targets are unavailable until PDA storage returns.'}:targetJournal({},native));if(readPersistedData.failed&&!targets.ops.some(row=>row.kind==='migration'))throw Error('Legacy target storage could not be read.');}
  catch{targets={ops:[],error:'Target storage is unavailable. Reload to retry; saved targets have not been changed.'};}
  const localStats=browserRecord(i);
  const ownStats=[stats,localStats,nativeData?.caches?.ownBattleStats].filter(value=>isRecord(value)&&Number(value.total)>0).sort((a,b)=>Number(b.checkedAt||0)-Number(a.checkedAt||0))[0]||null;
  const ui=await step('window preferences',()=>gmRead(l,{},readableStore));
  const snoozes=await step('alert snoozes',()=>gmRead(c,{},readableStore));
  const data=catalog?hydrateStockCatalog(nativeData,catalog):nativeData;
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
 const bridgeState=nativeStorage.bridgeState||={durable:[],cache:[],active:null};
 const bridgeLocks=globalThis.navigator?.locks;
 function pumpBridge(){
  if(bridgeState.active)return;
  const job=bridgeState.durable.shift()||bridgeState.cache.shift();
  if(!job)return;
  bridgeState.active=job;
  const run=()=>{
   if(job.priority==='cache'&&globalThis.document?.visibilityState==='hidden')throw Error('Optional native runtime work deferred.');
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
 function bridgeCall(priority,method,args){
  if(priority==='cache'&&(globalThis.document?.visibilityState==='hidden'||bridgeState.cache.length)){
   return Promise.reject(Error('Optional native runtime work deferred.'));
  }
  return new Promise((resolve,reject)=>{
   bridgeState[priority].push({method,priority,args,bridge,resolve,reject});
   pumpBridge();
  });
 }
 const methods=['get','getMany','loadAll','list','usage','set','setMany','delete'].filter(method=>typeof bridge[method]==='function');
 const adapter=priority=>Object.fromEntries(methods.map(method=>[method,(...args)=>bridgeCall(priority,method,args)]));
 const store=adapter('durable'),cacheStore=adapter('cache');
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
   if(!isRecord(values))throw Error('PDA returned an unreadable storage result.');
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
     if(!isRecord(values))throw Error('PDA returned an unreadable storage result.');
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
   runtimeCache:{
    get:k=>cacheStore.get(k,null),
    getMany:typeof cacheStore.getMany==='function'?keys=>cacheStore.getMany(keys):null,
    set:(k,value)=>withNativeQuota('runtime cache metadata write',()=>cacheStore.set(k,value)),
    setMany:typeof cacheStore.setMany==='function'?values=>withNativeQuota('runtime cache segment write',()=>cacheStore.setMany(values)):null,
    list:typeof cacheStore.list==='function'?()=>cacheStore.list():null,
    usage:typeof cacheStore.usage==='function'?()=>cacheStore.usage():null,
    delete:typeof cacheStore.delete==='function'?k=>cacheStore.delete(k):null,
    // Keep cache metadata transactions separate from settings. Bridge calls still serialize.
    lock:globalThis.navigator?.locks?.request?run=>globalThis.navigator.locks.request('slink-pda-runtime-cache-v1',run):null
   },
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
const DIST_LAUNCHER_VERSION='0.4.308';
const distInFlight=new Map();
const manifestInFlight=new Map();
let distReadyPromise,distReadyState='unavailable',distResumed=false,distLastPolicyViolation=-Infinity;
function distStart(){
 const key='__SLINK_PDA_DISTRIBUTION_DOCUMENT__';
 if(globalThis[key]===globalThis.document)return false;
 globalThis[key]=globalThis.document;
 globalThis.addEventListener?.('pageshow',event=>{if(event.persisted)distResumed=true;});
 globalThis.document?.addEventListener?.('securitypolicyviolation',event=>{
  if(distPolicyMatch(event,compiledManifestUrl))distLastPolicyViolation=Date.now();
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
 const storage=typeof PDA_storage==='undefined'?globalThis.PDA_storage:PDA_storage;
 const tab=globalThis.__tornpda?.tab?.state,ua=String(globalThis.navigator?.userAgent||'');
 const pdaVersion=String(globalThis.__tornpda?.version||ua.match(/Torn[ -]?PDA[ /]v?([0-9.]+)/i)?.[1]||'');
 return {transportAvailability:{fetch:typeof globalThis.fetch==='function',nativeHttp:typeof globalThis.PDA_httpGet==='function',
  gmHttp:typeof globalThis.GM_xmlhttpRequest==='function',nativeStorage:typeof storage?.get==='function'},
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
 if(publicDistribution&&typeof globalThis.fetch==='function')transports.push(['fetch',globalThis.fetch.bind(globalThis)]);
 if(native)transports.push(['PDA_httpGet',globalThis.PDA_httpGet.bind(globalThis)]);
 if(!native&&typeof globalThis.GM_xmlhttpRequest==='function')transports.push(['GM_xmlhttpRequest',globalThis.GM_xmlhttpRequest.bind(globalThis)]);
 if(!transports.some(([name])=>name==='fetch')&&typeof globalThis.fetch==='function')transports.push(['fetch',globalThis.fetch.bind(globalThis)]);
 return transports;
}
async function distRequest(url,name,transport,timeoutMs=DIST_DOWNLOAD_TIMEOUT_MS,onSuccess){
 const started=Date.now();let timer,settled=false,nativePending=false,cancel=()=>{};
 let observedStatus=null,csp=false;
 const doc=globalThis.document;
 const policyViolation=event=>{if(distPolicyMatch(event,url))csp=true;};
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
  if(name==='PDA_httpGet'&&distStalledNative.size)continue;
  if(index>=transports.length){
   const delay=Math.min(distRetryDelay(lastError,index-transports.length),Math.max(0,deadline-Date.now())/4);
   if(delay)await new Promise(resolve=>globalThis.setTimeout(resolve,delay));
  }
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
let distCacheOpen;
function distCache(){
 if(!globalThis.caches)return null;
 return distCacheOpen||=(Promise.resolve().then(()=>globalThis.caches.open(DIST_CACHE_NAME)).catch(()=>{
  distCacheOpen=null;
  return null;
 }));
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
  if(source!==null){void boundStartup(distSave(url,source),DIST_CACHE_TIMEOUT_MS).catch(()=>{});return source;}
 }
 return null;
}
async function distSave(url,source){const cache=await distCache();if(!cache)return;try{await cache.put(url,new Response(source,{headers:{'Content-Type':'text/plain;charset=utf-8'}}));const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-DIST_MAX_CACHE_ENTRIES)))await cache.delete(key);}catch{}}
async function distDownload(url,bundle){
 if(distInFlight.has(url))return distInFlight.get(url);
 const task=(async()=>{
  const prior=await boundStartup(distCached(url,bundle),DIST_CACHE_TIMEOUT_MS).catch(()=>null);
  if(prior!==null)return prior;
  const source=await distFetch(url,DIST_DOWNLOAD_TIMEOUT_MS,async(source,transport)=>{
   const size=new TextEncoder().encode(source).byteLength;
   if(size!==bundle.bytes)throw distError('SLINK_DIST_SIZE_MISMATCH','Bundle size did not match the manifest.',{transport,expected:bundle.bytes,actual:size});
   if(await stageDigest(source)!==bundle.sha256)throw distError('SLINK_DIST_CHECKSUM_MISMATCH','Bundle SHA-256 did not match the manifest.',{transport});
  });
  void boundStartup(distSave(url,source),DIST_CACHE_TIMEOUT_MS).catch(()=>{});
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
async function fetchBundle(manifest,cached){
 if(!globalThis.crypto?.subtle)throw Error('SLINK cannot verify distribution files because SHA-256 is unavailable.');
 manifest=manifest||await readSourceManifest();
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
 const bundle={schema:1,storageProtocol:manifest.storageProtocol,revision:manifest.revision,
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
async function executeBundle(e){globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__={...globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__,launcherVersion:'0.4.308',distributionChannel:'main',revision:e.revision};const t=document.getElementById(a),runtimeReady='true'===t?.dataset?.slinkReady;if(clearStartupFailureIfReady())return;t&&(t.dataset.slinkAddonsReady='false');const sources=['globalThis.__SLINK_PDA_ADDONS_READY__=false;'];if(!runtimeReady){startupMark('storage-start');const bootstrap=await startupPhase('bootstrap',()=>collectBootstrap(),8000);startupMark('storage-end');const t='globalThis.__SLINK_PDA_BOOTSTRAP__='+JSON.stringify({...bootstrap,sourceRevision:e.revision,clientVersion:e.clientVersion})+';';sources.push(t+'\n'+e.runtimeSource.split('###PDA-APIKEY###').join(r)+'\n//# sourceURL=SLINK_PDA_Direct_Runtime.js\n')}e.addonSources.forEach((source,e)=>{sources.push(source.split('###PDA-APIKEY###').join(r)+'\n//# sourceURL=SLINK_PDA_Direct_Addon_'+(e+1)+'.js\n')}),sources.push(`globalThis.__SLINK_PDA_ADDONS_READY__=true;\n(() => {\nconst slinkReadyHost=document.getElementById(${JSON.stringify(a)});\nif(slinkReadyHost){
 slinkReadyHost.dataset.slinkAddonsReady='true';
 // Evaluation can finish after the launcher's readiness deadline.
 if(slinkReadyHost.dataset.slinkReady==='true')document.getElementById(${JSON.stringify(o)})?.remove();
}\n})();`),await startupPhase('bridge-evaluate',()=>async function(source){'function'==typeof globalThis.PDA_evaluateJavascript?await globalThis.PDA_evaluateJavascript(source):await executeBrowserSource(source)}(sources.join('\n;\n')),8000),await startupPhase('runtime-readiness',()=>waitUntilReady(),20000);startupMark('ready');}
let startupPhaseName='idle';
async function startupPhase(name,run,timeoutMs){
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
  error.startupPhase=name;error.code=error.code||'SLINK_STARTUP_'+name.toUpperCase().replace(/-/g,'_')+'_FAILED';
  const previous=globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__||{},status=name==='bootstrap'?collectBootstrap.status:null;
  const bridgeAvailable=!!nativeStorage();
  let classification=error.code;
  if(status?.lockState==='queued')classification='SLINK_STORAGE_LOCK_WAIT';
  else if(name==='bootstrap'&&unresolved)classification=bridgeAvailable?'SLINK_STORAGE_NATIVE_STALLED':'SLINK_STORAGE_BROWSER_STALLED';
  const summary=error.startupTimeout?error.message:name==='bootstrap'?'PDA could not read the '+(status?.record||'bootstrap')+' record. Reopen PDA and retry.':name==='bridge-evaluate'?'PDA could not start the verified SLINK runtime. Reopen this page and retry.':'SLINK did not finish initializing. Reopen this page and retry.';
  error.diagnostic={launcherVersion:previous.launcherVersion,distributionChannel:previous.distributionChannel,revision:previous.revision,startupAttemptId:previous.startupAttemptId,code:error.code,classification,startupPhase:name,
   bootstrapRecord:status?.record??null,nativeBridgeAvailable:bridgeAvailable,
   lastNativeOperationCategory:name==='bootstrap'?(status?.category||'read'):name==='bridge-evaluate'?'javascript-evaluation':'readiness',
   storageLockWaitMs:status?.lockStarted?Date.now()-status.lockStarted:status?.lockWaitMs??null,nativeOperationElapsedMs:Date.now()-(name==='bootstrap'&&status?.started||started),
   lockAcquisitionStatus:status?.lockState,lockOwnerInstance:status?.lockOwner?.instance,lockOwnerCategory:status?.lockOwner?.category,
   lockOperationId:status?.lockOwner?.id,lockClientId:status?.lockClientId,
   pendingStorageOperationCount:(nativeStorage.bridgeState?.durable.length||0)+(nativeStorage.bridgeState?.cache.length||0),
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
const updateHint=f+':pending',updateCheck=f+':checked',rejectedRevision=f+':rejected',stageMeta=f+':stage';
const stageCacheName='slink-pda-public-runtime',stageUrl=compiledManifestUrl+'?slink-staged=1';
const sessionGet=k=>{try{return globalThis.sessionStorage?.getItem(k)||'';}catch{return '';}};
const sessionSet=(k,v)=>{try{if(v)globalThis.sessionStorage?.setItem(k,v);else globalThis.sessionStorage?.removeItem(k);}catch{}};
function boundStartup(task,ms){let timer;return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Optional startup cache timed out.')),ms);})]).finally(()=>clearTimeout(timer));}
async function stageDigest(text){
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
const runtimeMetaKey=f+':verified:v1',runtimePartPrefix=runtimeMetaKey+':part:';
const runtimePartLength=48000,runtimeMaxParts=160;
const runtimeDigestPattern=/^[a-f0-9]{64}$/;
const runtimeCacheUrl=digest=>t+'?slink-runtime='+digest;
const runtimePartKey=(digest,index)=>runtimePartPrefix+digest+':'+index;
function nativeRuntimeText(bundle){
 const {savedAt,...verified}=bundle;
 return JSON.stringify(verified);
}
function validRuntimeEntry(entry){
 return isRecord(entry)&&runtimeDigestPattern.test(entry.digest)&&typeof entry.revision==='string'&&
  (entry.webOnly===undefined||entry.webOnly===true)&&
  [2,3].includes(entry.storageProtocol)&&Number.isSafeInteger(entry.length)&&entry.length>0&&
  Math.ceil(entry.length/runtimePartLength)<=runtimeMaxParts;
}
async function readRuntimeMetadata(store){
 const meta=await store.get(runtimeMetaKey);
 if(meta===null||meta===undefined)return null;
 if(meta.schema!==1||!validRuntimeEntry(meta.active)||meta.previous!==null&&!validRuntimeEntry(meta.previous)){
  throw Error('SLINK runtime cache metadata is invalid.');
 }
 return meta;
}
async function verifyNativeRuntime(bundle,{legacy=false}={}){
 if(!validBundle(bundle)||!globalThis.crypto?.subtle)throw Error('SLINK runtime cannot be verified.');
 const digest=await stageDigest([bundle.runtimeSource,...bundle.addonSources].join('\n;\n'));
 // Older direct-source manifests used opaque revision labels.
 if(bundle.signature!==digest||!legacy&&bundle.revision.startsWith('sha256-')&&bundle.revision!=='sha256-'+digest){
  throw Error('SLINK runtime did not match its SHA-256 revision.');
 }
 return bundle;
}
async function readRuntimeWebCache(entry){
 if(!globalThis.caches)return null;
 const cache=await globalThis.caches.open(stageCacheName);
 const response=await cache.match(runtimeCacheUrl(entry.digest));
 return response?await response.text():null;
}
async function writeRuntimeWebCache(text,digest){
 if(!globalThis.caches||typeof Response!=='function')return;
 const cache=await globalThis.caches.open(stageCacheName);
 await cache.put(runtimeCacheUrl(digest),new Response(text));
}
async function readRuntimeParts(store,entry){
 if(!store.getMany)return null;
 const count=Math.ceil(entry.length/runtimePartLength),parts=[];
 for(let offset=0;offset<count;offset+=4){
  const keys=Array.from({length:Math.min(4,count-offset)},(_,index)=>runtimePartKey(entry.digest,offset+index));
  const values=await store.getMany(keys);
  for(let index=0;index<keys.length;index++){
   const part=values?.[keys[index]],remaining=entry.length-(offset+index)*runtimePartLength;
   if(typeof part!=='string'||part.length!==Math.min(runtimePartLength,remaining))return null;
   parts.push(part);
  }
 }
 return parts.join('');
}
async function verifyRuntimeEntry(text,entry){
 if(typeof text!=='string'||text.length!==entry.length||await stageDigest(text)!==entry.digest)return null;
 const bundle=JSON.parse(text);
 return validBundle(bundle)&&bundle.revision===entry.revision&&bundle.storageProtocol===entry.storageProtocol?bundle:null;
}
async function readNativeRuntime(store){
 if(!globalThis.crypto?.subtle)return{bundle:null,entry:null,meta:undefined};
 const meta=await boundStartup(readRuntimeMetadata(store),2000).catch(()=>undefined);
 if(meta===undefined)return{bundle:null,entry:null,meta};
 const rejected=sessionGet(rejectedRevision);
 if(meta){
  for(const entry of [meta.active,meta.previous]){
   if(!entry||entry.revision===rejected)continue;
   const bundle=await boundStartup((async()=>{
    const text=entry.webOnly?await readRuntimeWebCache(entry):await readRuntimeParts(store,entry);
    return verifyRuntimeEntry(text,entry);
   })(),entry.webOnly?1200:6500).catch(()=>null);
   if(bundle)return{bundle,entry,meta};
  }
  return{bundle:null,entry:null,meta};
 }
 const legacy=await boundStartup((async()=>{
  const bundle=await store.get(f);
  if(!validBundle(bundle)||bundle.revision===rejected)return null;
  return verifyNativeRuntime(bundle,{legacy:true});
 })(),2500).catch(()=>null);
 return{bundle:legacy,entry:null,meta};
}
async function removeUnreferencedRuntimeParts(store,keep){
 if(!store.list||!store.delete)return;
 const keys=await store.list();
 if(!Array.isArray(keys))return;
 for(const key of keys){
  if(typeof key!=='string'||!key.startsWith(runtimePartPrefix))continue;
  const match=/^([a-f0-9]{64}):\d+$/.exec(key.slice(runtimePartPrefix.length));
  if(match&&!keep.has(match[1]))await store.delete(key);
 }
}
async function persistNativeRuntime(store,bundle,observed){
 if(!store.lock||!store.getMany||!store.setMany||observed?.meta===undefined)return false;
 const text=nativeRuntimeText(bundle),digest=await stageDigest(text);
 const entry={revision:bundle.revision,storageProtocol:bundle.storageProtocol,digest,length:text.length};
 if(!validRuntimeEntry(entry))return false;
 const usage=store.usage?await boundStartup(store.usage(),300).catch(()=>null):null;
 if(Number.isSafeInteger(usage?.quota)&&usage.quota>0&&Number.isSafeInteger(usage?.used)&&usage.used>=0&&
    new TextEncoder().encode(text).byteLength>usage.quota-usage.used){
  return persistRuntimeWebOnly(store,text,entry,observed);
 }
 return store.lock(async()=>{
  const current=await readRuntimeMetadata(store);
  // A slower page cannot replace a runtime published after that page read the index.
  if(current?.active.digest!==observed.meta?.active.digest)return false;
  if(current?.active.digest===digest&&await verifyRuntimeEntry(await readRuntimeParts(store,entry),entry))return true;
  const keep=new Set([digest,current?.active.digest,current?.previous?.digest]);
  await removeUnreferencedRuntimeParts(store,keep);
  const count=Math.ceil(text.length/runtimePartLength);
  for(let offset=0;offset<count;offset+=4){
   const parts=Object.fromEntries(Array.from({length:Math.min(4,count-offset)},(_,index)=>{
    const part=offset+index;
    return [runtimePartKey(digest,part),text.slice(part*runtimePartLength,(part+1)*runtimePartLength)];
   }));
   await store.setMany(parts);
  }
  if(!await verifyRuntimeEntry(await readRuntimeParts(store,entry),entry))throw Error('PDA did not retain the verified SLINK runtime.');
  await commitRuntimeIndex(store,entry,current);
  return true;
 }).catch(error=>{
  if(error?.nativeQuota)return persistRuntimeWebOnly(store,text,entry,observed);
  throw error;
 });
}
async function persistRuntimeWebOnly(store,text,entry,observed){
 if(!globalThis.caches||typeof Response!=='function')return false;
 // Verify the browser copy before choosing it in the native index. Keep the
 // last native-backed runtime available if the WebView evicts the browser copy.
 await boundStartup(writeRuntimeWebCache(text,entry.digest),1500);
 if(!await boundStartup((async()=>verifyRuntimeEntry(await readRuntimeWebCache(entry),entry))(),1500))return false;
 return store.lock(async()=>{
  const current=await readRuntimeMetadata(store);
  if(current?.active.digest!==observed.meta?.active.digest)return false;
  await commitRuntimeIndex(store,{...entry,webOnly:true},current);
  return true;
 });
}
async function commitRuntimeIndex(store,entry,current){
 const previous=entry.webOnly?[current?.active,current?.previous].find(candidate=>candidate&&!candidate.webOnly&&candidate.digest!==entry.digest)||null:null;
 await store.set(runtimeMetaKey,{schema:1,active:entry,previous,legacyRetired:false});
 const saved=await readRuntimeMetadata(store);
 if(saved?.active.digest!==entry.digest||Boolean(saved.active.webOnly)!==Boolean(entry.webOnly)||saved.previous?.digest!==previous?.digest){
  throw Error('PDA did not confirm the SLINK runtime index.');
 }
 await pruneCommittedRuntime(store,entry,saved,current);
}
async function pruneCommittedRuntime(store,entry,metadata,current){
 // Only run after an active runtime has been verified and committed.
 try{
  if(!store.list||!store.delete)return;
  const previous=metadata.previous;
  await removeUnreferencedRuntimeParts(store,new Set([entry,previous].filter(item=>item&&!item.webOnly).map(item=>item.digest)));
  const keys=await store.list();
  if(!Array.isArray(keys))return;
  if(keys.includes(f)){
   await store.delete(f);
   const remaining=await store.list();
   if(!Array.isArray(remaining)||remaining.includes(f))return;
  }
  if(globalThis.caches){
   const staged=await store.get(stageMeta);
   const keep=new Set([entry.webOnly?entry.digest:null,staged?.digest===entry.digest?null:staged?.digest]);
   const obsolete=new Set([entry.digest,current?.active?.digest,current?.previous?.digest]);
   await boundStartup(globalThis.caches.open(stageCacheName).then(cache=>Promise.all(
    [...obsolete].filter(digest=>runtimeDigestPattern.test(digest||'')&&!keep.has(digest))
      .map(digest=>cache.delete(runtimeCacheUrl(digest)))
   )),1000);
  }
  await store.set(runtimeMetaKey,{schema:1,active:entry,previous,legacyRetired:true});
 }catch{
  // A failed cleanup is retried after another verified startup.
 }
}
async function retireLegacyRuntime(store,entry){
 if(!store.lock)return;
 await store.lock(async()=>{
  const current=await readRuntimeMetadata(store);
  if(current?.active.digest!==entry.digest||Boolean(current.active.webOnly)!==Boolean(entry.webOnly))return;
  if(current.legacyRetired)return;
  const text=entry.webOnly?await readRuntimeWebCache(entry):await readRuntimeParts(store,entry);
  if(!await verifyRuntimeEntry(text,entry))return;
  await pruneCommittedRuntime(store,entry,current,current);
 });
}
async function saveStaged(bundle){
 if(!globalThis.caches||!globalThis.crypto?.subtle||typeof Response!=='function')return false;
 const store=nativeStorage()?.runtimeCache;
 const text=store?nativeRuntimeText(bundle):JSON.stringify(bundle);
 const digest=await stageDigest(text),cache=await globalThis.caches.open(stageCacheName);
 if(store){
  if(!store.lock)return false;
  await verifyNativeRuntime(bundle);
  await boundStartup(writeRuntimeWebCache(text,digest),1500);
  return store.lock(async()=>{
   const previous=await store.get(stageMeta);
   await store.set(stageMeta,{revision:bundle.revision,digest});
   const saved=await store.get(stageMeta);
   if(saved?.digest!==digest||saved?.revision!==bundle.revision)return false;
   if(runtimeDigestPattern.test(previous?.digest)&&previous.digest!==digest){
    const current=await readRuntimeMetadata(store).catch(()=>undefined);
    if(current!==undefined&&previous.digest!==current?.active.digest&&previous.digest!==current?.previous?.digest){
     await boundStartup(cache.delete(runtimeCacheUrl(previous.digest)),1000).catch(()=>{});
    }
   }
   return true;
  });
 }
 await cache.put(stageUrl,new Response(text));
 // This digest is held in privileged storage: Torn-origin storage alone cannot authorize code.
 await gmWrite(stageMeta,{revision:bundle.revision,digest});
 return true;
}
async function readStaged(revision){
 if(!globalThis.caches||!globalThis.crypto?.subtle)return null;
 const store=nativeStorage()?.runtimeCache;
 const [meta,cache]=await Promise.all([store?store.get(stageMeta):gmRead(stageMeta,null),globalThis.caches.open(stageCacheName)]);
 if(meta?.revision!==revision||!meta.digest)return null;
 if(store&&!runtimeDigestPattern.test(meta.digest))return null;
 const result=await cache.match(store?runtimeCacheUrl(meta.digest):stageUrl),text=await result?.text();
 if(!text||await stageDigest(text)!==meta.digest)return null;
 const bundle=JSON.parse(text);
 if(!validBundle(bundle)||bundle.revision!==revision)return null;
 return store?verifyNativeRuntime(bundle):bundle;
}
async function stageUpdate(current){
 const now=Date.now(),last=Number(sessionGet(updateCheck))||0;
 if(now-last<5*60_000)return;
 sessionSet(updateCheck,String(now));
 try{
  const manifest=await readSourceManifest(4000),revision=String(manifest.revision||'unversioned');
  if(revision===current.revision&&manifest.storageProtocol===current.storageProtocol||revision===sessionGet(rejectedRevision))return;
  if(!globalThis.caches||!globalThis.crypto?.subtle){sessionSet(updateHint,'fetch:'+revision);return;}
  const bundle=await fetchBundle(manifest,current);
  try{if(await saveStaged(bundle)){sessionSet(updateHint,'staged:'+revision);return;}}catch{}
  sessionSet(updateHint,'fetch:'+revision);
 }catch(error){if(typeof distRecovery==='function')distRecovery(error,current,'verified','already-running');}
}
function loadRuntime(force=false){
 if(w)return w;
 const startupAttemptId=globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random();
 w=(async()=>{
  startupPhaseName='cache-read';globalThis.__SLINK_PDA_STARTUP_DIAGNOSTIC__={startupAttemptId,launcherVersion:'0.4.308',distributionChannel:'main',revision:null,startupPhase:'cache-read',nativeBridgeAvailable:typeof globalThis.PDA_storage==='object'||typeof PDA_storage==='object',storageLockWaitMs:null,lastNativeOperationCategory:'read',nativeOperationElapsedMs:0,outstandingOperationUnresolved:false};
  startupMark('cache-start');
  const store=nativeStorage()?.runtimeCache;
  const observed=store?await readNativeRuntime(store):null;
  let cacheCheck=store&&observed.meta===undefined?'native-metadata-unavailable':'unavailable';
  let cached=store?observed.bundle:await boundStartup(gmRead(f,null),1500).catch(()=>null);
  const reusable=cached;
  if(typeof distRecovery==='function'&&!store&&validBundle(cached)){
   cached=await boundStartup(verifyNativeRuntime(cached,{legacy:true}),1500).catch(()=>null);
   if(!cached)cacheCheck='verification-failed';
  }
  if(validBundle(cached))cacheCheck='verified';
  startupMark(validBundle(cached)?'cache-hit':'cache-miss');
  const retry=sessionGet(g);
  if(retry)sessionSet(g,'');
  if(retry&&!force){
   if(!validBundle(cached))return showFailure(Error('No known-working SLINK runtime is cached yet.'));
   try{return await executeBundle(cached);}catch(error){return showFailure(error);}
  }
  let next=null,downloadFailure=null;
  if(!force&&validBundle(cached)){
   const hint=sessionGet(updateHint);
   if(hint.startsWith('staged:')&&hint.slice(7)!==cached.revision){
    next=await boundStartup(readStaged(hint.slice(7)),store?1000:200).catch(()=>null);
    if(!next){sessionSet(updateHint,'');sessionSet(updateCheck,'');}
   }else if(hint.startsWith('fetch:')&&hint.slice(6)!==cached.revision){
    sessionSet(updateHint,'');
    try{const manifest=await readSourceManifest(2500);if(manifest.revision===hint.slice(6)&&manifest.revision!==sessionGet(rejectedRevision)){
     const candidate=await fetchBundle(manifest,reusable);
     next=store&&globalThis.crypto?.subtle?await verifyNativeRuntime(candidate):candidate;
    }}catch(error){downloadFailure=error;}
   }
   if(!next){
    try{
     await executeBundle(cached);
     if(downloadFailure&&typeof distRecovery==='function')distRecovery(downloadFailure,cached,cacheCheck,'succeeded');
     if(!downloadFailure)void stageUpdate(cached);
     if(store){
      if(observed.entry){
       if(!observed.meta?.legacyRetired)void retireLegacyRuntime(store,observed.entry).catch(()=>{});
      }else{
       void persistNativeRuntime(store,cached,observed).catch(()=>{});
      }
     }
     return;
    }catch(error){
     if(downloadFailure&&typeof distRecovery==='function')distRecovery(downloadFailure,cached,cacheCheck,'failed',error);
     if(error?.confirmedRuntimeDefect===true&&store&&observed.entry&&cached.revision){
      sessionSet(rejectedRevision,cached.revision);sessionSet(updateHint,'');
     }
     return showFailure(error);
    }
   }
  }
  if(!next)try{
   const candidate=await fetchBundle(undefined,reusable);
   next=store&&globalThis.crypto?.subtle?await verifyNativeRuntime(candidate):candidate;
   if(store&&!force&&next.revision===sessionGet(rejectedRevision))throw Error('The current SLINK release did not start on the last attempt.');
  }catch(error){
   if(!validBundle(cached)){
    if(typeof distRecovery==='function')distRecovery(error,null,cacheCheck,'unavailable');
    return showFailure(error);
   }
   try{
    await executeBundle(cached);
    if(typeof distRecovery==='function')distRecovery(error,cached,cacheCheck,'succeeded');
    return;
   }catch(fallback){
    if(typeof distRecovery==='function')distRecovery(error,cached,cacheCheck,'failed',fallback);
    return showFailure(fallback);
   }
  }
  try{
   await executeBundle(next);
   if(force&&next.revision===sessionGet(rejectedRevision))sessionSet(rejectedRevision,'');
   try{
    if(store)await persistNativeRuntime(store,next,observed);
    else await gmWrite(f,next);
    sessionSet(updateHint,'');sessionSet(updateCheck,String(Date.now()));
    if(!store&&globalThis.caches)void globalThis.caches.open(stageCacheName).then(cache=>cache.delete(stageUrl)).catch(()=>{});
   }catch{console.warn('[SLINK PDA] Runtime cache not saved; running source remains active.');}
  }catch(error){
   if(validBundle(cached)&&cached.signature!==next.signature&&error?.confirmedRuntimeDefect===true)try{
    sessionSet(updateHint,'');sessionSet(rejectedRevision,next.revision);sessionSet(g,'1');
    if(sessionGet(g)==='1'){globalThis.location.reload();return;}
   }catch{}
   showFailure(error);
  }
 })().finally(()=>{w=null;});
 return w;
}
if(typeof distStart==='function'&&!distStart())return;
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
  if(backend==='read-only'||backend==='pda'&&!native||backend==='browser'&&native){
   throw Error('PDA storage availability changed. Keep this page open to preserve pending changes, then reopen SLINK when PDA responds. [SLINK_STORAGE_BACKEND_CHANGED]');
  }
  return native?native.transaction(store=>applyStoragePayload(payload,store),'user-save'):applyStoragePayload(payload,null);
 })).then(value=>acknowledge(payload,true,'',value),error=>acknowledge(payload,false,String(error?.message||error?.code||'Storage write failed')));
});Object.defineProperty(globalThis,'__SLINK_PDA_STORAGE_BRIDGE__',{value:Object.freeze({protocol:1,document,channel:m}),configurable:true});}(),await loadRuntime()})();
