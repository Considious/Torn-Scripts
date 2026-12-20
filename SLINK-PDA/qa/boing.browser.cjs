// Run with SLINK_EXTENSION_ROOT pointing at the checkout containing the approved sheets.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.SLINK_PLAYWRIGHT_MODULE||'playwright');
const {launchFixtureBrowser}=require('../test-support/fixture-browser.cjs');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../src',name+'.part'),'utf8');
const dir=path.resolve(process.env.SLINK_EXTENSION_ROOT||path.join(__dirname,'../../../SLINK-Browser-Extension'),'r2-assets/assets/companions/boing');
const shell=read('90-shell-bootstrap');
const setup=shell.slice(shell.indexOf('let pdaHelpActive='),shell.indexOf('let pdaChatButton ='));
(async()=>{
 const browser=await launchFixtureBrowser(chromium,{executablePath:process.env.SLINK_BROWSER_EXECUTABLE});
 try{
  const page=await browser.newPage({viewport:{width:390,height:800},hasTouch:true,isMobile:true});
  const errors=[],loads=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://www.torn.com/**',route=>route.fulfill({contentType:'text/html',body:
    '<meta name="viewport" content="width=device-width"><main hidden><section data-page-panel="access"></section><div id="perch"></div></main>'}));
  await page.goto('https://www.torn.com/index.php');
  await page.exposeFunction('nativeImage',url=>{
    const parsed=new URL(url);
    assert.equal(parsed.origin,'https://assets.sharedliveintelligencenetwork.app');
    assert.equal(parsed.search,'?encoding=base64&v=2');
    const [hash,name]=parsed.pathname.split('/').slice(-2);
    loads.push(name);
    const bytes=fs.readFileSync(path.join(dir,name.startsWith('cameo-')?name:name.replace('.webp','.'+hash+'.webp')));
    return {type:'image/webp',image:bytes.toString('base64')};
  });
  await page.addScriptTag({content:`
    const global=window,overlay=document.querySelector('main'),companionPerch=document.querySelector('#perch');
    const launcher=null, state={}, PDA_BOOTSTRAP={storageBackend:'fixture'};
    let pdaCompanion;
    const hasThemeScope=()=>false,writeState=async()=>{},openDashboard=()=>{},validSession=()=>null;
    const sessionAccountId=()=>null,host={dataset:{}};
    window.fetch=async()=>{throw new TypeError('WebView fetch blocked')};
    const requestJsonRaw=async url=>nativeImage(url);
    ${read('80-boing')}
    ${read('80-companion')}
    ${setup}
    window.api=pdaCompanion;
  `});
  await page.waitForSelector('#jack',{timeout:4000});
  await page.waitForFunction(()=>document.querySelector('[data-pref=id]').value==='boing');
  const face=await page.locator('#jack').boundingBox();
  await page.touchscreen.tap(face.x+face.width/2,face.y+face.height*.4);
  await page.waitForTimeout(500);
  assert.ok(loads.includes('boop.webp'));
  await page.evaluate(()=>{overlay.hidden=false;api.onVisibility();});
  assert.equal(await page.evaluate(()=>api.react('help')),true);
  await page.waitForTimeout(450);
  assert.ok(loads.includes('help.webp'));
  assert.ok(await page.locator('#perch #position').evaluate(el=>el.style.transform.startsWith('scale(')));
  await page.waitForTimeout(1700);
  assert.equal(await page.evaluate(()=>SLINK_PDA_UPDATE_AVAILABLE('9.0.0')),true);
  await page.waitForTimeout(400);
  assert.ok(loads.includes('update.webp'));
  await page.locator('.slink-companion-settings > summary').click();
  await page.locator('[data-pref=cameos]').uncheck();
  await page.getByText('Meet Boing’s friends').click();
  await page.getByRole('button',{name:'The Gobfather'}).click();
  await page.getByText(/business associate/).waitFor({timeout:8000});
  await page.locator('[data-pref=id]').selectOption('off');
  const saved=await page.evaluate(()=>JSON.parse(state.companionPrefs));
  assert.equal(saved.id,'off');
  assert.equal(saved.cameos,false);
  await page.evaluate(()=>api.destroy());
  assert.deepEqual(errors,[]);
  console.log('PDA touch, native fallback, dashboard reactions, guest preview and preferences passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
