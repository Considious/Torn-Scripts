import assert from 'node:assert/strict';
import {test} from 'node:test';
import {moduleFixture} from './test-support/modules.mjs';

test('legacy names stay attached to the right tab, permission and switch',()=>{
 const grants=new Set(),ctx=moduleFixture({hasScope:s=>grants.has(s)});
 const catalog=ctx.moduleCatalog;
 assert.deepEqual([...ctx.panelNames('combat')],['leveling','bounties','mugging','targetList','war','stats']);
 assert.deepEqual([...ctx.panelNames('efficiency')],['alerts','crimes','market','merits','dollarBazaars']);
 for(const [group,name] of ctx.pdaRouteEntries()){
   const id=ctx.canonicalModule(name),entry=catalog.get(id);
   assert.equal(ctx.pdaModule(id),name);
   assert.equal(entry.group,group);
   assert.ok(ctx.markup.includes('data-'+group+'-tab="'+name+'" hidden'));
   assert.equal(ctx.canAccessModule(name),name==='market');
   grants.add(entry.scopes[0]);
   assert.equal(ctx.canAccessModule(name),true);
   grants.clear();
 }
 assert.equal(ctx.canAccessModule('access'),true);
 assert.equal(ctx.canAccessModule('toString'),false);
 grants.add('slink.war.officer');
 assert.equal(ctx.canAccessModule('war'),false);
 const monitoring=ctx.pdaMonitoring({'target-list':false,'player-stats':false,'abroad-stocks':false,alerts:false});
 ctx.dataState={settings:{monitoring}};
 for(const name of ['targetList','stats','abroadStocks','alerts','crimes','kal'])assert.equal(ctx.moduleMonitoringEnabled(name),false,name);
 assert.equal(ctx.pdaMonitoring({kal:true}).kal,true);
 assert.equal(ctx.pdaMonitoring({kal:'yes'}).kal,false);
});
test('late plugins stay gated, paused tabs stay available, and no grant leaves panels hidden',()=>{
 const grants=new Set(),plugins=new Map();
 const panel={dataset:{combatPanel:'leveling'}};
 const ctx=moduleFixture({state:{},pdaPlugins:plugins,hasScope:s=>grants.has(s),dashboardOpen:false,
   shadow:{querySelectorAll:q=>q==='[data-combat-panel]'?[panel]:[]},syncPanelLayoutChrome(){}});
 ctx.selectSubpage('combat','mugging',false);
 assert.equal(panel.hidden,true);
 ctx.selectSubpage('qualityOfLife','late',false);
 assert.equal(ctx.state.qualityOfLifeTab,'late');
 plugins.set('late',{id:'late',scopes:['alpha','beta']});
 plugins.set('kal',{id:'kal',accessOnly:true});
 assert.equal(ctx.canAccessModule('late'),false);
 assert.equal(ctx.pdaRoutes('quality-of-life').includes('kal'),false);
 grants.add('beta');
 assert.equal(ctx.canAccessModule('late'),true);
 plugins.set('moneyProperty',{id:'moneyProperty'});
 assert.equal(ctx.canAccessModule('moneyProperty'),false);
 grants.add('slink.qol.money-property');
 ctx.dataState={settings:{monitoring:ctx.pdaMonitoring({'money-property':false})}};
 assert.equal(ctx.canAccessModule('moneyProperty'),true);
 assert.equal(ctx.moduleMonitoringEnabled('moneyProperty'),false);
 grants.clear();
 assert.equal(ctx.canAccessModule('late'),false);
});

test('plugin observers follow grant and pause changes exactly once',async()=>{
 const {extractFunction}=await import('./test-support/runtime.mjs');
 const {runInContext}=await import('node:vm');
 let granted=false;
 const calls=[],plugin={id:'chat',start:()=>calls.push('start'),stop:()=>calls.push('stop')};
 const ctx=moduleFixture({hasScope:()=>granted,pdaPlugins:new Map([['chat',plugin]]),runningPdaPlugins:new Set(),dataState:{settings:{monitoring:{}}}});
 runInContext(extractFunction('syncPluginAccess','src/30-dashboard-combat.part'),ctx);
 const sync=()=>ctx.syncPluginAccess(plugin);
 sync(); granted=true; sync(); sync();
 ctx.dataState.settings.monitoring.chat=false; sync(); sync();
 ctx.dataState.settings.monitoring.chat=true; sync();
 granted=false; sync(); sync();
 assert.deepEqual(calls,['start','stop','start','stop']);
});
