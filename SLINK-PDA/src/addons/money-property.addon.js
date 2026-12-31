(function installMoneyPropertyPda(global) {
'use strict';
const api = global.SLINK_PDA_PLUGIN_API;
if (!api) throw new Error('SLINK PDA plugin API is unavailable.');
const ID = 'moneyProperty';
const enabled=()=>api.moduleMonitoringEnabled?.(ID)!==false;
let heartbeat=null;
const model=global.SLINK_MONEY_PROPERTY;
const {SCOPE,CACHE_MS,CATALOG_MS,BANK_RATE_CACHE_MS,BANK_AMOUNT_LIMIT,
 bankMeritLevel,bankStockBonus,bankComparison,bankRateRows,integer}=model;
const URLS={bank:model.BANK_URL,loan:model.LOAN_URL,property:model.PROPERTY_URL,
 stocks:model.STOCKS_URL,items:'https://www.torn.com/item.php'};
let stockOrder='monthlyRoi';
let sessionRates=[];
const plannerWithRates=()=>({...cache().bankPlanner,history:sessionRates});
let busy = false;
let error = '';

function money(value) {
const amount=integer(value);
if(amount<1000000)return '$'+amount.toLocaleString();
const units=[[1e12,'T'],[1e9,'B'],[1e6,'M']],unit=units.find(([scale])=>amount>=scale),scaled=amount/unit[0],digits=scaled>=100?0:scaled>=10?1:2;
return '$'+scaled.toFixed(digits).replace(/\.0+$|(?<=\.[0-9])0+$/,'')+unit[1];
}
function exactMoney(value){return '$'+integer(value).toLocaleString()}
function duration(ms) {
if (!Number.isFinite(ms)) return 'unknown';
if (ms <= 0) return 'now';
const hours = Math.ceil(ms / 3600000);
if (hours < 48) return hours + 'h';
return Math.ceil(hours / 24) + 'd';
}
function settings() {
  const value=api.settings(ID,{});
  return Object.assign(value,model.normalizeSettings(value));
}
function cache() {
const value=api.cache(ID,{schema:2,fetchedAt:0,status:null,itemCatalogAt:0,itemCatalog:[]});
if(value.schema!==2){value.schema=2;value.fetchedAt=0;value.status=null;value.itemCatalogAt=0;value.itemCatalog=[]}
return value;
}
function buildStatus(input, now) {
  const {settings:ignored,...status}=model.buildStatus(input,settings(),now);
  return status;
}
function buildAlerts(status, now) {
  return model.buildAlerts(status,settings(),now);
}
function summaryCard(label,value,detail='') { return '<article class="card"><span class="muted">'+api.escapeHtml(label)+'</span><h2>'+api.escapeHtml(value)+'</h2>'+(detail?'<p>'+api.escapeHtml(detail)+'</p>':'')+'</article>'; }
function bankResultsHtml(amount) {
const comparison=bankComparison(plannerWithRates(),amount);
if(comparison.error)return api.moduleMessage(comparison.error,'error');
const pct=value=>(value*100).toFixed(4).replace(/0+$/,'').replace(/\.$/,'')+'%';
return '<p>Bank interest merits: '+comparison.meritLevel+'/10 (+ '+comparison.meritLevel*5+'%) · '+api.escapeHtml(comparison.stock.label)+'</p><details><summary>Compare payouts and APR trends</summary>'+model.bankCharts(comparison)+'</details><div class="grid">'+comparison.rows.map(row=>'<article class="card"><h3>'+row.label+(row.days===comparison.best?' · Best daily ROI':'')+'</h3>'+(row.available?'<p>APR: '+row.effectiveApr.toFixed(3)+'% · '+row.days+' days</p><p><strong>Profit: '+exactMoney(row.profit)+'</strong><br>Per day: '+exactMoney(row.perDay)+'<br>Total returned: '+exactMoney(row.total)+'<br>Term ROI: '+pct(row.roi)+' · Daily ROI: '+pct(row.dailyRoi)+'</p>':'<p>No rate returned for this term.</p>')+'</article>').join('')+'</div>';
}
function bankPlannerHtml() {
const current=cache();
return '<article class="card full"><div class="card-head"><div><h2>Bank investment comparison</h2><span class="muted">Rates checked '+api.relativeTime(current.bankPlanner?.fetchedAt)+' · cached for up to 1 hour</span></div>'+api.actionLink('Open Bank',URLS.bank)+'</div><p>Uses Torn’s individual APR for each term, your bank interest merits, and your active bank stock benefit. Estimated daily income is paid at maturity, not daily.</p>'+(current.bankPlanner?.error?api.moduleMessage(current.bankPlanner.error,'error'):'')+'<label>Amount to invest (maximum $2 billion)<input type="number" inputmode="numeric" min="0" max="2000000000" step="1" data-mp-bank-amount value="'+integer(settings().bankAmount ?? 2000000000)+'" style="width:100%;min-height:44px;margin:6px 0 10px"></label><div data-mp-bank-results>'+bankResultsHtml(settings().bankAmount ?? 2000000000)+'</div></article>';
}
function render() {
if (api.shouldRender && !api.shouldRender(ID)) return;
const root = api.root(ID);
if (!root) return;
if(!enabled()){root.textContent='Money & Property is paused. Resume it in Access.';return;}
if (!api.hasScope(SCOPE)) { root.innerHTML = api.lockedModule(SCOPE,'Money & Property'); return; }
const current = cache();
const status = current.status;
globalThis.SLINK_COMPANION_CONTEXT?.(globalThis.SLINK_COMPANIONS.cashContext(status?.money?.cashOnHand));
const config = settings();
if (!status) {
root.innerHTML = '<div class="grid"><article class="card wide"><div class="card-head"><div><h2>Money &amp; Property</h2><span class="muted">Bank, property, loan, cashier-check and stock-benefit reminders.</span></div><button type="button" data-mp-action="refresh">'+(busy?'Checking…':'Refresh')+'</button></div>'+(error?api.moduleMessage(error,'error'):'')+'<p>Refresh to load your current Torn financial snapshot.</p></article></div>';
bind(root); return;
}
const property = status.currentProperty;
const stockRowsHtml = status.stocks.length ? global.SLINK_STOCKS_MODEL.ordered(status.stocks,stockOrder).map(stock => {
const checked=config.stockAlerts[stock.alertKey]===true?' checked':'';
const roi=(stock.monthlyRoi*100).toFixed(3).replace(/0+$/,'').replace(/\.$/,'')+'%';
return '<article class="card"><div class="card-head"><div><h2>'+api.escapeHtml(stock.acronym||stock.name)+(stock.tier?' · Tier '+stock.tier:'')+'</h2><span class="muted">'+api.escapeHtml(stock.benefitDescription)+'</span></div><strong title="'+api.escapeHtml(exactMoney(stock.payoutValue))+'">'+money(stock.payoutValue)+'</strong></div><p><strong>Actual payout:</strong> '+money(stock.payoutValue)+' · '+api.escapeHtml(stock.cadenceLabel)+'</p><div class="stats"><div><strong>'+money(stock.incrementalCost)+'</strong><span>'+(stock.affordable?'Affordable':'Next block')+' · '+stock.sharesNeeded.toLocaleString()+' shares</span></div><div><strong>'+money(Math.round(stock.weeklyValue))+'</strong><span>Weekly value</span></div><div><strong>'+money(Math.round(stock.monthlyValue))+'</strong><span>Monthly value</span></div><div><strong>'+roi+'</strong><span>Monthly ROI'+(stock.payoutRoi!=null?' · '+(stock.payoutRoi*100).toFixed(2)+'% per payout':'')+'</span></div></div><label class="check-row"><input class="slink-switch" role="switch" type="checkbox" data-mp-stock="'+api.escapeHtml(stock.alertKey)+'"'+checked+'> Alert when affordable</label></article>';
}).join('') : '<article class="card wide">No income-producing stock benefit could be valued from Torn’s current stock and item data.</article>';
root.innerHTML = '<div class="grid"><article class="card wide"><div class="card-head"><div><h2>Money &amp; Property</h2><span class="muted">Updated '+api.relativeTime(status.at)+' · cached for 15 minutes</span></div><button type="button" data-mp-action="refresh">'+(busy?'Checking…':'Refresh')+'</button></div>'+(error?api.moduleMessage(error,'error'):'')+'<label class="check-row"><input type="checkbox" data-mp-setting="enabled"'+(config.enabled?' checked':'')+'> Enable Money &amp; Property reminders</label></article>'+
summaryCard('Cash on hand',money(status.money.cashOnHand),'Personal cash')+
summaryCard('Faction armory cash',money(status.money.factionCash),'Included for affordability alerts')+
summaryCard('Available for stocks',money(status.money.availableCash),'Cash + faction armory')+
summaryCard('Property',property?.name||'Unavailable',property?.rentalEndsAt?'Rental ends in '+duration(property.rentalEndsAt-Date.now()):'No rental timer returned')+
'<article class="card wide"><h2>Reminder settings</h2><div class="form-grid"><label>Bank lead hours<input type="number" min="0" max="168" data-mp-setting="bankLeadHours" value="'+config.bankLeadHours+'"></label><label>Rental lead days<input type="number" min="0" max="30" data-mp-setting="rentalLeadDays" value="'+config.rentalLeadDays+'"></label><label>Cashier-check lead hours<input type="number" min="0" max="168" data-mp-setting="cashierLeadHours" value="'+config.cashierLeadHours+'"></label><label>Upkeep alert threshold<input type="number" min="0" step="1000" data-mp-setting="upkeepThreshold" value="'+config.upkeepThreshold+'"></label></div><label class="check-row"><input class="slink-switch" role="switch" type="checkbox" data-mp-setting="loanReminder"'+(config.loanReminder?' checked':'')+'> Remind me to pursue Loan Shark when the achievement state is available</label><label class="check-row"><input class="slink-switch" role="switch" type="checkbox" data-mp-setting="soundEnabled"'+(config.soundEnabled?' checked':'')+'> Play sounds for Money &amp; Property alerts</label></article>'+
'<article class="card wide"><div class="card-head"><div><h2>Financial status</h2><span class="muted">Only fields actually returned by Torn are shown.</span></div></div><p><strong>Bank:</strong> '+(status.bank.amount?money(status.bank.amount)+(status.bank.matured?' · ready to collect':status.bank.maturedAt?' · '+duration(status.bank.maturedAt-Date.now())+' remaining':''):'No active investment returned')+'</p><p><strong>Duke:</strong> '+(status.loan.amount?money(status.loan.amount)+' owed':'No balance returned')+'</p><p><strong>Daily property upkeep:</strong> '+(property?money(property.upkeepPerDay):'Unavailable')+'</p><p><strong>Upkeep owed:</strong> '+(property&&Number.isFinite(property.upkeepOwed)?money(property.upkeepOwed):'Not exposed by Torn API')+'</p><p><strong>Cashier checks:</strong> '+status.cashierChecks.length+'</p><div class="target-actions">'+api.actionLink('Open Bank',URLS.bank)+api.actionLink('Open Property',URLS.property)+api.actionLink('Open Duke',URLS.loan)+'</div></article>'+
bankPlannerHtml()+'<article class="card full"><div class="card-head"><div><h2>Income-producing stock benefits</h2><span class="muted">ROI uses the full cost of the next tier.</span></div><select data-mp-order aria-label="Stock benefit order">'+global.SLINK_STOCKS_MODEL.orderOptions(stockOrder)+'</select>'+api.actionLink('Open Stocks',URLS.stocks)+'</div><div class="grid">'+stockRowsHtml+'</div></article></div>';
bind(root);
}
function bind(root) {
if (root.dataset.moneyPropertyBound === 'true') return;
root.dataset.moneyPropertyBound = 'true';
root.addEventListener('click', event => {
const button = event.target.closest('[data-mp-action="refresh"]');
if (button) void refresh(true);
});
api.listen(root,'change', async event => {
const target = event.target;
const config = settings();
if(target.matches('[data-mp-order]')){stockOrder=target.value;render();return;}
if(target.matches('[data-mp-bank-amount]')){
if(target.validity.valid){config.bankAmount=Number(target.value);await api.save();}
return;
}
if (target.matches('[data-mp-setting]')) {
const key = target.dataset.mpSetting;
config[key] = target.type === 'checkbox' ? target.checked : Number(target.value);
}
if (target.matches('[data-mp-stock]')) config.stockAlerts[target.dataset.mpStock] = target.checked;
await api.save();
api.alertsChanged();
});
root.addEventListener('input',event=>{
if(!event.target.matches('[data-mp-bank-amount]'))return;
const results=root.querySelector('[data-mp-bank-results]');
if(results)results.innerHTML=bankResultsHtml(event.target.value);
});
}
async function refresh(force = false) {
if(!enabled())return cache().status;
const current = cache();
if (busy) return current.status;
if (!force && global.SLINK_STOCKS_MODEL.currentRows(current.status) && current.bankPlanner && Date.now()-Number(current.fetchedAt||0)<CACHE_MS) { render(); return current.status; }
busy = true; error = ''; render();
try {
await api.ensurePermission(false);
if(!enabled())return cache().status;
if (!api.hasScope(SCOPE)) throw new Error('Your SLINK account does not have '+SCOPE+' permission.');
const [moneyData,propertiesData,currentPropertyData,stocksData,achievements,tornStocks,userMerits] = await Promise.all([
api.tornJson('/v2/user/money','SLINK PDA Money and Property'),
api.tornJson('/v2/user/properties?limit=100','SLINK PDA Money and Property'),
api.tornJson('/v2/user/property','SLINK PDA current property').catch(()=>({})),
api.tornJson('/v2/user/stocks','SLINK PDA Money and Property'),
api.tornJson('/v2/user?selections=honors,medals,merits','SLINK PDA Money and Property').catch(()=>({})),
api.tornJson('/v2/torn/stocks','SLINK PDA stock benefit catalog'),
api.tornJson('/v2/user/merits','SLINK PDA bank interest merits').catch(()=>null)
]);
const previousPlanner=current.bankPlanner||{};
let rates=previousPlanner.rates,meritCatalog=previousPlanner.meritCatalog,fetchedAt=previousPlanner.fetchedAt;
let bankError='';
try{
if(force||!bankRateRows(rates).length||Date.now()-Number(fetchedAt||0)>=BANK_RATE_CACHE_MS){
const updatedRates=await api.tornJson('/v2/torn/bank','SLINK PDA bank term rates');
if(!bankRateRows(updatedRates).length)throw new Error('Torn returned no usable bank term rates.');
sessionRates=model.rateHistory(sessionRates,rates,fetchedAt);
rates=updatedRates;
fetchedAt=Date.now();
sessionRates=model.rateHistory(sessionRates,rates,fetchedAt);
}
if(!meritCatalog||Date.now()-Number(previousPlanner.meritCatalogAt||0)>=CATALOG_MS){
meritCatalog=await api.tornJson('/v2/torn/merits','SLINK PDA merit names');
current.bankPlanner={...previousPlanner,meritCatalogAt:Date.now()};
}
}catch(caught){bankError='Bank comparison refresh: '+api.errorMessage(caught);}
current.bankPlanner={...(current.bankPlanner||previousPlanner),rates,meritCatalog,fetchedAt,userMerits,userStocks:stocksData,tornStocks,error:bankError};
const user={...achievements,money:moneyData?.money||{},factionBalance:moneyData?.factionBalance,properties:propertiesData?.properties||[],currentProperty:currentPropertyData?.property||currentPropertyData?.properties?.[0]||null,stocks:stocksData?.stocks||[]};
if (force || !current.itemCatalogAt || Date.now()-current.itemCatalogAt>=CATALOG_MS) {
const catalogBody = await api.sharedCatalog({force,maxAgeMs:CATALOG_MS,needPrices:true});
current.itemCatalog = catalogBody.items;
current.itemCatalogAt = catalogBody.pricesAt;
}
current.status = buildStatus({user,tornStocks,itemCatalog:current.itemCatalog || []});
current.fetchedAt = Date.now();
await api.save();
api.alertsChanged();
return current.status;
} catch (caught) {
error = api.errorMessage(caught);
throw caught;
} finally { busy = false; render(); }
}

global.SLINK_PDA_BANK_PREVIEW=Object.freeze({
  compare:bankComparison,
  load:async()=>{
    await api.ensurePermission(false);
    if(!api.hasScope(SCOPE))throw Error('Money & Property access is required.');
    if(busy)throw Error('Money & Property is already refreshing. Try again in a moment.');
    await refresh(true);
    return plannerWithRates();
  }
});
function alerts() {
if(!enabled())return [];
const status = cache().status;
return status ? buildAlerts(status) : [];
}
function start() {
if(!enabled()||heartbeat!==null)return;
if (api.hasScope(SCOPE)) void refresh(false).catch(() => undefined);
heartbeat=global.setInterval(() => {
if (enabled()&&api.hasScope(SCOPE) && Date.now()-Number(cache().fetchedAt||0)>=CACHE_MS) void refresh(false).catch(() => undefined);
},60000);
}
function stop(){if(heartbeat!==null)global.clearInterval(heartbeat);heartbeat=null;}
api.register({id:ID,title:'Money & Property',shortTitle:'Money',scope:SCOPE,render,refresh,alerts,start,stop,test:Object.freeze({buildStatus,buildAlerts,bankComparison,bankMeritLevel,bankStockBonus,bankRateRows})});
})(globalThis);

