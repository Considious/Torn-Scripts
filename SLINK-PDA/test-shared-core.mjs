import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const isPda = import.meta.url.endsWith('/test-shared-core.mjs');
const root = new URL(isPda ? './src/' : '../src/core/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
function context(bindings) {
  const sandbox = vm.createContext(bindings);
  for (const name of ['values', 'dom', 'cache']) {
    const path = isPda ? `00-core-${name}.part` : `shared-${name}.js`;
    vm.runInContext(read(path), sandbox, { filename: path });
  }
  const appearance = isPda ? '00-theme-appearance.part' : 'theme-appearance.js';
  vm.runInContext(read(appearance), sandbox, { filename: appearance });
  const errors = isPda ? '00-errors.part' : 'errors.js';
  vm.runInContext(read(errors), sandbox, { filename: errors });
  const request = isPda ? '00-core-request.part' : 'shared-request.js';
  vm.runInContext(read(request), sandbox, { filename: request });
  return sandbox;
}

test('shared scalar and link helpers preserve numeric coercion and escape markup', () => {
  const { finite, escapeHtml, playerId, profileUrl, attackUrl, sessionAccountId } = context({}).SLINK_CORE.values;
  for (const value of [null, undefined, '', 'bad', Infinity, NaN]) assert.equal(finite(value), null);
  for (const [raw, expected] of [[0, 0], [false, 0], [true, 1], [' ', 0], ['-2.5', -2.5]]) {
    assert.equal(finite(raw), expected);
  }
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml('<a href="a&b">\'\'</a>'), '&lt;a href=&quot;a&amp;b&quot;&gt;&#39;&#39;&lt;/a&gt;');
  assert.equal(playerId('42'), 42);
  for (const value of [null, '', '1&foo=2', 0, -3, 1.5]) {
    assert.equal(playerId(value), null);
    assert.equal(profileUrl(value), '');
    assert.equal(attackUrl(value), '');
  }
  assert.equal(profileUrl(42), 'https://www.torn.com/profiles.php?XID=42');
  assert.equal(attackUrl('42'), 'https://www.torn.com/page.php?sid=attack&user2ID=42');
  assert.equal(sessionAccountId(null), null);
  assert.equal(sessionAccountId({ user_id: '42' }), '42');
  assert.equal(sessionAccountId({ userId: 42, user_id: 12 }), 42);
});

test('chat formatting quotes links and leaves the player ID outside the anchor', () => {
  const { normalizeChatHtml } = context({}).SLINK_CORE.values;
  const source = "Player <a href='https://www.torn.com/profiles.php?XID=42&mode=example'>A &amp; B [42]</a> " +
    '<a href=https://www.torn.com/page.php?sid=attack&user2ID=42>Attack</a>';
  const result = 'Player <a href="https://www.torn.com/profiles.php?XID=42&amp;mode=example">A &amp; B</a> [42] ' +
    '<a href="https://www.torn.com/page.php?sid=attack&amp;user2ID=42">Attack</a>';
  assert.equal(normalizeChatHtml(source),result);
  assert.equal(normalizeChatHtml(result),result);
  assert.equal(normalizeChatHtml(null),'');
});

test('Fair Fight scores and relative timestamps retain existing display boundaries', () => {
  const now = 8_000_000;
  const { fairFightNumber, formatRelativeTime, formatDetailedRelativeTime } =
    context({Date:{now:()=>now}}).SLINK_CORE.values;
  for (const input of [null, undefined, false, true, '', 'bad', 0.99, 3.01, -5, Infinity]) {
    assert.equal(fairFightNumber(input),null);
  }
  for (const score of [1,1.75,3]) assert.equal(fairFightNumber(String(score)),score);
  const cases = [
    [null,'not checked yet','not checked yet'], ['bad','not checked yet','not checked yet'],
    [now+1,'0s ago','0s ago'], [now-59_999,'59s ago','59s ago'],
    [now-61_999,'1m ago','1m 1s ago'], [now-3_600_000,'1h ago','1h 0m ago'],
    [now-3_779_999,'1h ago','1h 2m ago']
  ];
  for (const [timestamp,compact,detailed] of cases) {
    assert.equal(formatRelativeTime(timestamp),compact);
    assert.equal(formatDetailedRelativeTime(timestamp),detailed);
  }
});

