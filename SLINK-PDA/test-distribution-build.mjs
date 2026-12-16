import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCloudflareLauncher, buildDistribution } from './build-distribution.mjs';
import { startLauncher } from './test-support/distribution.mjs';

const boundary = '\n;\n';
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

function assemble({ files, manifest }) {
  const runtime = [];
  const addons = [];
  for (const bundle of manifest.bundles) {
    const text = files.get(bundle.path);
    assert.ok(text, bundle.path);
    const encoded = Buffer.from(text, 'utf8');
    assert.equal(encoded.toString('utf8'), text, bundle.path + ' must encode without losing characters');
    assert.equal(encoded.length, bundle.bytes);
    assert.equal(sha256(text), bundle.sha256);
    assert.doesNotMatch(text, /\/\/[#@] sourceMappingURL=/);
    (bundle.kind === 'runtime' ? runtime : addons).push(text);
  }
  const source = [runtime.join(''), ...addons].join(boundary);
  assert.equal(manifest.revision, 'sha256-' + sha256(source));
  return source;
}

const original = JSON.parse(await readFile(new URL('source-manifest.json', import.meta.url), 'utf8'));
const sourceLauncher = await readFile(new URL(original.output, import.meta.url), 'utf8');
const compiledLoader = sourceLauncher.slice(sourceLauncher.indexOf('function distSanitize('), sourceLauncher.indexOf('function showFailure(')) +
  sourceLauncher.slice(sourceLauncher.indexOf('// Cloudflare distribution.'), sourceLauncher.indexOf('async function waitUntilReady()'));
const origin = 'https://assets.sharedliveintelligencenetwork.app';
const launcher = buildCloudflareLauncher(sourceLauncher, origin);

function fakeClock() {
  let now = 0, nextId = 1;
  const timers = new Map();
  return {
    setTimeout(callback, delay = 0) { const id = nextId++; timers.set(id, { id, at: now + Math.max(0, Number(delay) || 0), callback }); return id; },
    clearTimeout(id) { timers.delete(id); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers.values()].filter(timer => timer.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!next) break;
        timers.delete(next.id); now = next.at; next.callback();
        await new Promise(resolve => setImmediate(resolve));
      }
      now = end;
      await new Promise(resolve => setImmediate(resolve));
    },
    get now() { return now; },
  };
}

async function timedRequest(delay) {
  const clock = fakeClock();
  const context = { COMPILED_MANIFEST_URL: origin + '/pda/manifest.json', setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout, URL, TextEncoder, Promise, Date, Math };
  context.globalThis = context;
  runInNewContext(compiledLoader + '\nglobalThis.__testDistRequest=distRequest;', context);
  const result = context.__testDistRequest(origin + '/bundle.js', 'PDA_httpGet', () =>
    new Promise(resolve => clock.setTimeout(() => resolve({ status: 200, data: 'bundle' }), delay)))
    .then(value => ({ value }), error => ({ error }));
  await clock.advance(Math.min(delay, 30_000));
  const outcome = await result;
  if (delay <= 30_000) {
    assert.equal(outcome.value, 'bundle');
    assert.equal(clock.now, delay, 'A healthy response must not wait for the timeout');
  } else {
    assert.equal(outcome.error?.code, 'SLINK_DIST_TIMEOUT');
    await clock.advance(delay - 30_000);
    assert.equal(outcome.error?.code, 'SLINK_DIST_TIMEOUT', 'A late response cannot replace the timeout result');
  }
}

test('bundle transport accepts fast, 15 second and 25 second responses, then times out after 30 seconds', async () => {
  await timedRequest(0);
  await timedRequest(15_000);
  await timedRequest(25_000);
  await timedRequest(30_001);
});

test('a hung or rejected native GET leaves time for independent browser fallback', async () => {
  for (const rejection of [false, true]) {
    const clock = fakeClock();
    const requests = [];
    const context = {
      COMPILED_MANIFEST_URL: origin + '/pda/manifest.json', setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, URL, TextEncoder, Date: { now: () => clock.now },
      PDA_httpGet: () => {
        requests.push('PDA_httpGet');
        return rejection ? Promise.reject(new TypeError('fixture')) : new Promise(() => {});
      },
      fetch: async () => { requests.push('fetch'); return new Response('manifest'); },
      GM_xmlhttpRequest: () => assert.fail('PDA GM HTTP aliases native GET'),
    };
    runInNewContext(compiledLoader + '\nglobalThis.testDistFetch=distFetch;', context);
    const result = context.testDistFetch(context.COMPILED_MANIFEST_URL);
    await clock.advance(6000);
    assert.equal(await result, 'manifest');
    assert.deepEqual(requests, ['PDA_httpGet', 'fetch']);
  }
});

