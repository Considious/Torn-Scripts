import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildDistribution } from './build-distribution.mjs';
import { origin, startLauncher } from './test-support/distribution.mjs';

const source=JSON.parse(await readFile(new URL('source-manifest.json',import.meta.url)));
const first=await buildDistribution(source);
const digest=text=>createHash('sha256').update(text).digest('hex');
const indexKey=origin+'/pda/manifest.json?slink-working=2';
const sessionKey='slink-pda-dashboard:runtime-cache:v1:main';
function updatedRelease(label){
  const release=structuredClone(first);
  const last=release.manifest.bundles.at(-1);
  const content=release.files.get(last.path)+'\n/* '+label+' */';
  release.files.set(last.path,content);
  last.bytes=Buffer.byteLength(content);
  last.sha256=digest(content);
  const parts=release.manifest.bundles.map(bundle=>release.files.get(bundle.path));
  const runtimeCount=release.manifest.bundles.filter(bundle=>bundle.kind==='runtime').length;
  release.manifest.revision='sha256-'+digest([parts.slice(0,runtimeCount).join(''),...parts.slice(runtimeCount)].join('\n;\n'));
  release.manifest.releaseId='sha256-'+digest(label);
  return release;
}
const second=updatedRelease('candidate');
const runUpdate=(release,options)=>startLauncher(release,{updateHint:JSON.stringify({from:first.manifest.revision,manifest:release.manifest}),...options});
const index=cache=>JSON.parse(cache.get(indexKey));
const session=()=>new Map([[sessionKey+':checked',String(Date.now())]]);

test('bridge calls per startup and update, including completed cache maintenance',async()=>{
  const source=process.env.SLINK_BASELINE_LAUNCHER?await readFile(process.env.SLINK_BASELINE_LAUNCHER,'utf8'):undefined;
  const cacheRecords=new Map();
  const cold=await startLauncher(first,{source,cacheRecords,session:session()});
  const reuse={source,initialSaved:cold.saved};
  const warm=await startLauncher(first,{...reuse,cacheRecords:new Map(cacheRecords),session:session()});
  const update=await runUpdate(second,{...reuse,cacheRecords:new Map(cacheRecords),...(source?{updateHint:"fetch:"+second.manifest.revision}:{})});
  const failed=await startLauncher(second,{...reuse,cacheRecords:new Map(cacheRecords),failManifest:true});
  const unavailable=await startLauncher(first,{source,cacheEnabled:false});
  for(const [scenario,tab] of Object.entries({warm,cold,update,failed,unavailable})){
    assert.equal(tab.executions.length,1,scenario);
    console.log(scenario,tab.counts);
    if(!source)assert.deepEqual(tab.counts,{runtimeReads:0,runtimeWrites:0,settings:6});
  }
});

test('failed initialization and interrupted publication preserve the working runtime',async()=>{
  const records=new Map();await startLauncher(first,{cacheRecords:records});
  for(const fault of ['execution','body','index']){
    const cacheRecords=new Map(records);
    const candidate=await runUpdate(second,{cacheRecords,failExecution:fault==='execution',onCachePut:key=>{
      if(fault==='body'&&key.includes('slink-code=')||fault==='index'&&key===indexKey)throw Error('Interrupted');
    }});
    assert.equal(candidate.executions.length,1);
    assert.equal(index(cacheRecords).active,first.manifest.releaseId);
    assert.equal(candidate.session.has(sessionKey+':rejected'),false);
    const offline=await startLauncher(second,{cacheRecords,session:session(),failManifest:true});
    assert.equal(offline.requests.length,0);
    assert(offline.executions[0].includes(first.manifest.revision));
  }
});
test('slower WebView cannot publish across an intervening successful update',async()=>{
  const records=new Map();await startLauncher(first,{cacheRecords:records});
  let entered,release;
  const started=new Promise(resolve=>{entered=resolve;});
  const blocked=new Promise(resolve=>{release=resolve;});
  const slow=runUpdate(updatedRelease('slow'),{cacheRecords:records,onEvaluate:()=>{entered();return blocked;}});
  await started;
  try{await runUpdate(second,{cacheRecords:records});}finally{release();}
  await slow;
  assert.equal(index(records).active,second.manifest.releaseId);
  assert.equal(index(records).previous,first.manifest.releaseId);
  assert.ok([...records.keys()].some(key=>key.endsWith('slink-code='+first.manifest.releaseId)));
  const offline=await startLauncher(second,{cacheRecords:records,session:session(),failManifest:true});
  assert.equal(offline.requests.length,0);
  assert(offline.executions[0].includes(second.manifest.revision));
});
test('offline startup rechecks the previous working runtime after cache corruption',async()=>{
  const records=new Map();
  await startLauncher(first,{cacheRecords:records});
  await runUpdate(second,{cacheRecords:records});
  records.set(indexKey,JSON.stringify({...index(records),entry:null}));
  records.set(origin+'/pda/manifest.json?slink-code='+second.manifest.releaseId,'damaged');
  const offline=await startLauncher(second,{cacheRecords:records,session:session(),failManifest:true});
  assert.equal(offline.requests.length,0);
  assert(offline.executions[0].includes(first.manifest.revision));
});
test('eviction uses bounded foreground downloads and cache failure stops cache attempts',async()=>{
  const retained=await startLauncher(first);
  const cold=await startLauncher(first,{cacheRecords:new Map(),initialSaved:retained.saved});
  assert.equal(cold.requests.length,first.manifest.bundles.length+1);
  const opens=[];
  const noCache=await startLauncher(first,{onCacheOpen:name=>{opens.push(name);throw Error('Cache unavailable');}});
  assert.equal(noCache.executions.length,1);
  assert.equal(opens.length,1);
  assert.equal(noCache.counts.runtimeWrites,0);
});
test('automatic activation skips an explicitly rejected release and Retry can recover',async()=>{
  const state=session();state.set(sessionKey+':rejected',first.manifest.revision);
  const tab=await startLauncher(first,{session:state});
  assert.equal(tab.executions.length,0);
  assert.match(tab.banner.textContent,/did not start/);
  await tab.retryButton.click();
  assert.equal(tab.executions.length,1);
  assert.equal(state.has(sessionKey+':rejected'),false);
});

