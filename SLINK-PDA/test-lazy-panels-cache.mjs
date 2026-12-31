import {moduleFixture} from './test-support/modules.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {extractFunction,fragments} from './test-support/runtime.mjs';
const core='src/00-runtime-core.part',shell='src/90-shell-bootstrap.part';
const load=(ctx,name,file=core)=>vm.runInContext(extractFunction(name,file),ctx);
// The actual Alert renderer must keep the launcher current without assigning
// hidden HTML, then paint current data as soon as its panel is selected.
let paints=0,count=0,rows=[{id:'medicalCooldown',title:'Medical ready',detail:'Ready',links:[]}];
const ctx=vm.createContext({dashboardOpen:false,pdaDomActive:()=>true,state:{page:'combat',combatTab:'leveling'},Set,moduleRoot:()=>({set innerHTML(html){paints++;assert.match(html,rows.length?/class="alert-list"/:/Nothing needs/);},
 querySelector:()=>({append:card=>assert.equal(card.title,'Medical ready')})}),
 SLINK_EFFICIENCY:{SNOOZES:[],renderCard:alert=>({card:{...alert,dataset:{},setAttribute(){}},actions:{insertAdjacentHTML(){}}})},hasScope:()=>true,stakeoutAlertRows:()=>[],PDA_ABROAD:{alerts:()=>[]},warRetalAlertRows:()=>[],syncPdaRetalSound(){},syncPanelAlertBadges(){},isPdaCrimeAlert:()=>false,companyAlertRows:()=>[],pdaPluginAlerts:()=>[],moduleState:{alerts:{data:{cityBought:100,at:1}}},dataState:{settings:{alerts:{},monitoring:{alerts:true}}},alertRows:()=>rows,updateAlertIndicator:n=>{count=n;},finite:Number,utcDay:()=>1,number:String,relativeTime:()=>'',escapeHtml:String,timer24Label:()=>'',alertSettingsHtml:()=>'',moduleMessage:String,actionLink:()=>''});
vm.runInContext(fragments.get('src/00-crime-panel.part')+'\nconst crimePanel=SLINK_CRIME_PANEL;',ctx);
for(const name of ['shouldRenderPdaModule','activeModuleName'])load(ctx,name,shell);load(ctx,'renderAlerts','src/40-war.part');
ctx.renderAlerts();assert.equal(count,1);assert.equal(paints,0);
ctx.dashboardOpen=true;ctx.renderAlerts();assert.equal(paints,0,'Another selected module must not paint Alerts');
ctx.state.page='efficiency';ctx.state.efficiencyTab='alerts';ctx.renderAlerts();assert.equal(paints,1);
ctx.dashboardOpen=false;rows=[];ctx.renderAlerts();assert.equal(count,0);assert.equal(paints,1);
ctx.dashboardOpen=true;ctx.renderAlerts();assert.equal(paints,2,'Reopening paints current, not stale hidden HTML');