test('single native transport retries transient errors but never duplicates a stalled request', async () => {
  const clock = fakeClock();
  let calls = 0;
  const context = {
    COMPILED_MANIFEST_URL: origin + '/pda/manifest.json', setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout, URL, Date: { now: () => clock.now },
    PDA_httpGet: async () => { if (++calls === 1) throw new TypeError('fixture'); return { data: 'manifest' }; },
  };
  runInNewContext(compiledLoader + '\nglobalThis.testDistFetch=distFetch;', context);
  const retry = context.testDistFetch(context.COMPILED_MANIFEST_URL);
  await new Promise(resolve => setImmediate(resolve));
  await clock.advance(500);
  assert.equal(await retry, 'manifest');
  assert.equal(calls, 2);
  context.PDA_httpGet = () => { calls++; return new Promise(() => {}); };
  const stall = context.testDistFetch(context.COMPILED_MANIFEST_URL);
  const failed = assert.rejects(stall, error => error.failureCode === 'SLINK_DIST_TIMEOUT' && error.attempt === 1);
  await clock.advance(6000);
  await failed;
  await assert.rejects(context.testDistFetch(context.COMPILED_MANIFEST_URL), { attempt: 0 });
  assert.equal(calls, 3);
});

test('PDA distribution uses deterministic, verified downloads from the real source manifest', async () => {
  const first = await buildDistribution(original);
  const second = await buildDistribution(original);
  assert.deepEqual(first, second);
  assert.equal(first.files.size, 10);
  assert.equal(first.manifest.storageProtocol, original.storageProtocol);
  assert.equal(first.manifest.sourceRevision, original.revision);
  assert.match(assemble(first), /SLINK_PDA_PLUGIN_API/);
});

function fixture() {
  const fragments = ['src/one.part', 'src/two.part'];
  const addons = original.startupAddons.map(addon => addon.source);
  const sources = new Map([
    [fragments[0], '(() => { "use strict"; let count = 0; const label = "🚀";'],
    [fragments[1], 'globalThis.next = () => label + (++count); globalThis.events = [next()]; })();'],
    ...addons.map((path, index) => [path,`// ==/UserScript==\n// @name Sample\n// ==/UserScript==\nglobalThis.events.push(${JSON.stringify(index + ':')} + next());`]),
  ]);
  const manifest = { ...original, fragments };
  function updateRevision() {
    const runtime = fragments.map(path => sources.get(path)).join('');
    manifest.revision = 'sha256-' + sha256([runtime, ...addons.map(path => sources.get(path))].join(boundary));
  }
  updateRevision();
  return { addons, sources, manifest, updateRevision };
}

test('reassembly preserves the private runtime, startup order, and Unicode while dropping userscript headers', async () => {
  const { addons, sources, manifest } = fixture();
  const release = await buildDistribution(manifest, path => sources.get(path));
  const script = assemble(release);
  assert.doesNotMatch(script, /@name Sample|==\/UserScript==/);
  const context = {};
  runInNewContext(script, context);
  assert.deepEqual(Array.from(context.events), ['🚀1', ...addons.map((_, index) => index + ':🚀' + (index + 2))]);
});

test('the build rejects missing, stale, and invalid source inputs', async () => {
  const { sources, manifest, updateRevision } = fixture();
  await assert.rejects(buildDistribution(manifest, path => path === 'src/two.part' ? undefined : sources.get(path)),
    /Cannot read PDA distribution input src\/two\.part/);
  sources.set('src/two.part', 'const invalid = ; })();');
  await assert.rejects(buildDistribution(manifest, path => sources.get(path)), /source revision is stale/);
  updateRevision();
  await assert.rejects(buildDistribution(manifest, path => sources.get(path)), SyntaxError);
});

test('Cloudflare launcher preserves the source version and uses Cloudflare installers and manifest', () => {
  for (const key of ['name', 'namespace', 'match', 'grant']) {
    const pattern = new RegExp('^// @[ ]*' + key + '\\s+.+$', 'gm');
    assert.deepEqual(launcher.match(pattern), sourceLauncher.match(pattern));
  }
  const version = source => source.match(/^\/\/ @version[ \t]+(\S+)/m)[1].split('.').map(Number);
  assert.deepEqual(version(launcher), version(sourceLauncher));
  assert.match(launcher, /@updateURL\s+https:\/\/assets\.sharedliveintelligencenetwork\.app\/pda\/dashboard\.user\.js/);
  assert.match(launcher, /@downloadURL\s+https:\/\/assets\.sharedliveintelligencenetwork\.app\/pda\/dashboard\.user\.js/);
  assert.match(launcher, /@connect\s+assets\.sharedliveintelligencenetwork\.app/);
  assert.match(launcher, /@run-at\s+document-end/);
  assert.match(launcher, /Copy report/);
  assert.match(launcher, /verifiedBundles/);
  assert.doesNotMatch(launcher, /DISTRIBUTION_LAUNCHER_VERSION/);
  assert.equal(launcher,sourceLauncher);
  assert.doesNotMatch(launcher,/githubusercontent\.com|cdn\.jsdelivr\.net|source-manifest\.json/i);
  const alternative = buildCloudflareLauncher(sourceLauncher,'https://slink-test.workers.dev');
  assert.match(alternative,/const compiledManifestUrl = 'https:\/\/slink-test\.workers\.dev\/pda\/manifest\.json';/);
  assert.throws(() => buildCloudflareLauncher(sourceLauncher + '\n// raw.githubusercontent.com', origin), /must use Cloudflare/);
  assert.throws(() => buildCloudflareLauncher(sourceLauncher, origin + '/other'), /HTTPS hostname/);
});

