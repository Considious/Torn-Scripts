// Offline cross-repository gate. Requires a prepared, signed Android distribution.
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {buildDistribution} from '../build-distribution.mjs';
import {startLauncher} from '../test-support/distribution.mjs';
const path=process.argv[2]||'../../SLINK-Android/build/distribution/android';
const envelope=JSON.parse(read(join(path,'latest.json')));
const {split,revision}=JSON.parse(envelope.payload);
const release=await buildDistribution(JSON.parse(read('source-manifest.json')));
assert.equal(split.compiled,release.manifest.revision);
release.manifest.mobile={payload:envelope.payload,signature:envelope.webSignature};
const cacheRecords=new Map(), hits=[];
function configureContext(ctx){
  ctx.atob=atob;
  const fallback=ctx.PDA_httpGet;
  ctx.PDA_httpGet=async url=>{
    const name=new URL(url).pathname;
    if(!name.startsWith('/android/shared/'))return fallback(url);
    hits.push(name);
    assert.match(name,/^\/android\/shared\/[a-f0-9]{64}\.json$/);
    return {status:200,data:read(join(path,name.slice('/android/'.length)),'utf8')};
  };
}
const started=await startLauncher(release,{configureContext,cacheRecords});
assert.equal(started.executions.length,1,started.banner?.textContent);
assert.deepEqual(hits.sort(),[split.core,split.pda].map(r=>'/android/shared/'+r.sha256+'.json').sort());
const index=[...cacheRecords.keys()].find(k=>k.includes('slink-working='));
assert.equal(JSON.parse(cacheRecords.get(index)).floor,revision);
const offline=await startLauncher(release,{configureContext,cacheRecords,failManifest:true});
assert.equal(offline.executions.length,1);
assert.equal(hits.length,2);
const invalid=structuredClone(release);
invalid.manifest.mobile.payload+=' ';
assert.equal((await startLauncher(invalid,{configureContext})).executions.length,0);
assert.equal(hits.length,2);
console.log('PASS signed shared release, exact two object requests, offline startup, altered signature rejected');
const old=structuredClone(release);
delete old.manifest.mobile;
old.manifest.releaseId='sha256-'+'1'.repeat(64);
const upgradeCache=new Map();
await startLauncher(old,{cacheRecords:upgradeCache});
const updated=await startLauncher(release,{configureContext,cacheRecords:upgradeCache,
 updateHint:JSON.stringify({from:old.manifest.revision,manifest:release.manifest})});
assert.equal(updated.executions.length,1);
const saved=JSON.parse(upgradeCache.get(index));
assert.equal(saved.floor,revision);
assert.equal(saved.previous,old.manifest.releaseId);
assert.equal(hits.length,4);
console.log('PASS migration with the same compiled revision and previous package retained');
