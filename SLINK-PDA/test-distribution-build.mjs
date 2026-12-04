import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCloudflareLauncher, buildDistribution } from './build-distribution.mjs';
import { wrapInstalledUserscript } from './pda-userscript.mjs';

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

test('a hung or rejected public fetch leaves time for native fallback', async () => {
  for (const rejection of [false, true]) {
    const clock = fakeClock();
    const requests = [];
    const context = {
      COMPILED_MANIFEST_URL: origin + '/pda/manifest.json', setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, URL, TextEncoder, Date: { now: () => clock.now },
      fetch: () => {
        requests.push('fetch');
        return rejection ? Promise.reject(new TypeError('fixture')) : new Promise(() => {});
      },
      PDA_httpGet: async () => { requests.push('PDA_httpGet'); return { data: 'manifest' }; },
      GM_xmlhttpRequest: () => assert.fail('PDA GM HTTP aliases native GET'),
    };
    runInNewContext(compiledLoader + '\nglobalThis.testDistFetch=distFetch;', context);
    const result = context.testDistFetch(context.COMPILED_MANIFEST_URL);
    await clock.advance(6000);
    assert.equal(await result, 'manifest');
    assert.deepEqual(requests, ['fetch', 'PDA_httpGet']);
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
  assert.match(launcher, /@run-at\s+document-start/);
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

function verifiedOlderRuntime(){
  const bundle={schema:1,storageProtocol:3,revision:'older-github-build',
    runtimeSource:'/* old cached runtime '+'.'.repeat(1200)+'*/',addonSources:['/*'+'.'.repeat(150)+'*/']};
  return {...bundle,signature:sha256([bundle.runtimeSource,...bundle.addonSources].join(boundary))};
}

async function startLauncher(release, { corrupt = false, cache = null, native = true, failPdaPath = '', cacheRecords = new Map(), hangCache = '', failManifest = false, stalledRecord = '', duplicate = false, initialSaved = [], updateHint = '' } = {}) {
  const requests = [], executions = [], reads = [], writes = [];
  const settingsKey = 'slink-pda-dashboard:data:v1';
  const cacheKey = 'slink-pda-dashboard:runtime-cache:v1:main';
  const settings = { settings: { theme: 'saved' }, apiKey: 'test-only', targets: { 42: { note: 'keep' } }, _savedAt: 10 };
  const saved = new Map([...initialSaved,[settingsKey, structuredClone(settings)]]);
  if (cache) saved.set(cacheKey, cache);
  const hint=updateHint||(cache?'fetch:'+release.manifest.revision:'');
  const pending = new Map(hint ? [[cacheKey + ':pending',hint]] : []);
  const local = new Map();
  const domStore = records => ({
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  });
  const get = async (key, fallback) => {
    reads.push(key);
    if (key === stalledRecord) return new Promise(() => {});
    return structuredClone(saved.get(key) ?? fallback);
  };
  const set = async (key, value) => {
    writes.push(key);
    saved.set(key, structuredClone(value));
  };
  const fails=()=>typeof failManifest==='function'?failManifest():failManifest;
  let host,banner,copiedDiagnostics='';
  const elements=new Map();
  const attach=element=>{
    if(element.id)elements.set(element.id,element);
    for(const child of element.children)attach(child);
  };
  const detach=element=>{
    if(element.id)elements.delete(element.id);
    for(const child of element.children)detach(child);
  };
  const createElement=()=>({
    style:{},children:[],ownText:'',setAttribute(){},focus(){},select(){this.selected=true;},
    get textContent(){return this.ownText+this.children.map(child=>child.textContent).join(' ');},
    set textContent(text){this.ownText=text;},
    appendChild(child){this.children.push(child);},
    remove(){detach(this);if(this===banner)banner=undefined;},
    addEventListener(name,callback){this[name]=callback;}
  });
  const context = {
    console: { error() {}, warn() {}, debug() {} }, URL, TextEncoder, setTimeout: (fn, ms) => setTimeout(fn, stalledRecord && ms === 8000 ? 100 : stalledRecord && ms === 100 ? 1 : ms), clearTimeout, crypto: webcrypto,
    sessionStorage: domStore(pending), localStorage: domStore(local),
    location: { reload() { assert.fail('A download failure must not trigger a page reload'); } },
    document: {
      getElementById:id=>id==='slink-pda-dashboard-host'?host:elements.get(id),
      addEventListener(){},createElement,
      body:{appendChild(element){attach(element);if(element.id==='slink-pda-runtime-load-error')banner=element;}},
    },
    navigator: { clipboard: { writeText: async value => { copiedDiagnostics = value; } } },
    GM_getValue: get, GM_setValue: set,
    PDA_httpGet: async input => {
      const url = new URL(input);
      requests.push(url.href);
      assert.equal(url.origin, origin);
      if (fails() && url.pathname === '/pda/manifest.json' && url.search) throw new TypeError('fixture native failure');
      if (url.pathname === '/pda/manifest.json') return { status: 200, data: JSON.stringify(release.manifest) };
      const prefix = '/pda/releases/' + release.manifest.releaseId + '/';
      assert.ok(url.pathname.startsWith(prefix), 'Only immutable URLs for the selected release are allowed');
      assert.equal(url.search, '');
      const path = url.pathname.slice(prefix.length);
      const source = release.files.get(path);
      assert.ok(source, path);
      if (path === failPdaPath) throw Error('PDA native transport unavailable');
      const data = corrupt && path === 'runtime-1.min.js.part' ? '!' + source.slice(1) : source;
      return { status: 200, data };
    },
    GM_xmlhttpRequest: options => {
      const url = new URL(options.url);
      requests.push(url.href);
      if (fails() && url.pathname === '/pda/manifest.json') {
        options.onerror();
        return { abort() {} };
      }
      assert.equal(options.anonymous, true);
      assert.equal(options.withCredentials, false);
      const path = url.pathname.split('/').pop();
      const source = release.files.get(path);
      const data = corrupt && path === 'runtime-1.min.js.part' ? '!' + source.slice(1) : source;
      options.onload({ status: 200, responseText: data });
      return { abort() {} };
    },
    fetch: async input => {
      const url = new URL(input); requests.push(url.href);
      if (fails() && url.pathname === '/pda/manifest.json') throw new TypeError('fixture fetch failure');
      if (url.pathname === '/pda/manifest.json') return new Response(JSON.stringify(release.manifest), { status: 200 });
      const path = url.pathname.split('/').pop();
      const source = release.files.get(path);
      const data = corrupt && path === 'runtime-1.min.js.part' ? '!' + source.slice(1) : source;
      return data ? new Response(data, { status: 200 }) : new Response('', { status: 404 });
    },
    PDA_evaluateJavascript: async source => {
      executions.push(source);
      host = { dataset: { slinkReady: 'true', slinkAddonsReady: 'true' } };
    },
  };
  context.Response = Response;
  const hang = () => new Promise(() => {});
  context.caches = { open: async () => hangCache === 'open' ? hang() : ({
    match: async key => hangCache === 'match' ? hang() : cacheRecords.has(typeof key === 'string' ? key : key.url) ? new Response(cacheRecords.get(typeof key === 'string' ? key : key.url)) : null,
    put: async (key, response) => hangCache === 'put' ? hang() : cacheRecords.set(String(key), await response.text()),
    keys: async () => [...cacheRecords.keys()].map(url => ({ url })),
    delete: async key => cacheRecords.delete(typeof key === 'string' ? key : key.url),
  }) };
  if (native) {
    context.navigator = { ...context.navigator, locks: { request: (_name, task) => task() } };
    context.PDA_storage = {
      get, set, list: async () => [...saved.keys()],
      getMany: async keys => Object.fromEntries(await Promise.all(keys.map(async key => [key, await get(key)]))),
      setMany: async records => { for (const [key, value] of Object.entries(records)) await set(key, value); },
      delete: async key => saved.delete(key),
    };
  }
  context.window = context;
  context.__pdaStorageFactory = () => context.PDA_storage;
  const installedLauncher = wrapInstalledUserscript(launcher.replace(
    "\n(async()=>{'use strict';", "\nglobalThis.testStartup=(async()=>{'use strict';"));
  const start = () => {
    runInNewContext(installedLauncher,context);
    assert.equal(typeof context.testStartup?.then, 'function');
    return context.testStartup;
  };
  if(duplicate)await Promise.all([start(),start()]);
  else await start();
  assert.deepEqual(saved.get(settingsKey), settings);
  if (executions.length) assert.ok(reads.includes(settingsKey), 'The runtime bootstrap must use the existing settings key');
  assert.ok(!writes.includes(settingsKey), 'A launcher update must not replace the inherited settings');
  return {requests,executions,writes,saved,cacheKey,get banner(){return banner;},
    get retryButton(){return elements.get('slink-pda-runtime-retry');},
    get copyButton(){return elements.get('slink-pda-runtime-diagnostic-copy');},
    copiedDiagnostics:()=>copiedDiagnostics,distributionDiagnostic:()=>context.__SLINK_PDA_DISTRIBUTION_DIAGNOSTIC__};
}

test('Cloudflare launcher checks a complete compiled release before a single WebView injection', async () => {
  const release = await buildDistribution(original);
  const result = await startLauncher(release);
  assert.equal(result.requests.length, 11);
  assert.equal(result.executions.length, 1);
  assert.match(result.executions[0], new RegExp(release.manifest.revision));
  assert.ok(result.executions[0].includes(assemble(release).slice(0, 256)));
  assert.equal(result.saved.get(result.cacheKey + ':verified:v1')?.active.revision, release.manifest.revision);
  assert.equal(result.banner, undefined);
});

test('Cloudflare launcher prefers independent browser fetch and retains verified bundle cache', async () => {
  const release = await buildDistribution(original);
  const failedPath = release.manifest.bundles[0].path;
  const cacheRecords = new Map();
  const result = await startLauncher(release, { failPdaPath: failedPath, cacheRecords });
  const path = '/pda/releases/' + release.manifest.releaseId + '/' + failedPath;
  assert.equal(result.requests.filter(url => new URL(url).pathname === path).length, 1,
    'CORS-compatible fetch should download the public bundle without entering the PDA bridge');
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
  assert.deepEqual(result.requests.map(url => new URL(url).pathname), ['/pda/manifest.json']);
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
  const patch = release.manifest.bundles.find(bundle => bundle.kind === 'addon');
  const changed = release.files.get(patch.path) + '\n;globalThis.__testChangedAddon = true;\n';
  patch.bytes = Buffer.byteLength(changed);
  patch.sha256 = sha256(changed);
  release.files.set(patch.path, changed);
  release.manifest.revision = 'sha256-' + sha256([cached.runtimeSource, changed, ...addonSources.slice(1)].join(boundary));

  const result = await startLauncher(release, { cache: cached, native: false });
  assert.deepEqual(result.requests.map(url => new URL(url).pathname), [
    '/pda/manifest.json', '/pda/releases/' + release.manifest.releaseId + '/' + patch.path,
  ]);
  assert.equal(result.executions.length, 1);
  assert.match(result.executions[0], /__testChangedAddon/);
  assert.equal(result.saved.get(result.cacheKey).revision, release.manifest.revision);

  const damagedAddons = [...addonSources];
  damagedAddons[1] = '!' + damagedAddons[1].slice(1);
  const fallback = await startLauncher(release, {
    cache: { ...cached, addonSources: damagedAddons }, native: false,
  });
  const releaseRoot = '/pda/releases/' + release.manifest.releaseId + '/';
  assert.deepEqual(fallback.requests.map(url => new URL(url).pathname).sort(), [
    '/pda/manifest.json', releaseRoot + patch.path, releaseRoot + 'addons-2.min.js',
  ].sort(), 'A cached bundle with the right length but the wrong hash must be downloaded again');
  assert.match(fallback.executions[0], /__testChangedAddon/);
  assert.equal(fallback.saved.get(fallback.cacheKey).revision, release.manifest.revision);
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
  const oldCache=verifiedOlderRuntime();
  const fallback = await startLauncher(release, { corrupt: true, cache: oldCache, native: false });
  assert.equal(fallback.executions.length, 1);
  assert.match(fallback.executions[0], /old cached runtime/);
  assert.equal(fallback.saved.get(fallback.cacheKey).revision, oldCache.revision);
});

test('a failed manifest check cannot overwrite a later storage startup diagnostic', async () => {
  const release = await buildDistribution(original);
  const oldCache=verifiedOlderRuntime();
  const result = await startLauncher(release, {
    cache: oldCache, native: false, failManifest: true, stalledRecord: 'slink-pda-dashboard:ui:v1',
  });
  assert(result.requests.some(url => new URL(url).pathname === '/pda/manifest.json'));
  assert.match(result.banner.textContent, /window preferences/);
  await result.copyButton.click();
  const diagnostic = JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnostic.classification, 'SLINK_STORAGE_BROWSER_STALLED');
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
  assert.match(result.banner.textContent, /fetch · \d+ ms · HTTP 200/);
  await result.copyButton.click();
  const diagnostic=JSON.parse(result.copiedDiagnostics());
  assert.equal(diagnostic.code,'SLINK_DIST_MANIFEST_INVALID');
  assert.equal(diagnostic.httpStatus,200);
});

test('manifest recovery reports verified cache, preserves it and skips replaying stale cache', async () => {
  const release=await buildDistribution(original);
  const cached=verifiedOlderRuntime();
  const healthy=await startLauncher(release,{native:false,cache:cached,failManifest:true});
  assert.equal(healthy.executions.length,1);
  assert.equal(healthy.banner,undefined);
  assert.equal(healthy.distributionDiagnostic().cachedRuntimeAvailable,true);
  assert.equal(healthy.distributionDiagnostic().cachedRuntimeRecoveryAttempted,true);
  assert.equal(healthy.distributionDiagnostic().cachedRuntimeRecoveryResult,'succeeded');
  assert.equal(healthy.saved.get(healthy.cacheKey).signature,cached.signature);

  const invalid=await startLauncher(release,{native:false,failManifest:true,cache:{...cached,runtimeSource:cached.runtimeSource+'!'}});
  assert.equal(invalid.executions.length,0);
  assert.equal(invalid.distributionDiagnostic().cacheCheck,'verification-failed');
  assert.equal(invalid.distributionDiagnostic().cachedRuntimeAvailable,false);
  assert.equal(invalid.distributionDiagnostic().cachedRuntimeRecoveryResult,'unavailable');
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
    ['fetch',null,'fixture fetch failure'],['PDA_httpGet',null,'fixture native failure'],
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
      assert.equal(d.transportAttempts[0].networkHint,hint);
      assert.equal(d.transportAttempts[0].httpStatus,null);
      assert.equal(d.transportAttempts[1].httpStatus,503);
      assert.match(d.transportAttempts[1].underlyingError,/Native request failed/);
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


test('a previously verified native runtime starts offline across a fresh WebView without clearing native records', async () => {
  const release=await buildDistribution(original);
  const first=await startLauncher(release);
  assert.equal(first.executions.length,1);
  const metadata=first.saved.get(first.cacheKey+':verified:v1');
  assert.equal(metadata.active.revision,release.manifest.revision);
  const offline=await startLauncher(release,{initialSaved:first.saved,failManifest:true,
    updateHint:'fetch:sha256-'+sha256('future release')});
  assert.equal(offline.executions.length,1);
  assert.equal(offline.banner,undefined);
  assert.equal(offline.distributionDiagnostic().cachedRuntimeRecoveryResult,'succeeded');
  assert.deepEqual(offline.saved.get(offline.cacheKey+':verified:v1'),metadata);
  assert.equal(offline.writes.length,0);
});