test('Cloudflare builds reject launchers broken by Torn PDA quote normalization', () => {
  const broken = sourceLauncher.replace('function showFailure(', "const example = 'Torn’s page policy';\nfunction showFailure(");
  assert.notEqual(broken, sourceLauncher);
  assert.throws(() => buildCloudflareLauncher(broken, origin), SyntaxError);
});

test('Cloudflare launcher checks a complete compiled release before a single WebView injection', async () => {
  const release = await buildDistribution(original);
  const result = await startLauncher(release);
  assert.equal(result.requests.length, 11);
  assert.equal(result.executions.length, 1);
  assert.match(result.executions[0], new RegExp(release.manifest.revision));
  assert.ok(result.executions[0].includes(assemble(release).slice(0, 256)));
  assert.equal(JSON.parse(result.cacheRecords.get(origin+'/pda/manifest.json?slink-working=2')).active, release.manifest.releaseId);
  assert.equal(result.banner, undefined);
});

test('Cloudflare launcher uses browser fallback after a native rejection and retains verified bundle cache', async () => {
  const release = await buildDistribution(original);
  const failedPath = release.manifest.bundles[0].path;
  const cacheRecords = new Map();
  const result = await startLauncher(release, { failPdaPath: failedPath, cacheRecords });
  const path = '/pda/releases/' + release.manifest.releaseId + '/' + failedPath;
  assert.equal(result.requests.filter(url => new URL(url).pathname === path).length, 2,
    'Fetch should recover the bundle after the native request fails');
  assert.equal(result.requests.some(url => new URL(url).pathname === path && new URL(url).origin === 'https://pda.test'), false,
    'CORS-compatible fetch should not enter the PDA bridge when it succeeds');
  assert.equal(result.executions.length, 1, 'Only checksum-verified bundles are executed');
  const releaseCache = [...cacheRecords.keys()].filter(url => url.includes('/pda/releases/'));
  assert.equal(releaseCache.length, release.manifest.bundles.length, 'Every verified bundle is retained in disposable browser cache');
});

test('verified Cloudflare runtime executes with unresponsive CacheStorage', async () => {
  const release = await buildDistribution(original);
  for (const hangCache of ['open', 'match', 'put']) {
    const result = await startLauncher(release, { hangCache });
    assert.equal(result.executions.length, 1, hangCache);
    assert.equal(result.banner, undefined, hangCache);
  }
});

test('Cloudflare launcher reuses checksum-matching bundles from a prior immutable release', async () => {
  const previous = await buildDistribution(original);
  const cacheRecords = new Map();
  await startLauncher(previous, { cacheRecords });
  const next = { ...previous, manifest: { ...previous.manifest, releaseId: 'sha256-' + sha256('next release') } };
  const result = await startLauncher(next, { cacheRecords });
  assert.ok(result.requests.every(url => new URL(url).pathname === '/pda/manifest.json'));
  assert.equal(result.executions.length, 1, 'Reused bundles are reverified against the selected release manifest');
});

test('Cloudflare update reuses verified cached bundles and fetches just the changed add-on', async () => {
  const release = await buildDistribution(original);
  const runtimeSources = release.manifest.bundles.filter(bundle => bundle.kind === 'runtime').map(bundle => release.files.get(bundle.path));
  const addonSources = release.manifest.bundles.filter(bundle => bundle.kind === 'addon').map(bundle => release.files.get(bundle.path));
  const cached = {
    schema: 1, storageProtocol: release.manifest.storageProtocol, revision: release.manifest.revision,
    signature: release.manifest.revision.slice(7), runtimeSource: runtimeSources.join(''), addonSources,
  };
  const previous=structuredClone(release),records=new Map();
  await startLauncher(previous,{cacheRecords:records});
  const patch = release.manifest.bundles.find(bundle => bundle.kind === 'addon');
  const changed = release.files.get(patch.path) + '\n;globalThis.__testChangedAddon = true;\n';
  patch.bytes = Buffer.byteLength(changed);
  patch.sha256 = sha256(changed);
  release.files.set(patch.path, changed);
  release.manifest.revision = 'sha256-' + sha256([cached.runtimeSource, changed, ...addonSources.slice(1)].join(boundary));

  release.manifest.releaseId='sha256-'+sha256('changed addon release');
  const options={updateHint:JSON.stringify({from:previous.manifest.revision,manifest:release.manifest})};
  const result=await startLauncher(release,{...options,cacheRecords:new Map(records)});
  const releaseRoot='/pda/releases/'+release.manifest.releaseId+'/';
  assert.deepEqual(result.requests.map(url=>new URL(url).pathname),[releaseRoot+patch.path]);
  assert.match(result.executions[0],/__testChangedAddon/);
  for(const [key,text] of records){
    if(key.includes('slink-code=')){
      const record=JSON.parse(text);record.parts[5]='!'+record.parts[5].slice(1);
      records.set(key,JSON.stringify(record));
    }
    if(key.endsWith('addons-2.min.js'))records.set(key,'!'+text.slice(1));
  }
  const fallback=await startLauncher(release,{...options,cacheRecords:records});
  assert.ok(fallback.requests.some(url=>new URL(url).pathname===releaseRoot+'addons-2.min.js'));
  assert.match(fallback.executions[0],/__testChangedAddon/);
});

