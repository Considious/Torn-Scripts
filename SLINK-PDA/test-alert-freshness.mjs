import assert from 'node:assert/strict';
import fs from 'node:fs';

import vm from 'node:vm';
import {extractFunction,fragments} from './test-support/runtime.mjs';
const now=1800000000000, empty=()=>[];
const settings={alerts:{enabledTypes:{},timer24EndsAt:now-1},monitoring:{}};
const ctx=vm.createContext({Date:class extends Date {static now(){return now;}},duration:String,
  dataState:{settings,caches:{}},warRetalAlertRows:empty,stakeoutAlertRows:empty,
  PDA_ABROAD:{alerts:empty},companyAlertRows:empty,pdaPluginAlerts:()=>[{id:'plugin'}]});
for(const name of ['00-crime-panel','00-efficiency'])vm.runInContext(fragments.get('src/'+name+'.part'),ctx);
vm.runInContext(extractFunction('alertRows','src/40-war.part'),ctx);
const ids=(age=0)=>Array.from(ctx.alertRows({at:now-age,cityBought:3,
  body:{bars:{energy:{current:160,maximum:150}},cooldowns:{medical:0}}}),a=>a.id);
assert(ids(900000).includes('energyFull'));
assert.deepEqual(ids(900001),['plugin','timer24']);
assert(ids().includes('cityItems') && ids().includes('medicalCooldown'));
settings.alerts.snoozedUntil={cityItems:now+1,medicalCooldown:now+1};
settings.alerts.enabledTypes.energyFull=false;
assert(!ids().some(id=>['medicalCooldown','cityItems','energyFull'].includes(id)));
settings.monitoring.alerts=false;
assert.deepEqual(ids(),['plugin']);

console.log('SLINK PDA stale-alert cutoff checks passed.');

