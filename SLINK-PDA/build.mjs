import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { checkInstalledUserscript } from './pda-userscript.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(await readFile(resolve(root, 'source-manifest.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
if (manifest.mode !== 'direct-source') throw new Error('PDA manifest must use direct-source mode.');
if (!Array.isArray(manifest.fragments) || !manifest.fragments.length) throw new Error('PDA manifest has no runtime fragments.');

const runtimeSources = await Promise.all(
  manifest.fragments.map(path => readFile(resolve(root, path), 'utf8'))
);
const runtimeSource = runtimeSources.join('');
new Script(runtimeSource, { filename:'SLINK_PDA_Direct_Runtime.js' });

const addonSources = await Promise.all((manifest.startupAddons || []).map(async addon => {
  const source = await readFile(resolve(root, addon.source), 'utf8');
  new Script(source, { filename:addon.source });
  return { path:addon.source, source, bytes:Buffer.byteLength(source, 'utf8') };
}));

const loaderPath = resolve(root, manifest.output || 'SLINK_PDA_Dashboard.user.js');
let loaderSource = await readFile(loaderPath, 'utf8');
const sourceRevision = 'sha256-' + createHash('sha256')
  .update([runtimeSource, ...addonSources.map(addon => addon.source)].join('\n;\n'), 'utf8')
  .digest('hex');
if (process.argv.includes('--write')) {
  manifest.revision = sourceRevision;
  await writeFile(resolve(root, 'source-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  loaderSource = loaderSource.replace(
    'JSON.stringify(await collectBootstrap())',
    'JSON.stringify({...await collectBootstrap(),sourceRevision:e.revision})'
  ).replace(/^\/\/ @version\s+.+$/m, '// @version      ' + packageJson.version);
  await writeFile(loaderPath, loaderSource, 'utf8');
} else {
  if (manifest.revision !== sourceRevision) {
    throw new Error('PDA source manifest digest is stale. Run node build.mjs --write after editing runtime/add-on source.');
  }
}
if (!loaderSource.includes('JSON.stringify({...bootstrap,sourceRevision:e.revision,clientVersion:e.clientVersion})')||!loaderSource.includes('startupPhase(\'bootstrap\',()=>collectBootstrap(),8000)')) {
  throw new Error('PDA loader must pass the manifest content revision into the runtime bootstrap.');
}
new Script(loaderSource, { filename:loaderPath });
checkInstalledUserscript(loaderSource, loaderPath);
if(process.argv.includes('--faction-node-test')){
  const testSource=loaderSource.replace(/^\/\/ @name\s+.+$/m,'// @name         SLINK Faction Node Test')
    .replace('// @connect      api.torn.com','// @connect      slink-chat-central-test.richard-johnson554.workers.dev\n// @connect      slink-faction-node-46978-test.richard-johnson554.workers.dev\n// @connect      api.torn.com')
    .replaceAll('Torn-Scripts/main/SLINK-PDA/','Torn-Scripts/feature/faction-node-v1/SLINK-PDA/')
    .replaceAll('slink-pda-dashboard:runtime-cache:v1','slink-pda-faction-node-test:runtime-cache:v1');
  new Script(testSource,{filename:'SLINK_PDA_Faction_Node_Test.user.js'});
  await writeFile(resolve(root,'SLINK_PDA_Faction_Node_Test.user.js'),testSource,'utf8');
}
if (!loaderSource.includes('https://assets.sharedliveintelligencenetwork.app/pda/manifest.json') ||
    !loaderSource.includes('slink-pda-dashboard:runtime-cache:v1') ||
    loaderSource.includes('SLINK_PDA_Runtime.js?v=') ||
    /githubusercontent\.com|cdn\.jsdelivr\.net\/gh\//i.test(loaderSource)) {
  throw new Error('PDA launcher must use the Cloudflare manifest and preserve the verified runtime cache.');
}
const loaderVersion = loaderSource.match(/^\/\/ @version\s+(.+)$/m)?.[1]?.trim();
if (!loaderVersion || loaderVersion !== String(packageJson.version || '')) {
  throw new Error('PDA installer version must match the single package version.');
}
if (runtimeSource.includes("const CLIENT_VERSION = '0.") || runtimeSource.includes("const BUILD = '0.")) {
  throw new Error('PDA runtime must use its manifest content revision, not a separately synchronized version literal.');
}
const loaderBytes = Buffer.byteLength(loaderSource, 'utf8');
console.log(
  'PDA Cloudflare launcher verified: launcher ' + loaderBytes +
  ' bytes (measurement only; no assumed PDA source limit); runtime ' + Buffer.byteLength(runtimeSource, 'utf8') +
  ' bytes across ' + runtimeSources.length + ' fragments; addons ' +
  addonSources.map(addon => addon.path + ' ' + addon.bytes + ' bytes').join('; ') +
  '; source revision ' + sourceRevision.slice(0, 20) + '.'
);
