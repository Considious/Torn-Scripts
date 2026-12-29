import assert from 'node:assert/strict';
import vm from 'node:vm';
import {extractFunction,read} from './test-support/runtime.mjs';
const state={sessions:{permission:{scopes:['slink.war.*']}}};
let valid=true,body,reply={claims:[]};
const current={data:{activeWar:{warId:'first',opponentId:9},snapshot:{members:[],claims:[1]}}};
const ctx=vm.createContext({
  dataState:state,validSession:()=>valid?state.sessions.permission:null,
  moduleState:{war:current},renderWar(){},writeDataState(){},errorMessage:String,
  moduleRoot:()=>({querySelector:q=>({value:q.includes('assignee')?'123':'45'})}),
  productRequest:async(module,path,options)=>{body=options.body;return reply;}
});
ctx.global=ctx;
for(const name of ['access-policy','ranked-war'])vm.runInContext(read('src/00-'+name+'.part'),ctx);
for(const name of ['hasGrantedScope','hasScope','hasAdminScope','warOfficer','updateWarClaim'])vm.runInContext(extractFunction(name),ctx);
assert.equal(ctx.warOfficer(),true);
valid=false;
assert.equal(ctx.warOfficer(),false);
valid=true;
state.sessions.permission.scopes=['slink.war'];
await ctx.updateWarClaim('claim');
assert.equal(body.assigneeId,0);
assert.equal(body.targetId,45);
assert.equal(body.opponent_faction_id,9);
assert.equal(current.data.snapshot.claims.length,0);
state.sessions.permission.scopes=['admin.*'];
reply={claims:[1]};
const pending=ctx.updateWarClaim('claim');
current.data={activeWar:{warId:'second'},snapshot:{claims:[2]}};
await pending;
assert.equal(body.assigneeId,123);
assert.deepEqual(current.data.snapshot.claims,[2]);
