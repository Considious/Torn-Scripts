import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
let launcher=fs.readFileSync(new URL('./SLINK_PDA_Dashboard.user.js',import.meta.url),'utf8');
if(process.argv.includes('--cloudflare')){const {buildCloudflareLauncher}=await import('./build-distribution.mjs');launcher=buildCloudflareLauncher(launcher,'https://slink-test.workers.dev');}
function fixture(stalledKey){
 const saved=new Map([['data',{settings:{theme:'retained'},_savedAt:10}]]),queues=new Map();
 let release,reads=0,executions=0,host=null,active=0,maxActive=0;
 const held=new Promise(resolve=>{release=resolve;});
 if(stalledKey==='lock')queues.set('slink-pda-recovered-settings-v2',held);
 const get=async(key,fallback=null)=>{active++;maxActive=Math.max(active,maxActive);try{if(key===stalledKey){reads++;await held;}await new Promise(resolve=>setImmediate(resolve));return saved.get(key)??fallback;}finally{active--;}};
 const context=vm.createContext({console,TextEncoder,setTimeout:(fn,ms)=>setTimeout(fn,ms/100),clearTimeout,
  n:'data',s:'mirror',i:'stats',l:'ui',c:'snoozes',u:'targets',m:'write',a:'host',o:'error',r:'',
  navigator:{locks:{request:(name,run)=>{const next=(queues.get(name)||Promise.resolve()).then(run);queues.set(name,next.catch(()=>{}));return next;}}},
  PDA_storage:{get,set:async()=>assert.fail('Bootstrap must not overwrite unread native data'),getMany:async keys=>Object.fromEntries(await Promise.all(keys.map(async key=>[key,await get(key)])))},
  localStorage:{getItem:()=>null},document:{getElementById:id=>id==='host'?host:null},
  PDA_evaluateJavascript:async()=>{executions++;host={dataset:{slinkReady:'true',slinkAddonsReady:'true'}};}
 });
 vm.runInContext(launcher.slice(launcher.indexOf('function isRecord(value)'),launcher.indexOf('function validBundle(value)')),context);
 // Journal and public stock cache are independent dependencies in this focused fixture.
 context.targetJournal=async()=>({ops:[]});context.stockCatalogTransaction=async()=>null;
 vm.runInContext(launcher.slice(launcher.indexOf('async function waitUntilReady()'),launcher.indexOf('async function executeBrowserSource('))+launcher.slice(launcher.indexOf('async function executeBundle('),launcher.indexOf('const updateHint='))+launcher.slice(launcher.indexOf('function boundStartup('),launcher.indexOf('async function stageDigest(')),context);
 const bundle={revision:'healthy',runtimeSource:'/* runtime */',addonSources:[]};
 return {context,run:()=>context.executeBundle(bundle),release,reads:()=>reads,executions:()=>executions,saved,maxActive:()=>maxActive};
}
for(const [key,label] of [['lock','settings'],['data','settings'],['stats','battle stats'],['ui','window preferences'],['snoozes','alert snoozes']]){
 const f=fixture(key);
 await assert.rejects(f.run(),error=>error.code==='SLINK_STARTUP_BOOTSTRAP_FAILED'&&/saved data|storage/i.test(error.message)&&!error.message.includes('Optional startup cache'));
 assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.bootstrapRecord,label);
 if(key==='lock'){assert.equal(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.lastNativeOperationCategory,'waiting-for-settings-lock');assert(f.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.storageLockWaitMs>0);}
 const reads=f.reads();await assert.rejects(f.run());assert.equal(f.reads(),reads,'Retry must reuse unresolved bootstrap work, not add native reads');
 assert.equal(f.executions(),0);assert.equal(f.saved.get('data').settings.theme,'retained');
 f.release();await new Promise(resolve=>setTimeout(resolve,10));await f.run();await f.run();assert.equal(f.executions(),1,'Late storage recovery must allow exactly one initialization');assert.equal(f.maxActive(),1,'Bootstrap must not overlap requests on the shared PDA storage bridge');
}
console.log('Actual launcher bootstrap: settings/stats/preferences/snoozes stalls are classified, retries reuse pending work, recovery preserves settings and initializes once.');
