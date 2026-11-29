import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { extractFunction } from './test-support/runtime.mjs';
const extract = name => extractFunction(name, 'src/40-war.part');
let now = 1_800_000_000_000;
const settings = { stackModeSince:now, snoozedUntil:{}, timer24EndsAt:0 };
const notifications = [];
const context = vm.createContext({
  Date:{ now:() => now },
  dataState:{ settings:{ alerts:settings }, caches:{ alertNotificationIds:[] } },
  WEEK_MS:7 * 86_400_000,
  utcDay:() => Math.floor(now / 86_400_000),
  number:String, duration:String,
  acceptedMissions:() => [], raceActive:() => false,
  crimeUniqueProgressRowsPda:()=>[], searchForCashOpportunitiesPda:()=>[],
  shopliftingUniqueOpportunitiesPda:()=>[], dailyCrimeUniqueDuePda:()=>false,
  cityShopTargetStockPda:()=>[], warRetalAlertRows:()=>[], stakeoutAlertRows:()=>[], companyAlertRows:()=>[], pdaPluginAlerts:()=>[],
  PDA_ABROAD:{alerts:()=>[]},
  googlePlayPointsAccess:() => ({ detail:'', links:[] }),
  showSystemAlert:alert => notifications.push(alert.id), updateAlertIndicator:() => {}
});
vm.runInContext(fs.readFileSync(new URL('./src/00-core-values.part',import.meta.url),'utf8'),context);
context.finite = context.SLINK_CORE.values.finite;
for (const name of ['refillAvailable', 'cooldownSeconds', 'alertRows', 'endStackIfSpent', 'timer24Label', 'reconcileAlertNotifications']) {
  vm.runInContext(extract(name), context);
}
const snapshot = energy => ({ at:now, body:{ bars:{ energy:{ current:energy, maximum:150 } }, refills:{ energy:{ available:true } } } });
for (const energy of [150, 151, 1000, null, undefined, '', 'bad']) {
  now++;
  assert.equal(context.endStackIfSpent(snapshot(energy)), false, `Incorrectly ended stack at ${energy}`);
  assert(!context.alertRows(snapshot(energy)).some(a => ['energyFull', 'energyRefill'].includes(a.id)));
}
assert.equal(context.endStackIfSpent({ ...snapshot(149), at:settings.stackModeSince - 1 }), false, 'Cached reading must not end stacking');
now++;
assert.equal(context.endStackIfSpent(snapshot(149)), true);
assert.equal(settings.stackModeSince, 0);
assert(context.alertRows(snapshot(149)).some(a => a.id === 'energyRefill'));
assert(!context.alertRows(snapshot(149)).some(a => a.id === 'energyFull'));
assert(context.alertRows(snapshot(150)).some(a => a.id === 'energyFull'), 'Next full-energy cycle must alert normally');
settings.timer24EndsAt = now + 86_400_000;
settings.stackModeSince = now;
assert(!context.alertRows(snapshot(1000)).some(a => a.id === 'timer24'));
now += 86_400_000;
context.reconcileAlertNotifications(snapshot(1000));
context.reconcileAlertNotifications(snapshot(1000));
assert.equal(notifications.filter(id => id === 'timer24').length, 1, 'Timer must notify once even while stacking');
assert.match(context.timer24Label(), /finished/);
settings.timer24EndsAt = 0;
assert(!context.alertRows(snapshot(1000)).some(a => a.id === 'timer24'));
assert.match(context.timer24Label(), /not started/);
settings.stackModeSince = 0;
const freshCooldown = { at:now, body:{ cooldowns:{ booster:0 } } };
assert(context.alertRows(freshCooldown).some(a => a.id === 'boosterCooldown'), 'A fresh Torn zero cooldown should alert.');
assert(!context.alertRows({ at:now, body:{ cooldowns:{ booster:3600 } } }).some(a => a.id === 'boosterCooldown'), 'A positive Torn cooldown must not alert.');
assert(!context.alertRows({ at:now - 11 * 60_000, body:{ cooldowns:{ booster:0 } } }).some(a => a.id === 'boosterCooldown'), 'A stale cached zero must not claim a booster is ready.');
console.log('PDA fresh-energy transitions, alert rearming, cooldown freshness, independent timer and notification deduplication passed.');