// Run the real shell open/close path and Access renderer in a focused DOM fixture.
let mounts=0,galleryPaints=0,contrastBinds=0,layout,mountContrast,galleryHtml;
const overlay={hidden:true};
const accessRoot={insertAdjacentHTML(position,html){
  assert.equal(position,'afterend');
  assert.match(html,/data-access-layout/);
  layout=Object.fromEntries([...html.matchAll(/\b(data-(?:launcher-opacity|theme-(?:item|panel)-opacity)(?:-label)?|data-minimized-mode-label)\b/g)].map(([,key])=>[key,{}]));
  mounts++;
}};
const panel={querySelector:selector=>selector==='[data-access-layout]'?layout:accessRoot};
const swatch={classList:{add(){}},style:{setProperty(){}}};
const choice={dataset:{themeChoice:'saved-theme'},querySelector:()=>swatch,getAttribute:()=>choice.selected,setAttribute:(_key,value)=>{choice.selected=value;}};
const gallery={set innerHTML(html){assert.match(html,/saved-theme/);galleryHtml=html;galleryPaints++;},querySelectorAll:()=>[choice],after:()=>{mountContrast=true;}};
const viewState={page:'access',theme:'saved-theme',minimizedMode:'bar',launcherOpacity:65,themePanelOpacity:74,themeItemOpacity:53};
const effects={};
const view=vm.createContext({canAccessModule:moduleFixture().canAccessModule,pdaPanels:new Map([['access',{render:()=>view.renderAccess()}]]),
  attachPdaHelp(){},pdaHelp:null,dashboardOpen:false,pdaDomActive:()=>true,state:viewState,pdaPlugins:new Map(),overlay,
  shadow:{querySelector(selector){
    if(selector==='[data-page-panel="access"]')return panel;
    if(selector==='[data-theme-higher-contrast]')return mountContrast?{}:null;
    if(selector==='.theme-row')return layout?gallery:null;
    return layout?.[selector.slice(1,-1)];
  }},
  document:{createElement:()=>({setAttribute(){},classList:{add(){}},append(){}}),createTextNode:String},
  global:{setTimeout(){}},host:{style:{setProperty:(key,value)=>{effects[key]=value;}},removeAttribute(){}},
  SLINK_THEME_APPEARANCE:{attach:()=>({bind(){contrastBinds++;}})},
  launcher:{dataset:{},style:{setProperty(){}},setAttribute(){},querySelector:()=>({}),focus(){}},
  pdaChainWatcher:{sync(){}},closeHeaderTools(){},pdaCompanion:null,syncPdaChatButtonVisibility(){},syncPanelLayoutSetting(){},lockTornScroll(){},unlockTornScroll(){},selectPage(){},loadActiveModule(){},clampLauncher(){},
  syncPdaMuggingScores(){},applyPermissionGates(){},renderAlerts(){},syncThemeHealthAssets(){},renderAccess(){},
  renderLeveling(){},renderBounties(){},renderMugging(){},renderTargetList(){},renderWar(){},renderStats(){},
  renderMarket(){},renderMerits(){},renderDollarBazaars(){},renderRacing(){},renderCompany(){},renderMuseums(){},PDA_ABROAD:{render(){}},
  moduleState:{alerts:{data:[]}},dataState:{caches:{}},alertRows:()=>[{id:'medicalCooldown'}],updateAlertIndicator:n=>{count=n;},
  themeCatalog:()=>[{id:'saved-theme',label:'Saved',description:'Saved theme',scope:'slink.theme.saved'}],
  hasThemeScope:()=>true,escapeHtml:String
});
for(const name of ['shouldRenderPdaModule','activeModuleName','renderAllModules','renderActivePdaPanel','mountPdaAccessLayout','openDashboard','closeDashboard','clamp','syncMinimizedModeControls','syncThemePanelOpacityControls','syncThemeItemOpacityControls'])load(view,name,shell);
load(view,'renderThemeChoices');
const shellSource=fragments.get(shell);
assert.doesNotMatch(shellSource.slice(shellSource.indexOf('overlay.innerHTML ='),shellSource.indexOf('shadow.append(style, overlay, launcher)')),/data-launcher-opacity|theme-row/);
view.syncThemePanelOpacityControls();view.syncThemeItemOpacityControls();view.syncMinimizedModeControls();
view.renderAllModules();view.renderThemeChoices();
assert.equal(mounts,0);assert.equal(galleryPaints,0);assert.equal(effects['--s-theme-panel-opacity'],'74%');
view.openDashboard();
assert.equal(overlay.hidden,false);assert.equal(mounts,1);assert.equal(galleryPaints,1);assert.equal(choice.selected,'true');
assert.equal(layout['data-launcher-opacity'].value,'65');
assert.equal(layout['data-theme-panel-opacity'].value,'74');
assert.equal(layout['data-theme-item-opacity'].value,'53');
view.closeDashboard();assert.equal(overlay.hidden,true);assert.equal(count,1);
view.openDashboard();view.closeDashboard();view.openDashboard();
assert.equal(mounts,1);assert.equal(galleryPaints,1);assert.equal(contrastBinds,1);
view.hasThemeScope=()=>false;
view.renderThemeChoices();assert.equal(galleryPaints,2,'A permission change still updates the mounted picker');
assert.match(galleryHtml,/Requires slink\.theme\.saved/);

// Real target functions: empty and future passes do not schedule cache saves;
// removing obsolete schedules and expiring alerts are meaningful exceptions.
let scheduled=0,rendered=0,lookups=0,notified=0;
let targets=[],cache={};const runtime={schedule:{},observed:{}};
const target=vm.createContext({console,Date,JSON,pdaPlayerBasicActive:()=>true,hasScope:()=>true,TARGET_LIST_SCOPE:'targets',TARGET_STAKEOUT_MAX_DUE_PER_TICK:20,targetStakeoutBusy:false,targetPollingBusy:false,beginPdaCacheBatch(){},endPdaCacheBatch(){},targetStakeoutRuntime:()=>runtime,targetStakeoutTargets:()=>targets,targetStakeoutAlertCache:()=>cache,dataState:{settings:{monitoring:{'target-list':true}},caches:{alertNotificationIds:[]}},moduleState:{alerts:{data:null}},schedulePdaCacheSave:()=>{scheduled++;},renderTargetList:()=>{rendered++;},renderAlerts:()=>{rendered++;},reconcileAlertNotifications(){notified++;target.dataState.caches.alertNotificationIds=Object.keys(cache);},targetPollingSettings:()=>({enabled:false,intervalMinutes:10}),targetPollingRuntime:()=>({schedule:{},revision:0}),targetPollingEligible:()=>[],seedTargetPolling(){},refreshPlayerIntelligence:async()=>{lookups++;return {fetched:true,record:{},reason:'api'};},playerIntelligenceRecord:()=>null,collectTargetStakeoutChanges:()=>[],errorMessage:e=>e.message});
target.global=target;vm.runInContext(fragments.get('src/00-target-list.part'),target);
load(target,'runTargetStakeouts');load(target,'runTargetPolling');
for(let i=0;i<5;i++)await target.runTargetStakeouts(1000+i*5000);assert.equal(scheduled,0);assert.equal(rendered,0);
targets=[{playerId:1,stakeoutIntervalSeconds:10}];runtime.schedule['1']=999999;
await target.runTargetStakeouts(1000);assert.equal(scheduled,0);assert.equal(lookups,0);
await target.runTargetPolling(1000);assert.equal(scheduled,0,'Disabled polling is not a periodic save');
cache={expired:{expiresAt:500}};await target.runTargetStakeouts(1000);assert.equal(Object.keys(cache).length,0);assert.equal(scheduled,1);assert.equal(notified,1);
targets=[];await target.runTargetStakeouts(2000);assert.equal(scheduled,2,'Removing an obsolete schedule is persisted once');
await target.runTargetStakeouts(3000);assert.equal(scheduled,2);
targets=[{playerId:2,stakeoutIntervalSeconds:10}];await target.runTargetStakeouts(4000);assert.equal(lookups,1);assert.equal(runtime.schedule['2'],14000);assert.equal(scheduled,3);

