import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
let id=1,fail=false,allowed=true,host,plugin;const quotes=[];const settings={},cache={};
const api={accountId:()=>id,hasScope:()=>allowed,tornJson:async(path,label)=>{quotes.push([path,label]);if(path.includes('/torn/items'))return {items:[{id:206,name:'Xanax',type:'Drug',value:{market_price:800000}}]};return {itemmarket:{item:{id:206,type:'Drug',average_price:800000}}};},settings:(key,defaults)=>settings[key]||=(structuredClone(defaults)),cache:(key,defaults)=>cache[key]||=(structuredClone(defaults)),save:async()=>{if(fail)throw Error('Simulated storage failure');},shouldRender:()=>false,register:value=>plugin=value};
const box={console,Date,URL,Promise,location:new URL('https://www.torn.com/bazaar.php#/manage'),SLINK_PDA_PLUGIN_API:api,SLINK_QOL_UI:{create:value=>{host=value;return {sync:async()=>{},refreshInfo:async()=>{},mount:()=>{}};}}};box.globalThis=box;
for(const file of ['qol-core.js','bazaar-pricing.js','trade-calculator.js','page-tools.addon.js']){
  vm.runInNewContext(fs.readFileSync(new URL('src/addons/'+file,import.meta.url),'utf8'),box);
}
await host.save(box.SLINK_QOL.normalize({bloodType:'A+'}));assert.equal((await host.load()).settings.bloodType,'A+');id=2;assert.equal((await host.load()).settings.bloodType,null);id=1;fail=true;await assert.rejects(()=>host.save(box.SLINK_QOL.normalize({bloodType:'B+'})));assert.equal((await host.load()).settings.bloodType,'A+','Failed saves restore previous preferences');assert.equal(plugin.id,'pageTools');
assert.equal((await host.bazaarQuote({id:206})).median,800000);
assert.equal((await host.bazaarQuote({id:206})).median,800000);
assert.deepEqual(quotes,[['/v2/market/206/itemmarket?limit=1','SLINK Bazaar pricing']]);
box.location.hash='';
assert.throws(()=>host.bazaarQuote({id:206}),/Add or Manage/);
box.location.hash='#/manage';allowed=false;
assert.throws(()=>host.bazaarQuote({id:206}),/Efficiency permission/);
allowed=true;
box.location.href='https://www.torn.com/trade.php#step=view&ID=1';
assert.equal((await host.tradeCatalog()).catalog.items[0].price,800000);
assert.equal(quotes.at(-1)[0],'/v2/torn/items?cat=All&sort=ASC');
box.location.href='https://www.torn.com/item.php';
await assert.rejects(()=>host.tradeCatalog(),/Open a Torn trade/);
console.log('PDA addon account separation, failed-save rollback and registration passed');