test('Cloudflare launcher rejects corrupt bytes and retains an existing cached release', async () => {
  const release = await buildDistribution(original);
  const result = await startLauncher(release, { corrupt: true });
  assert.equal(result.executions.length, 0);
  assert.equal(result.writes.length, 0);
  assert.match(result.banner.textContent, /runtime-1\.min\.js\.part.*SHA-256/);
  await result.copyButton.click();
  const diagnostic = JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnostic.launcherVersion, buildCloudflareLauncher(sourceLauncher, origin).match(/^\/\/ @version\s+(\S+)/m)[1]);
  assert.equal(diagnostic.classification, 'SLINK_DIST_CHECKSUM_MISMATCH');
  assert.equal(diagnostic.bundle, 'runtime-1.min.js.part');
  assert.equal(diagnostic.expectedBytes, release.manifest.bundles[0].bytes);
  assert.equal(diagnostic.attempt, 3);
  assert.equal(diagnostic.cachedRuntimeAvailable, false);
  assert.doesNotMatch(JSON.stringify(diagnostic), /test-only|apiKey/i);
  const retained=structuredClone(release),records=new Map();
  await startLauncher(retained,{cacheRecords:records});
  // A manifest failure must leave a genuine working copy available.
  const fallback=await startLauncher(release,{cacheRecords:records,failManifest:true,updateHint:'fetch:other'});
  assert.equal(fallback.executions.length,1);
  assert.equal(fallback.distributionDiagnostic().cachedRuntimeRecoveryResult,'already-running');
});

test('a cached startup blocked on settings does not start an update check', async () => {
  const release = await buildDistribution(original);
  const records=new Map();await startLauncher(release,{cacheRecords:records});
  const result = await startLauncher(release, {
    cacheRecords:records, updateHint:"fetch:other", native: true, failManifest: true, stalledRecord: 'slink-pda-dashboard:ui:v1',
  });
  assert.equal(result.requests.length,0);
  assert.match(result.banner.textContent, /window preferences/);
  await result.copyButton.click();
  const diagnostic = JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnostic.classification, 'SLINK_STORAGE_NATIVE_STALLED');
  assert.equal(diagnostic.bootstrapRecord, 'window preferences');
  assert.equal(diagnostic.bundle, undefined);
  assert.equal(typeof diagnostic.startupAttemptId, 'string');
  assert.doesNotMatch(JSON.stringify(diagnostic), /test-only|apiKey/i);
});

test('Cloudflare launcher rejects unexpected bundle paths before downloading them', async () => {
  const release = await buildDistribution(original);
  release.manifest.bundles[0].path = 'https://outside.example.test/runtime.js';
  const result = await startLauncher(release);
  assert.equal(result.requests.length, 1);
  assert.equal(result.executions.length, 0);
  assert.match(result.banner.textContent, /invalid bundle entry/);
  assert.match(result.banner.textContent, /PDA_httpGet · \d+ ms · HTTP 200/);
  await result.copyButton.click();
  const diagnostic=JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnostic.code,'SLINK_DIST_MANIFEST_INVALID');
  assert.equal(diagnostic.httpStatus,200);
});

test('manifest recovery reports verified cache, preserves it and skips replaying stale cache', async () => {
  const release=await buildDistribution(original);
  const records=new Map();await startLauncher(release,{cacheRecords:records});
  const healthy=await startLauncher(release,{cacheRecords:records,updateHint:'fetch:other',failManifest:true});
  assert.equal(healthy.executions.length,1);
  assert.equal(healthy.distributionDiagnostic().cachedRuntimeRecoveryResult,'already-running');
  const key=[...records.keys()].find(key=>key.includes('slink-code='));
  const damaged=JSON.parse(records.get(key));
  damaged.parts[0]+='!';
  damaged.manifest.bundles[0].sha256=sha256(damaged.parts[0]);
  records.set(key,JSON.stringify(damaged));
  const invalid=await startLauncher(release,{failManifest:true,cacheRecords:records});
  assert.equal(invalid.executions.length,0);
  assert.equal(invalid.distributionDiagnostic().cacheCheck,'verification-failed');
  assert.equal(invalid.writes.length,0);
});

