import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { extractFunction } from './test-support/runtime.mjs';

test('PDA faction officer requests stay on enabled, authorized routes for the current faction', async () => {
  let enabled=true, scope='admin.*';
  const requests=[];
  const sandbox=vm.createContext({
    URLS:{permission:'https://fixture.invalid'},
    moduleMonitoringEnabled:()=>enabled,
    ensurePermissionSession:async()=>({token:'fixture',factionId:42}),
    hasScope:required=>required===scope,
    requestJsonRaw:async(url,options)=>{requests.push({url,options});return {ok:true};}
  });
  vm.runInContext(extractFunction('requestPdaFactionOfficer','src/90-shell-bootstrap.part'),sandbox);
  const request=sandbox.requestPdaFactionOfficer;
  await assert.rejects(request('/api/admin/factions/5/officer-access'),/permission/);
  await assert.rejects(request('/api/admin/factions/42/officer-access?extra=true'),/Unsupported/);
  assert.equal((await request('/api/admin/factions/42/officer-access')).ok,true);
  assert.equal(requests[0].options.headers.Authorization,'Bearer fixture');
  scope='slink.war.officer';
  await assert.rejects(request('/api/admin/factions/42/officer-access'),/permission/);
  assert.equal((await request('/api/faction/onboarding/2/verify',{method:'POST',body:{}})).ok,true);
  assert.equal(requests[1].options.method,'POST');
  enabled=false;
  await assert.rejects(request('/api/faction/onboarding/sync',{method:'POST'}),/paused/);
  assert.equal(requests.length,2);
});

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
