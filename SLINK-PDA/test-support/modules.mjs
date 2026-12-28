import vm from 'node:vm';
import {fragments,extractFunction} from './runtime.mjs';

export function moduleFixture(overrides={}) {
  const ctx=vm.createContext({pdaPlugins:new Map(), hasScope:()=>false, escapeHtml:text=>text.replaceAll('&','&amp;'), ...overrides});
  ctx.global=ctx;
  vm.runInContext(fragments.get('src/00-module-catalog.part'),ctx);
  const core=fragments.get('src/00-runtime-core.part');
  vm.runInContext(core.slice(core.indexOf('const moduleCatalog ='),core.indexOf('const BOUNTY_SCOPE ='))+
    '\nObject.assign(globalThis,{moduleCatalog,pdaPanels});',ctx);
  vm.runInContext(extractFunction('canAccessModule','src/30-dashboard-combat.part'),ctx);
  for(const fn of ['moduleMonitoringEnabled','pdaNavigation','selectSubpage'])
    vm.runInContext(extractFunction(fn,'src/90-shell-bootstrap.part'),ctx);
  ctx.markup=['combat','efficiency','quality-of-life'].map(ctx.pdaNavigation).join('');
  return ctx;
}