test('signed session checks support explicit expiry and refresh windows', () => {
  const { isCurrentSession } = context({Date:{now:()=>1000}}).SLINK_CORE.values;
  for (const session of [null,{expiresAt:2000},{token:'fixture',expiresAt:'invalid'},{token:'fixture',expiresAt:1000}]) {
    assert.equal(isCurrentSession(session),false);
  }
  const session={token:'fixture',expiresAt:'1100'};
  assert.equal(isCurrentSession(session),true);
  assert.equal(isCurrentSession(session,1000,100),false);
  assert.equal(isCurrentSession(session,1000,99),true);
});

test('Chat and Faction Rooms share chat discovery while retaining their scopes and cleanup', () => {
  const observers=[];
  const { observeChatRoot } = context({MutationObserver:class {
    constructor(callback){this.emit=callback;this.targets=new Map();observers.push(this);}
    observe(target,options){this.targets.set(target,options.subtree);}
    disconnect(){this.targets.clear();}
  }}).SLINK_CORE.dom;
  const body={contains:node=>node===parent};
  const parent={parentElement:body};
  let root=null, clicks=0, roomUpdates=0, roomActive=true;
  const document={body,getElementById:()=>root};
  const stopFallback=observeChatRoot(document,null,{watchBody:true,active:()=>roomActive,onChange:()=>roomUpdates++});
  assert.equal(observers[0].targets.get(body),true);
  root={parentElement:parent};
  observers[0].emit([{target:parent}]);
  assert.equal(roomUpdates,1);
  stopFallback();
  const stopChat=observeChatRoot(document,root,{ancestors:true,active:()=>true,onChange:()=>clicks++});
  const stopRoom=observeChatRoot(document,root,{watchBody:true,active:()=>roomActive,onChange:()=>roomUpdates++});
  assert.equal(observers.length,2,'Only one observer for both active subscribers after the earlier subscription was disposed');
  const current=observers.at(-1);
  assert.equal(current.targets.size,2);
  assert.equal(current.targets.get(parent),false);
  root={parentElement:parent};
  current.emit([{target:body}]);
  assert.equal(clicks,1);
  assert.equal(roomUpdates,1);
  current.emit([{target:parent}]);
  assert.equal(roomUpdates,2);
  roomActive=false;
  current.emit([{target:parent}]);
  assert.equal(roomUpdates,2);
  stopChat();
  assert.equal(current.targets.size,1);
  stopRoom();
  assert.equal(current.targets.size,0);
});

test('DOM helpers preserve literal text and scope stylesheet changes to their root', () => {
  const document = {
    createElement(localName) {
      return { localName, dataset: {}, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } };
    }
  };
  function store(ownerDocument) {
    const children = [];
    return {
      ownerDocument, children,
      getElementById: id => children.find(child => child.attrs.id === id),
      append: child => children.push(child)
    };
  }
  const head = store(document);
  document.head = head;
  document.getElementById = head.getElementById;
  const shadow = store(document);
  const { el, injectStyle, isVisible } = context({ document }).SLINK_CORE.dom;
  const element = el('button', '<b>literal</b>', { class: 'sample', 'aria-pressed': false, dataset: { playerId: 42 } }, shadow);
  assert.equal(element.textContent, '<b>literal</b>');
  assert.equal(element.attrs.class, 'sample');
  assert.equal(element.attrs['aria-pressed'], 'false');
  assert.equal(element.dataset.playerId, '42');
  const sheet = injectStyle('style', 'a{}', shadow);
  assert.equal(injectStyle('style', 'b{}', shadow), sheet);
  assert.equal(sheet.textContent, 'b{}');
  assert.equal(shadow.children.length, 1);
  assert.notEqual(injectStyle('style', 'a{}'), sheet);
  const unrelated = el('div', '', { id: 'occupied' }, shadow);
  shadow.append(unrelated);
  assert.equal(injectStyle('occupied', 'b{}', shadow), null);
  assert.equal(unrelated.textContent, '');
  assert.equal(isVisible({ closest: () => null, getClientRects: () => [{}] }), true);
  assert.equal(isVisible({ closest: () => ({}), getClientRects: () => [{}] }), false);
  assert.equal(isVisible({ closest: () => null, getClientRects: () => [] }), false);
});

