import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildDistribution } from './build-distribution.mjs';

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
