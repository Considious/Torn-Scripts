import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCloudflareLauncher, buildDistribution } from './build-distribution.mjs';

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
const directLauncher = await readFile(new URL(original.output, import.meta.url), 'utf8');
const compiledLoader = await readFile(new URL('distribution-loader.part', import.meta.url), 'utf8');
const origin = 'https://distribution.example.test';
const launcher = buildCloudflareLauncher(directLauncher, origin);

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

test('Cloudflare launcher offers a newer version and preserves the original identity and storage', () => {
  for (const key of ['name', 'namespace', 'match', 'grant']) {
    const pattern = new RegExp('^// @[ ]*' + key + '\\s+.+$', 'gm');
    assert.deepEqual(launcher.match(pattern), directLauncher.match(pattern));
  }
  const version = source => source.match(/^\/\/ @version[ \t]+(\S+)/m)[1].split('.').map(Number);
  const [major, minor, patch] = version(directLauncher);
  assert.deepEqual(version(launcher), [major, minor, patch + 1]);
  assert.match(launcher, /@updateURL\s+https:\/\/distribution\.example\.test\/pda\/dashboard\.user\.js/);
  assert.match(launcher, /@downloadURL\s+https:\/\/distribution\.example\.test\/pda\/dashboard\.user\.js/);
  assert.match(launcher, /@connect\s+distribution\.example\.test/);
  assert.match(launcher, /@run-at\s+document-start/);
  assert.match(launcher, /Copy startup diagnostics/);
  assert.match(launcher, /verifiedBundles/);
  assert.doesNotMatch(launcher, /DISTRIBUTION_LAUNCHER_VERSION/);
  const tail = 'async function waitUntilReady()';
  const normalizeVersion=source=>source.replace(/launcherVersion:'[0-9.]+',distributionChannel:/g,"launcherVersion:'VERSION',distributionChannel:");
  assert.equal(normalizeVersion(launcher.slice(launcher.indexOf(tail))), normalizeVersion(directLauncher.slice(directLauncher.indexOf(tail))));
  assert.throws(() => buildCloudflareLauncher(directLauncher, origin + '/other'), /HTTPS hostname/);
});

async function startLauncher(release, { corrupt = false, cache = null, native = true, failPdaPath = '', cacheRecords = new Map() } = {}) {
  const requests = [], executions = [], reads = [], writes = [];
  const settingsKey = 'slink-pda-dashboard:data:v1';
  const cacheKey = 'slink-pda-dashboard:runtime-cache:v1:main';
  const settings = { settings: { theme: 'saved' }, apiKey: 'test-only', targets: { 42: { note: 'keep' } }, _savedAt: 10 };
  const saved = new Map([[settingsKey, structuredClone(settings)]]);
  if (cache) saved.set(cacheKey, cache);
  const pending = new Map(cache ? [[cacheKey + ':pending', 'fetch:' + release.manifest.revision]] : []);
  const local = new Map();
  const domStore = records => ({
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  });
  const get = async (key, fallback) => {
    reads.push(key);
    return structuredClone(saved.get(key) ?? fallback);
  };
  const set = async (key, value) => {
    writes.push(key);
    saved.set(key, structuredClone(value));
  };
  let host, banner, copyButton, copiedDiagnostics = '';
  const context = {
    console: { error() {}, warn() {}, debug() {} }, URL, TextEncoder, setTimeout, clearTimeout, crypto: webcrypto,
    sessionStorage: domStore(pending), localStorage: domStore(local),
    location: { reload() { assert.fail('A download failure must not trigger a page reload'); } },
    document: {
      getElementById: id => id === 'slink-pda-dashboard-host' ? host : id === 'slink-pda-runtime-load-error' ? banner : id === 'slink-pda-runtime-diagnostic-copy' ? copyButton : null,
      addEventListener() {},
      createElement: () => ({ style: {}, addEventListener(name, callback) { this[name] = callback; } }),
      body: { appendChild: element => { if (element.id === 'slink-pda-runtime-load-error') banner = element;
        if (element.id === 'slink-pda-runtime-diagnostic-copy') copyButton = element; } },
    },
    navigator: { clipboard: { writeText: async value => { copiedDiagnostics = value; } } },
    GM_getValue: get, GM_setValue: set,
    PDA_httpGet: async input => {
      const url = new URL(input);
      requests.push(url.href);
      assert.equal(url.origin, origin);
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
  context.caches = { open: async () => ({
    match: async key => cacheRecords.has(typeof key === 'string' ? key : key.url) ? new Response(cacheRecords.get(typeof key === 'string' ? key : key.url)) : null,
    put: async (key, response) => cacheRecords.set(String(key), await response.text()),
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
  await runInNewContext(launcher, context);
  assert.deepEqual(saved.get(settingsKey), settings);
  if (executions.length) assert.ok(reads.includes(settingsKey), 'The runtime bootstrap must use the existing settings key');
  assert.ok(!writes.includes(settingsKey), 'A launcher update must not replace the inherited settings');
  return { requests, executions, writes, saved, cacheKey, banner, copyButton, copiedDiagnostics: () => copiedDiagnostics };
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
  assert.equal(result.requests.filter(url => new URL(url).pathname === path).length, 2,
    'CORS-compatible fetch should download the public bundle without entering the PDA bridge');
  assert.equal(result.requests.some(url => new URL(url).pathname === path && new URL(url).origin === 'https://pda.test'), false,
    'CORS-compatible fetch should not enter the PDA bridge when it succeeds');
  assert.equal(result.executions.length, 1, 'Only checksum-verified bundles are executed');
  const releaseCache = [...cacheRecords.keys()].filter(url => url.includes('/pda/releases/'));
  assert.equal(releaseCache.length, release.manifest.bundles.length, 'Every verified bundle is retained in disposable browser cache');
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
  assert.equal(diagnostic.launcherVersion, buildCloudflareLauncher(directLauncher, origin).match(/^\/\/ @version\s+(\S+)/m)[1]);
  assert.equal(diagnostic.classification, 'SLINK_DIST_CHECKSUM_MISMATCH');
  assert.equal(diagnostic.bundle, 'runtime-1.min.js.part');
  assert.equal(diagnostic.expectedBytes, release.manifest.bundles[0].bytes);
  assert.equal(diagnostic.attempt, 3);
  assert.equal(diagnostic.cachedRuntimeAvailable, false);
  assert.doesNotMatch(JSON.stringify(diagnostic), /test-only|apiKey/i);
  const oldCache = {
    schema: 1, storageProtocol: 3, revision: 'older-github-build', signature: 'old-fixture',
    runtimeSource: '/* old cached runtime ' + '.'.repeat(1200) + '*/',
    addonSources: ['/*' + '.'.repeat(150) + '*/'],
  };
  const fallback = await startLauncher(release, { corrupt: true, cache: oldCache, native: false });
  assert.equal(fallback.executions.length, 1);
  assert.match(fallback.executions[0], /old cached runtime/);
  assert.equal(fallback.saved.get(fallback.cacheKey).revision, oldCache.revision);
});

test('Cloudflare launcher rejects unexpected bundle paths before downloading them', async () => {
  const release = await buildDistribution(original);
  release.manifest.bundles[0].path = 'https://outside.example.test/runtime.js';
  const result = await startLauncher(release);
  assert.equal(result.requests.length, 1);
  assert.equal(result.executions.length, 0);
  assert.match(result.banner.textContent, /invalid bundle entry/);
});
