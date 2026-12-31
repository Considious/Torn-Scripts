import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
let launcher=fs.readFileSync(new URL('./SLINK_PDA_Dashboard.user.js',import.meta.url),'utf8');
if(process.argv.includes('--cloudflare')){const {buildCloudflareLauncher}=await import('./build-distribution.mjs');launcher=buildCloudflareLauncher(launcher,'https://slink-test.workers.dev');}
function fixture(stalledKey,{indexedDB}={}){
 const saved=new Map([['data',{settings:{theme:'retained'},_savedAt:10}]]),queues=new Map();
 let release,reads=0,executions=0,host=null,active=0,maxActive=0,cancelled=0,executedSource;
 const held=new Promise(resolve=>{release=resolve;});
 if(stalledKey==='lock')queues.set('slink-pda-recovered-settings-v2',held);
 const get=async(key,fallback=null)=>{active++;maxActive=Math.max(active,maxActive);try{if(key===stalledKey){reads++;await held;}await new Promise(resolve=>setImmediate(resolve));return saved.get(key)??fallback;}finally{active--;}};
 const context=vm.createContext({waitForForeground(){},compiledManifestUrl:'https://assets.test/pda/manifest.json',console,TextEncoder,AbortController,setTimeout:(fn,ms)=>setTimeout(fn,ms/100),clearTimeout,
  n:'data',s:'mirror',i:'stats',l:'ui',c:'snoozes',u:'targets',m:'write',a:'host',o:'error',r:'',f:'runtime-cache',indexedDB,
  navigator:{locks:{
   query:async()=>({held:stalledKey==='lock'?[{name:'slink-pda-recovered-settings-v2',clientId:'other-webview'}]:[]}),
   request:(name,options,callback)=>{
    const run=callback||options,signal=options.signal;
    const next=(queues.get(name)||Promise.resolve()).then(()=>{if(!signal?.aborted)return run();});
    queues.set(name,next.catch(()=>{}));
    if(!signal)return next;
    return new Promise((resolve,reject)=>{
     const cancel=()=>{cancelled++;reject(signal.reason);};
     signal.addEventListener('abort',cancel,{once:true});
     next.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
    });
   }
  }},
  PDA_storage:{get,set:async()=>assert.fail('Bootstrap must not overwrite unread native data'),getMany:async keys=>Object.fromEntries(await Promise.all(keys.map(async key=>[key,await get(key)])))},
  localStorage:{getItem:()=>null},document:{getElementById:id=>id==='host'?host:null},
  PDA_evaluateJavascript:async source=>{executions++;executedSource=source;host={dataset:{slinkReady:'true',slinkAddonsReady:'true'}};}
 });
 context.d=new Set(['data','stats','ui','snoozes','targets']);
 vm.runInContext(launcher.slice(launcher.indexOf('function isRecord(value)'),launcher.indexOf('function validBundle(value)')),context);
 context.targetJournal=async()=>({ops:[]});
 vm.runInContext(launcher.slice(launcher.indexOf('async function waitUntilReady()'),launcher.indexOf('async function executeBrowserSource('))+launcher.slice(launcher.indexOf('async function executeBundle('),launcher.indexOf('const updateHint='))+launcher.slice(launcher.indexOf('function boundStartup('),launcher.indexOf('async function stageDigest(')),context);
 const bundle={revision:'healthy',runtimeSource:'/* runtime */',addonSources:[]};
 return {context,run:()=>context.executeBundle(bundle),release,reads:()=>reads,executions:()=>executions,cancelled:()=>cancelled,saved,maxActive:()=>maxActive,
  bootstrap:()=>JSON.parse(executedSource.match(/^globalThis\.__SLINK_PDA_BOOTSTRAP__=(.*);$/m)[1])};
}
for(const [key,label] of [['lock','settings'],['data','settings'],['stats','battle stats'],['ui','window preferences'],['snoozes','alert snoozes']]){
 const f=fixture(key);
 await assert.rejects(f.run(),error=>error.code==='SLINK_STARTUP_BOOTSTRAP_FAILED'&&/saved data|storage/i.test(error.message)&&!error.message.includes('Optional startup cache'));
 assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.bootstrapRecord,label);
 if(key==='lock'){assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.lastNativeOperationCategory,'waiting-for-settings-lock');assert(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.storageLockWaitMs>0);}
 const reads=f.reads();await assert.rejects(f.run());
 if(key==='lock'){
  assert.equal(f.cancelled(),2,'Retry can cancel a newly queued lock request');
  assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.lockClientId,'other-webview');
  assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.outstandingOperationUnresolved,false);
 }else assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.outstandingOperationUnresolved,true);
 assert.equal(f.reads(),reads,'Retry must reuse unresolved bootstrap work, not add native reads');
 assert.equal(f.executions(),0);assert.equal(f.saved.get('data').settings.theme,'retained');
 f.release();await new Promise(resolve=>setTimeout(resolve,10));await f.run();await f.run();assert.equal(f.executions(),1,'Late storage recovery must allow exactly one initialization');assert.equal(f.maxActive(),1,'Bootstrap must not overlap requests on the shared PDA storage bridge');
}
console.log('Actual launcher bootstrap: settings/stats/preferences/snoozes stalls are classified, retries reuse pending work, recovery preserves settings and initializes once.');

