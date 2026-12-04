(function installBazaarPricing(global) {
  'use strict';

  const day = 86_400_000;
  const soldWindow = 365 * day;
  const baseTypes = new Set([
    'alcohol', 'artifact', 'book', 'booster', 'candy', 'collectible', 'drug', 'energy drink',
    'enhancer', 'flower', 'jewelry', 'material', 'medical', 'plushie', 'supply pack', 'tool'
  ]);
  const tiers = [
    { label: 'Close', age: 90, quality: 10, roll: 2 },
    { label: 'Expanded', age: 180, quality: 25, roll: 5 },
    { label: 'Broad', age: 365, quality: 50, roll: 10 }
  ];

  const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const id = value => Number.isSafeInteger(value) && value > 0 ? value : null;
  const uid = value => typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) ? value : Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  const name = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 100) : '';
  const keyOf = value => name(value).toLowerCase();
  const rarityOf = value => /^(yellow|orange|red)$/.test(keyOf(value)) ? keyOf(value) : null;

  function routeFamily(url) {
    return url.origin === 'https://www.torn.com' &&
      (url.pathname === '/bazaar.php' || url.pathname === '/page.php' && keyOf(url.searchParams.get('sid')) === 'bazaar');
  }

  function route(url) {
    return routeFamily(url) && /^#\/(?:add|manage)(?:[/?]|$)/i.test(url.hash);
  }

  function bonuses(input) {
    if (!Array.isArray(input) || !input.length || input.length > 3) return null;
    const rows = input.map(row => ({ name: name(row?.title ?? row?.name), value: number(row?.value) }));
    if (rows.some(row => !row.name || row.value === null)) return null;
    rows.sort((a, b) => keyOf(a.name).localeCompare(keyOf(b.name)));
    return new Set(rows.map(row => keyOf(row.name))).size === rows.length ? rows : null;
  }

  function ranked(input) {
    const quality = number(input?.stats?.quality ?? input?.quality);
    const rarity = rarityOf(input?.rarity);
    const perks = bonuses(input?.bonuses);
    return rarity && perks && quality !== null ? { rarity, quality, bonuses: perks } : null;
  }

  function subject(input) {
    const itemId = id(input?.id);
    if (!itemId) throw Error('Torn did not identify the item on this Bazaar row.');
    const equipment = ranked(input);
    return { id: itemId, uid: uid(input.uid), name: name(input.name), ranked: equipment, rankHint: Boolean(equipment || input.rankHint === true) };
  }

  const median = prices => (prices[Math.floor((prices.length - 1) / 2)] + prices[Math.floor(prices.length / 2)]) / 2;

  function completedSales(payload, itemId, now) {
    if (!Array.isArray(payload?.auctionhouse)) throw Error('Torn did not return completed auction history.');
    return payload.auctionhouse.flatMap(row => {
      const item = row?.item;
      const stats = ranked(item);
      const price = id(row?.price);
      const at = id(row?.timestamp) * 1000;
      if (item?.id !== itemId || !stats || !id(row?.id) || !id(row?.buyer?.id) ||
          !id(row?.bids) || !price || at > now || at <= now - soldWindow) return [];
      return [{ auctionId: row.id, uid: uid(item.uid), price, at, ...stats }];
    });
  }

  function compare(target, sales, now) {
    const matched = [];
    for (const sale of sales) {
      if (sale.rarity !== target.rarity || sale.bonuses.length !== target.bonuses.length ||
          sale.bonuses.some((perk, index) => keyOf(perk.name) !== keyOf(target.bonuses[index].name))) continue;
      const age = (now - sale.at) / day;
      const quality = Math.abs(sale.quality - target.quality);
      const rolls = sale.bonuses.map((perk, index) => Math.abs(perk.value - target.bonuses[index].value));
      const band = tiers.findIndex(tier => age <= tier.age && quality <= tier.quality && rolls.every(roll => roll <= tier.roll));
      if (band >= 0) matched.push({ sale, band, distance: quality / 10 + Math.max(...rolls) / 2 + age / 90 });
    }
    matched.sort((a, b) => a.band - b.band || a.distance - b.distance || b.sale.at - a.sale.at || b.sale.auctionId - a.sale.auctionId);
    const seen = new Set();
    const rows = [];
    for (const { sale, band } of matched) {
      const identity = sale.uid ? 'item:' + sale.uid : 'auction:' + sale.auctionId;
      if (seen.has(identity)) continue;
      seen.add(identity);
      const { uid: _, ...publicSale } = sale;
      rows.push({ ...publicSale, band: tiers[band].label });
      if (rows.length === 5) break;
    }
    if (!rows.length) return { kind: 'none', message: 'No comparable completed auctions found in the checked history.' };
    const close = rows.filter(row => row.band === 'Close');
    const prices = rows.map(row => row.price).sort((a, b) => a - b);
    return {
      kind: 'auction', rows, median: median(prices), low: prices[0], high: prices.at(-1),
      closeCount: close.length, confidence: close.length >= 3 ? 'High' : close.length || rows.length >= 3 ? 'Limited' : 'Low',
      warningMedian: close.length >= 3 ? median(close.map(row => row.price).sort((a, b) => a - b)) : null
    };
  }

  function underpriced(quote, amount) {
    const raw = String(amount ?? '').replace(/[$,\s]/g, '');
    const price = /^\d+$/.test(raw) ? id(Number(raw)) : null;
    return Boolean(price && quote?.warningMedian > 0 && price < quote.warningMedian * .85);
  }

  function create(request) {
    const cache = new Map();
    const inFlight = new Map();
    async function read(path) {
      const hit = cache.get(path);
      if (hit?.until > Date.now()) return hit.data;
      if (inFlight.has(path)) return inFlight.get(path);
      const task = Promise.resolve().then(() => request(path)).then(data => {
        cache.delete(path);
        if (cache.size === 32) cache.delete(cache.keys().next().value);
        cache.set(path, { data, until: Date.now() + 5 * 60_000 });
        return data;
      }).finally(() => inFlight.delete(path));
      inFlight.set(path, task);
      return task;
    }
    // Keep the cache key stable across clicks in a session. A second page is
    // only requested when the first full page doesn't yield five close sales.
    async function history(itemId, equipment, now) {
      const from = Math.floor((now - soldWindow) / day) * (day / 1000);
      const path = '/v2/market/' + itemId + '/auctionhouse?cat=complete&limit=100&sort=DESC&from=' + from;
      const body = await read(path);
      const sales = completedSales(body, itemId, now);
      const first = compare(equipment, sales, now);
      if (first.closeCount === 5 || body.auctionhouse.length < 100 || !body._metadata?.links?.next) return first;
      const timestamps = body.auctionhouse.map(row => id(row?.timestamp)).filter(Boolean);
      const oldest = Math.min(...timestamps);
      if (!Number.isFinite(oldest) || oldest <= from) return first;
      try {
        const next = await read(path + '&to=' + (oldest - 1));
        return compare(equipment, [...sales, ...completedSales(next, itemId, now)], now);
      } catch (error) {
        if (first.kind !== 'auction') throw error;
        return { ...first, historyLimited: true };
      }
    }
    return async function quote(input) {
      const item = subject(input);
      const now = Date.now();
      let equipment = item.ranked;
      if (!equipment && item.uid) {
        const response = await read('/v2/torn/' + item.uid + '/itemdetails');
        const details = Array.isArray(response?.itemdetails) ? response.itemdetails : [response?.itemdetails];
        const exact = details.find(row => uid(row?.uid) === item.uid && row.id === item.id);
        if (!exact) return { kind: 'none', message: 'Torn could not confirm the details for this item.' };
        equipment = ranked(exact);
        if (!equipment && (item.rankHint || rarityOf(exact.rarity))) return { kind: 'none', message: 'The ranked bonuses or quality are unavailable for this item.' };
      }
      if (equipment) return history(item.id, equipment, now);
      if (item.rankHint) return { kind: 'none', message: 'Open the item details to reveal its quality and ranked bonuses, then check the price again.' };
      const data = (await read('/v2/market/' + item.id + '/itemmarket?limit=1'))?.itemmarket;
      const average = id(data?.item?.average_price);
      if (data?.item?.id !== item.id || !average || !baseTypes.has(keyOf(data.item.type))) {
        return { kind: 'none', message: 'No reliable price reference. For ranked gear, open its item details and try again.' };
      }
      return { kind: 'market', median: average, warningMedian: average };
    };
  }

  global.SLINK_BAZAAR_PRICING = Object.freeze({ routeFamily, route, subject, compare, underpriced, create, tiers });
})(globalThis);