test('WebViews without Web Locks can retain the active release in one atomic browser entry',async()=>{
  const cacheRecords=new Map();
  const cold=await startLauncher(first,{cacheRecords,lockManager:{}});
  assert.equal(cold.executions.length,1);
  const warm=await startLauncher(first,{cacheRecords,lockManager:{},failManifest:true,session:session()});
  assert.equal(warm.requests.length,0);
  assert.equal(warm.executions.length,1);
  assert.equal(warm.counts.runtimeReads+warm.counts.runtimeWrites,0);
});

test('invalid candidate download retains the active runtime and its index',async()=>{
  const records=new Map();await startLauncher(first,{cacheRecords:records});
  const damaged=structuredClone(second);
  const last=damaged.manifest.bundles.at(-1);
  damaged.files.set(last.path,'!'+damaged.files.get(last.path).slice(1));
  const before=records.get(indexKey);
  const tab=await runUpdate(damaged,{cacheRecords:records});
  assert.equal(tab.distributionDiagnostic().classification,'SLINK_DIST_CHECKSUM_MISMATCH');
  assert.equal(tab.distributionDiagnostic().cachedRuntimeRecoveryResult,'succeeded');
  assert.equal(records.get(indexKey),before);
  assert.equal(tab.executions.length,1);
  assert(tab.executions[0].includes(first.manifest.revision));
});

test('warm startup checks for updates after execution and activates staged bytes without a manifest request',async()=>{
  const cacheRecords=new Map();
  await startLauncher(first,{cacheRecords});
  const state=new Map();
  let running=false;
  const warm=await startLauncher(second,{cacheRecords,session:state,
    onEvaluate:()=>{running=true;},onManifest:()=>assert.equal(running,true)});
  assert(warm.executions[0].includes(first.manifest.revision));
  assert.deepEqual(warm.requests.map(url=>new URL(url).pathname),[
    '/pda/manifest.json','/pda/releases/'+second.manifest.releaseId+'/'+second.manifest.bundles.at(-1).path,
  ]);
  assert.equal(index(cacheRecords).active,first.manifest.releaseId);
  const switched=await startLauncher(second,{cacheRecords,session:state,failManifest:true});
  assert.deepEqual(switched.requests,[]);
  assert(switched.executions[0].includes(second.manifest.revision));
  const revisited=await startLauncher(second,{cacheRecords,session:state,failManifest:true});
  assert.deepEqual(revisited.requests,[]);
  assert(revisited.executions[0].includes(second.manifest.revision));
});

test('failed candidate is quarantined across sessions and restored version offers opt-in diagnostics',async()=>{
  const cacheRecords=new Map();await startLauncher(first,{cacheRecords});
  let reloads=0;
  await runUpdate(second,{cacheRecords,onEvaluate:()=>{throw new SyntaxError('private exception text');},onReload:()=>reloads++});
  assert.equal(reloads,1);
  const tab=await startLauncher(second,{cacheRecords,session:session(),failManifest:true});
  assert.equal(tab.executions.length,1);
  assert.equal(tab.session.get(sessionKey+':rejected'),second.manifest.revision);
  const card=tab.context.document.getElementById('slink-recovery-notice');
  assert.ok(card);
  let sent;
  tab.context.fetch=async(url,options)=>{sent=JSON.parse(options.body);return Response.json({receipt:'0123456789abcdef'},{status:201});};
  const click=label=>card.children.find(el=>el.textContent===label).click({isTrusted:true});
  click('Review report');
  assert.equal(sent,undefined);
  click('Send report');
  await new Promise(resolve=>setTimeout(resolve,40));
  assert.equal(sent.failed,second.manifest.revision);
  assert.equal(sent.restored,first.manifest.revision);
  assert.doesNotMatch(JSON.stringify(sent),/private exception/);
  const next=await startLauncher(second,{cacheRecords,session:session(),failManifest:true});
  assert.ok(!next.context.document.getElementById('slink-recovery-notice'));
  assert.equal(next.session.get(sessionKey+':rejected'),second.manifest.revision);
});

test('previously active code can fail on a later launch and recover offline without looping',async()=>{
  const cacheRecords=new Map();await startLauncher(first,{cacheRecords});
  await runUpdate(second,{cacheRecords});
  let reloads=0;
  const sessionState=session();
  const options={cacheRecords,session:sessionState,failManifest:true,onReload:()=>reloads++};
  await startLauncher(second,{...options,onEvaluate:()=>{throw new SyntaxError();}});
  assert.equal(reloads,1);
  const recovered=await startLauncher(second,options);
  assert.equal(recovered.executions.length,1);
  assert.ok(!recovered.executions[0].includes('/* candidate */'));
  assert.ok(recovered.context.document.getElementById('slink-recovery-notice'));
  assert.equal(reloads,1);
});
