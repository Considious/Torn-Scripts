import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const source=await read('./src/00-theme-artwork.part');
const shell=await read('./src/90-shell-bootstrap.part');
const origin='https://assets.sharedliveintelligencenetwork.app';
const id='slink-candy-cartel';
const asset=Buffer.from('fixture image');
const sha256=createHash('sha256').update(asset).digest('hex');
const alias='/api/assets/pda/themes/candy.webp';
const path='/api/assets/files/'+sha256+'/candy.webp';
const manifest={schema:1,id,files:[{alias,path,sha256,size:asset.length,type:'image/webp'}]};

function fixture(stores=new Map()){
 const requests=[],revoked=[];
 let objectSequence=0;
 const harness={offline:false,corrupt:false,manifest};
 const context=vm.createContext({
  crypto:webcrypto,AbortController,atob,Blob,Response,Uint8Array,Date,setTimeout,clearTimeout,
  URL:{createObjectURL:()=>`blob:verified-${++objectSequence}`,revokeObjectURL:url=>revoked.push(url)},
  caches:{
   open:async name=>{
    const files=stores.get(name)||new Map();stores.set(name,files);
    return {match:async key=>files.get(key)?.clone(),put:async(key,value)=>files.set(key,value.clone()),
     keys:async()=>[...files.keys()].map(url=>({url})),delete:async key=>files.delete(key)};
   },
   delete:async name=>stores.delete(name)
  },
  fetch:async url=>{
   requests.push(url);
   if(harness.offline)throw Error('offline');
   if(harness.csp)throw new TypeError('WebView denied fetch');
   assert.ok(url.startsWith(origin+'/api/assets/'));
   if(url.endsWith('.json'))return Response.json(harness.manifest);
   return new Response(harness.corrupt?Buffer.alloc(asset.length):asset,{headers:{'Content-Type':'image/webp'}});
  }
 });
 vm.runInContext(source,context);
 return Object.assign(harness,{requests,revoked,api:context.SLINK_PDA_THEME_ARTWORK});
}

test('default artwork is idle, one pack verifies atomically, and retained files load offline',async()=>{
 const stores=new Map(),f=fixture(stores),progress=[];
 await f.api.load('slink-dark');
 assert.deepEqual(f.requests,[]);
 await f.api.load(id,(done,total)=>progress.push([done,total]));
 assert.deepEqual(f.requests,[origin+'/api/assets/theme-packs/'+id+'.json',origin+path]);
 assert.deepEqual(progress,[[0,1],[1,1]]);
 assert.equal(f.api.ready(id),true);
 assert.equal(f.api.owns(f.api.resolve(origin+alias)),true);
 const offline=fixture(stores);offline.offline=true;
 await offline.api.load(id);
 assert.deepEqual(offline.requests,[]);
 await offline.api.remove(id);
 assert.equal(offline.api.ready(id),false);
 assert.equal(stores.size,0);
 assert.deepEqual(offline.revoked,['blob:verified-1']);
});

test('invalid manifests and corrupt downloads leave artwork inactive and can retry',async()=>{
 const f=fixture();
 f.manifest={...manifest,files:[{...manifest.files[0],path:'https://other.example/file'}]};
 await assert.rejects(f.api.load(id),/entry is invalid/);
 assert.equal(f.api.ready(id),false);
 f.manifest=manifest;f.corrupt=true;
 await assert.rejects(f.api.load(id),/verification/);
 assert.equal(f.api.ready(id),false);
 f.corrupt=false;
 await f.api.load(id);
 assert.equal(f.api.ready(id),true);
});

test('a WebView fetch exception uses the approved text transport and still checks the asset hash',async()=>{
 const f=fixture();f.csp=true;
 const requests=[];
 await f.api.load(id,()=>{},async url=>{
  requests.push(url);
  if(url.endsWith('.json'))return manifest;
  // The first transport URL could have cached an empty HTTP 200 response.
  return {type:'image/webp',image:url.endsWith('&v=2')?asset.toString('base64'):''};
 });
 assert.deepEqual(requests,[origin+'/api/assets/theme-packs/'+id+'.json',origin+path+'?encoding=base64&v=2']);
 assert.equal(f.api.ready(id),true);
});

test('theme selection waits for verified artwork and ignores superseded choices',async()=>{
 let resolve,loads=0;
 const status={textContent:''},active=[],host={dataset:{}},state={theme:id};
 const global={SLINK_PDA_THEME_ARTWORK:{optional:theme=>theme===id,ready:()=>false,load:()=>{
  loads++;return new Promise(done=>{resolve=done;});
 }}};
 const context=vm.createContext({
  global,host,state,shadow:{querySelector:()=>status},defaults:{theme:'slink-dark'},
  themeCatalog:()=>[{id,label:'Candy Cartel',scope:'owned'},{id:'slink-dark'}],
  hasThemeScope:()=>true,renderThemeChoices(){},requestJsonRaw(){},
  applyTheme(theme,persist){host.dataset.theme=theme;state.theme=theme;active.push([theme,persist]);}
 });
 vm.runInContext(shell.slice(shell.indexOf('let pendingThemeChange='),shell.indexOf('function resolveThemeArtwork(')),context);
 const restore=context.setTheme(id,false);
 assert.equal(host.dataset.theme,'slink-dark');
 assert.equal(state.theme,id);
 assert.match(status.textContent,/requires downloading/);
 context.setTheme('slink-dark');
 resolve();
 await restore;
 assert.equal(loads,1);
 assert.deepEqual(active,[['slink-dark',false],['slink-dark',true]]);
});