{
 const openRequest={};
 const f=fixture('stats',{indexedDB:{open:()=>openRequest}});
 let now=0,id=0;
 const timers=new Map();
 f.context.setTimeout=(run,ms)=>{timers.set(++id,{run,at:now+ms});return id;};
 f.context.clearTimeout=key=>timers.delete(key);
 const drain=async()=>{for(let turn=0;turn<16;turn++)await new Promise(resolve=>setImmediate(resolve));};
 const started=f.run().then(()=>null,error=>error);
 await drain();
 assert.equal(f.reads(),1,'The real native bootstrap has reached battle stats');
 const expire=async at=>{
  now=at;
  for(const [key,timer] of [...timers].sort(([,a],[,b])=>a.at-b.at)){
   if(timer.at<=now&&timers.delete(key)){timer.run();await drain();}
  }
 };
 await expire(7_600);
 f.release();
 await drain();
 await expire(8_000);
 const error=await started;
 assert.equal(error,null,error?.message);
 assert.equal(f.executions(),1,'The dashboard starts even when the public IndexedDB open never resolves');
 assert.equal(f.bootstrap().data.settings.theme,'retained');
 assert.equal(f.bootstrap().storageBackend,'pda');
 assert.equal(f.maxActive(),1,'The native bridge remains serialized');
 let closed=0;
 openRequest.result={close:()=>closed++,transaction:()=>assert.fail('An expired cache read must not begin a transaction')};
 openRequest.onsuccess();
 assert.equal(closed,1,'A late IndexedDB open is closed');
 assert.equal(f.executions(),1);
}

{
 const openRequest={},readRequest={};
 const catalog={at:Date.now(),data:{stocks:[{id:1,name:'Fixture stock',acronym:'FIX',bonus:{passive:true}}]}};
 const transaction={objectStore:()=>({get:key=>{assert.equal(key,'stockCatalog');return readRequest;}})};
 let closed=0,finishOpening;
 const opening=new Promise(resolve=>{finishOpening=resolve;});
 const f=fixture('stats',{indexedDB:{open:()=>{finishOpening();return openRequest;}}});
 const started=f.run();
 await opening;
 openRequest.result={close:()=>closed++,transaction:(_store,mode)=>{assert.equal(mode,'readonly');return transaction;}};
 openRequest.onsuccess();
 readRequest.result=catalog;
 readRequest.onsuccess();
 transaction.oncomplete();
 f.release();
 await started;
 assert.deepEqual(f.bootstrap().data.caches.stockCatalog,catalog);
 assert.equal(closed,1);
 assert.equal(f.executions(),1);
}
console.log('The real IndexedDB stock cache can hydrate startup data without gating the dashboard.');