// Real cache queue: collection-level batching, single-flight saves, no failed
// save retry storm, and explicit flush support. No settings writer is replaced.
const timers=new Map();let id=0,writes=0,fail=false,release=null;
const queue=vm.createContext({Promise,Error,Math,global:{setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key)},writeDataState(){writes++;if(fail)return Promise.reject(Error('native failure'));if(release)return new Promise(resolve=>{release=resolve;});return Promise.resolve();}});
for(const name of ['schedulePdaCacheSave','beginPdaCacheBatch','endPdaCacheBatch','flushPdaCacheSave'])load(queue,name);
queue.beginPdaCacheBatch();for(let i=0;i<40;i++)queue.schedulePdaCacheSave();assert.equal(timers.size,0);queue.endPdaCacheBatch();assert.equal(timers.size,1);await queue.flushPdaCacheSave();assert.equal(writes,1);assert.equal(timers.size,0);
release=true;queue.schedulePdaCacheSave();const saving=queue.flushPdaCacheSave();queue.schedulePdaCacheSave();queue.schedulePdaCacheSave();assert.equal(writes,2);release();release=null;await saving;await queue.flushPdaCacheSave();assert.equal(writes,3,'Updates during a save produce one later save, not overlapping writers');
fail=true;queue.schedulePdaCacheSave();await assert.rejects(queue.flushPdaCacheSave(),/native failure/);queue.schedulePdaCacheSave();assert.equal(timers.size,0,'A failed cache save must not start an automatic retry loop');

// Legacy Bounties data is merged with field timestamps before the duplicate
// serialization path is removed. Never discard a primary fresh estimate.
const source=fragments.get(core),intel=vm.createContext({Date,Number,String,Set,Map,Math,Object,dataState:{caches:{playerIntelligence:{'10':{playerId:10,battleStatsEstimate:900,observedAt:2000,checkedAt:2000,source:'torn-api'}},bounties:{statuses:{'10':{playerId:10,battleStatsEstimate:100,observedAt:1000,checkedAt:1000},'20':{playerId:20,battleStatsEstimate:300,observedAt:1000,checkedAt:1000}}}}}});
vm.runInContext(fragments.get('src/00-core-values.part'),intel);
intel.validPlayerIntelligenceId=intel.SLINK_CORE.values.playerId;
vm.runInContext(source.slice(source.indexOf('function normalizePlayerIntelligenceState('),source.indexOf('function normalizeTargetListTags(')),intel);load(intel,'adoptPdaLegacyIntelligence');intel.adoptPdaLegacyIntelligence();
assert.equal(intel.dataState.caches.playerIntelligence['10'].battleStatsEstimate,900);assert.equal(intel.dataState.caches.playerIntelligence['20'].battleStatsEstimate,300);assert.equal(intel.dataState.caches.bounties.statuses,intel.dataState.caches.playerIntelligence);
const stored=JSON.parse(JSON.stringify(intel.dataState));assert.equal(stored.caches.bounties.statuses,undefined);assert.equal(stored.caches.playerIntelligence['20'].battleStatsEstimate,300);
intel.dataState=stored;intel.adoptPdaLegacyIntelligence();assert.equal(intel.dataState.caches.bounties.statuses,intel.dataState.caches.playerIntelligence,'Restart restores the live alias without a second saved copy');
console.log('Lazy Access layout/theme picker, alert panels/current badge, idle/due/expired target checks, batched single-flight cache saves, failure pause and lossless legacy intelligence adoption passed.');


const intelRows={expired:{checkedAt:1},older:{checkedAt:700_000_000},fresh:{checkedAt:800_000_000},fieldUpdate:{checkedAt:2,fieldMeta:{battleStatsEstimate:{at:900_000_000}}}};
const retention=vm.createContext({PLAYER_INTELLIGENCE_CACHE_LIMIT:2,BOUNTY_FF_CACHE_MS:604_800_000,playerIntelligenceCache:()=>intelRows});
load(retention,'trimPlayerIntelligenceCache');
retention.trimPlayerIntelligenceCache(900_000_000);
assert.deepEqual(Object.keys(intelRows).sort(),['fieldUpdate','fresh'],'Expire old lookups and retain the newest bounded set');
