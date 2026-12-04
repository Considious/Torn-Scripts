(function installBazaarSeller(global) {
  'use strict';
  const model = global.SLINK_BAZAAR_PRICING;
  const fieldSelector = [
    '.price input', '[class*="price___"] input.input-money', '[class*="priceMobile___"] input.input-money',
    'input[data-testid="price-input"]', 'input[name="price"]'
  ].join(',');
  const rowSelector = 'li.clearfix,[data-testid="item"],[class*="item___"],[data-item-id],[data-itemid]';
  const bonusSelector = '[data-bonus-attachment-title],[data-bonus-name]';
  const numberFrom = value => /^\s*\+?\d+(?:\.\d+)?\s*%?\s*$/.test(value ?? '') ? parseFloat(value) : null;
  const fromDescription = value => numberFrom(String(value ?? '').match(/^\s*\+?\d+(?:\.\d+)?\s*%/)?.[0]);

  function readItem(row) {
    const image = row.querySelector('img[src*="/images/items/"],img[srcset*="/images/items/"]');
    const graphicId = [image?.getAttribute('src'), image?.getAttribute('srcset')].join(' ').match(/\/images\/items\/(\d+)(?:\/|\.)/)?.[1];
    const itemId = Number(row.dataset.itemId || row.dataset.itemid || row.dataset.item || graphicId);
    if (!Number.isSafeInteger(itemId) || itemId < 1) return null;
    const details = row.querySelector('[data-item-uid],[data-itemuid],[data-uid]');
    const qualityNode = row.querySelector('[data-quality],[data-testid="quality"],[aria-label^="Quality:"]');
    const quality = numberFrom(row.dataset.quality ?? qualityNode?.dataset.quality ??
      (qualityNode?.getAttribute('aria-label') || qualityNode?.textContent)?.replace(/^\s*quality\s*:?\s*/i, ''));
    const rarity = row.dataset.rarity || row.querySelector('[data-rarity]')?.dataset.rarity ||
      row.querySelector('[aria-label$=" rarity" i]')?.getAttribute('aria-label')?.replace(/ rarity$/i, '');
    const icons = [...row.querySelectorAll(bonusSelector)].filter(icon => !icon.closest('[data-attachments-itemid]'));
    const bonuses = [...new Map(icons.map(icon => {
      const name = icon.dataset.bonusName || icon.dataset.bonusAttachmentTitle;
      const value = numberFrom(icon.dataset.bonusValue) ?? fromDescription(icon.dataset.bonusAttachmentDescription);
      return [(name || '').trim().toLowerCase(), { name, value }];
    })).values()];
    const name = (row.querySelector('.name-wrap .name,.name-wrap .t-overflow,[class*="desc___"] b,[data-testid="name"]')?.textContent ||
      image?.alt || '').trim().slice(0, 100);
    return {
      id: itemId, name, uid: row.dataset.itemUid || row.dataset.itemuid || row.dataset.uid ||
        details?.dataset.itemUid || details?.dataset.itemuid || details?.dataset.uid,
      quality, rarity, bonuses, rankHint: Boolean(rarity || icons.length)
    };
  }

  function create(doc, allowed, load) {
    if (!load || !doc?.defaultView || !model.routeFamily(new URL(doc.location.href))) return null;
    const view = doc.defaultView;
    const make = (tag, text) => {
      const node = doc.createElement(tag);
      node.textContent = text;
      return node;
    };
    const money = value => '$' + Math.round(value).toLocaleString('en-US');
    let current, observer;

    const button = make('button', 'Check price');
    button.type = 'button';
    button.dataset.slinkBazaarPrice = '';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'slink-bazaar-price-details');
    button.style.cssText = 'position:fixed;z-index:2147483000;font:600 12px/1.15 system-ui;margin:0;min-height:28px;' +
      'padding:4px 8px;border:1px solid GrayText;border-radius:6px;background:Canvas;color:CanvasText;white-space:nowrap;cursor:pointer';

    const panel = make('section', '');
    panel.hidden = true;
    panel.id = 'slink-bazaar-price-details';
    panel.tabIndex = -1;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'slink-bazaar-price-heading');
    panel.style.cssText = 'position:fixed;z-index:2147483001;inline-size:min(340px,calc(100vw - 16px));' +
      'max-block-size:min(420px,65vh);overflow:auto;box-sizing:border-box;padding:10px;background:Canvas;color:CanvasText;' +
      'border:1px solid GrayText;border-radius:8px;box-shadow:0 4px 14px #0005;font:13px/1.35 system-ui;text-align:start';
    const heading = make('strong', '');
    heading.id = 'slink-bazaar-price-heading';
    const closeButton = make('button', 'Close');
    closeButton.type = 'button';
    closeButton.style.cssText = 'float:inline-end;margin:0 0 4px 8px;padding:2px 5px;border:1px solid GrayText;' +
      'border-radius:4px;background:Canvas;color:CanvasText;cursor:pointer';
    const results = make('div', '');
    results.style.clear = 'both';
    const status = make('div', '');
    status.setAttribute('role', 'status');
    panel.append(closeButton, heading, status, results);

    function close(returnFocus = false) {
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (returnFocus) button.focus({ preventScroll: true });
    }

    function clear() {
      current = null;
      observer?.disconnect();
      close();
      panel.remove();
      button.remove();
    }

    function enabled() {
      return allowed() && !doc.hidden && model.route(new URL(doc.location.href));
    }

    function checkCurrent() {
      if (!current) return false;
      if (!enabled() || !current.field.isConnected || current.signature !== JSON.stringify(readItem(current.row))) {
        clear();
        return false;
      }
      return true;
    }

    function place() {
      if (!checkCurrent()) return;
      const field = current.field.getBoundingClientRect();
      const width = view.innerWidth;
      const height = view.innerHeight;
      if (field.bottom <= 0 || field.top >= height || !field.width || !field.height) {
        button.style.visibility = 'hidden';
        close();
        return;
      }
      button.style.visibility = '';
      const { width: w, height: h } = button.getBoundingClientRect();
      const aligned = Math.max(8, Math.min(field.right - w, width - w - 8));
      const centered = field.top + (field.height - h) / 2;
      const candidates = [[field.right + 4, centered], [aligned, field.top - h - 3],
        [aligned, field.bottom + 3], [field.left - w - 4, centered]];
      const controls = [...current.row.querySelectorAll('input,button,a,select')].filter(node => node !== button && node !== current.field)
        .map(node => node.getBoundingClientRect()).filter(rect => rect.width && rect.height);
      const available = candidates.find(([x, y]) => x >= 4 && x + w <= width - 4 && y >= 4 && y + h <= height - 4 &&
        controls.every(rect => x + w <= rect.left || x >= rect.right || y + h <= rect.top || y >= rect.bottom));
      const [left, top] = available || [aligned, field.top >= h + 8 ? field.top - h - 3 : field.bottom + 3];
      button.style.left = left + 'px';
      button.style.top = Math.max(4, Math.min(top, height - h - 4)) + 'px';
      if (!panel.hidden) {
        const box = panel.getBoundingClientRect();
        const anchor = button.getBoundingClientRect();
        panel.style.left = Math.max(8, Math.min(field.left, width - box.width - 8)) + 'px';
        panel.style.top = Math.max(8, Math.min(anchor.bottom + 5, height - box.height - 8)) + 'px';
      }
    }

    function showWarning() {
      if (!checkCurrent()) return;
      const { quote, field } = current;
      const warning = Boolean(model.underpriced(quote, field.value));
      const reference = warning ? quote.warningMedian : quote?.median;
      const estimate = reference > 0 ? money(reference) : '';
      const label = warning ? 'Low · ' + estimate : estimate || 'Check price';
      button.textContent = label;
      button.title = warning ? 'Entered price is more than 15% below the ' +
        (quote.kind === 'auction' ? 'median of close auction sales' : 'Torn market average') : estimate ? 'Price reference ' + estimate + '. Show pricing details.' : 'Show Bazaar pricing advice';
      button.setAttribute('aria-label', button.title);
      button.style.borderColor = warning ? '#d17c00' : 'GrayText';
      status.textContent = warning ? button.title + '.' : '';
      place();
    }

    function render(quote) {
      results.replaceChildren();
      if (quote.kind === 'none') {
        results.append(make('p', quote.message));
      } else if (quote.kind === 'market') {
        results.append(make('p', 'Torn market average · ' + money(quote.median) + ' per item'));
      } else {
        results.append(
          make('p', 'Median ' + money(quote.median) + ' · ' + money(quote.low) + '–' + money(quote.high)),
          make('p', quote.confidence + ' confidence · ' + quote.closeCount + ' close of ' + quote.rows.length + ' completed sales')
        );
        const list = make('ul', '');
        list.style.cssText = 'padding-inline-start:18px;margin:5px 0';
        for (const sale of quote.rows) {
          const perks = sale.bonuses.map(bonus => bonus.name + ' ' + bonus.value).join(', ');
          list.append(make('li', money(sale.price) + ' · ' + new Date(sale.at).toISOString().slice(0,10) +
            ' · ' + sale.band + ' · ' + sale.quality + '% quality · ' + perks));
        }
        if (quote.warningMedian != null && quote.warningMedian !== quote.median) {
          results.append(make('p', 'Close-sale median used for warnings · ' + money(quote.warningMedian)));
        }
        results.append(list);
        if (quote.historyLimited) results.append(make('p', 'Older auction history was unavailable.'));
        const methodology = make('details', '');
        methodology.append(
          make('summary', 'How sales are matched'),
          make('p', 'Sales must share the model, rarity and all bonus names.'),
          ...model.tiers.map(tier => make('p', tier.label + ' · Within ' + tier.age + ' days, ' +
            tier.quality + ' quality points and ' + tier.roll + ' per bonus roll.')),
          make('p', 'Warnings use at least 3 close sales.')
        );
        results.append(methodology);
      }
      showWarning();
    }

    function show(field) {
      if (!enabled() || !field.matches?.(fieldSelector) || field.type === 'hidden' || field.disabled || field.readOnly) return;
      const row = field.closest(rowSelector);
      const item = row && readItem(row);
      if (!item) { clear(); return; }
      if (current?.field === field && checkCurrent()) return;
      clear();
      current = { field, row, item, signature: JSON.stringify(item), quote: null, pending: false };
      field.parentElement.append(button);
      doc.body.append(panel);
      observer ||= new MutationObserver(records => {
        if (current && (!current.field.isConnected || records.some(record => current.row.contains(record.target)))) checkCurrent();
      });
      observer.observe(doc.querySelector('#bazaarRoot') || doc.body, { childList: true, subtree: true });
      showWarning();
    }

    async function open(event) {
      if (!event.isTrusted || !checkCurrent()) return;
      event.preventDefault();
      event.stopPropagation();
      if (!panel.hidden) {
        close(true);
        return;
      }
      const selected = current;
      heading.textContent = selected.item.name || 'Price check';
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      closeButton.focus({ preventScroll: true });
      if (selected.quote) return render(selected.quote);
      results.replaceChildren(make('p', 'Checking Torn prices…'));
      place();
      if (selected.pending) return;
      selected.pending = true;
      try {
        const quote = await load(selected.item);
        if (current !== selected || !checkCurrent()) return;
        selected.quote = quote;
        if (panel.hidden) showWarning(); else render(quote);
      } catch (error) {
        if (current === selected && checkCurrent()) render({ kind: 'none', message: global.SLINK_ERRORS?.message(error) ||
          'Torn prices are unavailable. Close the panel and try again.' });
      } finally {
        selected.pending = false;
      }
    }

    function focus(event) {
      if (event.target === button || panel.contains(event.target) || event.target === current?.field) return;
      if (event.target?.matches?.(fieldSelector)) show(event.target);
      else clear();
    }
    function outside(event) {
      if (!current || current.field === event.target || button.contains(event.target) || panel.contains(event.target)) return;
      clear();
    }
    function input(event) {
      if (event.target === current?.field) showWarning();
    }
    function keydown(event) {
      if (event.key !== 'Escape' || panel.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
    function visibility() {
      if (!enabled()) clear();
    }

    button.addEventListener('click', open);
    closeButton.addEventListener('click', () => close(true));
    doc.addEventListener('focusin', focus);
    doc.addEventListener('pointerdown', outside);
    doc.addEventListener('input', input);
    doc.addEventListener('keydown', keydown);
    doc.addEventListener('visibilitychange', visibility);
    view.addEventListener('hashchange', visibility);
    view.addEventListener('popstate', visibility);
    view.addEventListener('scroll', place, true);
    view.addEventListener('resize', place);
    return Object.freeze({
      refresh() {
        visibility();
        if (doc.activeElement?.matches?.(fieldSelector)) show(doc.activeElement);
      },
      stop() {
        clear();
        doc.removeEventListener('focusin', focus);
        doc.removeEventListener('pointerdown', outside);
        doc.removeEventListener('input', input);
        doc.removeEventListener('keydown', keydown);
        doc.removeEventListener('visibilitychange', visibility);
        view.removeEventListener('hashchange', visibility);
        view.removeEventListener('popstate', visibility);
        view.removeEventListener('scroll', place, true);
        view.removeEventListener('resize', place);
      }
    });
  }

  global.SLINK_BAZAAR_SELLER = Object.freeze({ create });
})(globalThis);