const settingsKey='slink-pda-dashboard:data:v1';
const mirrorKey='slink-pda-dashboard:data:mirror:v1';
const uiKey='slink-pda-dashboard:ui:v1';
function browserFixture(records,{discard=false,native=null,expectsNative=false,mirrorQuota=false}={}){
 const raw=new Map(records),nativeWrites=[];
 const get=(key,fallback)=>raw.get(key)?.startsWith('GMV2_')?JSON.parse(raw.get(key).slice(5)):raw.get(key)??fallback;
 const context=vm.createContext({waitForForeground(){},compiledManifestUrl:'https://assets.test/pda/manifest.json',console,TextEncoder,setTimeout:(run,ms)=>setTimeout(run,ms/20),clearTimeout,
  n:settingsKey,s:mirrorKey,i:'stats',l:uiKey,c:'snoozes',u:'targets',m:'write',
  d:new Set([settingsKey,uiKey,'stats','snoozes','targets']),
  localStorage:{getItem:key=>raw.get(key)??null,setItem:(key,value)=>{
   if(mirrorQuota&&key===mirrorKey)throw Object.assign(new Error('fixture browser pressure'),{name:'QuotaExceededError'});
   raw.set(key,value);
  }},
  GM_getValue:get,
  GM_setValue:(key,value)=>{if(!discard)raw.set(key,'GMV2_'+JSON.stringify(value));},
  GM_info:expectsNative?{scriptHandler:'GMforPDA version 2.2'}:undefined
 });
 const store={
  get:async(key,fallback)=>{if(native instanceof Error&&key===settingsKey)throw native;return native?.get(key)??fallback;},
  set:async(key,value)=>{nativeWrites.push(key);native?.set(key,value);}
 };
 if(native)context.PDA_storage=store;
 vm.runInContext(launcher.slice(launcher.indexOf('function isRecord(value)'),launcher.indexOf('function validBundle(value)')),context);
 context.targetJournal=async()=>({ops:[]});
 context.stockCatalogTransaction=async()=>null;
 return{context,raw,get,nativeWrites,store};
}
const retained={settings:{theme:'verified'},_savedAt:4};
const newerMirror={settings:{theme:'stale mirror'},_savedAt:10};
const mirrorEnvelope=value=>JSON.stringify({schema:1,data:value});

{
 const f=browserFixture([[settingsKey,'GMV2_'+JSON.stringify(retained)],[mirrorKey,mirrorEnvelope(newerMirror)],[uiKey,'{"page":"combat"}']]);
 const result=await f.context.collectBootstrap();
 assert.deepEqual(result[settingsKey],retained,'A newer unverified mirror cannot replace GM data');
 assert.equal(result[uiKey].page,'combat','Legacy raw UI records remain readable');
 assert.equal(f.raw.get(settingsKey),'GMV2_'+JSON.stringify(retained),'Raw recovery writes cannot replace GMforPDA encoding');
}
{
 const f=browserFixture([[mirrorKey,mirrorEnvelope(retained)]],{discard:true});
 const result=await f.context.collectBootstrap();
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.match(result.storageWarning,/write was not retained/);
 assert.equal(result.storageBackend,'browser');
 assert.equal(f.raw.has(settingsKey),false);
}
{
 const f=browserFixture([[mirrorKey,mirrorEnvelope(retained)]],{native:new Error('fixture bridge error')});
 const result=await f.context.collectBootstrap();
 assert.equal(result.storageBackend,'read-only');
 assert.equal(result.settingsFailure,'read-failed');
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.match(result.storageWarning,/Read-only recovery/);
 assert.equal(f.raw.get(mirrorKey),mirrorEnvelope(retained));
 assert.equal(f.context.collectBootstrap.backend,'read-only');
 assert.deepEqual(f.nativeWrites,[]);
}
{
 const f=browserFixture([[settingsKey,JSON.stringify(retained)]],{native:new Map()});
 const result=await f.context.collectBootstrap();
 assert.equal(result.storageBackend,'pda');
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.deepEqual(f.nativeWrites,[settingsKey]);
 assert.equal(f.raw.get(settingsKey),JSON.stringify(retained),'Verified legacy migration preserves the source copy');
}
{
 const f=browserFixture([[mirrorKey,mirrorEnvelope(retained)]],{expectsNative:true});
 setTimeout(()=>{f.context.PDA_storage={...f.store,get:async(key,fallback)=>key===settingsKey?retained:fallback};},4);
 const result=await f.context.collectBootstrap();
 assert.equal(result.storageBackend,'pda','Bounded capability discovery accepts a late bridge');
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.deepEqual(f.nativeWrites,[]);
}
{
 const f=browserFixture([[mirrorKey,mirrorEnvelope(retained)]],{expectsNative:true});
 const result=await f.context.collectBootstrap();
 assert.equal(result.storageBackend,'read-only');
 assert.equal(result.settingsFailure,'interface-unavailable');
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.match(result.storageWarning,/Read-only recovery/);
 assert.equal(f.raw.get(mirrorKey),mirrorEnvelope(retained));
 assert.equal(f.context.collectBootstrap.backend,'read-only');
 assert.equal(f.raw.has(settingsKey),false);
}
{
 const f=browserFixture([],{native:new Map([[settingsKey,retained]]),mirrorQuota:true});
 const result=await f.context.collectBootstrap();
 assert.equal(result.storageBackend,'pda');
 assert.equal(result[settingsKey].settings.theme,'verified');
 assert.match(result.storageWarning,/Browser storage is full/);
 assert.deepEqual(f.nativeWrites,[]);
}
console.log('GMforPDA formats, stale and unreadable authorities, optional browser backfill, and late bridge detection passed.');

