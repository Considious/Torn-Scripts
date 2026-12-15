import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const ctx=vm.createContext({URL});vm.runInContext(fs.readFileSync(new URL('./src/00-chat-inline-media.part',import.meta.url),'utf8'),ctx);
const R=ctx.SLINK_CHAT_MEDIA.getMediaUrl;
assert.equal(R('https://giphy.com/gifs/UnBoxFestival-slinky-unbox-unboxfestival-XtiszAuc6r7byvYqZiy'),'https://media.giphy.com/media/XtiszAuc6r7byvYqZiy/giphy.gif');
for(const url of ['https://media1.giphy.com/media/v1.Y2lkPTQxLONG_ENCODED_VALUE/200w.gif','https://media2.giphy.com/media/v1.public/abCD1234/giphy.gif','https://stickershop.line-scdn.net/stickershop/v1/sticker/123/android/sticker.png','https://example.com/image.avif?size=2'])
 assert.equal(R(url),url,'Original renderer must preserve the supplied direct URL, including encoded GIPHY CDN paths');
assert.equal(R('https://giphy.com/stickers/a-name-abCD1234'),'https://media.giphy.com/media/abCD1234/giphy.gif');
assert.equal(R('ordinary text'),null);
assert.equal(R('javascript:alert(1)'),null);
console.log('Original direct-media and GIF-page conversion retained; sticker pages supported without changing direct CDN URLs.');
vm.runInContext(fs.readFileSync(new URL('./src/addons/chat-giphy.addon.js',import.meta.url),'utf8'),ctx);
let settings={enabled:true};const client=ctx.SLINK_GIPHY.createClient({read:async()=>settings,write:async value=>{settings=JSON.parse(JSON.stringify(value));},authorize:async()=>{},request:async()=>{throw Error('No search should run');}});
assert.equal((await client.get()).inlineMedia,true);
assert.equal((await client.patch({inlineMedia:false})).inlineMedia,false);
assert.equal((await client.get()).inlineMedia,false);
assert.equal(settings.enabled,true);
console.log('Inline preview opt-out is acknowledged, survives reload reads and does not disable the picker or issue a search.');

const scopes=new Set(['slink.qol.chat']);
const digest='a'.repeat(64),asset=(pack,name,ext)=>`assets/stickers/${pack}/${name}.${digest}.${ext}`;
const catalog={schema:1,rows:[
  {shortcode:':gobfather.hat-tip:',title:'Hat tip',image:asset('gobfather','hat-tip','gif'),preview:asset('gobfather','hat-tip','png')},
  {shortcode:':jack-o-slink.laugh:',title:'Laugh',image:asset('jack-o-slink','laugh','png'),preview:null},
  {shortcode:':gobfather.hd-disgusted:',title:'HD Disgusted',image:asset('gobfather','hd-disgusted-animated','gif'),preview:asset('gobfather','hd-disgusted','png')},
  {shortcode:':jack-o-slink.hd-coffee:',title:'HD Coffee',image:asset('jack-o-slink','hd-coffee-animated','gif'),preview:asset('jack-o-slink','hd-coffee','png')},
  {shortcode:':saint-slick.busted:',title:'Busted',image:asset('saint-slick','busted-animated','gif'),preview:null}
]};
let monitoring=true,loads=0,checks=0;
ctx.SLINK_PDA_PLUGIN_API={
  loadStickerCatalog:async()=>{loads++;return catalog;},
  ensurePermission:async()=>{checks++;},
  hasScope:scope=>scopes.has(scope),
  moduleMonitoringEnabled:()=>monitoring
};
const stickers=ctx.SLINK_CHAT_MEDIA;
await Promise.all([stickers.loadMotes(),stickers.loadMotes()]);
assert.equal(loads,1,'Picker and colon shortcut share one in-flight catalog request');
assert.equal(checks,0,'Previewing packs does not reverify theme permissions');
assert.equal(stickers.searchMotes().length,3,'All packs are visible without theme permission');
const [slick]=stickers.searchMotes('Saint Slick');
assert.equal(slick,stickers.searchMotes('derpy')[0]);
assert.equal(slick,stickers.searchMotes(':saint-slick.busted:')[0]);
assert.equal(slick.animated,true);
assert.equal(slick.previewUrl,slick.imageUrl);
assert.equal(slick.imageUrl,'https://assets.sharedliveintelligencenetwork.app/api/'+catalog.rows[4].image);
assert.equal(R(slick.imageUrl),slick.imageUrl);
assert.equal(stickers.firstMote(slick.shortcode),null);
await assert.rejects(stickers.authorizeMote(slick),/Christmas 2026|does not have permission/);
scopes.add('slink.theme.christmas2026');
assert.equal(await stickers.authorizeMote(slick),true);
scopes.delete('slink.theme.christmas2026');
await assert.rejects(stickers.authorizeMote(slick),/Christmas 2026|does not have permission/);
for(const legacy of catalog.rows.slice(0,2)){
  assert.equal(stickers.searchMotes(legacy.title).length,0);
  const url='https://assets.sharedliveintelligencenetwork.app/api/'+legacy.image;
  assert.equal(R(url),url,'Existing messages still render original stickers');
}
const gob=stickers.searchMotes('disgusted')[0],jack=stickers.searchMotes('coffee')[0];
assert.equal(gob.permission,'Candy Cartel');
assert.equal(jack.permission,'Halloween 2026');
assert.match(gob.previewUrl,/\.png$/);
assert.equal(stickers.firstMote(gob.shortcode),null,'Sending raw premium shorthand does not render gated media');
await assert.rejects(stickers.authorizeMote(gob),/Requires Candy Cartel/);
scopes.add('slink.theme.candy-cartel');
assert.equal(await stickers.authorizeMote(gob),true);
await assert.rejects(stickers.authorizeMote(jack),/Requires Halloween 2026/);
scopes.add('slink.theme.halloween');
assert.equal(await stickers.authorizeMote(jack),true);
scopes.delete('slink.theme.candy-cartel');
await assert.rejects(stickers.authorizeMote(gob),/Requires Candy Cartel/);
monitoring=false;
await assert.rejects(stickers.authorizeMote(jack),/Chat is switched off/);
console.log('PDA sticker previews, pack permissions, revocation and Chat disable passed.');
