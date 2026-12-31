(function(g){
  'use strict';
  const onPage=()=>location.pathname==='/page.php'&&new URLSearchParams(location.search).get('sid')==='stocks';
  if(!onPage())return;
  const model=g.SLINK_STOCKS_MODEL, ext=g.SLINK_EXTENSION, pda=g.SLINK_PDA_PLUGIN_API;
  const scope='slink.qol.money-property', key='stocks.preview.hidden.v1';
  const pdaId=()=>String(pda.accountId?.()||'');
  const host=pda?{
    load:async()=>{
      await pda.ensurePermission(false);if(!pda.hasScope(scope))throw Error('Money & Property access is required.');
      const cache=pda.cache('stocksPreviewEducation');
      const catalog=async()=>{
        if(cache.body&&Date.now()-cache.at<7*86400000)return cache.body;
        const body=await pda.tornJson('/v2/torn/education','SLINK Stocks');
        cache.body=body;cache.at=Date.now();await pda.save();return body;
      };
      const [holdings,market,money,items,education,educationCourses]=await Promise.all([
        pda.tornJson('/v2/user/stocks','SLINK Stocks'),
        pda.tornJson('/v2/torn/stocks','SLINK Stocks'),
        pda.tornJson('/v2/user/money','SLINK Stocks').catch(()=>null),
        pda.sharedCatalog({maxAgeMs:7*86400000,needPrices:true}).catch(()=>null),
        pda.tornJson('/v2/user/education','SLINK Stocks').catch(()=>null),
        catalog().catch(()=>null)
      ]);
      return model.snapshot(holdings,market,money,items,education,educationCourses);
    },
    get:async()=>pdaId()?pda.settings('stocksPreview',{})[pdaId()]:[],
    set:async value=>{const id=pdaId();if(!id)throw Error('Verify Access first.');const prefs=pda.settings('stocksPreview',{}),old=prefs[id];prefs[id]=value;try{await pda.save();}catch(e){if(old===undefined)delete prefs[id];else prefs[id]=old;throw e;}}
  }:{
    load:()=>ext.core.messaging.send('stocks.preview.load'),
    get:()=>ext.core.storage.get(key,[]),
    set:value=>ext.core.storage.set(key,value)
  };
  const money=n=>n==null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
  const element=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
  const button=(label,fn)=>{const b=element('button',label);b.type='button';b.addEventListener('click',fn);return b;};
  let hidden=new Set(), saving=false, showHidden=false, data=null, root=null, observer=null, pending=false, loading=false, status, summary, controls, picker, showAll, ownership, panel, tradeTools, recommendationList, recommendationStatus, affordable, sort;
  const compact=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n);
  const tradeBlocks=new Map();
  const hideButtons=new WeakSet();
  const tradeSelector='[class*="stockDropdown__"] :is([class*="buyBlock__"],[class*="sellBlock__"])';
  const quantitySelector='input.input-money:not([type="hidden"])';
  const shown=node=>node?.isConnected&&!node.closest('[hidden],[aria-hidden="true"]')&&node.getClientRects().length>0;
  const visible=()=>document.visibilityState!=='hidden';
  const market=()=>new Map((data?.market||[]).map(s=>[s.id,s]));
  const holding=id=>data?.holdings?.find(h=>h.id===id);
  const rowSelector='[class*="stock___"][id]';
  function rowId(row){
    if(!row)return null;
    const id=Number(row.id);
    if(Number.isSafeInteger(id)&&id>0)return id;
    const token=row.id.toUpperCase();
    return [...market().values()].find(s=>String(s.acronym).toUpperCase()===token)?.id??null;
  }
  let upgrade,destination,armory,comparisons;
  function drawUpgrade(){
    const old=destination.value;
    const targets=(data?.benefitRows||[]).filter(row=>!hidden.has(row.id)&&row.periodDays>0);
    upgrade.hidden=!targets.length;
    destination.replaceChildren(...targets.map(row=>{
      const option=element('option',row.acronym+' · Tier '+row.tier+' · '+compact(row.incrementalCost));
      option.value=String(row.id);return option;
    }));
    if(targets.some(row=>String(row.id)===old))destination.value=old;
    armory.disabled=!(data?.factionCash>0);
    compareUpgrade();
  }
  function compareUpgrade(){
    const target=data?.benefitRows?.find(row=>String(row.id)===destination.value);
    comparisons.replaceChildren();
    if(!target)return;
    const funds=armory.checked?data.availableCash:data.cash;
    if(!Number.isFinite(funds)){comparisons.textContent='Cash unavailable. Refresh before comparing sales.';return;}
    const daily=target.payoutValue/target.periodDays;
    comparisons.append(element('p','Next block adds '+money(target.payoutValue)+' · '+target.cadenceLabel+' · '+money(daily)+'/day. Funds '+money(funds)+'.'));
    if(funds>=target.incrementalCost){comparisons.append('Already affordable. No sale needed.');return;}
    const candidates=model.saleOptions(data,target,funds).filter(option=>!hidden.has(option.row.id));
    comparisons.append(element('strong',money(target.incrementalCost-funds)+' still needed'));
    if(!candidates.length)comparisons.append(element('p','No other visible, priced repeatable holdings to compare.'));
    for(const {row,quantity,fee,net,lost,lostDaily,shortfall,delta,recoveryDays} of candidates){
      const line=element('details'), label=element('summary');
      const verdict=shortfall?compact(shortfall)+' short':delta>0?'+'+money(delta)+'/day':delta===0?'Same income · keep':money(delta)+'/day · keep';
      label.textContent=row.acronym+' · '+quantity.toLocaleString()+' shares · '+verdict;
      label.style.color=shortfall||delta<=0?'inherit':'var(--sp-success)';
      line.append(label,element('div','Sell '+quantity.toLocaleString()+' at '+money(row.price)+' → '+money(net)+' net · fee '+money(fee)),
        element('div','Hold: '+money(row.currentPayout/row.periodDays)+'/day · '+(row.currentPayout?row.timing:'No active block')),
        ...(shortfall?[]:[element('div','After upgrade: '+money(row.currentPayout/row.periodDays+delta)+'/day from remaining shares and the new block')]),
        element('div','Lose '+lost+' block'+(lost===1?'':'s')+' ('+money(lostDaily)+'/day)'+(lost?' · Check pending payouts before selling.':'')),
        element('div',shortfall?'Cannot fund this upgrade alone.':recoveryDays!==null?'Sale fee recovered in about '+recoveryDays+' days at average income.':'No income gain to recover the fee.'));
      comparisons.append(line);
    }
    comparisons.append(element('small','Each alternative sells one holding. Excludes passive and unpriced benefits. Estimates use current prices, a 0.1% fee and average income. Actual payouts follow the benefit timer. No trades are placed.'));
  }
  function refreshDisplay(){
    const prices=new Map([...market()].map(([id,s])=>[id,s.market?.price]));
    const result=model.portfolio(data?.holdings,prices);
    summary.textContent=result?`Portfolio value: ${money(result.value)} · Unrealized profit/loss before fees: ${money(result.profit)}`:'Load stock data to see your portfolio and benefit costs.';
    controls.textContent=showHidden?'Hide filtered stocks':`Show hidden stocks (${hidden.size})`;
    renderRecommendations();drawUpgrade();
  }
  function renderRecommendations(){
    if(!recommendationList)return;
    const rows=model.recommendations(data,{affordableOnly:affordable.checked,sort:sort.value,hidden:[...hidden],showAll:true});
    const expanded=showAll.getAttribute('aria-expanded')==='true';
    showAll.hidden=rows.length<=3;
    showAll.textContent=expanded?'Show top 3':'Show all ('+rows.length+')';
    const nodes=(expanded?rows:rows.slice(0,3)).map(stock=>{
      const item=element('li');
      const label=element('strong',stock.acronym+' · Tier '+(stock.tier||1)+' · '+stock.name);
      const detail=stock.education ? stock.benefitDescription+' · Education still in progress'
        : compact(stock.dailyValue??stock.weeklyValue/7)+'/day · '+compact(stock.weeklyValue)+'/week · '+compact(stock.monthlyValue)+'/month · '+
          ((stock.weeklyRoi??stock.monthlyRoi*7/30.4375)*100).toFixed(2)+'% weekly ROI · '+(stock.monthlyRoi*100).toFixed(2)+'% monthly ROI · '+(stock.payoutRoi*100).toFixed(2)+'% per payout';
      item.append(label,element('div',compact(stock.incrementalCost)+' to buy · '+detail));
      return item;
    });
    recommendationList.replaceChildren(...nodes);
    if(!data){recommendationStatus.textContent='Load stock data to see recommendations.';return;}
    const funds=data.availableCash??data.cash;
    recommendationStatus.textContent='Cash '+money(data.cash)+' · Faction armory '+money(data.factionCash)+
      ' · Available '+money(funds)+(rows.length?'':' · No matching benefits.');
  }
  async function toggle(id){
    if(!id||saving)return;
    const next=new Set(hidden);if(!next.delete(id))next.add(id);
    saving=true;
    try{await host.set([...next]);hidden=next;status.textContent='';refreshDisplay();schedule();}
    catch(e){status.textContent=e.message||'Could not save stock filters.';}
    finally{saving=false;}
  }
  function attachTrade(block,sell){
    if(tradeBlocks.has(block))return;
    const wrap=element('div');wrap.className='slink-stock-amount';globalThis.SLINK_TORN_COMPONENTS?.card(wrap);
    const label=element('label',sell?'Sell up to ($ net) ':'Buy budget ($) ');
    const input=element('input');input.inputMode='decimal';input.placeholder='e.g. 25,000';label.append(input);
    const result=element('div');result.setAttribute('role','status');
    const check=fill=>{
      const fields=Array.from(block.querySelectorAll(quantitySelector)).filter(shown);
      const current=fields.length===1?fields[0]:null;
      const owned=root.querySelectorAll('[class*="stockOwned__"][class*="active__"]');
      const row=owned.length===1?owned[0].closest(rowSelector):null;
      const id=rowId(row);
      const nativeRow=block.closest(rowSelector);
      if(!root?.contains(block)||!shown(block)||!row||(nativeRow&&nativeRow!==row)){
        result.textContent='Open the stock and its Torn trade form before filling shares.';
        return;
      }
      const priceText=row.querySelector('[class*="stockPrice__"] [class*="price__"]')?.textContent;
      const price=model.amount(priceText||'');
      const balance=sell?(holding(id)?.shares??(data?0:null)):data?.cash;
      const q=model.quote(model.amount(input.value),price,sell,sell?balance:null);
      const over=q&&(sell?q.exceeds:typeof balance==='number'&&q.total>balance);
      if(!q){result.textContent='Enter a positive dollar amount and open one stock with a visible price.';return;}
      const stale=data&&Date.now()-data.fetchedAt>120000;
      const note=over?(sell?' Not enough owned shares in the loaded snapshot.':' Not enough cash in the loaded snapshot.'):balance==null||stale?' Check your current balance in Torn.':'';
      result.textContent=`${q.shares.toLocaleString()} shares · estimated ${sell?'net proceeds':'cost'} ${money(q.total)}.${note} Torn handles confirmation.`;
      if(!fill||over||!current||current.disabled||current.readOnly||!current.isConnected)return;
      const set=Object.getOwnPropertyDescriptor(g.HTMLInputElement.prototype,'value')?.set;
      if(!set)return;
      set.call(current,String(q.shares));
      current.dispatchEvent(new Event('input',{bubbles:true}));
    };
    input.addEventListener('input',()=>check(false));
    input.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
    wrap.append(label,button('Fill Torn shares',()=>check(true)),result);
    tradeTools.append(wrap);
    tradeBlocks.set(block,wrap);
  }
  function scan(){
    pending=false;if(!root?.isConnected||!visible()||!onPage())return;
    const lookup=market();
    for(const row of root.querySelectorAll(rowSelector)){
      const id=rowId(row), stock=lookup.get(id);
      const title=row.querySelector('[class*="stockName___"]');
      const count=row.querySelector('p[class*="count___"]')?.textContent.trim();
      const owned=data?Number(holding(id)?.shares)>0:count==='None'?false:count&&/\d/.test(count)?model.amount(count)>0:null;
      const wanted=ownership.value;
      const filtered=(hidden.has(id)&&!showHidden)||(wanted==='owned'&&owned!==true)||(wanted==='unowned'&&owned!==false);
      if(row.classList.contains('slink-stock-filtered')!==filtered)row.classList.toggle('slink-stock-filtered',filtered);
      if(!id)continue;
      row.querySelectorAll(':scope > .slink-stock-detail').forEach(node=>node.remove());
      const nameCell=title?.querySelector('[class*="nameContainer___"]')||title;
      let hideButton=row.querySelector('.slink-stock-hide');
      if(!hideButton&&nameCell){
        hideButton=element('button','Hide stock');hideButton.type='button';
        hideButton.className='slink-stock-hide';
        globalThis.SLINK_TORN_COMPONENTS?.mark(hideButton,'slink-page-action');
        nameCell.append(hideButton);
      }
      if(hideButton&&!hideButtons.has(hideButton)){
        hideButtons.add(hideButton);
        hideButton.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();void toggle(rowId(row));});
        hideButton.addEventListener('keydown',event=>event.stopPropagation());
      }
      const caption=hidden.has(id)?'Restore stock':'Hide stock';
      if(hideButton&&hideButton.textContent!==caption)hideButton.textContent=caption;
      const info=row.querySelector('[class*="dividendInfo___"]');
      let benefit=row.querySelector('.slink-stock-benefit');
      const h=holding(id),price=stock?.market?.price,shares=h?.shares??0;
      const income=data?.benefitRows?.find(entry=>Number(entry.id)===id);
      const goal=income?.nextThreshold??(data&&stock&&model.threshold(stock.bonus?.requirement,shares,{passive:stock.bonus?.passive===true,cap:stock.acronym==='MCS'?10:Infinity}));
      const duplicate=info?.querySelector('.tt-cost-to-next');
      const payout=income?.currentPayout>0?'Next payout '+compact(income.currentPayout):'';
      const show=info&&goal!=null&&price>0&&(!duplicate||payout);
      if(show){
        if(!benefit){benefit=element('small');benefit.className='slink-stock-benefit';globalThis.SLINK_TORN_COMPONENTS?.mark(benefit,'slink-page-positive');info.append(benefit);}
        const cost=(income?'Tier '+income.tier+': ':'Next benefit: ')+compact(income?.incrementalCost??(goal-shares)*price);
        const text=[payout,duplicate?'':cost].filter(Boolean).join(' · ');
        if(benefit.textContent!==text)benefit.textContent=text;
        const detail=(goal-shares).toLocaleString()+' more shares · estimated '+money(income?.incrementalCost??(goal-shares)*price)
          +(payout?' · '+income.timing:'');
        if(benefit.title!==detail)benefit.title=detail;
      }else if(benefit)benefit.remove();
      let stats=row.querySelector('.slink-stock-rates');
      if(info&&income?.periodDays>0){
        if(!stats){
          stats=element('details');stats.className='slink-stock-rates';
          stats.style.cssText='font:11px/1.4 system-ui;overflow-wrap:anywhere';
          stats.onclick=event=>event.stopPropagation();
          stats.append(element('summary'),element('div'));info.append(stats);
        }
        const caption='ROI · '+(income.weeklyRoi*100).toFixed(2)+'%/wk';
        const body=(payout?income.timing+' · ':'')+'Tier '+income.tier+' · '+(income.monthlyRoi*100).toFixed(2)+'%/mo · '+money(income.payoutValue/income.periodDays)+'/day average';
        if(stats.title!==body)stats.title=body;
        if(stats.firstChild.textContent!==caption)stats.firstChild.textContent=caption;
        if(stats.lastChild.textContent!==body)stats.lastChild.textContent=body;
      }else stats?.remove();
    }
    const blocks=new Set(Array.from(root.querySelectorAll(tradeSelector)).filter(block=>
      shown(block)&&Array.from(block.querySelectorAll(quantitySelector)).some(shown)));
    for(const [block,tools] of tradeBlocks)if(!blocks.has(block)){
      tools.remove();
      tradeBlocks.delete(block);
    }
    for(const block of blocks)attachTrade(block,block.className.includes('sellBlock__'));
    tradeTools.hidden=!tradeBlocks.size;
  }
  function schedule(){if(!pending&&visible()){pending=true;requestAnimationFrame(scan);}}
  async function load(){
    if(loading)return;loading=true;status.textContent='Loading stock data…';
    try{
      const snapshot=await host.load();
      if(!Array.isArray(snapshot.holdings)||!Array.isArray(snapshot.market)||!snapshot.market.length)throw Error('Torn did not return stock data.');
      snapshot.educationRemaining=model.educationRemaining(snapshot.education,snapshot.educationCourses);
      data=snapshot;
      status.textContent='Snapshot: '+new Date(data.fetchedAt).toLocaleTimeString()+'. Refresh after trading.';
      refreshDisplay();schedule();
    }catch(e){status.textContent=(e.message||'Could not load stocks.')+(data?' Showing the last snapshot.':'');}
    finally{loading=false;}
  }
  function mount(){
    if(!onPage()||!visible())return;
    const next=document.querySelector('#stockmarketroot');
    if(!next||(next===root&&panel?.isConnected))return;
    observer?.disconnect();root=next;
    if(panel){
      for(const tools of tradeBlocks.values())tools.remove();
      tradeBlocks.clear();
      tradeTools.hidden=true;
      root.before(panel);
      observeRoot();
      return;
    }
    const style=element('style',`
      .slink-upgrade{margin:8px 0;min-width:0;overflow-wrap:anywhere;font:12px/1.5 system-ui}
      .slink-upgrade summary{cursor:pointer;font-weight:600;padding:6px 0}
      .slink-upgrade select{max-width:100%;margin:4px 8px 4px 0}
      .slink-upgrade details{border-top:1px solid #8885;padding:2px 0}
      .slink-stock-filtered{display:none!important}
      #stockmarketroot .slink-stock-hide{display:block!important;inline-size:max-content!important;min-inline-size:0!important;min-block-size:0!important;block-size:auto!important;margin:2px 0 0!important;padding:0 2px!important;border:0!important;border-radius:2px!important;background:transparent!important;color:var(--sp-link)!important;font:11px/1.25 Arial,sans-serif!important;text-decoration:underline;white-space:nowrap!important}
      #stockmarketroot .slink-stock-hide:hover{color:var(--sp-text)!important}
      #stockmarketroot .slink-stock-benefit{display:block;font:11px/1.3 Arial,sans-serif;color:var(--sp-success);overflow-wrap:anywhere}
      .slink-stock-recommendations{margin:8px 0;padding:0;min-width:0}
      .slink-stock-recommendations label{display:inline-flex;align-items:center;gap:4px;margin:4px 10px 4px 0}
      .slink-stock-recommendations ol{padding-inline-start:22px;margin:5px 0}
      .slink-stock-recommendations li{margin:5px 0}
    `);
    panel=element('details');panel.open=true;panel.className='slink-stocks-panel';panel.setAttribute('aria-label','SLINK Stocks tools');globalThis.SLINK_TORN_COMPONENTS?.card(panel);
    summary=element('div');status=element('div');status.setAttribute('role','status');
    controls=button('',()=>{showHidden=!showHidden;refreshDisplay();schedule();});
    picker=button('Load / refresh stocks',()=>void load());
    ownership=element('select');ownership.setAttribute('aria-label','Stock ownership');for(const [value,label] of [['','All stocks'],['owned','Owned'],['unowned','Not owned']]){const option=element('option',label);option.value=value;ownership.append(option);}ownership.addEventListener('change',schedule);
    const filterKey='slink-native-extra-filter:v1:stocks';
    try{const saved=JSON.parse(localStorage.getItem(filterKey)||'{}');if(['owned','unowned'].includes(saved?.ownership))ownership.value=saved.ownership;}catch{}
    const savePreset=button('Save filter preset',()=>{try{localStorage.setItem(filterKey,JSON.stringify({ownership:ownership.value}));status.textContent='Stock filter preset saved.';}catch{status.textContent='Could not save the preset on this device.';}});
    const resetFilters=button('Reset filters',()=>{ownership.value='';try{localStorage.removeItem(filterKey);}catch{}schedule();});
    const recommendations=element('div');recommendations.className='slink-stock-recommendations';
    const affordLabel=element('label');affordable=element('input');affordable.type='checkbox';affordLabel.append(affordable,'What can I afford');
    sort=element('select');sort.setAttribute('aria-label','Recommendation order');
    for(const [value,label] of Object.entries(model.orders)){const option=element('option',label);option.value=value;sort.append(option);}
    showAll=button('Show all',()=>{showAll.setAttribute('aria-expanded',String(showAll.getAttribute('aria-expanded')!=='true'));renderRecommendations();});
    showAll.setAttribute('aria-expanded','false');
    sort.addEventListener('change',renderRecommendations);affordable.addEventListener('change',renderRecommendations);
    recommendationList=element('ol');recommendationStatus=element('small');recommendationStatus.setAttribute('role','status');
    recommendations.append(element('strong','Next stock benefits'),affordLabel,sort,recommendationList,showAll,recommendationStatus);
    upgrade=element('details');upgrade.className='slink-upgrade';
    destination=element('select');destination.setAttribute('aria-label','Target benefit block');
    destination.onchange=compareUpgrade;
    const source=element('label');armory=element('input');armory.type='checkbox';
    armory.onchange=compareUpgrade;source.append(armory,' Include faction balance');
    comparisons=element('div');
    upgrade.append(element('summary','Compare selling stocks to upgrade'),destination,source,comparisons);
    tradeTools=element('div');
    tradeTools.hidden=true;
    panel.append(element('summary','SLINK Stocks'),summary,picker,controls,ownership,savePreset,resetFilters,status,recommendations,upgrade,tradeTools,style);
    globalThis.SLINK_HELP?.nativeEntry(panel,'page-tools.bank');
    root.before(panel);
    refreshDisplay();
    observeRoot();
  }
  function observeRoot(){
    observer=new MutationObserver(schedule);
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','aria-hidden','disabled']});
    schedule();
  }
  void host.get().then(ids=>{hidden=new Set(Array.isArray(ids)?ids.filter(Number.isSafeInteger):[]);if(summary)refreshDisplay();schedule();}).catch(()=>{});
  const boot=new MutationObserver(()=>{
    if(!root?.isConnected||!panel?.isConnected)mount();
  });
  mount();
  boot.observe(document.body,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',()=>{mount();schedule();});
})(globalThis);
