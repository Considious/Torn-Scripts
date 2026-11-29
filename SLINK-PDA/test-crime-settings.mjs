import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { extractFunction } from './test-support/runtime.mjs';

test('PDA crime settings apply permissions, activity and cleanup per helper', () => {
  let allowed = true;
  let active = true;
  const connected = [];
  const settings = { disposalHelperEnabled: true, forgeryHelperEnabled: false };
  const makeHelper = (name, options) => {
    const result = {
      name, options, enabled: false, disposed: false,
      setEnabled(value) { this.enabled = value; },
      dispose() { this.disposed = true; }
    };
    connected.push(result);
    return result;
  };
  const global = Object.fromEntries(['disposal', 'forgery'].map(name => [
    'SLINK_' + name.toUpperCase(), { connect: options => makeHelper(name, options) }
  ]));
  const pdaCrimeHelpers = Object.fromEntries(['disposal', 'forgery'].map(name => [
    name, { globalName: 'SLINK_' + name.toUpperCase(), controller: null }
  ]));
  const sandbox = vm.createContext({ global, pdaCrimeHelpers, dataState: { settings: { alerts: settings } },
    hasScope: () => allowed, pdaDomActive: () => active });
  vm.runInContext(extractFunction('syncPdaCrimeHelper', 'src/90-shell-bootstrap.part'), sandbox);
  const sync = sandbox.syncPdaCrimeHelper;
  sync('disposal');
  sync('forgery');
  sync('disposal');
  assert.equal(connected.length, 1);
  assert.equal(connected[0].enabled, true);
  assert.equal(connected[0].options.eligible(), true);
  active = false;
  assert.equal(connected[0].options.eligible(), false);
  active = true;
  allowed = false;
  sync('disposal');
  assert.equal(connected[0].disposed, true);
  allowed = true;
  sync('disposal');
  assert.equal(connected.length, 2);
  settings.disposalHelperEnabled = false;
  sync('disposal');
  assert.equal(connected[1].disposed, true);
});