test('a fresh offline install reports the real path and recovers after the connection returns', async () => {
  const release=await buildDistribution(original);
  let offline=true;
  const result=await startLauncher(release,{failManifest:()=>offline});
  assert.equal(result.executions.length,0);
  assert.equal(result.writes.length,0);
  assert.match(result.banner.textContent,/distribution manifest/i);
  assert.match(result.banner.textContent,/fixture fetch failure/);
  assert.match(result.banner.textContent,/PDA_httpGet · \d+ ms · No HTTP response · fixture native failure/);
  assert.match(result.banner.textContent,/Cached runtime: no verified copy/);
  assert.match(result.banner.textContent,/assets\.sharedliveintelligencenetwork\.app\/pda\/manifest\.json/);
  assert.ok(result.requests.every(url=>new URL(url).origin===origin));
  await result.copyButton.click();
  const diagnosis=JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnosis.code,'SLINK_DIST_MANIFEST_FAILED');
  assert.equal(diagnosis.hostname,new URL(origin).hostname);
  assert.equal(diagnosis.pathname,'/pda/manifest.json');
  assert.equal(diagnosis.cachedRuntimeAvailable,false);
  assert.equal(diagnosis.cachedRuntimeRecoveryAttempted,false);
  assert.deepEqual(diagnosis.transportAttempts.map(x=>[x.transport,x.httpStatus,x.underlyingError]),[
    ['PDA_httpGet',null,'fixture native failure'],['fetch',null,'fixture fetch failure'],
  ]);
  assert.match(result.banner.textContent,/Cloudflare manifest · native HTTP · \d+ ms · HTTP 200/);
  assert.equal(diagnosis.cloudflareManifestCheck.httpStatus,200);
  assert.equal(diagnosis.cloudflareManifestCheck.hostname,new URL(origin).hostname);
  assert.equal(diagnosis.cloudflareManifestCheck.pathname,'/pda/manifest.json');
  await result.copyButton.click();
  assert.deepEqual(result.requests.filter(url=>!new URL(url).search),[origin+'/pda/manifest.json']);
  assert.ok(result.requests.every(url=>new URL(url).origin===origin));
  offline=false;
  await result.retryButton.click();
  assert.equal(result.executions.length,1);
  assert.equal(result.banner,undefined);
});

test('manifest diagnostics attach real HTTP status, distinguish known transport errors and do not expose credentials', async () => {
  for(const [networkError,hint] of [
    ['net::ERR_NAME_NOT_RESOLVED','dns'],['TLS handshake failed','tls'],
    ['CORS rejected the request','cors'],['Content Security Policy blocked connect-src','csp'],
  ]){
    const context={COMPILED_MANIFEST_URL:origin+'/pda/manifest.json',URL,Date,setTimeout,clearTimeout,
      fetch:async()=>{throw new TypeError(networkError);},
      PDA_httpGet:async(url,headers)=>{
        assert.equal(new URL(url).pathname,'/pda/manifest.json');
        assert.equal(Object.keys(headers).length,0);
        return {status:503,error:'Native request failed: Authorization: Bearer SECRET_TEST_VALUE_XYZ'};
      }};
    runInNewContext(compiledLoader+'\nglobalThis.read=readSourceManifest;',context);
    await assert.rejects(context.read(),error=>{
      const d=error.diagnostic;
      assert.equal(d.transportAttempts[1].networkHint,hint);
      assert.equal(d.transportAttempts[1].httpStatus,null);
      assert.equal(d.transportAttempts[0].httpStatus,503);
      assert.match(d.transportAttempts[0].underlyingError,/Native request failed/);
      assert.doesNotMatch(JSON.stringify(d),/SECRET_TEST_VALUE_XYZ/);
      return true;
    });
  }
});