test('DOM observation shares one native observer and frame, and isolates disposed or failing subscribers', () => {
  const frames = new Map();
  const instances = [];
  const failures = [];
  let next = 0;
  let active = true;
  let renders = 0;
  const sandbox = context({
    document: { hidden: false },
    requestAnimationFrame(callback) { frames.set(++next, callback); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
    console: { warn: message => failures.push(message) },
    MutationObserver: class {
      constructor(callback) { this.emit = callback; instances.push(this); }
      observe(target, options) { this.target = target; this.options = options; }
      disconnect() { this.disconnected = true; }
    }
  });
  const { observeDom } = sandbox.SLINK_CORE.dom;
  const target = {};
  let mutations = 0;
  const immediate = observeDom({ target, onMutation: records => { mutations += records.length; } });
  const broken = observeDom({ target, onRender() { throw Error('private error detail'); } });
  const enabled = observeDom({ target, active: () => active, filter: records => records.includes('relevant'), onRender: () => renders++ });
  const distinct = observeDom({ target: {}, onRender() { throw Error('distinct target'); } });
  assert.equal(instances.length, 2);
  assert.equal(instances[0].target, target);
  assert.equal(instances[0].options.subtree, true);
  function flush() {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback());
  }
  instances[0].emit(['irrelevant']);
  instances[0].emit(['relevant']);
  assert.equal(mutations,2,'A mutation callback runs before the queued render frame');
  enabled.schedule();
  assert.equal(frames.size, 1);
  flush();
  assert.equal(renders, 1);
  assert.deepEqual(failures, ['[SLINK] DOM observer subscriber failed during render.']);
  broken.dispose();
  assert.equal(instances[0].disconnected, undefined);
  enabled.schedule();
  active = false;
  flush();
  assert.equal(renders, 1);
  active = true;
  enabled.schedule();
  immediate.dispose();
  enabled.dispose();
  assert.equal(instances[0].disconnected, true);
  assert.equal(frames.size, 0);
  distinct.dispose();
  assert.equal(instances[1].disconnected, true);
});

test('disposable JSON caches retain their format and report storage failures', () => {
  const entries = new Map();
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, item) => entries.set(key, item) };
  const cache = context({ localStorage: storage }).SLINK_CORE.browserCache;
  assert.equal(cache.read('absent', 'fallback'), 'fallback');
  assert.equal(cache.write('cache', { value: 0 }), true);
  assert.equal(entries.get('cache'), '{"value":0}');
  assert.equal(cache.read('cache').value, 0);
  entries.set('cache', 'broken');
  assert.equal(cache.read('cache', 'fallback'), 'fallback');
  assert.equal(cache.write('cache', undefined), false);
  storage.setItem = () => { throw Error('quota'); };
  assert.equal(cache.write('cache', 8), false);
  storage.getItem = () => { throw Error('blocked'); };
  assert.equal(cache.read('cache', 'fallback'), 'fallback');
});

