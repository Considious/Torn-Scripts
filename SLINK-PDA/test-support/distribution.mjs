import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { buildCloudflareLauncher } from '../build-distribution.mjs';
import { wrapInstalledUserscript } from '../pda-userscript.mjs';

export const origin='https://assets.sharedliveintelligencenetwork.app';
const sourceLauncher=await readFile(new URL('../SLINK_PDA_Dashboard.user.js',import.meta.url),'utf8');

export async function startLauncher(release, { corrupt = false, cache = null, native = true, failPdaPath = '', cacheRecords = new Map(), hangCache = '', failManifest = false, stalledRecord = '', duplicate = false, initialSaved = [], updateHint = '', session = new Map(), source = sourceLauncher,
  documentState = {}, tabState, failExecution = false, onCachePut, lockManager, onManifest, onEvaluate,
  onCacheOpen, bootstrapDeadline, nativeFailure = false, cacheEnabled = true, configureContext, onReload } = {}) {
  const requests = [], executions = [], reads = [], writes = [];
  const settingsKey = 'slink-pda-dashboard:data:v1';
  const cacheKey = 'slink-pda-dashboard:runtime-cache:v1:main';
  const settings = { settings: { theme: 'saved' }, apiKey: 'test-only', targets: { 42: { note: 'keep' } }, _savedAt: 10 };
  const saved = new Map([...initialSaved,[settingsKey, structuredClone(settings)]]);
  if (cache) saved.set(cacheKey, cache);
  const hint=updateHint||(cache?'fetch:'+release.manifest.revision:'');
  const pending = session;
  if(hint)pending.set(cacheKey+':pending',hint);
  const local = new Map();
  const domStore = records => ({
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  });
  const get = async (key, fallback) => {
    reads.push(key);
    if(nativeFailure&&key===settingsKey)throw Error('fixture unavailable');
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
  const callbacks=new Map();
  const subscribe=(name,handler)=>callbacks.set(name,handler);
  const context = {
    addEventListener:subscribe,__tornpda:{tab:{state:tabState}},
    AbortController,console: { error() {}, warn() {}, debug() {} }, URL, TextEncoder, setTimeout: (fn, ms) => setTimeout(fn, bootstrapDeadline && ms===8000 ? bootstrapDeadline : stalledRecord && ms === 8000 ? 100 : stalledRecord && ms === 100 ? 1 : ms), clearTimeout, crypto: webcrypto,
    sessionStorage: domStore(pending), localStorage: domStore(local),
    location: { reload() {
      assert.ok(onReload, 'Startup must not trigger a page reload');
      onReload();
    } },
    document: {
      getElementById:id=>id==='slink-pda-dashboard-host'?host:elements.get(id),
      addEventListener:subscribe,createElement,...documentState,
      body:{appendChild(element){attach(element);if(element.id==='slink-pda-runtime-load-error')banner=element;}},
    },
    navigator: { clipboard: { writeText: async value => { copiedDiagnostics = value; } } },
    GM_getValue: get, GM_setValue: set,
    PDA_httpGet: async input => {
      const url = new URL(input);
      requests.push(url.href);
      assert.equal(url.origin, origin);
      if (url.search) await onManifest?.();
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
      await onEvaluate?.();
      if(failExecution)throw Error("Fixture evaluation failed");
      host = { dataset: { slinkReady: 'true', slinkAddonsReady: 'true' } };
    },
  };
  context.Response = Response;
  const hang = () => new Promise(() => {});
  if(cacheEnabled)context.caches = { open: async name => {
    onCacheOpen?.(name);
    if(hangCache==='open')return hang();
    const belongs=url=>name==='slink-pda-distribution-v1'?url.includes('/releases/'):url.includes('?slink-');
    return {
    match: async key => hangCache === 'match' ? hang() : cacheRecords.has(typeof key === 'string' ? key : key.url) ? new Response(cacheRecords.get(typeof key === 'string' ? key : key.url)) : null,
    put: async (key,response)=>{await onCachePut?.(String(key));if(hangCache==='put')return hang();cacheRecords.set(String(key),await response.text());},
    keys: async () => [...cacheRecords.keys()].filter(belongs).map(url => ({ url })),
    delete: async key => cacheRecords.delete(typeof key === 'string' ? key : key.url),
    };
  } };
  context.navigator.locks = lockManager || {request: (_name,options,callback)=>(callback||options)()};
  if (native) {
    context.PDA_storage = {
      get, set, list: async () => [...saved.keys()],
      getMany: async keys => Object.fromEntries(await Promise.all(keys.map(async key => [key, await get(key)]))),
      setMany: async records => { for (const [key, value] of Object.entries(records)) await set(key, value); },
      delete: async key => saved.delete(key),
    };
  }
  context.window = context;
  context.__pdaStorageFactory = () => context.PDA_storage;
  const counts={runtimeReads:0,runtimeWrites:0,settings:0};
  let bridgePriority;
  if (native) for (const [method,implementation] of Object.entries(context.PDA_storage)){
    context.PDA_storage[method]=(...args)=>{
      if(bridgePriority==='cache')counts[['set','setMany','delete'].includes(method)?'runtimeWrites':'runtimeReads']++;
      else counts.settings++;
      return implementation(...args);
    };
  }
  context.traceBridge=priority=>{bridgePriority=priority;};
  const launcher=buildCloudflareLauncher(source,origin).replaceAll('job.started=Date.now();','globalThis.traceBridge(job.priority);job.started=Date.now();');
  const background=[];
  context.trackBackground=work=>{background.push(work);return work;};
  const observable=launcher
    .replace('void retireLegacyRuntime(store,observed.entry)', 'void globalThis.trackBackground(retireLegacyRuntime(store,observed.entry))')
    .replace('void persistNativeRuntime(store,cached,observed)', 'void globalThis.trackBackground(persistNativeRuntime(store,cached,observed))')
    .replace('void stageUpdate(selected);','globalThis.testUpdate=stageUpdate(selected);')
    .replace('void publishWorkingRuntime(selected,index);','globalThis.testPublication=publishWorkingRuntime(selected,index);');
  const installedLauncher = wrapInstalledUserscript(observable.replace(
    "\n(async()=>{'use strict';", "\nglobalThis.testStartup=(async()=>{'use strict';"));
  const start = () => {
    runInNewContext(installedLauncher,context);
    assert.equal(typeof context.testStartup?.then, 'function');
    return context.testStartup;
  };
  configureContext?.(context,callbacks);
  if(duplicate)await Promise.all([start(),start()]);
  else await start();
  await context.testPublication;
  await context.testUpdate;
  await Promise.allSettled(background);
  assert.deepEqual(saved.get(settingsKey), settings);
  if (executions.length && !reads.includes(settingsKey)) {
    const boot=JSON.parse(executions[0].split('globalThis.__SLINK_PDA_BOOTSTRAP__=')[1].split(';\n')[0]);
    assert.equal(boot.storageBackend,'read-only');
    assert.deepEqual(boot[settingsKey],JSON.parse(local.get('slink-pda-dashboard:data:mirror:v1')).data);
    assert.deepEqual(writes,[]);
  }
  assert.ok(!writes.includes(settingsKey), 'A launcher update must not replace the inherited settings');
  return {requests,executions,writes,reads,saved,cacheKey,counts,cacheRecords,context,callbacks,session,get banner(){return banner;},
    get retryButton(){return elements.get('slink-pda-runtime-retry');},
    get reloadButton(){return elements.get('slink-pda-runtime-reload');},
    get copyButton(){return elements.get('slink-pda-runtime-diagnostic-copy');},
    copiedDiagnostics:()=>copiedDiagnostics,distributionDiagnostic:()=>context.__SLINK_PDA_DISTRIBUTION_DIAGNOSTIC__};
}

