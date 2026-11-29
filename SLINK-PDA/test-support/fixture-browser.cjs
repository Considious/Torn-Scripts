'use strict';

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const guardedContexts = new WeakSet();

function launchOptions(options = {}) {
  return {
    ...options,
    args: [
      ...(options.args || []),
      '--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'
    ]
  };
}

async function guardContext(context) {
  if (guardedContexts.has(context)) return context;
  // Fixture routes registered later take precedence. Unmatched requests fail closed.
  await context.route(url => /^https?:$/.test(url.protocol) && !loopbackHosts.has(url.hostname),
    route => route.abort('blockedbyclient'));
  guardedContexts.add(context);
  return context;
}

async function launchFixtureBrowser(browserType, options) {
  const browser = await browserType.launch(launchOptions(options));
  const newPage = browser.newPage.bind(browser);
  const newContext = browser.newContext.bind(browser);
  browser.newPage = async (...args) => {
    const page = await newPage(...args);
    await guardContext(page.context());
    return page;
  };
  browser.newContext = async (...args) => guardContext(await newContext(...args));
  return browser;
}

async function launchFixtureContext(browserType, directory, options) {
  return guardContext(await browserType.launchPersistentContext(directory, launchOptions(options)));
}

module.exports = { launchFixtureBrowser, launchFixtureContext };
