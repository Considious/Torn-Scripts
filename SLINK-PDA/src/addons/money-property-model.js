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
const DAY=86400000;
function rateHistory(previous,rates,fetchedAt){
  if(!Number.isFinite(fetchedAt)||fetchedAt<=0||fetchedAt>8640000000000000)return [];
  const today=Math.floor(fetchedAt/DAY),days=new Map();
  for(const sample of Array.isArray(previous)?previous:[]){
    if(!Number.isInteger(sample?.day)||sample.day>today||sample.day<=today-30)continue;
    const values={};
    for(const {days:term} of BANK_TERMS){
      const rate=sample.values?.[term];
      if(Number.isFinite(rate)&&rate>=0)values[term]=rate;
    }
    if(Object.keys(values).length)days.set(sample.day,values);
  }
  const latest=days.get(today)||{};
  for(const {days:term,baseApr} of bankRateRows(rates))latest[term]=baseApr;
  if(Object.keys(latest).length)days.set(today,latest);
  return [...days].sort(([a],[b])=>a-b).map(([day,values])=>({day,values}));
}
function bankTrend(samples,days,span){
  const end=samples.at(-1)?.day;
  const observed=samples.filter(sample=>sample.day>end-span&&Number.isFinite(sample.values[days]));
  const values=observed.map(sample=>sample.values[days]);
  const current=samples.at(-1)?.values[days];
  if(!Number.isFinite(current)||values.length<2)return {span,count:values.length};
  const low=Math.min(...values),high=Math.max(...values),mean=values.reduce((n,v)=>n+v,0)/values.length;
  const label=low===high?'Flat':current===high?'High':current===low?'Low':current>mean?'Above average':current<mean?'Below average':'Average';
  return {span,count:values.length,first:new Date(observed[0].day*DAY).toISOString().slice(5,10),low,high,mean,label,change:current-values[0]};
}
function bankPayout(principal,baseApr,days,merits,tci){
  const effectiveApr=baseApr*((1+merits*.05)*(tci?1.1:1));
  const roi=effectiveApr/100*days/365;
  const profit=Math.floor(principal*roi);
  return {effectiveApr,roi,profit,total:principal+profit,perDay:profit/days,dailyRoi:roi/days};
}
function bankCharts(report){
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  const money=n=>usd.format(n);
  const terms=report.rows.filter(r=>r.available);
  if(!terms.length)return '';
  const labels=['Base','TCI','10 merits','Both'];
  const bestTotal=Math.max(...terms.map(r=>r.profit));
  const bestDay=Math.max(...terms.map(r=>r.perDay));
  const line=(label,value)=>`<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>${label}</span><b>${value}</b></div>`;
  const cards=terms.map(row=>{
    const title=row.label+(row.perDay===bestDay&&bestDay>0?' · Best daily':'')+(row.profit===bestTotal&&bestTotal>0?' · Most interest':'');
    const width=bestDay?100*row.perDay/bestDay:0;
    const options=row.scenarios.map((p,i)=>line(labels[i],money(p.profit)+' · '+money(p.perDay)+'/d')).join('');
    return `<div style="min-width:0;border:1px solid #879ca955;padding:8px;border-radius:6px">
      <strong>${title}</strong>
      <div style="height:4px;background:#8098a52e;margin:6px 0;border-radius:4px"><div style="height:100%;background:var(--sp-success,#26ab94);width:${width}%"></div></div>
      ${line('Yours',money(row.profit)+' · '+money(row.perDay)+'/d')}
      <div style="border-top:1px solid #879ca955;margin-top:5px;padding-top:4px">${options}</div></div>`;
  }).join('');
  const trends=terms.map(row=>{
    const periods=row.trends.map(t=>{
      const coverage=t.count+'/'+t.span+' days';
      if(!t.label)return line(coverage,'Collecting rates');
      const delta=(t.change>0?'+':'')+t.change.toFixed(2)+' pp';
      return line(coverage,t.label+' · '+delta)+`<small>Since ${t.first} · range ${t.low.toFixed(2)}–${t.high.toFixed(2)}% · avg ${t.mean.toFixed(2)}%</small>`;
    }).join('');
    return `<div style="min-width:0;padding:6px;border-top:1px solid #879ca955"><strong>${row.label} · ${row.baseApr.toFixed(2)}% base</strong>${periods}</div>`;
  }).join('');
  const grid='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:6px;margin:6px 0';
  return `<div style="min-width:0;font:12px/1.55 system-ui;overflow-wrap:anywhere;font-variant-numeric:tabular-nums">
    <strong>Interest on ${money(report.amount)}</strong> · total and daily average. Bars compare your daily returns.
    <div style="${grid}">${cards}</div>
    <details><summary style="cursor:pointer">Base APR history · 7 / 14 / 30 days</summary>
    Last observation per TCT day through ${report.asOf||'the latest load'}. Changes in percentage points (pp) since the first observed day in each window. Missing days are excluded.
    <div style="${grid}">${trends}</div></details></div>`;
}
function bankComparison(input, amount) {
  const principal=Number(amount);
  if(!Number.isFinite(principal)||principal<0||principal>BANK_AMOUNT_LIMIT)return {error:'Enter an amount from $0 to $2,000,000,000.',rows:[]};
  const meritLevel=bankMeritLevel(input?.userMerits,input?.meritCatalog);
  const stock=bankStockBonus(input?.userStocks,input?.tornStocks);
  if(meritLevel===null||stock.active===null)return {error:'Your bank interest bonuses could not be verified. Refresh to load your merits and stock benefit.',rows:[],meritLevel,stock};
  const history=rateHistory(input.history,input.rates,input.fetchedAt);
  const rates=bankRateRows(input?.rates);
  const comparisons=BANK_TERMS.map(term=>{
    const rate=rates.find(row=>row.days===term.days);
    if(!rate)return {...term,available:false};
    // Torn's rate is the base APR for THIS term, expressed as a percent.
    // Use each term independently; 30/60/90 days are Torn's fixed month terms.
    const payout=(level,tci)=>bankPayout(principal,rate.baseApr,term.days,level,tci);
    return {...term,available:true,baseApr:rate.baseApr,...payout(meritLevel,stock.active),
      scenarios:[payout(0,false),payout(0,true),payout(10,false),payout(10,true)],
      trends:[7,14,30].map(span=>bankTrend(history,term.days,span))};
  });
  const best=comparisons.filter(row=>row.available).sort((a,b)=>b.dailyRoi-a.dailyRoi||a.days-b.days)[0]?.days ?? null;
  return {amount:principal,meritLevel,stock,asOf:history.length?new Date(history.at(-1).day*DAY).toISOString().slice(0,10):null,rows:comparisons,best,error:rates.length?'':'Bank rates are unavailable. Refresh to try again.'};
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
    bankComparison,bankCharts,rateHistory,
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
