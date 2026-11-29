import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchFixtureBrowser, launchFixtureContext } from './test-support/fixture-browser.cjs';

test('browser tests allow explicit fixtures and loopback and block unmatched external requests', async () => {
  let options;
  const context = () => ({
    routes: [],
    async route(match, handle) { this.routes.push({match, handle}); }
  });
  const created = context(), implicit = context(), persistent = context();
  const browserType = {
    async launch(value) {
      options = value;
      return { async newContext() { return created; }, async newPage() { return {context:()=>implicit}; } };
    },
    async launchPersistentContext(directory, value) {
      assert.equal(directory,'fixture-profile');
      options = value;
      return persistent;
    }
  };
  const browser = await launchFixtureBrowser(browserType,{args:['--fixture-argument']});
  await browser.newContext();
  await browser.newPage();
  assert.ok(options.args.includes('--fixture-argument'));
  assert.ok(options.args.includes('--no-proxy-server'));
  assert.ok(options.args.some(arg=>arg.includes('MAP * ~NOTFOUND')));
  await launchFixtureContext(browserType,'fixture-profile');
  for (const fixture of [created,implicit,persistent]) {
    assert.equal(fixture.routes.length,1);
    const {match,handle}=fixture.routes[0];
    assert.equal(match(new URL('https://www.torn.com/profile.php')),true);
    assert.equal(match(new URL('https://api.torn.com/')),true);
    assert.equal(match(new URL('https://other.invalid/')),true);
    assert.equal(match(new URL('http://127.0.0.1:8080/')),false);
    assert.equal(match(new URL('http://localhost:8080/')),false);
    assert.equal(match(new URL('chrome-extension://fixture/')),false);
    await handle({abort:reason=>assert.equal(reason,'blockedbyclient')});
  }
});