{
 const queues=new Map();
 const locks={request:(name,run)=>{
  const task=(queues.get(name)||Promise.resolve()).then(run);
  queues.set(name,task.catch(()=>{}));return task;
 }};
 const events=[];
 let release,entered;
 const block=new Promise(resolve=>{release=resolve;});
 const start=new Promise(resolve=>{entered=resolve;});
 const bridge={
  async get(key){events.push(key);if(key==='in-flight cache'){entered();await block;}return key;},
  async set(){assert.fail('This test exercises read scheduling only');}
 };
 const makeView=()=>{
  const f=browserFixture([]);
  f.context.PDA_storage=bridge;f.context.navigator={locks};
  return f.context.nativeStorage();
 };
 const first=makeView(),second=makeView();
 const active=first.get('in-flight cache',null);
 await start;
 const optional=first.get('waiting read',null);
 const durable=first.get('user record',null);
 const other=second.get('second WebView record',null);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(events,['in-flight cache'],'No document starts a second native operation while a call is held');
 release();
 await Promise.all([active,optional,durable,other]);
 assert(events.indexOf('waiting read')<events.indexOf('user record'),'Queued durable reads preserve their order');
 assert.deepEqual(events.slice().sort(),['in-flight cache','waiting read','user record','second WebView record'].sort());
}
console.log('Native bridge calls serialize across WebViews sharing Web Locks.');