test('native rejection can fall back to fetch and a resumed document observes fresh bridge state', async () => {
  const clock=fakeClock();
  const events=new Map();
  const calls=[];
  const previous=new Promise(()=>{});
  const context={COMPILED_MANIFEST_URL:origin+'/pda/manifest.json',URL,Date:{now:()=>clock.now},
    setTimeout:clock.setTimeout,clearTimeout:clock.clearTimeout,
    addEventListener:(type,handler)=>events.set(type,handler),
    document:{readyState:'complete',visibilityState:'hidden',hasFocus:()=>false},
    navigator:{userAgent:'Android Torn PDA/4.0.1',onLine:true},
    __PDA_platformReadyPromise:previous,
    __tornpda:{tab:{state:{isActiveTab:false,isWebViewVisible:false}}},
    PDA_httpGet:async()=>{calls.push('native');throw Error('Native bridge rejected');},
    fetch:async()=>{calls.push('fetch');return new Response('ok');}};
  runInNewContext(compiledLoader+'\nglobalThis.start=distStart;globalThis.snapshot=distSnapshot;globalThis.download=distFetch;',context);
  assert.equal(context.start(),true);
  assert.equal(context.start(),false,'Duplicate launchers in one document are ignored');
  assert.equal(context.snapshot().nativeBridgeReadiness.promise,'pending');
  assert.equal(context.snapshot().lifecycle.activePdaTab,false);
  await clock.advance(12*60*60_000);
  events.get('pageshow')({persisted:true});
  context.document.visibilityState='visible';
  context.__tornpda.tab.state.isActiveTab=true;
  context.__tornpda.tab.state.isWebViewVisible=true;
  context.__PDA_platformReadyPromise=Promise.resolve();
  context.flutter_inappwebview={callHandler(){},_platformReady:true};
  context.snapshot();await new Promise(resolve=>setImmediate(resolve));
  const snapshot=context.snapshot();
  assert.equal(snapshot.nativeBridgeReadiness.promise,'resolved');
  assert.equal(snapshot.lifecycle.bfcacheResumed,true);
  assert.equal(snapshot.lifecycle.activePdaTab,true);
  assert.equal(snapshot.platform,'Android');
  assert.equal(snapshot.pdaVersion,'4.0.1');
  assert.equal(await context.download('https://outside.example/fixture'), 'ok');
  assert.deepEqual(calls,['native','fetch']);
  context.document={readyState:'complete',visibilityState:'visible'};
  assert.equal(context.start(),true,'A replacement document can initialize independently');
});

test('simultaneous launcher injection starts only one runtime per document', async () => {
  const release=await buildDistribution(original);
  const [firstTab,secondTab]=await Promise.all([
    startLauncher(release,{duplicate:true}),startLauncher(release,{duplicate:true})]);
  for(const tab of [firstTab,secondTab]){
    assert.equal(tab.executions.length,1);
    assert.equal(tab.requests.filter(url=>new URL(url).pathname==='/pda/manifest.json').length,1);
  }
});


test('verified browser runtime starts offline without touching the legacy native cache', async () => {
  const release=await buildDistribution(original),cacheRecords=new Map();
  const first=await startLauncher(release,{cacheRecords});
  const legacyKey=first.cacheKey+':verified:v1',legacy={schema:1,active:{revision:'old'}};
  const offline=await startLauncher(release,{cacheRecords,initialSaved:[[legacyKey,legacy]],failManifest:true,
    updateHint:'fetch:other'});
  assert.equal(offline.executions.length,1);
  assert.equal(offline.distributionDiagnostic().cachedRuntimeRecoveryResult,'already-running');
  assert.deepEqual(offline.saved.get(legacyKey),legacy);
  assert.ok(!offline.reads.includes(legacyKey));
  assert.equal(offline.writes.length,0);
});

test('hidden startup resumes once in the visible split-screen panel and keeps the running instance',async()=>{
  const release=await buildDistribution(original),cacheOpens=[];
  const tab=await startLauncher(release,{documentState:{visibilityState:'hidden',hasFocus:()=>false},
    tabState:{isActiveTab:false,isWebViewVisible:false,isOnScreen:false},onCacheOpen:name=>cacheOpens.push(name)});
  assert.equal(tab.context.__SLINK_PDA_STARTUP_DIAGNOSTIC__.startupPhase,'deferred');
  assert.deepEqual([tab.requests.length,tab.reads.length,tab.executions.length,cacheOpens.length],[0,0,0,0]);
  assert.equal(tab.banner,undefined);
  tab.context.document.visibilityState='visible';
  await tab.callbacks.get('visibilitychange')();
  assert.equal(tab.requests.length,0);
  const run=tab.callbacks.get('tornpda:tabState')({detail:{isActiveTab:false,isWebViewVisible:true,isOnScreen:true}});
  tab.callbacks.get('pageshow')({persisted:true});
  await run;
  assert.equal(tab.executions.length,1);
  tab.callbacks.get('pagehide')({});
  tab.callbacks.get('pageshow')({persisted:true});
  assert.equal(tab.requests.length,11);
  assert.equal(tab.executions.length,1);
});

