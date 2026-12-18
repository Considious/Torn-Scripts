// Synthetic Torn page, local compiled assets, no user data or external requests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { launchFixtureBrowser } from '../test-support/fixture-browser.cjs';
import { buildDistribution, buildCloudflareLauncher } from '../build-distribution.mjs';
import { wrapInstalledUserscript } from '../pda-userscript.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLINK_PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../',import.meta.url);
const read=file=>readFile(new URL(file,root),'utf8');
const source=JSON.parse(await read('source-manifest.json'));
const {files,manifest}=await buildDistribution(source);
const origin='https://assets.sharedliveintelligencenetwork.app';
const launcher=wrapInstalledUserscript(buildCloudflareLauncher(await read(source.output),origin));
const browser=await launchFixtureBrowser(chromium,{headless:true,executablePath:process.env.SLINK_BROWSER_EXECUTABLE});
try{
 for(const mode of ['missing','rejected']){
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().isNavigationRequest()
   ?route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'})
   :route.fulfill({json:{}}));
  await page.goto('https://www.torn.com/');
  await page.evaluate(({files,manifest,launcher,mode})=>{
   window.writes=[];
   const mirror='slink-pda-dashboard:data:mirror:v1';
   const snapshot=JSON.stringify({schema:1,data:{settings:{theme:'fixture'},_savedAt:10,caches:{}}});
   localStorage.setItem(mirror,snapshot);
   window.unchanged=()=>localStorage.getItem(mirror)===snapshot&&!localStorage.getItem('slink-pda-dashboard:settings:v1');
   window.GM_setValue=window.GM_deleteValue=()=>writes.push('gm');
   window.PDA_httpGet=async url=>{
    const name=new URL(url).pathname.split('/').pop();
    return {status:200,responseText:name==='manifest.json'?JSON.stringify(manifest):files[name]};
   };
   window.PDA_evaluateJavascript=async source=>(0,eval)(source);
   window.store={get:async()=>{throw Error('Synthetic read failure');},set:async()=>writes.push('native')};
   if(mode==='rejected')window.__pdaStorageFactory=()=>store;
   (0,eval)(launcher);
  },{files:Object.fromEntries(files),manifest,launcher,mode});
  try{
   await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset.slinkAddonsReady==='true'||document.querySelector('#slink-pda-runtime-load-error'),null,{timeout:15000});
   const result=await page.evaluate(async()=>{
    const dashboard=window.SLINK_PDA_DASHBOARD;
    if(!dashboard)return {error:document.querySelector('#slink-pda-runtime-load-error')?.textContent};
    window.PDA_storage=store;
    dashboard.open();
    let rejected=false;
    try{await dashboard.storage.flush();}catch(e){rejected=e.message.includes('SLINK_READ_ONLY_SNAPSHOT');}
    const host=document.querySelector('#slink-pda-dashboard-host');
    return {backend:dashboard.storage.status().backend,ready:host.dataset.slinkReady,open:dashboard.isOpen(),writes,unchanged:unchanged(),rejected,
     notice:!!host.shadowRoot?.querySelector('[data-recovery-notice]')};
   });
   assert.deepEqual(result,{backend:'read-only',ready:'true',open:true,writes:[],unchanged:true,rejected:true,notice:true});
   await page.setViewportSize({width:320,height:640});
   const header=page.locator('.topbar');
   const card=page.locator('.pocket-card');
   await header.locator('[data-tool=calc]').click({timeout:3000});
   const calc=async sequence=>{
    for(const key of sequence)await card.getByRole('button',{name:key,exact:true}).click({timeout:2000});
    return card.locator('output').textContent();
   };
   assert.equal(await calc(['1','2','÷','3','=']),'4');
   assert.equal(await calc(['÷','0','=']),'Error');
   assert.equal(await calc(['AC','0','.','1','+','0','.','2','=']),'0.3');
   await header.locator('[data-tool=ball]').click({timeout:3000});
   await card.getByText('Ask the 8 Ball').click({timeout:2000});
   assert.doesNotMatch(await card.locator('output').textContent(),/Think of/);
   await card.getByRole('button',{name:'Close tool'}).click({timeout:2000});
   assert.equal(await card.isVisible(),false);
   assert.equal(await header.evaluate(node=>node.scrollWidth<=node.clientWidth),true);
   await page.evaluate(()=>{
    SLINK_PDA_DASHBOARD.close();
    const wheel=SLINK_QUICK_WHEEL.create({document,...SLINK_PDA_PLUGIN_API.quickWheel});
    wheel.update(SLINK_QOL.normalize({wheel:{enabled:true,slots:[
     {type:'module',target:'calculator'},
     {type:'wheel',name:'Tools',slots:[{type:'module',target:'magic-8-ball'}]}
    ]}}),true);
   });
   const launch=page.locator('.qw-launch:visible');
   const slot=n=>page.locator('.qw-dialog[open] [data-qw-slot="'+n+'"]');
   await launch.click({timeout:2500});
   await slot(1).click({timeout:2500});
   await card.waitFor({state:'visible',timeout:2500});
   assert.equal(await card.getAttribute('aria-label'),'Calculator');
   assert.equal(await calc(['2','+','3','=']),'5');
   await page.evaluate(()=>SLINK_PDA_DASHBOARD.close());
   await launch.click({timeout:2500});
   await slot(2).click({timeout:2500});
   await slot(1).click({timeout:2500});
   await page.locator('.pocket-card[aria-label="Magic 8 Ball"]').waitFor({timeout:2500});
   await card.getByText('Ask the 8 Ball').click({timeout:2000});
   assert.doesNotMatch(await card.locator('output').textContent(),/Think of/);
   await page.evaluate(()=>{
    const api=SLINK_PDA_PLUGIN_API.quickWheel;
    const mount=document.createElement('section');
    mount.style.cssText='position:fixed;inset:0;overflow:auto;background:black;z-index:2147483647';
    api.themeRoot().append(mount);
    window.mountTestWheel=()=>{
     mount.replaceChildren();
     const editor=SLINK_QUICK_WHEEL.create({document,...api,save:async wheel=>{window.savedWheel=wheel;}});
     editor.update(SLINK_QOL.normalize({wheel:window.savedWheel}),true);
     editor.mountEditor(mount);
     mount.querySelector('details').open=true;
    };
    mountTestWheel();
   });
   const editor=page.locator('.qw-editor:visible');
   const row=i=>editor.locator('[data-qw-top-slot="'+i+'"]');
   const action=slot=>slot.locator(':scope > .qw-fields select');
   const name=slot=>slot.locator(':scope > .qw-fields input');
   const url=slot=>slot.getByLabel('Link URL',{exact:true});
   await action(row(1)).selectOption('link');
   await name(row(1)).fill('Dump');
   await url(row(1)).fill('https://www.torn.com/dump.php');
   await editor.evaluate(el=>el.append(document.createElement('input')));
   for(let i=2;i<=6;i++){
    assert.equal(await action(row(i)).inputValue(),'','Slot '+i+' must stay empty');
    assert.equal(await name(row(i)).inputValue(),'');
   }
   await action(row(2)).selectOption('link');
   await name(row(2)).fill('Other');
   await url(row(2)).fill('/city.php');
   await action(row(2)).selectOption('');
   await action(row(3)).selectOption('wheel');
   const child=row(3).locator('details fieldset');
   await action(child.first()).selectOption('link');
   await name(child.first()).fill('Sub');
   await url(child.first()).fill('https://www.torn.com/forums.php');
   await action(row(4)).selectOption('module');
   await row(4).getByLabel('Module',{exact:true}).selectOption('calculator');
   await editor.getByText('Save Quick Wheel',{exact:true}).click();
   assert.equal(await editor.locator('[role=status]').textContent(),'Quick Wheel saved.');
   await page.evaluate(()=>mountTestWheel());
   assert.equal(await name(row(1)).inputValue(),'Dump');
   assert.equal(await url(row(1)).inputValue(),'https://www.torn.com/dump.php');
   assert.equal(await action(row(2)).inputValue(),'');
   assert.equal(await name(child.first()).inputValue(),'Sub');
   assert.equal(await action(child.nth(1)).inputValue(),'');
   assert.equal(await row(4).getByLabel('Module',{exact:true}).inputValue(),'calculator');
   assert.deepEqual(errors,[]);
   console.log(mode,'read-only dashboard opened, recovery copy intact, no persistence');
  }finally{if(errors.length)console.error(errors.slice(0,4));await page.close();}
 }
}finally{await browser.close();}
