import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const pda=import.meta.url.endsWith('/test-weaver-due.mjs');
const source=fs.readFileSync(new URL(pda?'./src/00-market-watch.part':'../src/core/market.js',import.meta.url),'utf8');
const now=1800000000000;
let summaries=0,details=[],summaryPrice=50;
const context=vm.createContext({URL,URLSearchParams,Date:class extends Date {static now(){return now;}}});
vm.runInContext(source,context);
const engine=context.SLINK_MARKET;
const watches=['a','b'].map((uid,index)=>engine.normalizeWatch({uid,itemId:index+1,maxPrice:100}));
let targets=watches.map(watch=>({itemId:watch.itemId,manual:[watch],pricelist:false}));
const runtime={results:{a:{bazaar:{nextCheckAt:now+5000,marker:'cached-a'}},b:{bazaar:{nextCheckAt:now+5000,marker:'cached-b'}}},pricelistResults:{},weaverPricelist:{items:[{itemId:1,buyPrice:100}]}};
const transport={weaver:async url=>{
  if (url.endsWith('/marketplace')) { summaries++;return {items:[{itemId:1,lowestPrice:summaryPrice},{itemId:2,lowestPrice:summaryPrice}]}; }
  details.push(url);return {listings:[{price:50,sellerId:8}]};
}};
function poll(force){
  runtime.weaverSummary=null;
  const settings=engine.normalizeSettings({watches:targets.flatMap(t=>t.manual),weaverPricelistEnabled:true,
    weaverActiveItemIds:targets.filter(t=>t.pricelist).map(t=>t.itemId)});
  return engine.pollWeaverTargets(settings,settings.watches,runtime,force,transport);
}
await poll(false);
assert.equal(summaries,0,'Fresh unrelated watches must not refresh the summary');
assert.equal(details.length,0,'Fresh unrelated watches must not fetch detail');
runtime.results.b.bazaar={}; // Editing or adding this watch invalidates only its result.
await poll(false);
assert.equal(details.length,1);
assert.match(details[0],/\/marketplace\/2\?/);
assert.equal(runtime.results.a.bazaar.marker,'cached-a','Editing B must retain the cached A result');
await poll(true);
assert.equal(details.length,3,'An explicit forced refresh must still fetch both items');
targets=[{itemId:1,threshold:100,manual:[],pricelist:true}];
runtime.pricelistResults[1]={bazaar:{nextCheckAt:now+60000}};
const before=details.length;
await poll(false);
assert.equal(details.length,before,'Pricelist retry delays must be respected');
runtime.pricelistResults[1].bazaar.nextCheckAt=now;
await poll(false);
assert.equal(details.length,before+1,'Due pricelist items must still be checked');
targets=[{itemId:1,threshold:100,manual:[watches[0]],pricelist:true}];
runtime.results.a.bazaar.nextCheckAt=now;
runtime.pricelistResults[1].bazaar.nextCheckAt=now;
await poll(false);
assert.equal(details.length,before+2,'One item shared by manual and pricelist watches needs one detail fetch');
summaryPrice=101;runtime.results.a.bazaar.nextCheckAt=now;runtime.pricelistResults[1].bazaar.nextCheckAt=now;const beforeScreen=details.length;await poll(false);assert.equal(details.length,beforeScreen,'Above-target summary must not request item details');
console.log((pda?'PDA':'Extension')+' Weaver due-time, unrelated-watch preservation, forced refresh, retry and shared-item checks passed.');
