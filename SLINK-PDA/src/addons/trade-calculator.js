(function installTradeCalculator(global) {
  'use strict';
  const marker = '[data-slink-trade-value]';
  const thirdPartyValue = '.tt-item-value,.tt-total-value,.tt-hide-values';
  const itemTypes = /^(?!.*(?:weapon|armor|armour|primary|secondary|melee|temporary|defen[cs]ive|property)).+$/i;

  function route(url) {
    return url.origin === 'https://www.torn.com' &&
      (url.pathname === '/trade.php' || url.pathname === '/page.php' && url.searchParams.get('sid')?.toLowerCase() === 'trade');
  }

  function nativeText(node) {
    const walker = node.ownerDocument.createTreeWalker(node, 4);
    const text = [];
    while (walker.nextNode()) {
      const part = walker.currentNode;
      if (!part.parentElement?.closest(marker + ',' + thirdPartyValue + ',[aria-hidden="true"]')) text.push(part.nodeValue);
    }
    return text.join(' ').replace(/\s+/g, ' ').trim();
  }

  const key = name => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const money = amount => '$' + amount.toLocaleString('en-US');
  const integer = text => {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text ?? '')) return null;
    const value = Number(text.replace(/,/g, ''));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  };

  function read(side) {
    const groups = [...side.querySelectorAll(':scope > ul.cont > li')];
    if (groups.length !== 3) return null;
    return groups.flatMap((group, kind) => [...group.querySelectorAll(':scope > ul.desc > li > .name')].flatMap(node => {
      const text = nativeText(node);
      if (!text || /^no (?:money|items|properties) in (?:the )?trade\.?$/i.test(text)) return [];
      if (kind === 0) {
        const value = text.match(/^\s*(?:money\s*:?\s*)?\$\s*([\d,]+)\s*$/i)?.[1];
        return [{ node, kind, amount: integer(value), text }];
      }
      const match = text.match(/^(.*?)\s*[x×]\s*([\d,]+)$/i);
      const ranked = node.closest('li')?.querySelector('[data-rarity],[data-bonus-attachment-title],[data-item-uid],[data-itemuid]');
      return [{ node, kind, text, name: match?.[1] || text, quantity: match ? integer(match[2]) : 1, ranked: Boolean(ranked) }];
    }));
  }

  function index(catalog) {
    const names = new Map();
    for (const item of catalog?.items || []) {
      const identity = key(item?.name);
      if (!identity) continue;
      names.set(identity, names.has(identity) ? null : item);
    }
    return names;
  }

  function estimate(offer, prices) {
    let total = 0, unknown = 0;
    const entries = offer.map(row => {
      const item = row.kind === 1 && !row.ranked ? prices.get(key(row.name)) : null;
      const value = item && typeof item.type === 'string' && itemTypes.test(item.type) && Number.isSafeInteger(item.price) && item.price > 0 ?
        row.quantity * item.price : null;
      const amount = row.kind === 0 ? row.amount : Number.isSafeInteger(value) && value > 0 ? value : null;
      if (amount === null || !Number.isSafeInteger(total + amount)) {
        unknown++;
        return { ...row, amount: null };
      }
      total += amount;
      return { ...row, amount };
    });
    return { total, unknown, entries };
  }

  function create(doc, allowed, cached, load) {
    const view = doc?.defaultView;
    if (!view || !load || !route(new URL(doc.location.href))) return null;
    let frame = 0, prices = new Map(), requestedCache = false, hasCatalog = false, loading = false, failed = false;
    let observing = false, stopped = false;
    const labels = new Map();

    function own(node) {
      const element = node.nodeType === 1 ? node : node.parentElement;
      return Boolean(element?.closest(marker));
    }
    function changed(records) {
      if (records.some(record => !own(record.target) && (record.type !== 'childList' ||
        [...record.addedNodes, ...record.removedNodes].some(node => !own(node))))) schedule();
    }
    const observer = new MutationObserver(changed);

    function eligible() {
      return !stopped && allowed() && !doc.hidden && route(new URL(doc.location.href));
    }
    function clear() {
      for (const label of labels.values()) label.remove();
      labels.clear();
    }
    function cell(target, kind) {
      let element = labels.get(target);
      if (element?.isConnected) return element;
      element = doc.createElement(kind === 'line' ? 'span' : 'div');
      element.dataset.slinkTradeValue = kind;
      element.style.cssText = kind === 'line'
        ? 'margin-inline-start:.5em;font-size:.9em;font-variant-numeric:tabular-nums;white-space:nowrap'
        : 'text-align:end;padding:3px 4px;font-size:.87em;font-variant-numeric:tabular-nums';
      target.append(element);
      labels.set(target, element);
      return element;
    }
    function setText(node, text) {
      if (node.textContent !== text) node.textContent = text;
    }
    function roomForPrice(node, text) {
      const range = doc.createRange();
      range.selectNodeContents(node);
      const previousLabel = labels.get(node);
      if (previousLabel?.isConnected) range.setEndBefore(previousLabel);
      const line = range.getBoundingClientRect();
      return node.getBoundingClientRect().right - line.right >= 8 + text.length * 7;
    }
    function updatePrices(record) {
      if (!record?.catalog?.items?.length || !record.catalogAt || Date.now() - record.catalogAt >= 86_400_000) return;
      prices = index(record.catalog);
      hasCatalog = true;
    }
    async function refresh(event) {
      if (!event.isTrusted || loading || !eligible()) return;
      event.preventDefault();
      event.stopPropagation();
      loading = true;
      failed = false;
      schedule();
      try {
        const record = await load();
        updatePrices(record);
        if (!hasCatalog) throw Error('Trade catalogue unavailable.');
      } catch {
        failed = true;
      } finally {
        loading = false;
        schedule();
      }
    }
    async function restore() {
      requestedCache = true;
      try { updatePrices(await cached?.()); } catch {}
      schedule();
    }

    function render() {
      frame = 0;
      if (!eligible()) { clear(); return; }
      const trade = doc.querySelector('.trade-cont');
      const sides = ['left', 'right'].map(side => trade?.querySelector(':scope > .user.' + side));
      const offers = sides.map(side => side ? read(side) : null);
      if (offers.some(offer => !offer)) { clear(); return; }
      const needsPrices = offers.some(offer => offer.some(row => row.kind === 1 && !row.ranked));
      if (needsPrices && !requestedCache) void restore();

      const estimates = offers.map(offer => estimate(offer, prices));
      const complete = estimates.every(offer => offer.unknown === 0);
      const delta = estimates[0].total - estimates[1].total;
      const kept = new Set();
      sides.forEach((side, index) => {
        const offer = estimates[index];
        for (const row of offer.entries) {
          if (row.kind !== 1 || row.amount === null || row.node.querySelector(thirdPartyValue)) continue;
          const amount = money(row.amount);
          if (!roomForPrice(row.node, amount)) continue;
          kept.add(row.node);
          const label = cell(row.node, 'line');
          label.title = 'Estimated from Torn’s item market value';
          setText(label, amount);
        }
        kept.add(side);
        const footer = cell(side, 'total');
        footer.setAttribute('aria-label', index ? 'Other offer value' : 'Your offer value');
        let summary = footer.querySelector('span');
        if (!summary) { summary = doc.createElement('span'); footer.append(summary); }
        let text = (offer.unknown ? 'Known value ' : 'Estimated total ') + money(offer.total);
        if (offer.unknown) text += ' · ' + offer.unknown + ' unpriced';
        if (!index && complete) {
          text += delta === 0 ? ' · Equal offers' : ' · ' + (delta > 0 ? 'You offer ' : 'They offer ') + money(Math.abs(delta)) + ' more';
        }
        setText(summary, text);
        let button = footer.querySelector('button');
        if (!index && needsPrices && !hasCatalog) {
          if (!button) {
            button = doc.createElement('button');
            button.type = 'button';
            button.style.cssText = 'font:inherit;margin-inline-start:6px';
            button.addEventListener('click', refresh);
            footer.append(button);
          }
          button.disabled = loading;
          setText(button, loading ? 'Loading prices…' : failed ? 'Retry loading prices' : 'Load prices');
        } else button?.remove();
      });
      for (const [target, label] of labels) {
        if (!kept.has(target)) { label.remove(); labels.delete(target); }
      }
    }

    function schedule() {
      if (!frame && !stopped) frame = view.requestAnimationFrame(render);
    }
    function wake() {
      if (!eligible()) {
        observer.disconnect();
        observing = false;
        if (frame) view.cancelAnimationFrame(frame);
        frame = 0;
        clear();
        return;
      }
      if (!observing) {
        const scope = doc.querySelector('#mainContainer,#mainwrap') || doc.body;
        if (!scope) return;
        observer.observe(scope, { childList: true, subtree: true, characterData: true });
        observing = true;
      }
      schedule();
    }
    doc.addEventListener('visibilitychange', wake);
    view.addEventListener('hashchange', wake);
    view.addEventListener('popstate', wake);
    view.addEventListener('resize', schedule);
    return Object.freeze({
      refresh: wake,
      stop() {
        stopped = true;
        wake();
        doc.removeEventListener('visibilitychange', wake);
        view.removeEventListener('hashchange', wake);
        view.removeEventListener('popstate', wake);
        view.removeEventListener('resize', schedule);
      }
    });
  }

  global.SLINK_TRADE_CALCULATOR = Object.freeze({ create, route });
})(globalThis);