{
 const nodes=new Map();
 const lab=new EventTarget(), buttons=[];
 const makeNode=()=>({style:{},setAttribute(){},addEventListener(k,f){this[k]=f;},appendChild(n){buttons.push(n);},remove(){nodes.delete(this.id);}});
 const document={
  visibilityState:'visible',
  getElementById:id=>nodes.get(id),
  createElement:makeNode,
  body:{appendChild:node=>nodes.set(node.id,node)}
 };
 const timerReady=Promise.withResolvers(),timers=new Map();
 let now=100_000,timerId=0,evaluateCalls=0,bundleSource;
 let bootstrapCalls=0;
 const context=vm.createContext({waitForForeground(){},compiledManifestUrl:'https://assets.test/pda/manifest.json',
  visibilityEpoch:0,launcherVisible:()=>true,a:'host',o:'error',r:'',compiledManifestUrl:'https://assets.test/pda/manifest.json',URL,document,
  console:{error(){}},startupMark(){},collectBootstrap:async()=>{bootstrapCalls++;return {};},nativeStorage:()=>null,
  Date:class extends Date{static now(){return now;}},
  setTimeout(callback,delay){
   timers.set(++timerId,{callback,delay});
   if(delay===100)timerReady.resolve();
   return timerId;
  },
  clearTimeout:id=>timers.delete(id),
  PDA_evaluateJavascript:async source=>{evaluateCalls++;bundleSource=source;}
 });
 vm.runInContext(
  launcher.slice(launcher.indexOf('function distSanitize(error)'),launcher.indexOf('function isRecord(value)'))+
  launcher.slice(launcher.indexOf('async function waitUntilReady()'),launcher.indexOf('async function executeBrowserSource('))+
  launcher.slice(launcher.indexOf('async function executeBundle('),launcher.indexOf('const updateHint=')),context);
 const bundle={revision:'late-readiness',runtimeSource:"document.getElementById('host').dataset.slinkReady='true';",addonSources:[]};
 const host={dataset:{}};
 nodes.set('host',host);
 Object.assign(context,{CustomEvent,crypto,dispatchEvent:lab.dispatchEvent.bind(lab),
  addEventListener:lab.addEventListener.bind(lab),removeEventListener:lab.removeEventListener.bind(lab)});
 lab.addEventListener('slink:lab:startup:1',e=>e.preventDefault());
 let packet;
 lab.addEventListener('slink:lab:report:1',e=>{packet=e.detail;});
 const start=context.executeBundle(bundle).catch(error=>{
  assert.equal(error.code,'SLINK_STARTUP_RUNTIME_READINESS_FAILED');
  assert.equal(error.confirmedRuntimeDefect,true);
  context.showFailure(error);
 });
 await timerReady.promise;
 const [pollId,poll]=[...timers].find(([,timer])=>timer.delay===100);
 now+=20_001;
 timers.delete(pollId);
 poll.callback();
 await start;
 const banner=nodes.get('error');
 assert.ok(banner,'A genuine missing readiness signal still shows a banner');
 const send=buttons.find(n=>n.textContent==='Send diagnostics');
 send.click();
 assert.deepEqual(Object.keys(packet).sort(),['elapsed','flags','id','pending','retry','status','version','wait']);
 lab.dispatchEvent(new CustomEvent('slink:lab:ack:1',{detail:{id:'wrong',ok:true}}));
 assert.equal(send.textContent,'Sending…');
 lab.dispatchEvent(new CustomEvent('slink:lab:ack:1',{detail:{id:packet.id,ok:true}}));
 assert.equal(send.textContent,'Diagnostics sent');
 host.dataset.slinkAddonsReady='true';
 context.showFailure(Error('The runtime is still incomplete'));
 assert.ok(nodes.get('error'),'Add-on readiness alone is insufficient');

 vm.runInContext(bundleSource,context);
 assert.equal(nodes.has('error'),false,'The late injected completion clears the existing banner');
 context.showFailure(Error('A startup timeout raced with successful completion'));
 assert.equal(nodes.has('error'),false,'A caught timeout must not recreate the banner after readiness');

 nodes.set('error',banner);
 await context.executeBundle(bundle);
 assert.equal(nodes.has('error'),false,'An already-ready startup also clears a stale banner');
 assert.equal(bootstrapCalls,1);
 assert.equal(evaluateCalls,1,'Cleanup must not re-evaluate an already-ready runtime');
}
console.log('Readiness deadlines preserve genuine failures and clear stale errors when the runtime recovers.');

for(const text of ['{','{}','{"schema":2,"data":{"settings":{}}}','{"schema":1,"data":{"settings":[]}}']){
 const f=browserFixture([[mirrorKey,text]],{expectsNative:true});
 await assert.rejects(f.context.collectBootstrap(),{code:'SLINK_SETTINGS_UNAVAILABLE'});
 assert.equal(f.raw.get(mirrorKey),text);
 assert.deepEqual(f.nativeWrites,[]);
}
