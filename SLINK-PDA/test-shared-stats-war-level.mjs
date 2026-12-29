import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('src/'+file+'.part',import.meta.url),'utf8');
let now=Date.UTC(2026,11,29,12),wars=[],scans=0,heartbeats=0,calls=0;
const ctx=vm.createContext({
  Date:class extends Date{static now(){return now;}},URL,URLSearchParams,
  dataState:{settings:{monitoring:{},leveling:{minFF:1,maxFF:3},war:{}},caches:{}},
  moduleState:{war:{},leveling:{},stats:{}},errorMessage:String,writeDataState(){},
  renderWar(){},renderAlerts(){},renderLeveling(){},shouldRenderPdaModule:()=>false,
  hasScope:()=>true,PLAYER_STATS_SCOPE:'fixture',currentApiKey:()=> 'fixture',currentFfKey:()=> '',
  ensurePermissionSession:async()=>({factionId:5}),ensureWarSession(){},ensureLevelingSession(){},
  moduleLastActiveAt:()=>0,warOfficer:()=>false,fetchPdaWarChain:async()=>null,
  refineWithFfScouter:async rows=>rows,pdaSharedData:()=>({personal:async()=>({score:100})}),
  productRequest:async(module,path)=>{
    if(path.includes('/heartbeat'))heartbeats++;
    if(module==='leveling')return {targets:[{id:77,total_stats:100}]};
    return {members:[{id:1}]};
  },
  tornJson:async path=>{
    if(path.includes('rankedwars')){scans++;return {rankedwars:wars};}
    calls++;
    return {personalstats:[{name:'networth',value:20}],factionBalance:{money:341}};
  }
});
ctx.global=ctx;
for(const name of ['00-player-daily','00-ranked-war','00-leveling-targets'])vm.runInContext(read(name),ctx);
function load(file,start,end){
  const s=read(file),i=s.indexOf(start),j=s.indexOf(end,i);
  assert.ok(i>=0&&j>i);
  vm.runInContext(s.slice(i,j),ctx);
}
load('40-war','async function runMonitoredPdaRequest','async function refreshWarAlerts');
load('40-war','function dailySnapshot','function utcDay(');
load('30-dashboard-combat','async function refreshLeveling','function bountySettings');
const {caches,settings}=ctx.dataState;
await ctx.refreshStats();
assert.equal(caches.stats.data.armoryBalance,341);
await ctx.refreshStats();
assert.equal(calls,5);
const migrated=ctx.dailySnapshot({data:{work:{manual:4},periods:{7:{cans:3}},networth:{seven:7}}});
assert.equal(migrated.workstats.manualLabor,4);
assert.equal(migrated.periods[7].energyDrinks,3);
assert.equal(migrated.networth.sevenDays,7);
await ctx.refreshLeveling();
assert.equal(caches.leveling.payload.targets[0].fairFightSource,'Local estimate');
await ctx.refreshWar();
now+=60000;
await ctx.refreshWar();
assert.equal(scans,1);
now+=240000;
wars=[{id:33,start:now/1000+60,factions:{5:{},8:{}}}];
await ctx.refreshWar();
assert.equal(scans,2);
assert.equal(caches.war.activeWar.phase,'prewar');
now+=60000;
await ctx.refreshWar();
assert.equal(scans,2);
assert.equal(caches.war.activeWar.phase,'active');
assert.equal(heartbeats,1);
const saved=JSON.stringify(caches);
settings.monitoring={war:false,leveling:false,'player-stats':false};
await Promise.all([ctx.refreshStats(true),ctx.refreshLeveling(true),ctx.refreshWar(true)]);
assert.equal(JSON.stringify(caches),saved);
assert.equal(calls,5);
assert.equal(scans,2);

// Account for personal attacks even when this device is not the faction collector.
load('40-war','function updateWarPersonalStats','const readPdaChain');
load('30-dashboard-combat','function pdaMugReports','function recordMugResultNode');
settings.monitoring.war=true;
ctx.ensurePermissionSession=async()=>({userId:12,factionId:5});
ctx.hasScope=scope=>scope==='slink.war';
let personalReads=0,uploads=0;
ctx.productRequest=async(module,path)=>{
  if(path.endsWith('/heartbeat'))return {collectAttacks:true};
  if(path.endsWith('/attacks'))uploads++;
  return {};
};
const active=caches.war.activeWar;
const attack={attacker:{id:12},defender:{id:18,faction:{id:8}},result:'Mugged',ended:now/1000};
caches.warMugReports=[{warId:active.warId,victimId:18,at:now,amount:100}];
ctx.tornJson=async path=>{
  if(path.startsWith('/v2/user/attacks?')){
    personalReads++;
    return {attacks:{a:{...attack,money:100},incoming:{defender:{id:12}},old:{...attack,ended:now/1000-500}}};
  }
  if(path.startsWith('/v2/faction/attacks?'))return {attacks:{a:attack,b:attack}};
  return {};
};
now+=30000;
await ctx.refreshWar();
assert.equal(personalReads,1);
assert.equal(uploads,0);
assert.equal(caches.warPersonalStats.attacks,1);
assert.equal(caches.warMugReports.length,1);
assert.equal(caches.warMugReports[0].matchedAttackId,'a');
ctx.hasScope=()=>true;
now+=30000;
await ctx.refreshWar();
assert.equal(personalReads,1);
assert.equal(uploads,1);
assert.equal(caches.warPersonalStats.warAttacks,2);
const paid={...attack,id:'b',money:250};
ctx.updateWarPersonalStats([paid,paid],active,{userId:12},true);
assert.equal(caches.warPersonalStats.attacks,2);
assert.equal(caches.warPersonalStats.mugTotal,350);
assert.equal(caches.warMugReports.length,2);
