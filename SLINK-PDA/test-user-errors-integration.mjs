import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const core=read('./src/00-runtime-core.part');
let transport='native',kind='api';
const payload=()=>kind==='api'?{status:200,responseText:JSON.stringify({error:{code:5,error:'Too many requests'}})}:kind==='html'?{status:200,responseText:'<html>not JSON</html>'}:{status:503,responseText:JSON.stringify({user_message:'SLINK Mugging is temporarily unavailable (HTTP 503). [SLINK_SERVICE_UNAVAILABLE]',error:'upstream'})};
const context=vm.createContext({URL,console,AbortController,setTimeout,clearTimeout,
 pdaHttpHandler:()=>transport==='native'?async()=>payload():null,
 GM_API:{},fetch:async()=>{const p=payload();return {ok:p.status===200,status:p.status,json:async()=>JSON.parse(p.responseText)}}
});context.global=context;
vm.runInContext(read('./src/00-errors.part'),context);
vm.runInContext(read('./src/00-core-request.part'),context);
vm.runInContext(core.slice(core.indexOf('async function pdaHttpRequest('),core.indexOf('const ffScouterRetryAt')),context);
vm.runInContext(core.slice(core.indexOf('async function requestJsonRaw('),core.indexOf('function readApiLedger(')),context);
for(const t of ['native','gm','fetch']){
 transport=t;context.GM_API.request=t==='gm'?options=>queueMicrotask(()=>options.onload(payload())):null;
 kind='api';const body=await context.requestJsonRaw('https://api.torn.com/v2/user');assert.equal(body.error.code,5);assert.equal(body.error.error,'Too many requests');assert.match(body.error.message,/Torn request allowance/);
 kind='http';await assert.rejects(context.requestJsonRaw('https://api.torn.com/v2/user'),e=>{assert.equal(e.status,503);assert.equal(e.hostname,'api.torn.com');assert.equal(e.transport,{native:'PDA native',gm:'PDA userscript HTTP',fetch:'browser HTTP'}[t]);assert.match(context.SLINK_ERRORS.message(e),/HTTP 503/);return true;});
 kind='html';await assert.rejects(context.requestJsonRaw('https://api.torn.com/v2/user'),e=>context.SLINK_ERRORS.describe(e).id==='SLINK_INVALID_RESPONSE');
}
// Retain native-to-GM fallback despite changing the user-facing wording.
transport='native';context.pdaHttpHandler=()=>async()=>{throw Error('No HTTP origin is configured for muggingWorker.');};
context.GM_API.request=options=>queueMicrotask(()=>options.onload({status:200,responseText:'{"ok":true}'}));
assert.equal((await context.requestJsonRaw('https://api.torn.com/v2/user')).ok,true);
let gmRequests = 0;
context.GM_API.request=()=>{gmRequests++;};
await assert.rejects(context.requestJsonRaw('https://api.torn.com/v2/user',{method:'POST',body:{}}),/No HTTP origin/);
assert.equal(gmRequests,0,'A failed native write must not be attempted through a second transport');

const controller = new AbortController();
let aborts = 0;
context.pdaHttpHandler=()=>null;
context.GM_API.request=()=>{gmRequests++;return {abort(){aborts++;}};};
const cancelled = context.requestJsonRaw('https://api.torn.com/v2/user',{signal:controller.signal});
await Promise.resolve();
controller.abort();
await assert.rejects(cancelled,{name:'AbortError'});
assert.equal(gmRequests,1);
assert.equal(aborts,1);
console.log('PDA native, GM and fetch transports: provider errors, readable HTTP failure, malformed JSON and native fallback passed.');

context.pdaHttpHandler=()=>async()=>({status:200,data:{terms:{version:'current',sha256:'fingerprint'}}});
assert.equal((await context.requestJsonRaw('https://slinkwarworker.richard-johnson554.workers.dev/api/terms')).terms.version,'current');
context.pdaHttpHandler=()=>async()=>({terms:{version:'direct'}});
assert.equal((await context.requestJsonRaw('https://slinkwarworker.richard-johnson554.workers.dev/api/terms')).terms.version,'direct');
context.pdaHttpHandler=()=>async()=>({status:200,responseText:''});
await assert.rejects(context.requestJsonRaw('https://slinkwarworker.richard-johnson554.workers.dev/api/terms'),/empty response/);
console.log('PDA decoded-native and direct JSON terms payloads accepted; empty payload rejected explicitly.');

// Diagnose the actual PDA sign-in boundary without echoing keys or response bodies.
const authUrl='https://slinkcontributionworker.richard-johnson554.workers.dev/api/permissions/auth?key=never-show-this';
context.pdaHttpHandler=()=>async()=>({status:200,responseText:'<html>private-body-must-not-appear</html>',responseHeaders:'Content-Type: text/html\r\nCF-Ray: example-123\r\n'});
await assert.rejects(context.requestJsonRaw(authUrl,{method:'POST',body:{api_key:'private-key-must-not-appear'}}),error=>{
 assert.equal(error.status,200);assert.match(error.message,/SLINK sign-in/);assert.match(error.message,/HTTP 200; type text\/html; PDA native/);assert.match(error.message,/example-123/);
 assert.doesNotMatch(error.message,/never-show|private-body|private-key/);return true;
});
context.pdaHttpHandler=()=>async()=>({status:503,responseText:'not-json',responseHeaders:'Content-Type: text/plain'});
await assert.rejects(context.requestJsonRaw(authUrl),error=>{assert.equal(error.status,503);assert.match(context.SLINK_ERRORS.message(error),/HTTP 503/);return true;});
const challenged=context.pdaJsonResponseError(authUrl,{status:403,responseHeaders:'Content-Type: text/html\r\nCF-Mitigated: challenge'},'invalid JSON','PDA native');
assert.equal(challenged.code,'SLINK_CONNECTION_CHALLENGE');assert.match(challenged.message,/browser challenge/);
assert.doesNotMatch(challenged.message,/feature.*grants|never-show/);
console.log('PDA sign-in diagnostics retain phase/status/content type/reference, distinguish a challenge, and never expose keys, query strings or bodies.');
