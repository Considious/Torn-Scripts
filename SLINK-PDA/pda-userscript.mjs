import { Script } from 'node:vm';

export function wrapInstalledUserscript(source) {
  // Torn PDA's adaptBody replaces the API key placeholder and normalizes quotes before wrapSource.
  const body = source.replaceAll('###PDA-APIKEY###', 'fixtureKey')
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  return '(function() {const PDA_storage = window.__pdaStorageFactory && ' +
    'window.__pdaStorageFactory("slink-build-check");' + body + '\n}());';
}

export function checkInstalledUserscript(source, filename) {
  new Script(wrapInstalledUserscript(source), { filename: filename + ' (as injected by Torn PDA)' });
}
