(function(g){
  'use strict';
  const SELL_FEE=.001, valid=n=>Number.isSafeInteger(n)&&n>=0;
  function threshold(base, shares, {passive=false,cap=Infinity}={}){
    if(!valid(base)||!base||!valid(shares))return null;
    for(let i=1,total=base;i<=cap&&valid(total);i++,total=total*2+base){
      if(total>shares)return i===1||!passive?total:null;
    }
    return null;
  }
  function portfolio(holdings,prices){
    if(!Array.isArray(holdings))return null;
    let value=0,basis=0,hasValue=true,hasBasis=true;
    for(const h of holdings){
      if(!valid(h?.shares)){hasValue=hasBasis=false;continue;}
      if(!h.shares)continue;
      const price=prices.get(h.id);
      if(!(price>0&&Number.isFinite(price)))hasValue=false;else value+=h.shares*price;
      const lots=h.transactions;
      if(!Array.isArray(lots)||lots.some(l=>!valid(l?.shares)||!(typeof l.price==='number'&&l.price>0&&Number.isFinite(l.price)))||lots.reduce((n,l)=>n+l.shares,0)!==h.shares)hasBasis=false;
      else basis+=lots.reduce((n,l)=>n+l.shares*l.price,0);
    }
    return {value:hasValue?value:null,profit:hasValue&&hasBasis?value-basis:null};
  }
  function amount(text){
    const s=String(text).trim();
    if(!/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))return null;
    const n=Number(s.replace(/[$,]/g,''));return n>0&&Number.isSafeInteger(Math.round(n*100))?n:null;
  }
  function quote(dollars,price,sell=false,limit=null){
    if(!(dollars>0&&Number.isFinite(dollars)&&price>0&&Number.isFinite(price)))return null;
    const cents=Math.round(dollars*100), priceCents=Math.round(price*100);
    if(!valid(cents)||!valid(priceCents)||!priceCents||Math.abs(price-priceCents/100)>1e-8)return null;
    const factor=sell?999n:1000n;
    const shares=Number(BigInt(cents)*1000n/(BigInt(priceCents)*factor));
    const unit=price*(sell?1-SELL_FEE:1);
    if(!valid(shares)||!shares)return null;
    return {shares,total:shares*unit,exceeds:valid(limit)&&shares>limit};
  }
  function educationRemaining(user, catalog){
    const completed=user?.education?.complete, groups=catalog?.education;
    if(!Array.isArray(completed)||!Array.isArray(groups))return null;
    const ids=groups.flatMap(group=>Array.isArray(group?.courses)?group.courses.map(course=>Number(course.id)):[]);
    if(!ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<=0))return null;
    const known=completed.map(course=>Number(course?.id??course));
    if(known.some(id=>!Number.isSafeInteger(id)||id<=0))return null;
    const done=new Set(known);
    return ids.some(id=>!done.has(id));
  }
  function finite(value) {
    if(value==null || value==='')return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function integer(value) {
    const parsed = finite(value);
    return parsed === null ? 0 : Math.max(0, Math.trunc(parsed));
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

  function textAmount(value) {
    const text = String(value || '').replace(/,/g, '');
    const match = text.match(/\$?([\d.]+)\s*([kmbt])?/i);
    if (!match) return 0;
    const scale = { k:1e3, m:1e6, b:1e9, t:1e12 }[String(match[2] || '').toLowerCase()] || 1;
    return Math.max(0, Number(match[1]) * scale) || 0;
  }

  function daysFromFrequency(value, description = '') {
    const parsed = finite(value);
    if (parsed !== null && parsed > 0) return parsed > 366 ? parsed / 86_400 : parsed;
    const text = String(description || '').toLowerCase();
    const match = text.match(/every\s+(\d+(?:\.\d+)?)\s*(day|week|month|year)/);
    if (match) return Number(match[1]) * ({ day:1, week:7, month:30.4375, year:365 }[match[2]] || 1);
    if (/daily|each day/.test(text)) return 1;
    if (/weekly|each week/.test(text)) return 7;
    if (/monthly|each month/.test(text)) return 30.4375;
    return 0;
  }

  function cadenceLabel(days) {
    const value = Number(days);
    if (!Number.isFinite(value) || value <= 0) return 'Cadence unavailable';
    if (Math.abs(value - 1) < 0.01) return 'Every day';
    if (Math.abs(value - 7) < 0.01) return 'Every week';
    if (Math.abs(value - 14) < 0.01) return 'Every 2 weeks';
    if (Math.abs(value - 30.4375) < 0.1) return 'Every month';
    return `Every ${Number(value.toFixed(1))} days`;
  }

  function catalogStocks(payload = {}) {
    const source = payload.stocks ?? payload;
    return rows(source).map(entry => ({
      ...entry,
      id:integer(entry?.id ?? entry?.stock_id),
      name:String(entry?.name || entry?.acronym || ''),
      acronym:String(entry?.acronym || ''),
      price:Math.max(0, firstFinite(entry?.market?.price, entry?.current_price, entry?.currentPrice, entry?.price) || 0)
    })).filter(entry => entry.id > 0);
  }

  function ownedStocks(payload = {}) {
    const source = payload.stocks ?? payload;
    return new Map(rows(source).map(entry => {
      const id = integer(entry?.id ?? entry?.stock_id);
      return [id, {
        shares:integer(entry?.shares ?? entry?.total_shares ?? entry?.amount),
        bonus:entry?.bonus && typeof entry.bonus === 'object' ? { ...entry.bonus } : {}
      }];
    }).filter(([id]) => id > 0));
  }

  function benefitDefinitions(stock = {}) {
    const array = stock.benefits || stock.bonus?.tiers || stock.benefit?.tiers;
    if (Array.isArray(array) && array.length) return array.map(entry => ({ ...entry, repeatable:array.length===1 && entry.repeatable!==false }));
    const single = stock.bonus || stock.benefit;
    return single && typeof single === 'object' ? [{ ...single, repeatable:single.repeatable!==false }] : [];
  }

  function benefitEstimate(benefit = {}, itemCatalog = []) {
    const description = String(benefit.description || benefit.name || '');
    const direct = firstFinite(benefit.value, benefit.cash, benefit.payout, benefit.reward?.value);
    if (direct !== null && direct > 0) return direct;
    const cashMatch = description.match(/\$[\d,.]+\s*[kmbt]?/i);
    if (cashMatch) return textAmount(cashMatch[0]);
    const item = benefit.item || benefit.reward?.item || null;
    const itemId = integer(item?.id ?? benefit.item_id);
    const itemName = String(item?.name ?? benefit.item_name ?? '');
    const quantity = Math.max(1, integer(item?.amount ?? benefit.quantity ?? benefit.amount) || 1);
    const catalog = rows(itemCatalog);
    const lowerDescription = description.toLowerCase();
    const match = catalog.find(row => (itemId && integer(row?.id) === itemId)
      || (itemName && String(row?.name || '').toLowerCase() === itemName.toLowerCase()))
      || catalog
        .filter(row => String(row?.name || '').length >= 4 && lowerDescription.includes(String(row.name).toLowerCase()))
        .sort((left, right) => String(right?.name || '').length - String(left?.name || '').length)[0];
    const describedQuantity = Number(description.match(/(?:^|\s)(\d+)\s*(?:x|×)\s*/i)?.[1]
      ?? description.match(/^\s*(\d+)\s+(?!days?\b|weeks?\b|months?\b)/i)?.[1]) || quantity;
    return describedQuantity * Math.max(0, firstFinite(match?.marketPrice, match?.market_value, match?.marketValue) || 0);
  }

  function payoutTiming(bonus,period){
    if(bonus?.available===true||Number(bonus?.available)>0)return 'Ready to collect';
    const progress=finite(bonus?.progress);
    if(progress===null||progress<0||!(period>0)||progress>period)return 'Timing unavailable';
    const left=Math.ceil(period-progress);
    return left?'Ready in '+left+(left===1?' day':' days'):'Due now';
  }

  // Each extra repeatable benefit costs twice as many shares as its predecessor.
  function blockCount(base,shares){
    let blocks=0;
    for(let goal=base;goal>0&&goal<=shares&&valid(goal);goal=goal*2+base)blocks++;
    return blocks;
  }

  function saleOptions(snapshot,target,cash=snapshot?.availableCash){
    if(!target||!Number.isFinite(cash)||cash<0||!(target.payoutValue>0&&target.periodDays>0))return [];
    const gap=Math.max(0,target.incrementalCost-cash);
    if(!gap)return [];
    const results=[];
    for(const row of snapshot.benefitRows||[]){
      if(row.id===target.id||!row.repeatBase||!valid(row.sharesOwned)||!row.sharesOwned||!(row.periodDays>0))continue;
      const cents=Math.round(row.price*100);
      if(!valid(cents)||!cents||Math.abs(cents/100-row.price)>1e-8)continue;
      // Round up to fund the gap after the 0.1% sale fee. Never round proceeds up.
      const need=Math.round(target.incrementalCost*100)-Math.round(cash*100);
      const unit=BigInt(cents)*BigInt(Math.round(1000*(1-SELL_FEE)));
      if(!valid(need)||!need)continue;
      const quantity=Math.min(row.sharesOwned,Number((BigInt(need)*1000n+unit-1n)/unit));
      const gross=BigInt(quantity)*BigInt(cents);
      const proceeds=BigInt(quantity)*unit/1000n;
      if(!valid(Number(gross)))continue;
      const net=Number(proceeds)/100;
      const fee=Number(gross-proceeds)/100;
      const lost=blockCount(row.repeatBase,row.sharesOwned)-blockCount(row.repeatBase,row.sharesOwned-quantity);
      const lostDaily=lost*row.payoutValue/row.periodDays;
      const delta=target.payoutValue/target.periodDays-lostDaily;
      const shortfall=Math.max(0,need-Math.round(net*100))/100;
      results.push({row,quantity,net,fee,lost,lostDaily,shortfall,delta,
        recoveryDays:!shortfall&&delta>0?Math.ceil(fee/delta):null});
    }
    return results.sort((a,b)=>a.shortfall-b.shortfall||b.delta-a.delta||a.fee-b.fee);
  }

  function stockRows(userStocks, tornStocks, itemCatalog = [], availableCash = 0, preview = false) {
    const owned = ownedStocks(userStocks);
    return catalogStocks(tornStocks).flatMap(stock => {
      const definitions = benefitDefinitions(stock);
      if (!definitions.length || !stock.price) return [];
      const holding = owned.get(stock.id) || { shares:0, bonus:{} };
      const sharesOwned = holding.shares;
      const tiers = definitions.map((benefit, index) => {
        const requirement = integer(benefit.requirement ?? benefit.shares_required ?? benefit.shares ?? benefit.minimum_shares);
        return { benefit, requirement, index };
      }).filter(entry => entry.requirement > 0).sort((a,b) => a.requirement - b.requirement);
      if (!tiers.length) return [];
      const next = tiers.find(entry => entry.requirement > sharesOwned) || tiers.at(-1);
      if (next.benefit.passive === true) return [];
      const target = next.benefit.repeatable
        ? threshold(next.requirement,sharesOwned,{cap:stock.acronym==='MCS'?10:Infinity})
        : next.requirement;
      if (!(target > sharesOwned)) return [];
      const tier = next.benefit.repeatable ? Math.round(Math.log2(target / next.requirement + 1)) : tiers.indexOf(next)+1;
      const previous = next.benefit.repeatable ? (target-next.requirement)/2 : tiers[tier-2]?.requirement || 0;
      // Partial purchases lower the cash still needed, not the capital earning this payout.
      const sharesNeeded = target - sharesOwned;
      const buyCost=shares=>Math.ceil(Math.round(shares*stock.price*100)/100);
      const incrementalCost = buyCost(sharesNeeded);
      const blockCost = buyCost(target-previous);
      const benefitValue = benefitEstimate(next.benefit, itemCatalog);
      const periodDays = daysFromFrequency(next.benefit.frequency ?? next.benefit.interval, next.benefit.description);
      if (!(benefitValue > 0) || !(periodDays > 0)) return [];
      const weeklyValue = benefitValue * 7 / periodDays;
      const monthlyValue = benefitValue * 30.4375 / periodDays;
      return [{
        id:stock.id,
        name:stock.name,
        acronym:stock.acronym,
        price:stock.price,
        sharesOwned,
        tier,
        nextThreshold:target,
        sharesNeeded,
        incrementalCost,
        blockCost,
        affordable:incrementalCost > 0 && availableCash >= incrementalCost,
        benefitDescription:String(next.benefit.description || next.benefit.name || 'Income benefit'),
        ...(preview ? {
          repeatBase:next.benefit.repeatable?next.requirement:null,
          currentPayout:next.benefit.repeatable?(tier-1)*benefitValue:null,
          timing:payoutTiming(holding.bonus,periodDays),
          dailyValue:benefitValue/periodDays
        } : {}),
        payoutValue:benefitValue,
        payoutRoi:benefitValue / blockCost,
        periodDays,
        cadenceLabel:cadenceLabel(periodDays),
        weeklyValue,
        monthlyValue,
        weeklyRoi:blockCost > 0 ? weeklyValue / blockCost : 0,
        monthlyRoi:blockCost > 0 ? monthlyValue / blockCost : 0,
        alertKey:`${stock.id}:${target}`
      }];
    }).sort((a,b) => b.monthlyRoi - a.monthlyRoi || a.incrementalCost - b.incrementalCost);
  }


  function balances(payload) {
    const m=payload?.money ?? payload ?? {};
    const balance=value=>typeof value==='number'||(typeof value==='string'&&value.trim()) ? finite(value) : null;
    const cash=balance(m.wallet ?? m.cash ?? m.money_onhand ?? m.moneyOnHand ?? m.on_hand);
    const factionCash=balance(m.faction?.money ?? m.faction_balance?.money ?? m.factionBalance?.money ??
      payload?.factionBalance?.money ?? m.faction_money ?? m.armory?.money ?? m.faction_balance ?? m.faction);
    const availableCash=cash===null&&factionCash===null?null:Math.max(0,cash||0)+Math.max(0,factionCash||0);
    return {cash,factionCash,availableCash};
  }

  function currentRows(status) {
    return Array.isArray(status?.stocks) && status.stocks.every(row=>row.tier>0 && row.payoutRoi>0);
  }

  function snapshot(holdings,market,money,items,education,educationCourses) {
    const funds=balances(money);
    return {holdings:holdings.stocks,market:market.stocks,...funds,education,educationCourses,
      benefitRows:stockRows(holdings,market,items?.items||[],funds.availableCash,true),fetchedAt:Date.now()};
  }

  const orders=Object.freeze({monthlyRoi:'Monthly ROI',weeklyRoi:'Weekly ROI',payoutRoi:'ROI per payout',dailyValue:'Average per day ($)',weeklyValue:'Return per week ($)',monthlyValue:'Return per month ($)'});
  function orderOptions(sort) {
    return Object.entries(orders).map(([key,label])=>`<option value="${key}"${key===sort?' selected':''}>${label}</option>`).join('');
  }
  function ordered(rows,sort) {
    const key=Object.hasOwn(orders,sort)?sort:'monthlyRoi';
    const value=row=>key==='dailyValue'?row.weeklyValue/7:row[key];
    return [...rows].sort((a,b)=>Number(Boolean(b.education))-Number(Boolean(a.education))||
      (value(b)||0)-(value(a)||0)||Number(a.id)-Number(b.id));
  }

  function recommendations(snapshot, {affordableOnly=false,sort='monthlyRoi',hidden=[],showAll=false}={}){
    if(!Array.isArray(snapshot?.holdings)||!Array.isArray(snapshot?.market))return [];
    const owned=new Set(snapshot.holdings.filter(row=>Number(row.shares)>0).map(row=>Number(row.id)));
    const excluded=new Set(hidden), market=new Map(snapshot.market.map(row=>[Number(row.id),row]));
    const cash=snapshot.availableCash ?? balances({cash:snapshot.cash,faction_money:snapshot.factionCash}).availableCash;
    const choices=(Array.isArray(snapshot.benefitRows)?snapshot.benefitRows:[]).filter(row=>
      row.acronym!=='WSU'&&(!owned.has(Number(row.id))||row.nextThreshold>row.sharesOwned)&&!excluded.has(Number(row.id))&&market.get(Number(row.id))?.bonus?.passive!==true&&
      row.incrementalCost>0&&row.weeklyValue>0&&row.monthlyRoi>0&&
      Number.isFinite(row.weeklyValue)&&Number.isFinite(row.monthlyRoi));
    const wsu=snapshot.market.find(row=>row.acronym==='WSU');
    if(wsu&&snapshot.educationRemaining===true&&!owned.has(Number(wsu.id))&&!excluded.has(Number(wsu.id))){
      const shares=Number(wsu.bonus?.requirement),price=Number(wsu.market?.price);
      if(Number.isSafeInteger(shares)&&shares>0&&price>0&&Number.isFinite(price)){
        choices.push({id:wsu.id,acronym:'WSU',name:wsu.name,incrementalCost:Math.ceil(shares*price),
          education:true,benefitDescription:wsu.bonus?.description||'Reduced education time'});
      }
    }
    return ordered(choices.filter(row=>!affordableOnly||(cash!==null&&row.incrementalCost<=cash)),sort)
      .slice(0,showAll?undefined:3);
  }
  g.SLINK_STOCKS_MODEL=Object.freeze({saleOptions,balances,currentRows,snapshot,stockRows,catalogStocks,cadenceLabel,ordered,orders,orderOptions,threshold,portfolio,amount,quote,educationRemaining,recommendations});
})(globalThis);
