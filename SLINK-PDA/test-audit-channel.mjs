import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildDistribution } from './build-distribution.mjs';
import { origin, startLauncher } from './test-support/distribution.mjs';

const manifest=JSON.parse(await readFile(new URL('source-manifest.json',import.meta.url)));
const release=await buildDistribution(manifest);
const testerKey='slink-pda-dashboard:runtime-cache:audit-test:v1';
const isolated={revision:'tester-only'};
const tab=await startLauncher(release,{initialSaved:[[testerKey,isolated]]});
assert.deepEqual(tab.requests.map(url=>new URL(url).origin),Array(1+release.manifest.bundles.length).fill(origin));
assert.equal(new URL(tab.requests[0]).pathname,'/pda/manifest.json');
assert(tab.requests.slice(1).every(url=>url.startsWith(origin+'/pda/releases/'+release.manifest.releaseId+'/')));
assert(tab.executions[0].includes(release.manifest.revision));
assert(tab.executions[0].includes('SLINK_PDA_Direct_Addon_4.js'));
assert.deepEqual(tab.saved.get(testerKey),isolated);
assert.equal(tab.counts.runtimeReads+tab.counts.runtimeWrites,0);
console.log('Compiled channel, immutable release URLs, execution revision and tester isolation passed.');
