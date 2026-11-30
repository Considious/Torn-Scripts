import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchFixtureBrowser } from '../../SLINK-PDA/test-support/fixture-browser.cjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.SLINK_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=new URL('../',import.meta.url),read=path=>fs.readFileSync(new URL(path,root),'utf8');
async function mainLayoutPreference(page,value){await page.locator('#slink-extension-panel').locator('.layout-preference').selectOption(value);}
const browser=await launchFixtureBrowser(chromium,{headless:true,executablePath:process.env.SLINK_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:600}}),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.setContent('<main>Fixture</main>');
 await page.evaluate(()=>{const values=new Map();globalThis.chrome={storage:{local:{async get(key){return typeof key==='string'?(values.has(key)?{[key]:values.get(key)}:{}):Object.fromEntries(values)},async set(entries){for(const [key,value]of Object.entries(entries))values.set(key,value)},async remove(key){values.delete(key)}}}};});
 for(const file of ['src/core/runtime.js','src/core/themes.js','src/core/storage.js','src/content/ui-shell.js'])await page.addScriptTag({content:read(file)});
 await page.evaluate(()=>{window.shell=SLINK_EXTENSION.core.uiShell.createShell({title:'SLINK'});});
 await page.evaluate(async()=>{window.responsiveViews={one:await shell.createModuleView({id:'module-one',title:'Leveling'}),two:await shell.createModuleView({id:'module-two',title:'War'})};});
 await mainLayoutPreference(page,'super-compact');
 const main=page.locator('#slink-extension-panel').locator('section.main');
 const nav=main.locator('.layout-select');assert.equal(await main.getAttribute('data-layout'),'super-compact');assert.equal(await nav.getAttribute('aria-expanded'),'false');
 await page.evaluate(()=>responsiveViews.one.showAlert({id:'alert-one',title:'Test alert'}));await page.evaluate(()=>shell.showAlert({id:'unowned-alert',title:'Other alert'}));
 assert.equal(await nav.locator('.layout-count').textContent(),'2');assert.match(await nav.getAttribute('aria-label'),/2 active SLINK alerts/);assert.equal(await main.locator('.tab').nth(0).locator('.layout-count').textContent(),'1');
 await nav.evaluate(element=>element.click());assert.equal(await nav.getAttribute('aria-expanded'),'true');await main.locator('.tab').nth(1).evaluate(element=>element.click());assert.equal(await nav.getAttribute('aria-expanded'),'false');assert.equal(await nav.locator('.layout-count').textContent(),'2');
 await page.evaluate(()=>responsiveViews.one.dismissAlert('alert-one'));assert.equal(await nav.locator('.layout-count').textContent(),'1');
 assert.deepEqual(errors,[]);console.log('Extension shell: compact selector, preference persistence, global and per-module alert counts, aria labels, and dismissal updates passed.');
}finally{await browser.close();}
