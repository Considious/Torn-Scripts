import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const core=fs.readFileSync(new URL('./src/00-runtime-core.part',import.meta.url),'utf8');
const native=new Map();let fail=false;
const bootstrap={_savedAt:1,apiKey:'',settings:{alerts:{enabledTypes:{cityItems:true}}},caches:{}};
const data={_savedAt:2,apiKey:'',sessions:{},settings:{alerts:{enabledTypes:{cityItems:true},snoozedUntil:{}},mugging:{maxFairFight:3},plugins:{}},caches:{}};
const ctx=vm.createContext({console,DATA_STORAGE_KEY:'data',DATA_MIRROR_KEY:'mirror',SETTINGS_STORAGE_KEY:'settings',STORAGE_KEY:'ui',OWN_BATTLE_STATS_STORAGE_KEY:'stats',ALERT_SNOOZE_STORAGE_KEY:'snoozes',TARGET_RECORDS_KEY:'targets',PDA_STORAGE_WRITE_EVENT:'',PDA_BOOTSTRAP:{data:bootstrap},GM_API:{set:async(key,value)=>{if(fail)throw Error('Native unavailable');native.set(key,structuredClone(value));},get:async(key,fallback)=>native.get(key)??fallback},global:{setTimeout,clearTimeout,localStorage:{getItem:()=>null,setItem(){throw Object.assign(Error('Quota exceeded'),{name:'QuotaExceededError'});},removeItem(){}}},document:{},dataState:data,moduleRoot:()=>null,writeAlertSnoozes:()=>Promise.resolve(),lastPersistedSettings:structuredClone(data.settings),lastPersistedTargets:{},lastPersistedProtected:{apiKey:'',sessions:{}},CustomEvent:class{}});
const bridge=core.slice(core.indexOf('const pendingStorageWrites='),core.indexOf('try { delete global[PDA_BOOTSTRAP_KEY]'));
const helpers=core.slice(core.indexOf('function storedRecord(value)'),core.indexOf('function normalizeAlertSnoozes('));
const merge=core.slice(core.indexOf('function cloneSettings('),core.indexOf('function readDataState()'));
const write=core.slice(core.indexOf('function writeDataState()'),core.indexOf('function currentApiKey()'));
vm.runInContext(bridge+helpers+merge+write,ctx);
// Match the actual core's normalized startup snapshot before the first save.
ctx.storageWrite.records=new Map([['data',structuredClone(data)]]);
ctx.dataState.apiKey='synthetic-member-key';
await ctx.writeDataState();
await ctx.writeDataState();
assert.equal(ctx.dataState.apiKey,'synthetic-member-key','A failed browser mirror must not replace the entered key with stale bootstrap data');
ctx.dataState.settings.plugins.chat={enabled:true};
await ctx.writeDataState();
assert.equal(ctx.dataState.settings.alerts.enabledTypes.cityItems,true,'Missing settings mirror is not authoritative deletion of unchanged fields');
assert.equal(ctx.dataState.settings.mugging.maxFairFight,3);
ctx.dataState.settings.alerts.enabledTypes.cityItems=false;
await ctx.writeDataState();await ctx.writeDataState();
assert.equal(native.get('data').apiKey,'synthetic-member-key');
assert.equal(native.get('data').settings.alerts.enabledTypes.cityItems,false);
fail=true;ctx.dataState.apiKey='synthetic-new-intent';
await assert.rejects(ctx.writeDataState(),/Native unavailable/);
assert.equal(native.get('data').apiKey,'synthetic-member-key','Native failure must never be reported or treated as persisted success');
assert.equal(ctx.storageRead('data',{}).apiKey,'synthetic-new-intent','Unsaved current intent remains available for explicit retry, not a saved acknowledgement');
fail=false;await ctx.writeDataState();assert.equal(native.get('data').apiKey,'synthetic-new-intent');
ctx.storageDelete('data');assert.equal(ctx.storageWrite.records.has('data'),false,'Explicit deletion must not resurrect the in-page recovery record');
console.log('Full browser storage: entered keys/default settings/alert choices retained; native failures still reject; explicit retry preserves intent; deletion clears only in-page recovery.');

{
 const mutations=[];
 const recovery=vm.createContext({PDA_BOOTSTRAP:{storageBackend:'read-only'},PDA_STORAGE_WRITE_EVENT:'',
  document:{},global:{localStorage:{setItem:()=>mutations.push('set'),removeItem:()=>mutations.push('remove')}},
  GM_API:{set:()=>mutations.push('gm-set'),remove:()=>mutations.push('gm-remove')}});
 vm.runInContext(bridge+helpers+merge+write,recovery);
 for (const action of [()=>recovery.writeDataState(),()=>recovery.storageWrite('ui',{}),
   ()=>recovery.flushPdaStorage(),()=>recovery.retryPdaStorage(),()=>recovery.recoverPdaSettings(true,true)]){
  await assert.rejects(action(),/SLINK_READ_ONLY_SNAPSHOT/);
 }
 recovery.storageDelete('data');
 recovery.writeDataMirror({settings:{}});
 assert.deepEqual(mutations,[]);
}
