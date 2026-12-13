import { launchFixtureBrowser } from '../test-support/fixture-browser.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.SLINK_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base=new URL('../',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('source-manifest.json',base),'utf8'));
const runtime=manifest.fragments.map(path=>fs.readFileSync(new URL(path,base),'utf8')).join('');
const browser=await launchFixtureBrowser(chromium,{executablePath:process.env.SLINK_BROWSER_EXECUTABLE||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const output='/workspace';
try{
 const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>route.fulfill({contentType:'application/json',body:'{}'}));await page.goto('https://www.torn.com/');
 await page.evaluate(()=>{
  document.body.innerHTML='<main>Fixture Torn page</main><div id="chatRoot"><button id="people_panel_button">People</button><button id="notes_settings_button">Settings</button></div>';
  const data={_savedAt:1,apiKey:'',sessions:{permission:{token:'fixture',userId:9002,expiresAt:Date.now()+3600000,scopes:['slink.adhd.alerts','admin.*']}},settings:{appearance:{panelLayout:'automatic'}},caches:{alerts:{at:Date.now(),body:{}}}};
  window.__SLINK_PDA_BOOTSTRAP__={sourceRevision:'fixture','slink-pda-dashboard:data:v1':data,'slink-pda-dashboard:ui:v1':{page:'combat',combatTab:'leveling'},'slink-pda-dashboard:targets:v1':{ops:[]}};window.fixtureStore=new Map(Object.entries(__SLINK_PDA_BOOTSTRAP__));window.GM_getValue=(key,fallback)=>fixtureStore.get(key)??fallback;window.GM_setValue=(key,value)=>fixtureStore.set(key,structuredClone(value));window.GM_registerMenuCommand=()=>{};window.__SLINK_PDA_STORAGE_BRIDGE__={protocol:1,document,channel:'responsive-save'};document.addEventListener('responsive-save',event=>{const payload=JSON.parse(event.detail);fixtureStore.set(payload.key,structuredClone(payload.value));document.dispatchEvent(new CustomEvent('responsive-save:ack',{detail:JSON.stringify({id:payload.id,ok:true,backend:'pda',value:payload.value})}));});
 });
 await page.addScriptTag({content:runtime});for(const addon of manifest.startupAddons)await page.addScriptTag({content:fs.readFileSync(new URL(addon.source,base),'utf8')});
 const host=page.locator('#slink-pda-dashboard-host');await page.evaluate(()=>SLINK_PDA_DASHBOARD.open());await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout);
 const chooser=host.locator('[data-panel-layout]');const menu=host.locator('[data-layout-selector]');if(await menu.isVisible()&&await menu.getAttribute('aria-expanded')==='false')await menu.click();await host.locator('[data-page="access"]').click();await page.waitForTimeout(50);assert.equal(await chooser.inputValue(),'automatic');
 async function menuGeometry(){
  return host.evaluate(element=>{
   const root=element.shadowRoot;
   const part=selector=>root.querySelector(selector);
   const active=part('[data-page-panel]:not([hidden])');
   const menu=part('[data-layout-selector]');
   const mainNav=part('.primary-nav');
   const tabs=active.querySelector('.subnav');
   const heading=active.querySelector('.page-head');
   const box=element=>element.getBoundingClientRect();
   const tab=tabs.querySelector('button:not([hidden])');
   const hit=box(tab);
   return {selectorBottom:box(menu).bottom,mainTop:box(mainNav).top,mainBottom:box(mainNav).bottom,
    tabsTop:box(tabs).top,tabsBottom:box(tabs).bottom,headingTop:box(heading).top,
    hitOwnsTab:root.elementFromPoint(hit.x+hit.width/2,hit.y+hit.height/2)?.closest('button')===tab};
  });
 }
 async function choose(value){await chooser.selectOption(value);await page.waitForFunction(value=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout===(value==='automatic'?'standard':value),value);}
 async function openCombat(){const nav=host.locator('[data-layout-selector]');if(await nav.isVisible()&&await nav.getAttribute('aria-expanded')==='false')await nav.click();await host.locator('[data-page="combat"]').click();await host.locator('[data-combat-tab="leveling"]').click();await page.waitForTimeout(60);}
 async function checkRows(group,expected){
  const nav=host.locator('[data-page-panel="'+group+'"] .subnav');
  const rows=await nav.evaluate(node=>{
   const counts=new Map();
   for(const button of node.querySelectorAll('button:not([hidden])')){
    if(button.scrollWidth>button.clientWidth+1||button.getBoundingClientRect().right>node.getBoundingClientRect().right+1)
     throw Error('Tool overflows: '+button.textContent);
    counts.set(button.offsetTop,(counts.get(button.offsetTop)||0)+1);
   }
   return [...counts.values()];
  });
  assert.deepEqual(rows,expected,group+' at '+page.viewportSize().width+'px');
 }
 await choose('standard');
 for(const [width,expected] of [[360,[3,3,3,2]],[390,[3,3,3,2]],[440,[4,4,3]],[1366,[6,5]]]){
  await page.setViewportSize({width,height:900});
  await openCombat();
  await checkRows('combat',width===1366?[6]:[3,3]);
  await host.locator('[data-page="quality-of-life"]').click();
  await checkRows('quality-of-life',expected);
  if(width===360||width===440)await page.screenshot({path:`${output}/slink-layout-tools-${width}.png`});
 }
 await page.setViewportSize({width:1366,height:768});await openCombat();await page.screenshot({path:`${output}/slink-layout-standard-1366x768.png`});
 await page.setViewportSize({width:1280,height:720});await host.locator('[data-page="access"]').click();await choose('compact');await openCombat();
 await checkRows('combat',[6]);
 const compact=await menuGeometry();
 assert.ok(compact.headingTop>=compact.mainBottom-1,'Compact navigation consumes its own space above the dashboard');
 await page.screenshot({path:`${output}/slink-layout-compact-1280x720.png`});
 await host.locator('[data-page="access"]').click();await choose('super-compact');await page.setViewportSize({width:390,height:600});await openCombat();
 await page.evaluate(()=>{window.fixtureAlerts=[{id:'fixtureAlerts:one',title:'Fixture alert',detail:'Active',links:[]}];SLINK_PDA_PLUGIN_API.register({id:'fixtureAlerts',title:'Fixture Alerts',alerts:()=>fixtureAlerts,render(){}});SLINK_PDA_PLUGIN_API.alertsChanged();});
 const selector=host.locator('[data-layout-selector]');assert.ok(Number(await selector.locator('[data-alert-count="all"]').textContent())>=1);assert.equal(await selector.getAttribute('aria-expanded'),'false');await page.screenshot({path:`${output}/slink-layout-super-compact-390x600.png`});
 for(const theme of ['standard','gothic','artwork']){
  await host.evaluate((element,theme)=>{
   element.toggleAttribute('data-theme-ornament',theme==='gothic');
   if(theme==='gothic')element.dataset.themeOrnament='gothic';
   if(theme==='artwork')element.dataset.themeImage='true';
  },theme);
  const collapsed=await menuGeometry();
  await selector.click();
  assert.equal(await selector.getAttribute('aria-expanded'),'true');
  const expanded=await menuGeometry();
  if(theme==='gothic'){
   const fits=await host.evaluate(element=>{
    const root=element.shadowRoot;
    const frame=root.querySelector('.theme-content-shell').getBoundingClientRect();
    const tools=root.querySelector('[data-page-panel="combat"] .subnav').getBoundingClientRect();
    return tools.left>=frame.left-1 && tools.right<=frame.right+1;
   });
   assert.ok(fits,'Gothic tools fit inside the decorative frame');
   await page.screenshot({path:`${output}/slink-layout-gothic-open.png`});
  }
  await checkRows('combat',theme==='gothic'?[2,2,2]:[3,3]);
  assert.ok(expanded.mainTop>=expanded.selectorBottom-1,theme+' category buttons follow the selector');
  assert.ok(expanded.tabsTop>=expanded.mainBottom-1,theme+' module buttons follow the category buttons');
  assert.ok(expanded.headingTop>=expanded.tabsBottom-1,theme+' moves the entire dashboard below navigation');
  assert.ok(expanded.headingTop>collapsed.headingTop,theme+' dropdown pushes the heading down');
  assert.equal(expanded.hitOwnsTab,true,theme+' module button owns the hit target');
  await selector.click();
 }
 await host.evaluate(element=>{element.removeAttribute('data-theme-ornament');element.removeAttribute('data-theme-image');});
 await selector.click();assert.equal(await selector.getAttribute('aria-expanded'),'true');assert.equal(await host.locator('[data-alert-count="category:quality-of-life"]').textContent(),'1');await host.locator('[data-page="quality-of-life"]').click();const pluginTab=host.locator('[data-quality-of-life-tab="fixtureAlerts"]');assert.equal(await pluginTab.locator('.nav-badge').textContent(),'1');await pluginTab.click();assert.equal(await selector.getAttribute('aria-expanded'),'false');
 assert.equal(await page.evaluate(()=>fixtureStore.get('slink-pda-dashboard:data:v1').settings.appearance.panelLayout),'super-compact');await selector.click();await host.locator('[data-page="access"]').click();// Automatic layout deliberately waits until the expanded menu closes.
 await chooser.selectOption('automatic');
 if(await selector.getAttribute('aria-expanded')==='true')await selector.click();
 await page.setViewportSize({width:1366,height:950});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='standard');
 await page.setViewportSize({width:1024,height:768});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='compact');
 await page.setViewportSize({width:1280,height:720});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='compact');
 await page.setViewportSize({width:1024,height:600});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='super-compact');
 assert.equal(await page.evaluate(()=>fixtureStore.get('slink-pda-dashboard:data:v1').settings.appearance.panelLayout),'automatic');if(await selector.isVisible()&&await selector.getAttribute('aria-expanded')==='false')await selector.click();await host.locator('[data-page="access"]').click();await chooser.selectOption('compact');await page.setViewportSize({width:1280,height:720});await openCombat();await page.evaluate(()=>{const root=document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('[data-module-root="leveling"]');const long=document.createElement('div');long.style.height='1500px';long.textContent='Long module fixture';root.append(long);});const scrollSize=await page.evaluate(()=>{const shell=document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.content-shell');return [shell.scrollHeight,shell.clientHeight];});assert.ok(scrollSize[0]>scrollSize[1],'Compact mode should expose one scrollable region for long module content');await page.evaluate(()=>document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.content-shell').scrollTo({top:450}));assert.ok(await page.evaluate(()=>document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.content-shell').scrollTop)>0);await host.locator('[data-nav-shortcut]').click();await page.waitForTimeout(700);assert.equal(await page.evaluate(()=>document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.content-shell').scrollTop),0);await host.locator('[data-page="access"]').click();await chooser.selectOption('automatic');await page.evaluate(()=>{const overlay=document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.overlay');Object.assign(overlay.style,{inset:'auto',left:'10px',top:'10px',right:'auto',bottom:'auto',width:'900px',height:'580px'});});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='super-compact');await page.evaluate(()=>{const overlay=document.querySelector('#slink-pda-dashboard-host').shadowRoot.querySelector('.overlay');overlay.style.height='800px';});await page.waitForFunction(()=>document.querySelector('#slink-pda-dashboard-host')?.dataset?.layout==='compact');assert.equal(await page.evaluate(()=>fixtureStore.get('slink-pda-dashboard:ui:v1').page),'access');await page.evaluate(()=>{document.querySelector('#slink-pda-dashboard-host').dataset.themeOrnament='gothic';});const frame=await page.evaluate(()=>{const root=document.querySelector('#slink-pda-dashboard-host').shadowRoot;const frame=root.querySelector('.theme-content-shell').getBoundingClientRect(),content=root.querySelector('.content-shell').getBoundingClientRect();return {frame:{left:frame.left,right:frame.right,top:frame.top,bottom:frame.bottom},content:{left:content.left,right:content.right,top:content.top,bottom:content.bottom}};});assert.ok(frame.content.left>=frame.frame.left&&frame.content.right<=frame.frame.right&&frame.content.top>=frame.frame.top&&frame.content.bottom<=frame.frame.bottom,'Responsive shell must stay inside the decorative theme frame');assert.deepEqual(errors,[]);
 console.log('Responsive PDA shell: explicit layout persistence, Automatic resize at 1366×950 / 1024×768 / 1280×720 / 1024×600 plus panel resize, selector aria state, module state, and cross-category alert routing passed. Screenshots written to /workspace/slink-layout-*.png');
}finally{await browser.close();}
