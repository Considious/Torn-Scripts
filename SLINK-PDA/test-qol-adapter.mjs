import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
let id=1,fail=false,host,plugin;const settings={},cache={};
const api={accountId:()=>id,hasScope:()=>true,settings:(key,defaults)=>settings[key]||=(structuredClone(defaults)),cache:(key,defaults)=>cache[key]||=(structuredClone(defaults)),save:async()=>{if(fail)throw Error('Simulated storage failure');},shouldRender:()=>false,register:value=>plugin=value};
const box={console,Date,Promise,SLINK_PDA_PLUGIN_API:api,SLINK_QOL_UI:{create:value=>{host=value;return {sync:async()=>{},refreshInfo:async()=>{},mount:()=>{}};}}};box.globalThis=box;
vm.runInNewContext(fs.readFileSync(new URL('src/addons/qol-core.js',import.meta.url),'utf8'),box);vm.runInNewContext(fs.readFileSync(new URL('src/addons/page-tools.addon.js',import.meta.url),'utf8'),box);
await host.save(box.SLINK_QOL.normalize({bloodType:'A+'}));assert.equal((await host.load()).settings.bloodType,'A+');id=2;assert.equal((await host.load()).settings.bloodType,null);id=1;fail=true;await assert.rejects(()=>host.save(box.SLINK_QOL.normalize({bloodType:'B+'})));assert.equal((await host.load()).settings.bloodType,'A+','Failed saves restore previous preferences');assert.equal(plugin.id,'pageTools');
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