test('storage recovery remains reachable while another context holds the settings lock',async()=>{
  let held=true,cancelled=0;
  const lockManager={request(name,options,callback){
    if(name==='slink-pda-recovered-settings-v2'&&held){
      return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{cancelled++;reject(options.signal.reason);}));
    }
    return (callback||options)();
  }};
  const release=await buildDistribution(original);
  const tab=await startLauncher(release,{lockManager,bootstrapDeadline:100});
  assert.match(tab.banner.textContent,/SLINK_STORAGE_LOCK_WAIT/);
  assert.equal(cancelled,1);
  assert.equal(tab.executions.length,0);
  assert.deepEqual(tab.counts,{runtimeReads:0,runtimeWrites:0,settings:0});
  held=false;
  const before=tab.requests.length;
  await tab.retryButton.click();
  assert.equal(tab.requests.length,before,'Retry reuses verified code');
  assert.equal(tab.executions.length,1);
  assert.equal(tab.banner,undefined);
});
test('a rejected settings read starts only the recovery shell',async()=>{
  const release=await buildDistribution(original);
  const tab=await startLauncher(release,{nativeFailure:true});
  assert.match(tab.banner.textContent,/SLINK_SETTINGS_READ_FAILED/);
  assert.equal(tab.executions.length,0);
  assert.deepEqual(tab.writes,[]);
  assert.ok(tab.retryButton&&tab.copyButton);
  await tab.retryButton.click();
  await tab.retryButton.click();
  await tab.copyButton.click();
  const report=JSON.parse(tab.copiedDiagnostics());
  assert.equal(report.classification,'SLINK_SETTINGS_READ_FAILED');
  assert.equal(report.manualRetryCount,2);
  assert.equal(tab.executions.length,0);
  assert.equal(tab.requests.length,12,'Only the initial distribution and explicit Copy report use HTTP');
});

test('missing and incomplete injected interfaces report distinct failures and leave reload to the user',async()=>{
  const release=await buildDistribution(original);
  for(const partial of [false,true]){
    let reloads=0;
    const tab=await startLauncher(release,{
      documentState:{readyState:'loading',visibilityState:'visible'},
      configureContext(context,callbacks){
        const complete=context.PDA_storage;
        delete context.PDA_storage;
        context.__pdaStorageFactory=partial?()=>({get:complete.get}):undefined;
        const ready=Promise.withResolvers();
        context.__PDA_platformReadyPromise=ready.promise;
        context.flutter_inappwebview={callHandler(){assert.fail('No native storage work is expected');}};
        queueMicrotask(()=>{
          context.__pdaStorageFactory=()=>complete;
          context.document.readyState='interactive';
          ready.resolve();
          callbacks.get('flutterInAppWebViewPlatformReady')();
          callbacks.get('DOMContentLoaded')();
        });
      },
      onReload:()=>reloads++
    });
    assert.equal(tab.banner.open,false);
    assert.equal(tab.banner.children[0].textContent,'SLINK unavailable');
    assert.equal(tab.retryButton,undefined);
    assert.ok(tab.reloadButton&&tab.copyButton);
    const requests=tab.requests.length;
    const banner=tab.banner;
    banner.open=true;
    banner.open=false;
    tab.callbacks.get('pagehide')();
    await tab.callbacks.get('pageshow')({persisted:true});
    await tab.callbacks.get('pageshow')({persisted:true});
    assert.equal(tab.banner,banner);
    assert.equal(tab.banner.open,false);
    assert.equal(tab.requests.length,requests);
    assert.equal(reloads,0);
    assert.deepEqual([tab.reads.length,tab.writes.length,tab.executions.length],[0,0,0]);
    await tab.copyButton.click();
    const report=JSON.parse(tab.copiedDiagnostics());
    assert.equal(report.code,'SLINK_SETTINGS_UNAVAILABLE');
    assert.equal(report.classification,partial?'SLINK_STORAGE_INTERFACE_INCOMPLETE':'SLINK_STORAGE_INTERFACE_MISSING');
    assert.equal(report.transportAvailability.nativeStorage,false);
    assert.equal(report.transportAvailability.nativeHttp,true);
    assert.equal(report.nativeBridgeReadiness.promise,'resolved');
    assert.equal(report.nativeBridgeReadiness.callHandler,true);
    assert.equal(report.cloudflareManifestCheck.httpStatus,200);
    assert.equal(report.storageCapability.injected.get,partial);
    assert.equal(report.storageCapability.injected.set,false);
    assert.equal(report.storageCapability.global.present,false);
    assert.equal(report.manualRetryCount,0);
    assert.ok(report.capabilityDiscoveryElapsedMs>=450);
    assert.equal(report.nativeBridgeOperationElapsedMs,null);
    assert.equal(report.lastNativeOperationCategory,null);
    const samples=Object.fromEntries(report.capabilityTimeline.map(sample=>[sample.phase,sample]));
    assert.equal(samples['launcher-entry'].storage.factoryAvailable,partial);
    assert.equal(samples['dom-ready'].storage.factoryAvailable,true);
    assert.equal(samples['platform-ready'].storage.injected.get,partial);
    assert.equal(report.capabilityTimeline.filter(sample=>sample.phase==='foreground').length,1);
    assert.doesNotMatch(tab.copiedDiagnostics(),/fixtureKey|test-only|slink-build-check/);
    await tab.reloadButton.click();
    await tab.reloadButton.click();
    assert.equal(reloads,1);
    assert.equal(tab.banner,banner,'Reload keeps the unavailable state until navigation');
    const fresh=await startLauncher(release,{cacheRecords:tab.cacheRecords});
    assert.equal(fresh.executions.length,1);
    assert.equal(fresh.banner,undefined);
  }
});

