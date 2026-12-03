import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { transform } from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const addonGroupStarts = [
  'src/addons/money-property.addon.js',
  'src/addons/chat-giphy.addon.js',
  'src/addons/qol-core.js',
  'src/addons/inline-status.addon.js',
  'src/addons/gym-guide.addon.js',
];
const boundary = '\n;\n';
const sha256 = source => createHash('sha256').update(source, 'utf8').digest('hex');
const compiledLoader = await readFile(resolve(root, 'distribution-loader.part'), 'utf8');

export function buildCloudflareLauncher(source, origin) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw Error('PDA distribution origin must be an HTTPS hostname without a path, credentials, or port.');
  }
  const installerUrl = new URL('/pda/dashboard.user.js', url).href;
  const manifestUrl = new URL('/pda/manifest.json', url).href;
  const directStart = 'function safeSourcePath(';
  const directEnd = 'async function waitUntilReady()';
  const start = source.indexOf(directStart);
  const end = source.indexOf(directEnd);
  const manifestMarker = 'COMPILED_MANIFEST_URL';
  const versionLine = /^\/\/ @version[ \t]+(\d+\.\d+)\.(\d+)[ \t]*\r?$/m;
  const directVersion = source.match(versionLine);
  if (start < 0 || end <= start || source.split(directStart).length !== 2 || source.split(directEnd).length !== 2 ||
      !source.slice(start, end).includes('async function fetchBundle(') ||
      compiledLoader.split(manifestMarker).length !== 2 ||
      !directVersion ||
      !/^\/\/ @updateURL\s+\S+/m.test(source) ||
      !/^\/\/ @downloadURL\s+\S+/m.test(source) ||
      !/^\/\/ @run-at\s+document-start/m.test(source)) {
    throw Error('Cannot generate the Cloudflare launcher from the current PDA userscript.');
  }
  // Torn PDA offers a remote update only when its version is newer than the installed script.
  const cloudflareVersion = directVersion[1] + '.' + (BigInt(directVersion[2]) + 1n);
  const loader = compiledLoader.replace(manifestMarker, JSON.stringify(manifestUrl))
    .replace('DISTRIBUTION_LAUNCHER_VERSION', cloudflareVersion);
  let launcher = (source.slice(0, start) + '\n' + loader + source.slice(end))
    .replace(versionLine, '// @version      ' + cloudflareVersion)
    .replace(/launcherVersion:'[0-9.]+',distributionChannel:/g, "launcherVersion:'"+cloudflareVersion+"',distributionChannel:")
    .replace(/^\/\/ @updateURL\s+\S+/m, '// @updateURL    ' + installerUrl)
    .replace(/^\/\/ @downloadURL\s+\S+/m, '// @downloadURL  ' + installerUrl);
  if (!launcher.split('\n').some(line => line.trim().split(/\s+/).slice(1).join(' ') === '@connect ' + url.hostname)) {
    launcher = launcher.replace(/^\/\/ ==\/UserScript==[ \t]*$/m, '// @connect      ' + url.hostname + '\n$&');
  }
  const failureStart = launcher.indexOf('function showFailure(e){');
  const failureEnd = launcher.indexOf('function isRecord(value)', failureStart);
  if (failureStart < 0 || failureEnd < 0) throw Error('Cannot add startup diagnostics to the Cloudflare launcher.');
  const failureHandler = `function showFailure(e){const message=distSanitize(e?.message||e)||'Unknown startup error';const raw=e?.diagnostic;const allowed=['code','classification','summary','launcherVersion','releaseId','revision','bundle','expectedBytes','transport','attempt','elapsedMs','httpStatus','verifiedBundles','totalBundles','cachedRuntimeAvailable','fallbackOrRetryAttempted','startupPhase','bootstrapRecord','nativeBridgeAvailable','storageLockWaitMs','startupAttemptId','lockAcquisitionStatus','lockOwnerInstance','lockOwnerCategory','lockOperationId','lockClientId','pendingStorageOperationCount','nativeBridgeMethod','nativeBridgeOperationElapsedMs','storageBackend','pageVisibility','lastNativeOperationCategory','nativeOperationElapsedMs','outstandingOperationUnresolved','distributionChannel','runtimeRevision','transportAttempts','revisionRejectionReason','hostname','pathname','connectCspViolation','transportAvailability','nativeBridgeReadiness','lifecycle','pdaVersion','platform','cacheCheck','cachedRuntimeRecoveryAttempted','cachedRuntimeRecoveryResult','cachedRuntimeRecoveryFailure','distributionRecovery'];const diagnostic={};if(raw&&typeof raw==='object')for(const key of allowed)if(raw[key]!==undefined)diagnostic[key]=raw[key];if(!diagnostic.code)diagnostic.code='SLINK_RUNTIME_LOAD';diagnostic.message=message.replace(/([?&](?:key|api_key|token)=)[^&#\\s]+/gi,'$1[redacted]').slice(0,1000);console.error('SLINK PDA runtime failed to load:',diagnostic);document.getElementById('slink-pda-runtime-load-error')?.remove();document.getElementById('slink-pda-runtime-diagnostic-copy')?.remove();const r=document.createElement('button');r.id='slink-pda-runtime-load-error';r.type='button';r.textContent=diagnostic.code==='SLINK_DIST_MANIFEST_FAILED'?'SLINK could not reach the distribution manifest. Check your connection and return to the active Torn tab. Tap to retry or copy diagnostics.':diagnostic.bundle?'SLINK could not finish downloading '+diagnostic.bundle+'. '+diagnostic.verifiedBundles+' of '+diagnostic.totalBundles+' bundles verified. '+(diagnostic.summary||diagnostic.classification||diagnostic.code)+'. '+diagnostic.attempt+' attempts made. Torn is unaffected — tap to retry':'SLINK could not load. '+message.replace(/([?&](?:key|api_key|token)=)[^&#\\s]+/gi,'$1[redacted]').slice(0,350)+' Torn is unaffected — tap to retry';r.title='Startup files could not finish loading. Previously verified files are retained. Saved settings have not been cleared. [SLINK_RUNTIME_LOAD]';r.style.cssText='position:fixed;right:10px;bottom:76px;z-index:2147483647;max-width:calc(100vw - 20px);white-space:normal;overflow-wrap:anywhere;padding:10px 12px;border:2px solid #111;border-radius:8px;background:#b91c1c;color:#fff;font:bold 12px Arial,sans-serif';r.addEventListener('click',()=>{r.remove();document.getElementById('slink-pda-runtime-diagnostic-copy')?.remove();return loadRuntime(!0)});const copy=document.createElement('button');copy.id='slink-pda-runtime-diagnostic-copy';copy.type='button';copy.textContent='Copy startup diagnostics';copy.title='Copies SLINK version, release, bundle, transport, timing and failure details. No keys or settings are included.';copy.style.cssText='position:fixed;right:10px;bottom:36px;z-index:2147483647;padding:6px 9px;border:1px solid #111;border-radius:6px;background:#fff;color:#111;font:12px Arial,sans-serif';copy.addEventListener('click',async()=>{const text=JSON.stringify(diagnostic,null,2);try{if(globalThis.navigator?.clipboard?.writeText)await globalThis.navigator.clipboard.writeText(text);else{const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;left:-10000px;top:0';document.body.appendChild(area);area.select();if(!document.execCommand?.('copy'))throw Error('Clipboard unavailable');area.remove();}copy.textContent='Diagnostics copied';}catch{copy.textContent='Select and copy diagnostics';copy.title=text;}});(document.body||document.documentElement).appendChild(r);(document.body||document.documentElement).appendChild(copy)}function isRecord(value)`;
  launcher = launcher.slice(0, failureStart) + failureHandler + launcher.slice(failureEnd + 'function isRecord(value)'.length);
  new Script(launcher, { filename: 'dashboard.user.js' });
  return launcher;
}

