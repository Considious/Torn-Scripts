const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.SLINK_PLAYWRIGHT_MODULE||'playwright');
const source=fs.readFileSync(path.join(__dirname,'SLINK_PDA_Transport_Probe.user.js'),'utf8');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.SLINK_BROWSER_EXECUTABLE});
 try{
  const page=await browser.newPage();
  let networkRequests=0;
  await page.route('https://www.torn.com/**',route=>route.fulfill({
   contentType:'text/html',headers:{'Content-Security-Policy':"connect-src 'self'"},body:'<!doctype html><main>Torn fixture</main>'
  }));
  await page.route('https://assets.sharedliveintelligencenetwork.app/**',route=>{
   networkRequests++;return route.fulfill({contentType:'application/json',body:'{}'});
  });
  await page.goto('https://www.torn.com/index.php');
  await page.evaluate(()=>{
   window.probeNative=[];window.probeStorage=[];
   window.__PDA_platformReadyPromise=Promise.resolve();
   window.__tornpda={tab:{state:{isActiveTab:true,isWebViewVisible:true,isOnScreen:true}}};
   window.PDA_httpGet=async(url,headers)=>{
    probeNative.push({url,headers});
    if(new URL(url).pathname==='/pda/preview/manifest.json')throw Error('TLS handshake failed; Authorization: Bearer SECRET_NATIVE_VALUE');
    return {status:200,responseText:'{}'};
   };
   window.isolatedProbeGet=async key=>{probeStorage.push(key);return null;};
  });
  await page.evaluate(text=>new Function('PDA_storage',text)({get:window.isolatedProbeGet}),source);
  await page.getByRole('button',{name:'Run PDA transport probe'}).click();
  await page.getByRole('textbox',{name:'PDA transport probe report'}).waitFor();
  const report=JSON.parse(await page.getByRole('textbox').inputValue());
  assert.equal(report.cspConnectViolation,true);
  assert.equal(networkRequests,0,'CSP blocks the browser path before it reaches the asset host');
  assert.equal(report.checks[0].result,'rejected');
  assert.equal(report.checks[1].httpStatus,200);
  assert.equal(report.checks[2].result,'rejected');
  assert.match(report.checks[2].error,/TLS handshake failed/);
  assert.equal(report.checks[3].result,'read-responded');
  assert.equal(report.after.bridgeReadyPromise,'resolved');
  assert.equal(report.after.activePdaTab,true);
  assert.deepEqual(await page.evaluate(()=>probeStorage),['slink-pda-transport-probe:readiness']);
  const nativeRequests=await page.evaluate(()=>probeNative);
  assert.deepEqual(nativeRequests.map(row=>row.headers),[{},{}]);
  assert.deepEqual(nativeRequests.map(row=>new URL(row.url).pathname),['/pda/manifest.json','/pda/preview/manifest.json']);
  assert.ok(nativeRequests.every(row=>new URL(row.url).hostname==='assets.sharedliveintelligencenetwork.app'));
  assert.doesNotMatch(JSON.stringify(report),/SECRET_NATIVE_VALUE/);
  console.log('Torn CSP, native HTTP control, scoped PDA storage and redaction passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