const INVENTORY_ROW='li[data-item][data-category],li[data-id][data-category]';
const observerTimers=new Map(), observers=[];
let inventoryRoot=null, timerId=0;
const body={isConnected:true,parentElement:null};
const wrapper={isConnected:true,parentElement:body};
function inventoryContainer(){
  let price=null;
  const nameWrap={childNodes:[]};
  const header={
    querySelector:selector=>selector===':scope > .name-wrap'?nameWrap:null,
    append(label){
      price=label;
      label.parentNode=header;
      label.remove=()=>{price=null;};
    }
  };
  const row={
    dataset:{item:'206',category:'Drug'},closest:()=>null,getClientRects:()=>[{}],
    querySelector(selector){
      if(selector==='.slink-qol-value')return price;
      if(selector==='.title.left > .name-wrap > .qty')return {dataset:{qty:'2'}};
      if(selector==='.title.left:has(> .name-wrap)')return header;
      return null;
    }
  };
  return {
    isConnected:true,parentElement:wrapper,
    querySelectorAll:selector=>selector===INVENTORY_ROW?[row]:[],
    price:()=>price
  };
}
const inventoryDoc={
  body,head:{append(){}},documentElement:{hasAttribute:()=>false},visibilityState:'visible',
  querySelector:selector=>selector.startsWith('#mainContainer,')?inventoryRoot:null,hasFocus:()=>false,addEventListener(){},removeEventListener(){}
};
const inventoryContext={
  document:inventoryDoc,location:new URL('https://www.torn.com/item.php'),URL,
  SLINK_QOL:box.SLINK_QOL,SLINK_CORE:{dom:{el:()=>({remove(){}})}},
  SLINK_PDA_PAGE_ACTIVITY:{eligible:()=>true,subscribe:()=>()=>{}},
  setTimeout(fn){observerTimers.set(++timerId,fn);return timerId;},
  clearTimeout(id){observerTimers.delete(id);},addEventListener(){},removeEventListener(){},
  MutationObserver:class {
    targets=new Map();
    constructor(notify){this.notify=notify;observers.push(this);}
    observe(target,options){this.targets.set(target,options);}
    disconnect(){this.targets.clear();}
  }
};
vm.runInNewContext(fs.readFileSync(new URL('src/addons/qol-ui.js',import.meta.url),'utf8'),inventoryContext);
const controller=inventoryContext.SLINK_QOL_UI.create({
  load:async()=>({allowed:true,settings:{values:true,effects:false,quickItems:false,customLinks:false}}),
  cached:async()=>({catalog:{items:[{id:206,name:'Xanax',type:'Drug',market_value:800000}]}})
});
function flushInventoryScan(){
  const callbacks=[...observerTimers.values()];observerTimers.clear();
  for(const callback of callbacks)callback();
}
function notifyInventoryChange(target){
  for(const observer of observers){
    for(let node=target;node;node=node.parentElement){
      const options=observer.targets.get(node);
      if(options&&(node===target||options.subtree)){observer.notify([{target,addedNodes:[],removedNodes:[]}]);break;}
    }
  }
}
await controller.sync();flushInventoryScan();
assert.ok(observers.some(observer=>observer.targets.get(body)?.subtree),'Wait for inventory to mount');
inventoryRoot=inventoryContainer();notifyInventoryChange(wrapper);flushInventoryScan();
assert.equal(inventoryRoot.price()?.textContent,'$800,000 | $1,600,000');
assert.match(inventoryRoot.price()?.title,/Market estimate \$800,000 each/);
assert.ok(observers.some(observer=>observer.targets.has(wrapper)));
assert.ok(observers.every(observer=>!observer.targets.get(body)?.subtree),'Release broad discovery once the root exists');
notifyInventoryChange(wrapper);
assert.equal(observerTimers.size,0,'Keep the current scan idle while its root remains connected');
const firstInventory=inventoryRoot;
firstInventory.isConnected=false;inventoryRoot=null;
notifyInventoryChange(wrapper);flushInventoryScan();
inventoryRoot=inventoryContainer();notifyInventoryChange(wrapper);flushInventoryScan();
assert.equal(inventoryRoot.price()?.textContent,'$800,000 | $1,600,000','Price the replacement without a focus event');
assert.ok(observers.every(observer=>!observer.targets.has(firstInventory)),'Release the detached container');
controller.stop();
assert.ok(observers.every(observer=>observer.targets.size===0),'Disconnect both observers on stop');
console.log('PDA inventory price observation follows a delayed container replacement without focus.');

const updateSignals=[];
box.SLINK_PDA_UPDATE_AVAILABLE=version=>updateSignals.push(version);
api.clientVersion='0.4.316';
for(const info of [
  {schema:1,extension:{version:'1.1.0'}},
  {schema:1,pda:{version:'0.4.316'}},
  {schema:1,pda:{version:'0.4.315'}},
  {schema:1,pda:{version:'bad'}},
  {schema:1,error:'offline',pda:{version:'0.4.317'}},
  {schema:2,pda:{version:'0.4.317'}},
  {schema:1,pda:{version:'0.4.317'}}
]){
  api.releaseInfo=async()=>info;
  assert.equal(await host.updates(),info);
}
assert.deepEqual(updateSignals,['0.4.317']);

id=1;fail=false;
await host.weaver({action:'hide',seller:15,value:720,remember:true});
assert.equal((await host.weaver()).duration,720);
id=2;
assert.equal((await host.weaver()).duration,0);
fail=true;
await assert.rejects(host.weaver({action:'schedule',value:30}),/Simulated/);
assert.equal((await host.weaver()).schedule,0);
fail=false;
let posted;
api.refreshOwnWeaver=player=>{posted=player;};
await host.weaver({action:'manual',playerId:777});
assert.equal(posted,2);
assert.equal(await box.SLINK_WEAVER_PREFS({action:'manual'}),undefined);