test('seasonal assets use existing sources and alert classes on both platforms', () => {
  const sandbox = context({});
  const theme = sandbox.SLINK_THEME_APPEARANCE;
  const seasonalAssets=isPda?'https://assets.sharedliveintelligencenetwork.app/api/assets/themes/':'https://slinkwarworker.richard-johnson554.workers.dev/api/assets/themes/';
  const legacyAssets='https://raw.githubusercontent.com/Considious/SLINK-Cloudflare-Services/main/themes/assets/';
  assert.equal(theme.asset('halloween-2026-brand.png'), seasonalAssets+'halloween-2026-brand.png');
  assert.equal(theme.remoteAsset('christmas2026-brand.svg'), seasonalAssets+'christmas2026-brand.png');
  assert.equal(theme.remapLegacyThemeAsset(legacyAssets+'gothic-valentines-badge-ivory.svg'), seasonalAssets+'gothic-valentines-badge-ivory.png');
  assert.equal(theme.remapLegacyThemeAsset(legacyAssets+'background.png?x=1'), legacyAssets+'background.png?x=1');
  assert.match(theme.asset('candy.webp', 'pda'), isPda?/\/api\/assets\/pda\/themes\/candy\.webp$/:/Torn-Scripts\/main\/SLINK-PDA\/assets\/themes\/candy\.webp$/);
  sandbox.chrome = { runtime: { getURL: path => 'extension://id/' + path } };
  assert.equal(theme.asset('season.webp'), 'extension://id/assets/themes/season.webp');
  for (const [id, group] of [['abroadShop', 'flight'], ['racing', 'racing'], ['oc:1', 'oc'], ['unknown', '']]) {
    assert.equal(theme.alertGroup(id), group);
  }
  for (const name of ['halloween', 'christmas', 'candy']) {
    vm.runInContext(read(isPda ? `00-${name}-theme.part` : `${name}-theme.js`), sandbox);
    const season = sandbox['SLINK_' + name.toUpperCase() + '_THEME'];
    assert.equal(season.alertKind('watch:42'), 'market');
    assert.equal(season.alertKind('flight-departure'), 'flight');
  }
  assert.equal(sandbox.SLINK_HALLOWEEN_THEME.alertKind('clusterRing'), 'rare');
  assert.equal(sandbox.SLINK_HALLOWEEN_THEME.alertKind('city-stock'), 'service');
  assert.equal(sandbox.SLINK_CHRISTMAS_THEME.alertKind('city-stock'), 'shopping');
  assert.equal(sandbox.SLINK_CANDY_THEME.alertKind('city-stock'), '');
});

test('HTTP error messages redact credentials while preserving status and detail precedence', () => {
  const { httpMessage } = context({}).SLINK_ERRORS;
  assert.equal(httpMessage({}, 429), 'HTTP 429');
  assert.equal(httpMessage({}, 403, 'Forbidden'), 'Forbidden');
  assert.equal(httpMessage({ user_message: 'Try again', error: 'Internal', detail: 'Retry window' }, 429, undefined, true), 'Try again');
  assert.equal(httpMessage({ error: { message: 'Back off' }, detail: 'Retry window' }, 429, undefined, true), 'Back off (Retry window)');
  assert.equal(httpMessage({ error: 'Retry window', detail: 'Retry window' }, 429, undefined, true), 'Retry window');
  assert.equal(httpMessage({ error: 'Bearer fixture-secret', detail: 'key=fixture' }, 403, undefined, true), 'Bearer [redacted] (key=[redacted])');
});

test('request deadlines clear timers and propagate timeouts and caller cancellation', async () => {
  const timers = new Map();
  let next = 0;
  const { withDeadline } = context({
    AbortController,
    setTimeout(fn, delay) { timers.set(++next, { fn, delay }); return next; },
    clearTimeout(id) { timers.delete(id); }
  }).SLINK_CORE.request;
  assert.equal(await withDeadline(() => 42, { timeout:5 }),42);
  assert.equal(timers.size,0);

  let active;
  const timed = withDeadline(signal => { active = signal; return new Promise(() => {}); }, { timeout:5, message:'Fixture deadline' });
  await Promise.resolve();
  [...timers.values()][0].fn();
  await assert.rejects(timed,/Fixture deadline/);
  assert.equal(active.aborted,true);
  assert.equal(timers.size,0);

  const caller = new AbortController();
  const reason = new Error('Fixture cancellation');
  const cancelled = withDeadline(signal => { active = signal; return new Promise(() => {}); }, { signal:caller.signal, timeout:10 });
  await Promise.resolve();
  caller.abort(reason);
  await assert.rejects(cancelled,error=>error===reason);
  assert.equal(active.reason,reason);
  assert.equal(timers.size,0);
  await assert.rejects(withDeadline(() => assert.fail('Already cancelled before dispatch'), { signal:caller.signal }),error=>error===reason);
});
