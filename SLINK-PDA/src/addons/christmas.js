(function installChristmas(global) {
  'use strict';

  const SOURCES = Object.freeze({town:'Christmas Town',dump:"Duke’s Dump"});
  const EVENTS = Object.freeze({
    town:/^christmas\s+town(?:\s+\d{4})?$/i,
    dump:/^(?:duke['’]?s )?dump giveaway(?:\s+\d{4})?$/i
  });
  const DEFAULTS = Object.freeze({enabled:false,overview:true,dump:true,companions:false,valuable:1_000_000});
  const GUIDE = 'https://wiki.torn.com/wiki/Christmas_Town';
  const DUMP_GUIDE = 'https://wiki.torn.com/wiki/Duke%27s_Dump_Giveaway';
  const DUMP_ENERGY = 5;
  const DAY = 86400000;
  const day = time => new Date(time).toISOString().slice(0,10);
  const year = time => new Date(time).getUTCFullYear();
  const money = value => '$'+Math.round(value).toLocaleString();
  const isPrice = value => typeof value==='number'&&Number.isFinite(value)&&value>0;
  const windowValid = event => Number.isSafeInteger(event?.startAt)&&Number.isSafeInteger(event?.endAt)&&
    event.startAt>0&&event.endAt>event.startAt&&event.endAt-event.startAt<=31*DAY;

  function settings(value = {}) {
    const result = {...DEFAULTS};
    for (const key of ['enabled','overview','dump','companions']) {
      if (typeof value[key]==='boolean') result[key]=value[key];
    }
    if (Number.isSafeInteger(value.valuable)&&value.valuable>=0) result.valuable=value.valuable;
    if (global.SLINK_CHRISTMAS_TOWN) result.town=global.SLINK_CHRISTMAS_TOWN.preferences(value.town);
    const manual=value.manualDump;
    if (windowValid(manual)) {
      result.manualDump={startAt:manual.startAt,endAt:manual.endAt,item:String(manual.item||'').trim().slice(0,120)};
      try {
        const url=new URL(manual.forum);
        if (url.origin==='https://www.torn.com'&&url.pathname==='/forums.php') result.manualDump.forum=url.href;
      } catch {}
    }
    return result;
  }

  function windowFor(calendar, source, now=Date.now(), manual) {
    if (!EVENTS[source]) return null;
    const windows=(calendar?.events||[]).filter(event=>EVENTS[source].test(String(event.name||'').trim())&&windowValid(event))
      .sort((left,right)=>left.startAt-right.startAt);
    const chosen=windows.find(event=>event.startAt<=now&&now<event.endAt)||
      windows.find(event=>event.startAt>now)||windows.at(-1);
    if (chosen&&year(chosen.startAt)>=year(now)) return {...chosen,origin:'calendar'};
    if (source==='dump'&&windowValid(manual)&&year(manual.startAt)===year(now)) return {...manual,origin:'manual'};
    return chosen?{...chosen,origin:'calendar'}:null;
  }

  function activeWindow(calendar, source, now, manual) {
    const event=windowFor(calendar,source,now,manual);
    return event&&event.startAt<=now&&now<event.endAt?event:null;
  }

  function itemEstimate(catalog, id, name) {
    const rows=Array.isArray(catalog)?catalog:[];
    const matches=rows.filter(item=>id?String(item.id)===String(id):name&&String(item.name).trim().toLowerCase()===name.trim().toLowerCase());
    const item=matches.length===1?matches[0]:null;
    const price=item?.marketPrice??item?.marketValue??item?.market_value??item?.price;
    return {itemId:id||String(item?.id||''),itemName:name||String(item?.name||''),unitPrice:isPrice(price)?price:null};
  }

  function history(value={}) {
    return {settings:settings(value.settings),records:Array.isArray(value.records)?value.records:[],
      sessions:value.sessions&&typeof value.sessions==='object'?value.sessions:{},daily:value.daily||{}};
  }

  function townObservation(state, command, calendar, catalog, now) {
    const T=global.SLINK_CHRISTMAS_TOWN;
    const at=Number(command.at);
    const season=activeWindow(calendar,'town',at);
    if (!T||!state.settings.enabled||!state.settings.town.enabled||!season||
        !Number.isSafeInteger(at)||at>now+1000||at<now-5*60_000) {
      throw Error('This Christmas Town observation is outside the current event window.');
    }
    const eventYear=year(season.startAt),key=eventYear+':'+day(at);
    if (command.type==='town-daily') {
      if (!state.settings.town.daily||!Object.hasOwn(T.ACTIVITIES,command.activity)||
          ![true,null].includes(command.complete)) throw Error('This daily activity cannot be recorded.');
      const daily={...state.daily[key],manual:{...state.daily[key]?.manual,[command.activity]:command.complete}};
      return {state:{...state,daily:{...state.daily,[key]:daily}}};
    }
    if (!state.settings.town.earnings&&!state.settings.town.daily) throw Error('Town reward tracking is disabled.');
    const id=String(command.id||'');
    const origin=command.origin;
    if (!/^[a-z0-9:_-]{8,160}$/i.test(id)||!Object.hasOwn(T.SEARCHABLE_SOURCES,origin)) throw Error('Invalid Christmas Town reward.');
    const batch='town:'+eventYear+':'+id;
    if (state.records.some(record=>record.batch===batch)) return {state,duplicate:true};
    const count=(value,max=10000)=>Number.isSafeInteger(value)&&value>=0&&value<=max?value:0;
    const activity=Object.hasOwn(T.ACTIVITIES,command.activity)?command.activity:'';
    const mapId=String(command.mapId||'').trim().slice(0,100);
    const normalized=Array.isArray(command.items)?command.items.slice(0,50).flatMap(item=>{
      const itemId=/^[1-9]\d{0,8}$/.test(String(item?.itemId||''))?String(item.itemId):'';
      const name=String(item?.itemName||'').trim().slice(0,120),quantity=count(item?.quantity);
      if (!quantity||!(itemId||name)) return [];
      const estimate=itemEstimate(catalog,itemId,name);
      return [{...estimate,itemName:estimate.itemName||'Item '+itemId,quantity,value:estimate.unitPrice===null?null:estimate.unitPrice*quantity}];
    }):[];
    const summary={
      coupons:count(command.coupons,5),bucks:count(command.bucks),keysFound:count(command.keysFound,50),
      keysUsed:count(command.keysUsed,50),opened:count(command.opened,1),failed:count(command.failed,1),activity
    };
    if (!normalized.length&&!Object.values(summary).some(Boolean)) throw Error('No confirmed reward or activity was found.');
    const activityOnly=!normalized.length&&activity&&Object.entries(summary).every(([field,value])=>field==='activity'||!value);
    if (activityOnly&&state.records.some(row=>row.source==='town'&&row.year===eventYear&&row.activity===activity&&day(row.at)===day(at))) {
      return {state,duplicate:true};
    }
    const base={batch,year:eventYear,source:'town',origin,at,mapId};
    const records=state.settings.town.earnings?normalized.map((item,index)=>({...base,id:batch+':'+index,...item})):[];
    records.push({...base,id:batch,quantity:0,value:null,...summary});
    return {state:{...state,records:[...state.records,...records]}};
  }

  function apply(value, command={}, calendar, catalog, now=Date.now()) {
    const current=history(value);
    if (command.type==='settings') {
      return {state:{...current,settings:settings({...current.settings,...command.patch,
        town:{...current.settings.town,...command.patch?.town}})}};
    }
    if (command.type==='town-rewards'||command.type==='town-daily') return townObservation(current,command,calendar,catalog,now);
    if (command.type==='reset') return {state:{...current,sessions:{...current.sessions,dump:now}}};
    if (command.type!=='record'||command.source!=='dump'||!current.settings.enabled||!current.settings.dump) {
      throw Error('Dump tracking is disabled.');
    }
    const time=Number(command.at);
    if (!Number.isSafeInteger(time)||time>now+1000||time<now-5*60_000) throw Error('That search observation has expired.');
    const season=activeWindow(calendar,command.source,time,current.settings.manualDump);
    if (!season) throw Error('There is no active Dump giveaway window.');
    const id=String(command.id||'');
    if (!/^[a-z0-9-]{8,70}$/i.test(id)) throw Error('The search does not have a valid observation ID.');
    if (current.records.some(record=>record.id===id)) return {state:current,duplicate:true};
    const itemId=/^[1-9]\d{0,8}$/.test(String(command.itemId||''))?String(command.itemId):'';
    const name=String(command.itemName||'').trim().slice(0,120);
    const item=itemEstimate(catalog,itemId,name);
    const found=Boolean(itemId||name);
    const record={id,year:year(season.startAt),at:time,source:'dump',searches:1,energy:DUMP_ENERGY,
      itemId:item.itemId,itemName:found?(item.itemName||('Item '+itemId)):'',quantity:found?1:0,
      unitPrice:item.unitPrice,value:item.unitPrice,mapId:''};
    return {state:{...current,records:[...current.records,record]},record};
  }

  function summarize(rows, threshold) {
    const totals={searches:0,energy:0,items:0,value:0,unpriced:0,valuable:0,top:null};
    for (const row of rows) {
      totals.searches+=row.searches||0;
      totals.energy+=row.energy||0;
      totals.items+=row.quantity||0;
      if (isPrice(row.value)) {
        totals.value+=row.value;
        if (row.value>=threshold) totals.valuable++;
        if (!totals.top||row.value>totals.top.value) totals.top=row;
      } else totals.unpriced+=row.quantity||0;
    }
    return totals;
  }

  function summarizeDump(state, eventYear, now=Date.now()) {
    const rows=state.records.filter(row=>row.source==='dump'&&row.year===eventYear);
    const summarizeRows=rows=>summarize(rows,state.settings.valuable);
    return {season:summarizeRows(rows),today:summarizeRows(rows.filter(row=>day(row.at)===day(now))),
      session:summarizeRows(eventYear===year(now)?rows.filter(row=>row.at>(state.sessions.dump||0)):[])};
  }

  function summarizeTown(state,eventYear,now=Date.now()) {
    const rows=state.records.filter(row=>row.source==='town'&&row.year===eventYear);
    const today=rows.filter(row=>day(row.at)===day(now));
    const amounts={};
    for (const field of ['coupons','bucks','keysFound','keysUsed','opened','failed']) {
      amounts[field]=rows.reduce((sum,row)=>sum+(row[field]||0),0);
    }
    const daily=state.daily[eventYear+':'+day(now)]?.manual||{};
    return {season:summarize(rows,state.settings.valuable),today:summarize(today,state.settings.valuable),amounts,
      couponsToday:today.reduce((sum,row)=>sum+(row.coupons||0),0),
      completed:Object.fromEntries(Object.keys(global.SLINK_CHRISTMAS_TOWN.ACTIVITIES).map(activity=>
        [activity,today.some(row=>row.activity===activity)?'observed':daily[activity]===true?'manual':null])),
      sources:Object.fromEntries(Object.keys(global.SLINK_CHRISTMAS_TOWN.SEARCHABLE_SOURCES).map(source=>
        [source,summarize(rows.filter(row=>row.origin===source),state.settings.valuable)])),rows};
  }

  function reaction(record, preferences) {
    return preferences.companions&&record?.source==='dump'&&isPrice(record.value)&&record.value>=preferences.valuable
      ? {event:'valuable-dump-find',id:record.id,fallback:'celebration'} : null;
  }

  global.SLINK_CHRISTMAS=Object.freeze({SOURCES,GUIDE,DUMP_GUIDE,DUMP_ENERGY,settings,history,windowFor,activeWindow,
    itemEstimate,apply,summarize,summarizeDump,summarizeTown,reaction,money,year});
})(globalThis);
