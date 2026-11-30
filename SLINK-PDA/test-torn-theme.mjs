import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('./src/00-torn-theme.part',import.meta.url),'utf8');
const context=vm.createContext({URL});
vm.runInContext(fs.readFileSync(new URL('./src/00-torn-theme-variables.part',import.meta.url),'utf8'),context);
vm.runInContext(fs.readFileSync(new URL('./src/00-torn-theme-pages.part',import.meta.url),'utf8'),context);
vm.runInContext(fs.readFileSync(new URL('./src/00-theme-appearance.part',import.meta.url),'utf8'),context);
vm.runInContext(source,context);
const api=context.SLINK_TORN_THEME;
const pageRules=context.SLINK_TORN_PAGE_RULES;
assert.equal(pageRules.groups.length,9);
assert.ok(pageRules.groups.some(group=>group.selector.includes('#travel-root')));
assert.ok(pageRules.groups.some(group=>group.selector.includes('#attack-root')));
assert.ok(pageRules.groups.some(group=>group.selector.includes('Attack log')));
assert.ok(pageRules.groups.some(group=>group.selector.includes('.crimes-app')));
assert.ok(pageRules.groups.filter(group=>group.chat).every(group=>group.selector.startsWith('#chatRoot')));
assert.ok(!/nth-child|nth-of-type|___[a-zA-Z0-9]/.test(pageRules.css),'No positional chat rules or captured hash suffixes.');
for(const block of pageRules.css.matchAll(/\\{([^}]+)\\}/g))for(const declaration of block[1].split(';').filter(Boolean))assert.ok(/^(background-color|color):/.test(declaration),'Page-specific additions must not alter layout, images or stateful controls.');
assert.equal(api.normalize().enabled,false,'Never change defaults for existing users.');
assert.equal(api.normalize({enabled:'true'}).enabled,false);
assert.equal(api.normalize({opacity:-1}).opacity,0);assert.equal(api.normalize({opacity:999}).opacity,100);
assert.equal(api.normalize({opacity:'no'}).opacity,92);
assert.equal(api.asset('url("https://evil.test/frame.png")'),'none');
assert.equal(api.asset('url("javascript:alert(1)")'),'none');
assert.equal(api.asset('url("https://raw.githubusercontent.com/Considious/SLINK-Cloudflare-Services/main/themes/assets/a.png?x=1")'),'none');
const background='url("https://slinkwarworker.richard-johnson554.workers.dev/api/assets/themes/halloween-2026-haunted-background-v1.webp")';
assert.equal(api.asset(background),background);
const candyArt='https://raw.githubusercontent.com/Considious/Torn-Scripts/main/SLINK-PDA/assets/themes/';
const candyPortrait='url("'+candyArt+'candy-cartel-bg-portrait.webp")';
assert.equal(api.asset(candyPortrait),candyPortrait);
assert.equal(api.asset('url("'+candyArt+'other.webp")'),'none');
const candyWallpaper=api.compile({assetCss:{'--slink-theme-background-image':candyPortrait}});
assert.ok(candyWallpaper.hasImage&&candyWallpaper.css.includes(candyArt+'candy-cartel-bg-4x3.webp')&&candyWallpaper.css.includes(candyArt+'candy-cartel-bg-16x9.webp'));
const result=api.compile({theme:{tokens:{'--slink-bg':'red;}body{display:none','--slink-text':'#fefefe'}},settings:{enabled:true,opacity:37},assetCss:{'--slink-theme-background-image':background}});
assert.equal(result.hasImage,true);assert.ok(!result.css.includes('display:none'));assert.ok(result.css.includes('--slt-bg:#121922'));assert.ok(result.css.includes('37%,transparent'));
assert.ok(result.css.includes('--slt-header:'),'App headers have their own translucent palette token.');
for(const [,body]of result.css.matchAll(/[^{}]*data-slink-torn-frames[^{}]*\\{([^{}]*)\\}/g))assert.ok(!/(?:^|;)\\s*(?:padding(?:-[a-z]+)?|border(?:-width|-style)?|width|height|display|position)\\s*:/.test(body),'Decorative frames must never change native layout.');
assert.ok(result.css.includes('--appheader-dropdown-background'),'Include the neutral native-variable map, not just a few container colors.');
assert.ok(!result.css.includes('backdrop-filter'));assert.ok(!result.css.includes('transform:'));assert.ok(!result.css.includes('z-index:'));
assert.ok(!/querySelectorAll|fetch\(|XMLHttpRequest|setInterval|requestAnimationFrame/.test(source.slice(0,source.indexOf('function mountSettings'))),'Engine must not scan Torn, scrape, poll or fetch scripts. Settings may query their own controls.');
assert.ok(source.includes('childList:true')&&!source.includes('subtree:true'),'Observer must not watch all Torn mutations.');
console.log('Torn theme: opt-in defaults, numeric settings, strict assets, CSS injection guard and no DOM polling/scraping passed.');

const launcher = fs.readFileSync(new URL('./SLINK_PDA_Dashboard.user.js', import.meta.url), 'utf8');
const startCall = 'await loadRuntime()})();';
assert.ok(launcher.trimEnd().endsWith(startCall));
const launcherForTiming = launcher.replace(startCall, 'recordRuntimeStart()})();');
const paletteKey = 'slink-pda-dashboard:torn-palette:v1';
const styleId = 'slink-torn-page-theme';
const previewAttr = 'data-slink-torn-palette-preview';
const snapshot = {background:'#131820',surface:'#18212b',text:'#eee',opacity:82};

function navigation(cached, {wiki=false, rootAtStart=true}={}) {
  const values = new Map(cached ? [[paletteKey, cached]] : []);
  const attrs = new Map(), styles = new Map(), listeners = new Map();
  let started = 0, rootObserver;
  const root = {
    setAttribute:(name,value) => attrs.set(name,value), getAttribute:name=>attrs.get(name) ?? null,
    hasAttribute:name => attrs.has(name), removeAttribute:name => attrs.delete(name),
    appendChild:style => styles.set(style.id,style), append:style => styles.set(style.id,style)
  };
  const document = {
    readyState:'loading', documentElement:rootAtStart ? root : null,
    body:wiki ? {classList:{contains:name => name==='mediawiki'}} : null,
    getElementById:id => styles.get(id),
    createElement:tag => ({tag,remove(){styles.delete(this.id);}}),
    addEventListener(name,callback){listeners.set(name,callback);}
  };
  let nativeReads = 0, requests = 0;
  const sandbox = vm.createContext({
    document, URL, location:{hostname:'www.torn.com',protocol:'https:'},
    localStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},
    MutationObserver:class {
      constructor(callback){this.callback=callback;}
      observe(target){if(target===document)rootObserver=this;}
      disconnect(){if(rootObserver===this)rootObserver=undefined;}
    },
    recordRuntimeStart:() => { started++; },
    fetch:() => { requests++; throw Error('Unexpected fetch'); },
    PDA_storage:{get(){nativeReads++; throw Error('Unexpected native read');}}
  });
  const completion = vm.runInContext(launcherForTiming, sandbox);
  return {sandbox, document, attrs, styles, values, listeners, completion, started:()=>started,
    requests:()=>requests, nativeReads:()=>nativeReads,
    mountRoot(){document.documentElement=root;rootObserver?.callback();}
  };
}

