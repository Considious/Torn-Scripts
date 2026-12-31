(function installMoneyPropertyCore(global) {
  'use strict';

  const SLINK = global.SLINK_EXTENSION;

  const SCOPE = 'slink.qol.money-property';
  const CACHE_MS = 15 * 60_000;
  const CATALOG_MS = 7 * 86_400_000;

const BANK_RATE_CACHE_MS = 60 * 60_000;
const BANK_AMOUNT_LIMIT = 2_000_000_000;
const BANK_TERMS = Object.freeze([{days:7,label:'1 week'},{days:14,label:'2 weeks'},{days:30,label:'1 month'},{days:60,label:'2 months'},{days:90,label:'3 months'}]);
function bankMeritLevel(userMerits, meritCatalog) {
  const merits=userMerits?.merits ?? userMerits;
  if(!merits || typeof merits!=='object')return null;
  const named=Object.entries(merits).find(([name])=>/bank[ _-]*interest|nothing for nothing/i.test(name));
  if(named){const n=Number(named[1]?.level ?? named[1]);return Number.isFinite(n)?Math.max(0,Math.min(10,n)):null;}
  const upgrades=Array.isArray(merits.upgrades)?merits.upgrades:Array.isArray(merits)?merits:null;
  if(!upgrades)return null;
  const definitions=Array.isArray(meritCatalog?.merits)?meritCatalog.merits:[];
  const definition=definitions.find(row=>/bank.*interest|nothing for nothing/i.test(String(row.name||'')+' '+String(row.description||'')));
  const entry=upgrades.find(row=>/bank.*interest|nothing for nothing/i.test(String(row.name||'')) || (definition && Number(row.id)===Number(definition.id)));
  if(!entry)return definition?0:null;
  const level=Number(entry.level);
  return Number.isFinite(level)?Math.max(0,Math.min(10,level)):null;
}
function bankStockBonus(userStocks, tornStocks) {
  const catalog=Array.isArray(tornStocks?.stocks)?tornStocks.stocks:Object.values(tornStocks?.stocks||{});
  const definition=catalog.find(stock=>/^(TCI|TCB)$/i.test(stock.acronym||'') || /bank.*interest/i.test(stock.bonus?.description||''));
  if(!definition || !Array.isArray(userStocks?.stocks))return {active:null,label:'Bank stock benefit unavailable'};
  const holding=userStocks.stocks.find(stock=>Number(stock.id)===Number(definition.id));
  const label=String(definition.acronym||'TCI');
  if(!holding)return {active:false,label:label+' not owned'};
  const required=Number(definition.bonus?.requirement);
  const shares=Number(holding.shares ?? holding.total_shares);
  if(Number.isFinite(required) && Number.isFinite(shares) && shares<required)return {active:false,label:label+' below benefit threshold'};
  if(typeof holding.bonus?.available==='boolean')return {active:holding.bonus.available,label:label+(holding.bonus.available?' active · +10% interest':' held · benefit not active yet')};
  return {active:null,label:label+' benefit activation unavailable'};
}
function bankRateRows(body) {
  const bank=body?.bank;
  if(!Array.isArray(bank))return [];
  return bank.filter(row=>BANK_TERMS.some(term=>term.days===Number(row.days)) && row.rate!==null && row.rate!=='' && Number.isFinite(Number(row.rate)) && Number(row.rate)>=0)
    .map(row=>({days:Number(row.days),baseApr:Number(row.rate)}));
}
function bankComparison(input, amount) {
  const principal=Number(amount);
  if(!Number.isFinite(principal)||principal<0||principal>BANK_AMOUNT_LIMIT)return {error:'Enter an amount from $0 to $2,000,000,000.',rows:[]};
  const meritLevel=bankMeritLevel(input?.userMerits,input?.meritCatalog);
  const stock=bankStockBonus(input?.userStocks,input?.tornStocks);
  if(meritLevel===null||stock.active===null)return {error:'Your bank interest bonuses could not be verified. Refresh to load your merits and stock benefit.',rows:[],meritLevel,stock};
  const multiplier=(1+meritLevel*.05)*(stock.active?1.1:1);
  const rates=bankRateRows(input?.rates);
  const comparisons=BANK_TERMS.map(term=>{
    const rate=rates.find(row=>row.days===term.days);
    if(!rate)return {...term,available:false};
    // Torn's rate is the base APR for THIS term, expressed as a percent.
    // Use each term independently; 30/60/90 days are Torn's fixed month terms.
    const effectiveApr=rate.baseApr*multiplier;
    const roi=effectiveApr/100*term.days/365;
    const profit=Math.floor(principal*roi);
    return {...term,available:true,baseApr:rate.baseApr,effectiveApr,roi,profit,total:principal+profit,perDay:profit/term.days,dailyRoi:roi/term.days};
  });
  const best=comparisons.filter(row=>row.available).sort((a,b)=>b.dailyRoi-a.dailyRoi||a.days-b.days)[0]?.days ?? null;
  return {amount:principal,meritLevel,stock,rows:comparisons,best,error:rates.length?'':'Bank rates are unavailable. Refresh to try again.'};
}
  const STOCKS_URL = 'https://www.torn.com/page.php?sid=stocks';
  const PROPERTY_URL = 'https://www.torn.com/properties.php';
  const BANK_URL = 'https://www.torn.com/city.php#/p=bank';
  const LOAN_URL = 'https://www.torn.com/loan.php';

  function finite(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function integer(value) {
    const parsed = finite(value);
    return parsed === null ? 0 : Math.max(0, Math.trunc(parsed));
  }

  function timestampMs(value) {
    const parsed = finite(value);
    if (parsed === null || parsed <= 0) return 0;
    return parsed < 10_000_000_000 ? Math.trunc(parsed * 1000) : Math.trunc(parsed);
  }

  function rows(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return Object.values(value);
    return [];
  }

  function firstFinite(...values) {
    for (const value of values) {
      const parsed = finite(value);
      if (parsed !== null) return parsed;
    }
    return null;
  }

  function normalizeSettings(value = {}) {
    const stockAlerts = value.stockAlerts && typeof value.stockAlerts === 'object' ? { ...value.stockAlerts } : {};
    const number = (input, maximum, fallback) => input === null || input === undefined || String(input).trim() === '' || !Number.isFinite(Number(input))
      ? fallback : Math.min(maximum, Math.max(0, Number(input)));
    return {
      enabled:value.enabled !== false,
      bankAmount:Math.min(BANK_AMOUNT_LIMIT,Math.max(0,Number(value.bankAmount ?? BANK_AMOUNT_LIMIT)||0)),
      bankLeadHours:number(value.bankLeadHours, 168, 2),
      rentalLeadDays:number(value.rentalLeadDays, 30, 3),
      cashierLeadHours:number(value.cashierLeadHours, 168, 24),
      upkeepThreshold:Math.trunc(number(value.upkeepThreshold, Infinity, 1_000_000)),
      loanReminder:value.loanReminder !== false,
      soundEnabled:value.soundEnabled === true,
      stockAlerts
    };
  }

  function normalizeBank(money = {}, now = Date.now()) {
    const raw = money.city_bank || money.cityBank || money.bank || {};
    const amount = integer(raw.amount ?? raw.invested ?? raw.balance);
    const timeLeft = firstFinite(raw.time_left, raw.timeLeft, raw.seconds_remaining, raw.remaining);
    const maturedAt = timestampMs(raw.until ?? raw.matures_at ?? raw.maturity ?? raw.end_time ?? raw.ends_at)
      || (timeLeft !== null ? now + Math.max(0, timeLeft) * 1000 : 0);
    return {
      amount,
      interest:integer(raw.interest ?? raw.profit ?? raw.return_amount),
      timeLeft:timeLeft === null ? null : Math.max(0, timeLeft),
      maturedAt,
      matured:amount > 0 && ((timeLeft !== null && timeLeft <= 0) || (maturedAt > 0 && maturedAt <= now))
    };
  }

  function normalizeChecks(money = {}, now = Date.now()) {
    const source = money.cashier_checks || money.cashiers_checks || money.cashierChecks || money.checks || [];
    return rows(source).map((entry, index) => {
      const expiresAt = timestampMs(entry?.expires_at ?? entry?.expiration ?? entry?.valid_until ?? entry?.end_time);
      return {
        id:String(entry?.id ?? index),
        amount:integer(entry?.amount ?? entry?.value),
        expiresAt,
        expired:expiresAt > 0 && expiresAt <= now
      };
    }).filter(entry => entry.amount > 0 || entry.expiresAt > 0);
  }

  function normalizeProperties(payload = {}, now = Date.now()) {
    const source = payload.properties ?? payload;
    return rows(source).map((entry, index) => {
      const rental = entry?.rental || entry?.rented || {};
      const lease = entry?.lease_extension ?? entry?.leaseExtension ?? null;
      const daysLeft = firstFinite(rental?.days_left, rental?.daysLeft, entry?.days_left, entry?.rental_period_remaining);
      const rentalEndsAt = timestampMs(rental?.expires_at ?? rental?.end_date ?? rental?.until ?? entry?.rental_ends_at)
        || (daysLeft !== null ? now + Math.max(0, daysLeft) * 86_400_000 : 0);
      const leaseStatus = String(lease?.status || '').toLowerCase();
      const status = String(entry?.status || '');
      const upkeep = entry?.upkeep && typeof entry.upkeep === 'object' ? entry.upkeep : null;
      const upkeepPerDay = upkeep
        ? integer(upkeep.property) + integer(upkeep.staff)
        : integer(entry?.upkeep ?? entry?.upkeep_per_day);
      const upkeepOwedRaw = firstFinite(entry?.upkeep_owed, entry?.upkeep_due, entry?.owed?.upkeep);
      const modifications = rows(entry?.modifications).map(value => String(value || '').trim()).filter(Boolean);
      return {
        id:integer(entry?.id ?? entry?.property_id) || index + 1,
        name:String(entry?.property?.name ?? entry?.name ?? entry?.property ?? 'Property'),
        status,
        current:entry?.current === true || entry?.active === true || /^(?:in_use|rented|occupied)$/i.test(status),
        rentalEndsAt,
        rentalDaysLeft:daysLeft,
        upkeepPerDay,
        upkeepOwed:upkeepOwedRaw === null ? null : integer(upkeepOwedRaw),
        modifications,
        hasAirstrip:modifications.some(value => /airstrip/i.test(value)),
        leaseExtension:lease && typeof lease === 'object' ? {
          status:leaseStatus || 'pending',
          cost:integer(lease.cost),
          period:integer(lease.period),
          createdAt:timestampMs(lease.created_at)
        } : null
      };
    });
  }

  function achievementNames(user = {}) {
    const values = [
      ...rows(user.honors),
      ...rows(user.medals),
      ...rows(user.merits),
      ...rows(user.achievements)
    ];
    return values.map(entry => String(entry?.name ?? entry?.title ?? entry?.description ?? '')).filter(Boolean);
  }

  function normalizeLoan(money = {}) {
    const raw = money.duke_loan ?? money.dukeLoan ?? money.loan ?? money.duke ?? {};
    if (typeof raw === 'number') return { amount:integer(raw), dueAt:0 };
    return {
      amount:integer(raw?.amount ?? raw?.balance ?? raw?.owed ?? raw?.debt),
      dueAt:timestampMs(raw?.due_at ?? raw?.expires_at ?? raw?.end_time)
    };
  }

  const {stockRows,catalogStocks,cadenceLabel} = global.SLINK_STOCKS_MODEL;

  function buildStatus(input = {}, settingsInput = {}, now = Date.now()) {
    const user = input.user || {};
    const money = user.money || user;
    const funds = global.SLINK_STOCKS_MODEL.balances(user);
    const cashOnHand = integer(funds.cash), factionCash = integer(funds.factionCash);
    const vaultCash = integer(money.vault?.amount ?? money.vault);
    const availableCash = cashOnHand + factionCash;
    const names = achievementNames(user);
    const achievementsKnown = names.length > 0;
    const properties = normalizeProperties(user.properties || input.properties || {}, now);
    const currentPropertyPayload = user.currentProperty || input.currentProperty || null;
    const currentProperty = currentPropertyPayload
      ? normalizeProperties([currentPropertyPayload.property || currentPropertyPayload], now)[0] || null
      : null;
    return {
      at:now,
      money:{ cashOnHand, factionCash, vaultCash, availableCash },
      bank:normalizeBank(money, now),
      cashierChecks:normalizeChecks(money, now),
      properties,
      currentProperty:currentProperty || properties.find(entry => entry.current) || properties.find(entry => /^(?:in_use|rented)$/i.test(entry.status)) || properties[0] || null,
      loan:normalizeLoan(money),
      loanSharkEarned:achievementsKnown ? names.some(name => /loan shark/i.test(name)) : null,
      stocks:stockRows(user.stocks || {}, input.tornStocks || {}, input.itemCatalog || [], availableCash),
      settings:normalizeSettings(settingsInput)
    };
  }

  function buildAlerts(status = {}, settingsInput = {}, now = Date.now()) {
    const settings = normalizeSettings(settingsInput);
    if (!settings.enabled) return [];
    const alerts = [];
    const push = (id, title, detail, links) => alerts.push({ id:`money-property:${id}`, title, detail, links });
    const bank = status.bank || {};
    if (bank.matured) push('bank-matured', 'Bank investment is ready', 'Your completed bank investment is still waiting to be collected.', [['Bank',BANK_URL]]);
    else if (bank.amount > 0 && bank.maturedAt > now && bank.maturedAt - now <= settings.bankLeadHours * 3_600_000) {
      push('bank-soon', 'Bank investment matures soon', 'Your bank investment is approaching maturity.', [['Bank',BANK_URL]]);
    }
    for (const check of status.cashierChecks || []) {
      if (!check.expiresAt) continue;
      const remaining = check.expiresAt - now;
      if (remaining <= settings.cashierLeadHours * 3_600_000) {
        push(`cashier:${check.id}`, check.expired ? 'Cashier check expired' : 'Cashier check expires soon', `${check.amount ? '$' + check.amount.toLocaleString() + ' · ' : ''}${check.expired ? 'Review it now.' : 'Collect or use it before it expires.'}`, [['Items','https://www.torn.com/item.php']]);
      }
    }
    const property = status.currentProperty;
    if (property?.rentalEndsAt && property.rentalEndsAt - now <= settings.rentalLeadDays * 86_400_000) {
      push('rental', property.rentalEndsAt <= now ? 'Property rental expired' : 'Property rental expires soon', property.name, [['Property',PROPERTY_URL]]);
    }
    if (Number.isFinite(property?.upkeepOwed) && property.upkeepOwed >= settings.upkeepThreshold && settings.upkeepThreshold > 0) {
      push('upkeep', 'Property upkeep needs attention', `$ ${property.upkeepOwed.toLocaleString()} is currently owed.`.replace('$ ', '$'), [['Property',PROPERTY_URL]]);
    }
    if (property?.leaseExtension && !['accepted','declined'].includes(property.leaseExtension.status)) {
      push('lease-extension', 'Rental extension offer waiting', `${property.name} has a pending lease-extension offer.`, [['Property',PROPERTY_URL]]);
    }
    if (status.loan?.amount > 0) {
      push('duke-loan', 'Duke loan is outstanding', `$ ${status.loan.amount.toLocaleString()} is currently owed.`.replace('$ ', '$'), [['Duke',LOAN_URL]]);
    } else if (settings.loanReminder && status.loanSharkEarned === false) {
      push('loan-shark', 'Loan Shark merit is still available', 'You have no Duke loan and have not earned Loan Shark yet.', [['Duke',LOAN_URL]]);
    }
    for (const stock of status.stocks || []) {
      if (settings.stockAlerts[stock.alertKey] !== true || !stock.affordable) continue;
      push(`stock:${stock.alertKey}`, `${stock.acronym || stock.name} next benefit is affordable`, `You have enough cash on hand plus faction armory cash to buy ${stock.sharesNeeded.toLocaleString()} additional shares.`, [['Stocks',STOCKS_URL]]);
    }
    return alerts;
  }

  global.SLINK_MONEY_PROPERTY = Object.freeze({
    SCOPE,
    CACHE_MS,
    BANK_RATE_CACHE_MS,
    BANK_AMOUNT_LIMIT,
    bankMeritLevel, bankStockBonus, integer,
    bankComparison,
    bankRateRows,
    CATALOG_MS,
    BANK_URL,
    LOAN_URL,
    PROPERTY_URL,
    STOCKS_URL,
    buildAlerts,
    buildStatus,
    cadenceLabel,
    catalogStocks,
    normalizeBank,
    normalizeChecks,
    normalizeProperties,
    normalizeSettings,
    stockRows,
    timestampMs
  });
  SLINK?.define?.('core', 'moneyProperty', global.SLINK_MONEY_PROPERTY);
})(globalThis);