function groupAddons(paths) {
  const groups = [];
  let start = 0;
  for (const path of addonGroupStarts) {
    const end = paths.indexOf(path, start + 1);
    if (end < 0) throw Error('PDA distribution add-on group start is missing or out of order: ' + path);
    groups.push(paths.slice(start, end));
    start = end;
  }
  return [...groups, paths.slice(start)];
}

function splitRuntime(source, count) {
  const chunks = [];
  let offset = 0;
  for (let index = 1; index < count; index++) {
    let end = Math.floor(index * source.length / count);
    // Avoid breaking a UTF-16 surrogate pair when each payload is encoded as UTF-8.
    const next = source.charCodeAt(end);
    if (next >= 0xdc00 && next <= 0xdfff) end++;
    chunks.push(source.slice(offset, end));
    offset = end;
  }
  return [...chunks, source.slice(offset)];
}

async function minify(source, filename) {
  new Script(source, { filename });
  const { code } = await transform(source, {
    loader: 'js',
    sourcefile: filename,
    minifyWhitespace: true,
    minifyIdentifiers: true,
    legalComments: 'inline',
    sourcemap: false,
  });
  new Script(code, { filename });
  return code;
}

export async function buildDistribution(sourceManifest, readSource = path => readFile(resolve(root, path), 'utf8')) {
  const fragments = sourceManifest?.fragments;
  const addons = Array.isArray(sourceManifest?.startupAddons) ? sourceManifest.startupAddons.map(addon => addon?.source) : [];
  if (sourceManifest?.mode !== 'direct-source' || ![2, 3].includes(sourceManifest.storageProtocol) ||
      !Array.isArray(fragments) || !fragments.length || !addons.length ||
      !/^sha256-[a-f0-9]{64}$/.test(sourceManifest.revision)) {
    throw Error('PDA distribution requires a current direct-source manifest.');
  }
  const paths = [...fragments, ...addons];
  if (paths.some(path => typeof path !== 'string' || !/^src\/[A-Za-z0-9._/-]+$/.test(path) || path.includes('..')) ||
      new Set(paths).size !== paths.length) throw Error('PDA distribution source paths must be safe and unique.');

  const addonGroups = groupAddons(addons);
  const inputs = new Map(await Promise.all(paths.map(async path => {
    try {
      const source = await readSource(path);
      if (typeof source !== 'string' || !source.trim()) throw Error('source is empty');
      return [path, source];
    } catch (error) {
      throw Error('Cannot read PDA distribution input ' + path + ': ' + error.message, { cause: error });
    }
  })));
  const runtime = fragments.map(path => inputs.get(path)).join('');
  const addonInputs = addons.map(path => inputs.get(path));
  if (sourceManifest.revision !== 'sha256-' + sha256([runtime, ...addonInputs].join(boundary))) {
    throw Error('PDA distribution source revision is stale. Run node build.mjs --write.');
  }
  const [runtimeSource, addonSources] = await Promise.all([
    minify(runtime, 'runtime.min.js'),
    Promise.all(addonGroups.map((group, index) =>
      minify(group.map(path => inputs.get(path)).join(boundary), 'addons-' + (index + 1) + '.min.js'))),
  ]);
  // The launcher will reconstruct its current runtime/add-on cache shape from these files.
  const runtimeParts = splitRuntime(runtimeSource, 4);
  const executionSource = [runtimeParts.join(''), ...addonSources].join(boundary);
  new Script(executionSource, { filename: 'SLINK_PDA_Compiled_Distribution.js' });
  const files = new Map([
    ...runtimeParts.map((source, index) => ['runtime-' + (index + 1) + '.min.js.part', source]),
    ...addonSources.map((source, index) => ['addons-' + (index + 1) + '.min.js', source]),
  ]);
  const bundles = [...files].map(([path, source], index) => ({
    path,
    kind: index < runtimeParts.length ? 'runtime' : 'addon',
    bytes: Buffer.byteLength(source, 'utf8'),
    sha256: sha256(source),
  }));
  const revision = 'sha256-' + sha256(executionSource);
  return {
    files,
    manifest: {
      schema: 1,
      mode: 'compiled',
      revision,
      releaseId: 'sha256-' + sha256(sourceManifest.revision + '\n' + revision),
      sourceRevision: sourceManifest.revision,
      storageProtocol: sourceManifest.storageProtocol,
      clientVersion: sourceManifest.clientVersion,
      bundles,
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , outFlag, outPath, originFlag, origin] = process.argv;
  if (outFlag !== '--out' || !outPath ||
      (process.argv.length !== 4 && (process.argv.length !== 6 || originFlag !== '--origin' || !origin))) {
    throw Error('Usage: node build-distribution.mjs --out <new directory> [--origin <https origin>]');
  }
  const out = resolve(outPath);
  const sourceManifest = JSON.parse(await readFile(resolve(root, 'source-manifest.json'), 'utf8'));
  const { files, manifest } = await buildDistribution(sourceManifest);
  const bundleCount = files.size;
  if (origin) {
    const source = await readFile(resolve(root, sourceManifest.output), 'utf8');
    const launcher = buildCloudflareLauncher(source, origin);
    files.set('dashboard.user.js', launcher);
    manifest.releaseId = 'sha256-' + sha256(manifest.releaseId + '\n' + sha256(launcher));
  }
  await mkdir(out);
  await Promise.all([...files].map(([path, source]) => writeFile(resolve(out, path), source, { flag: 'wx' })));
  await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  console.log('Built ' + bundleCount + ' PDA distribution bundles' + (origin ? ' and a Cloudflare launcher' : '') + '. ' + manifest.revision);
}