test('a malformed settings value is reported separately from a rejected read',async()=>{
  const release=await buildDistribution(original);
  const tab=await startLauncher(release,{
    configureContext(context){
      const getMany=context.PDA_storage.getMany;
      context.PDA_storage.getMany=async keys=>{
        const result=await getMany(keys);
        if(keys.includes('slink-pda-dashboard:data:v1'))result['slink-pda-dashboard:data:v1']=42;
        return result;
      };
    }
  });
  await tab.copyButton.click();
  const report=JSON.parse(tab.copiedDiagnostics());
  assert.equal(report.classification,'SLINK_SETTINGS_RECORD_UNREADABLE');
  assert.equal(tab.executions.length,0);
  assert.deepEqual(tab.writes,[]);
});

test('a confirmed CSP block suppresses later browser attempts in the same document',async()=>{
  let browserCalls=0,nativeCalls=0;
  const context={URL,Date,setTimeout,clearTimeout,document:{visibilityState:'visible'},
    fetch:async()=>{browserCalls++;throw new TypeError('Content Security Policy blocked connect-src');},
    PDA_httpGet:async()=>{nativeCalls++;throw new Error('Native unavailable');},
    GM_xmlhttpRequest:()=>assert.fail('Alias must not be tried')};
  runInNewContext(compiledLoader+'\nglobalThis.download=distFetch;',context);
  await assert.rejects(context.download(origin+'/pda/manifest.json'));
  await assert.rejects(context.download(origin+'/pda/manifest.json'));
  assert.equal(browserCalls,1);
  assert.equal(nativeCalls,3);
});

test('document-end runs a guarded snapshot on absent, partial or rejected storage',async()=>{
 const release=await buildDistribution(original);
 const key='slink-pda-dashboard:data:mirror:v1';
 const data={settings:{theme:'restored'},_savedAt:10};
 const mirror=JSON.stringify({schema:1,data});
 for(const mode of ['absent','partial','rejected']){
  let late;
  const tab=await startLauncher(release,{nativeFailure:mode==='rejected',documentState:{readyState:'complete',visibilityState:'visible'},
   configureContext(ctx){
    ctx.localStorage.setItem(key,mirror);
    late=ctx.PDA_storage;
    if(mode==='absent')delete ctx.PDA_storage;
    if(mode==='partial')ctx.PDA_storage={get:late.get};
   }});
  assert.equal(tab.banner,undefined);
  assert.equal(tab.executions.length,1);
  const boot=JSON.parse(tab.executions[0].split('globalThis.__SLINK_PDA_BOOTSTRAP__=')[1].split(';\n')[0]);
  assert.equal(boot.storageBackend,'read-only');
  assert.equal(boot.settingsFailure,mode==='rejected'?'read-failed':'interface-unavailable');
  assert.deepEqual(boot['slink-pda-dashboard:data:v1'],data);
  tab.context.PDA_storage=late;
  const send=tab.callbacks.get(boot.storageWriteEvent);
  assert.equal(typeof send,'function');
  send({detail:JSON.stringify({id:17,key:'slink-pda-dashboard:data:v1',value:{settings:{theme:'bad'}}})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(tab.writes,[]);
  assert.equal(tab.context.localStorage.getItem(key),mirror);
 }
});

test('a cached runtime without snapshot protection upgrades before read-only startup',async()=>{
 const files=new Map();
 for(const path of [...original.fragments,...original.startupAddons.map(a=>a.source)]){
  files.set(path,(await readFile(new URL(path,import.meta.url),'utf8')).replaceAll('SLINK_READ_ONLY_SNAPSHOT','previous'));
 }
 const source=[original.fragments.map(path=>files.get(path)).join(''),...original.startupAddons.map(a=>files.get(a.source))].join(boundary);
 const old=await buildDistribution({...original,revision:'sha256-'+sha256(source)},path=>files.get(path));
 const cacheRecords=new Map();
 await startLauncher(old,{cacheRecords});
 const current=await buildDistribution(original);
 const tab=await startLauncher(current,{cacheRecords,configureContext(ctx){
  delete ctx.PDA_storage;
  ctx.localStorage.setItem('slink-pda-dashboard:data:mirror:v1',JSON.stringify({schema:1,data:{settings:{theme:'stored'}}}));
 }});
 assert.equal(tab.executions.length,1);
 assert.ok(tab.executions[0].includes('SLINK_READ_ONLY_SNAPSHOT'));
 assert.ok(tab.executions[0].includes(current.manifest.revision));
});
