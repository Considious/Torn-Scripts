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
  dataState:{ settings:{ alerts:settings, monitoring:{} }, caches:{ alertNotificationIds:[] } },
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
for (const file of ['00-crime-panel','00-efficiency']) vm.runInContext(fs.readFileSync(new URL('./src/'+file+'.part',import.meta.url),'utf8'),context);
for (const name of ['alertRows', 'endStackIfSpent', 'timer24Label', 'reconcileAlertNotifications']) {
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

for(const name of ['forgivenAward','applyPrayerDefault'])vm.runInContext(extract(name),context);
settings.enabledTypes={prayer:false};
const catalog={honors:[{name:'Forgiven',id:41}]};
context.applyPrayerDefault({catalog,player:{}},now);
assert.equal(settings.enabledTypes.prayer,false);
context.applyPrayerDefault({catalog,player:{honors:[]}},now);
assert.equal(settings.enabledTypes.prayer,true);
const midnight=(Math.floor(now/86400000)+1)*86400000;
const count=()=>notifications.filter(id=>id==='prayer').length;
for(const [time,expected] of [[midnight,1],[midnight+43199999,1],[midnight+43200000,2],[midnight+86400000,3]]){
 now=time;
 context.reconcileAlertNotifications(null);
 context.reconcileAlertNotifications(null);
 assert.equal(count(),expected);
}
context.applyPrayerDefault({catalog,player:{honors:[{id:41}]}},now);
assert.equal(settings.enabledTypes.prayer,false);
settings.prayerManual=true;
context.applyPrayerDefault({catalog,player:{honors:[]}},now);
assert.equal(settings.enabledTypes.prayer,false);
now+=43200000;
context.reconcileAlertNotifications(null);
assert.equal(count(),3);
settings.enabledTypes.prayer=true;
context.applyPrayerDefault({catalog,player:{honors:[41]}},now);
context.reconcileAlertNotifications(null);
assert.equal(count(),4);
console.log('Prayer defaults, completion, manual overrides and 00/12 UTC windows passed.');
const shell=fs.readFileSync(new URL('./src/90-shell-bootstrap.part',import.meta.url),'utf8');
const pin=shell.slice(shell.indexOf("if (action === 'pin-merit')"),shell.indexOf("if (action === 'merit-page')"));
context.dataState.settings.merits={pinned:[]};
context.moduleState={merits:{data:{data:{player:{honors:[]},catalog}}}};
context.action='pin-merit';
context.event={target:{closest:()=>({dataset:{meritKey:'honor:41'}})}};
context.savePdaChanges=async()=>{};
context.renderMerits=()=>{};
settings.enabledTypes.prayer=false;
settings.snoozedUntil.prayer=now+60000;
await vm.runInContext('(async()=>{'+pin+'})()',context);
assert.equal(settings.enabledTypes.prayer,true);
assert.equal(settings.prayerManual,false);
assert.equal(settings.snoozedUntil.prayer,undefined);
const snooze=shell.slice(shell.indexOf("if (action === 'snooze-alert')"),shell.indexOf("if (action === 'hide-city-until-reset')"));
context.action='snooze-alert';
context.moduleState.alerts={};
context.renderAlerts=()=>{};
context.event={target:{closest:()=>({dataset:{alertId:'prayer'},hasAttribute:name=>name==='data-prayed'})}};
await vm.runInContext('(async()=>{'+snooze+'})()',context);
assert.equal(settings.snoozedUntil.prayer,(Math.floor(now/43200000)+1)*43200000);
assert(!context.alertRows(null).some(a=>a.id==='prayer'));
now=settings.snoozedUntil.prayer;
assert(context.alertRows(null).some(a=>a.id==='prayer'));
