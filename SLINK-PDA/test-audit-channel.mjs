import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const loader=read('./SLINK_PDA_Dashboard.user.js');
const root='https://raw.githubusercontent.com/Considious/Torn-Scripts/main/SLINK-PDA/';
assert.ok(loader.includes(root),'PDA source downloads must follow the installable main branch rather than a pinned historical commit.');
assert.doesNotMatch(loader,/Torn-Scripts\/[a-f0-9]{40}\/SLINK-PDA\//,'Runtime loading must not remain pinned to a historical source commit.');
assert.ok(loader.includes('/main/SLINK-PDA/SLINK_PDA_Dashboard.user.js'),'Userscript updates must stay on the main branch.');
const cacheKey='slink-pda-dashboard:runtime-cache:v1:main';
const indexKey=cacheKey+':verified:v1';
const testerKey='slink-pda-dashboard:runtime-cache:audit-test:v1';
const testerCache={revision:'tester-only'};
const requests=[],native=new Map([[testerKey,testerCache]]),local=new Map(),locks=new Map();
let host=null,injected='';
const sandbox={console,URL,TextEncoder,setTimeout,clearTimeout,crypto:webcrypto,
 document:{getElementById:id=>id==='slink-pda-dashboard-host'?host:null,addEventListener(){}},
 localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value)},
 sessionStorage:{getItem:()=>null,removeItem(){}},
 navigator:{locks:{request:(name,options,callback)=>{
   const run=callback||options;
   const task=(locks.get(name)||Promise.resolve()).then(run);
   locks.set(name,task.catch(()=>{}));
   return task;
 }}},
 PDA_storage:{
   get:async(key,fallback)=>structuredClone(native.get(key)??fallback),
   getMany:async keys=>Object.fromEntries(keys.map(key=>[key,structuredClone(native.get(key)??null)])),
   set:async(key,value)=>native.set(key,structuredClone(value)),
   setMany:async values=>{for(const [key,value] of Object.entries(values))native.set(key,structuredClone(value));},
   list:async()=>[...native.keys()],
   delete:async key=>native.delete(key)
 },
 PDA_httpGet:async url=>{
   requests.push(url);assert.ok(url.startsWith(root),'Runtime downloads must stay inside the selected main branch.');
   const path=url.slice(root.length).split('?')[0];
   return {status:200,data:read('./'+path)};
 },
 PDA_evaluateJavascript:async source=>{injected=source;host={dataset:{slinkReady:'true',slinkAddonsReady:'true'}};}
};
sandbox.globalThis=sandbox;
await vm.runInNewContext(loader,sandbox);
const manifest=JSON.parse(read('./source-manifest.json'));
assert.equal(requests.length,1+manifest.fragments.length+manifest.startupAddons.length,'The manifest and every startup file must load from the current branch at startup.');
const authoredBuild=read('./src/00-runtime-core.part').match(/^const BUILD = (.+);/m)?.[1];
assert.ok(authoredBuild?.includes('sourceRevision'), 'Runtime build identity must be derived from the live source manifest.');
assert.ok(injected.includes(`const BUILD = ${authoredBuild};`));
assert.ok(injected.includes('SLINK_PDA_Direct_Addon_4.js'));
const index=native.get(indexKey);
assert.equal(index?.schema,1,'The main runtime must be retained in its verified native index.');
assert.equal(index.active.revision,manifest.revision);
const parts=Array.from({length:Math.ceil(index.active.length/48000)},(_,part)=>{
 const source=native.get(`${indexKey}:part:${index.active.digest}:${part}`);
 assert.equal(typeof source,'string',`Missing main runtime segment ${part}`);
 return source;
});
const serialized=parts.join('');
assert.equal(serialized.length,index.active.length);
assert.equal(createHash('sha256').update(serialized).digest('hex'),index.active.digest);
const cached=JSON.parse(serialized);
assert.ok(cached.runtimeSource.includes("const CLIENT_VERSION = 'pda-' + String(global.__SLINK_PDA_BOOTSTRAP__?.sourceRevision"));
assert.equal(native.has(cacheKey),false,'The launcher must not write the legacy monolithic cache row.');
assert.deepEqual(native.get(testerKey),testerCache,'The separate tester runtime cache must remain untouched.');
console.log('PDA release loader follows the live branch, evaluates all startup files and isolates its runtime cache.');