const early = navigation(JSON.stringify(snapshot), {rootAtStart:false});
assert.equal(early.styles.size,0);
early.mountRoot();
const preview = early.styles.get(styleId);
assert.match(preview.textContent,/background-color:#131820/);
assert.match(preview.textContent,/color:#eee/);
assert.ok(early.attrs.has(previewAttr));
assert.equal(early.nativeReads(),0);
assert.equal(early.requests(),0);
assert.equal(early.started(),0);
early.document.readyState='interactive';
early.listeners.get('DOMContentLoaded')();
await early.completion;
assert.equal(early.started(),1);

for(const input of [null,'{',JSON.stringify({...snapshot,background:'red;}body{display:none'}),JSON.stringify({...snapshot,opacity:101})]){
  const skipped=navigation(input);
  assert.equal(skipped.styles.size,0);
  assert.equal(skipped.started(),0);
}
assert.equal(navigation(JSON.stringify(snapshot),{wiki:true}).styles.size,0);

for(const part of ['00-torn-theme-variables','00-torn-theme-pages','00-theme-appearance']){
  vm.runInContext(fs.readFileSync(new URL('./src/'+part+'.part',import.meta.url),'utf8'),early.sandbox);
}
vm.runInContext(source,early.sandbox);
const renderer=early.sandbox.SLINK_TORN_THEME.create({document:early.document});
renderer.update({theme:{tokens:{'--slink-bg':'#222'}},settings:{enabled:true}});
assert.equal(early.styles.get(styleId),preview,'Full renderer reuses the existing style node.');
assert.equal(early.styles.size,1);
assert.equal(early.attrs.has(previewAttr),false);
assert.equal(JSON.parse(early.values.get(paletteKey)).background,'#222');
renderer.update({settings:{enabled:false}});
assert.equal(early.styles.size,0);
assert.equal(early.values.has(paletteKey),false);
