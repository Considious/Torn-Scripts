(function(global){
  'use strict';const api=global.SLINK_PDA_PLUGIN_API,Q=global.SLINK_QOL,ID='pageTools';
  let queue=Promise.resolve(),infoTask=null,profileTask=null;
  function account(){const id=String(api.accountId?.()||'');if(!/^[1-9]\d*$/.test(id))throw Error('Verify SLINK access before using page tools.');return id;}
  function settings(){const record=api.settings(ID,{accounts:{}}),id=account();record.accounts ||= {};return record.accounts[id] ||= Q.normalize();}
  function cache(){const record=api.cache(ID,{}),id=account();if(record.owner!==id){for(const key of Object.keys(record))delete record[key];record.owner=id;}return record;}
  async function profile(force=false){const c=cache();if(!force&&c.context&&Date.now()-c.profileAt<30000)return c.context;if(profileTask)return profileTask;
    profileTask=(async()=>{const body=await api.tornJson('/v2/user?selections=bars,cooldowns,profile','SLINK page tools');const context={life:body.bars?.life||body.life,status:body.profile?.status||body.status,cooldowns:body.cooldowns};Object.assign(cache(),{context,profileAt:Date.now()});return context;})().finally(()=>profileTask=null);return profileTask;}
  async function itemCatalog(){
    const items=Q.catalog(await api.tornJson('/v2/torn/items?cat=All&sort=ASC','SLINK page tools')).map(x=>({...x,effect:/medical|alcohol|candy|drug|energy|booster|supply/i.test(x.type)?x.effect:''}));
    return {items};
  }
  const bazaarQuote=global.SLINK_BAZAAR_PRICING.create(path=>api.tornJson(path,'SLINK Bazaar pricing', { priority:'high' }));
  const weaverRecords=()=>api.settings(ID,{accounts:{}}).weaver ||= {};
  const weaver=Q.weaverService({
    owner:account,read:id=>weaverRecords()[id],
    write:async(id,state)=>{
      const records=weaverRecords(),old=records[id];
      records[id]=state;
      try{await api.save();}catch(error){records[id]=old;throw error;}
    },
    enabled:()=>settings().enabled!==false,
    post:(_url,options)=>api.refreshOwnWeaver(JSON.parse(options.body).playerId)
  });
  global.SLINK_WEAVER_PREFS=async input=>{
    if(!['read','hide'].includes(input?.action))return;
    const {duration,hidden,hiddenAt}=await weaver(input);
    return {duration,hidden,hiddenAt};
  };
  Q.watchWeaver(weaver);
  const controller=global.SLINK_QOL_UI.create({
    weaver,
    wheel:api.quickWheel,
    allowed:()=>api.hasScope('slink.adhd.alerts'),load:async()=>({allowed:api.hasScope('slink.adhd.alerts'),settings:settings()}),
    save:value=>{const task=queue.then(async()=>{const old={...settings()};Object.assign(settings(),value);try{await api.save();}catch(error){Object.assign(settings(),old);throw error;}});queue=task.catch(()=>{});return task;},
    bindMuggingScoreSwitch(input,onError){
      if(!api.hasScope('slink.mugging'))return false;
      api.bindMuggingScoreSwitch(input,onError);
      return true;
    },
    async tradeCatalog(){
      if(!api.hasScope('slink.adhd.alerts')||!global.SLINK_TRADE_CALCULATOR.route(new URL(global.location.href)))throw Error('Open a Torn trade with Efficiency permission.');
      const record=cache();
      if(record.catalog&&Date.now()-record.catalogAt<86400000)return {catalog:record.catalog,catalogAt:record.catalogAt};
      return {catalog:await itemCatalog(),catalogAt:Date.now()};
    },
    bazaarQuote(item){
      if(!api.hasScope('slink.adhd.alerts')||!global.SLINK_BAZAAR_PRICING.route(new URL(global.location.href)))throw Error('Open your Bazaar Add or Manage page with Efficiency permission.');
      return bazaarQuote(item);
    },
    profile,cached:async()=>cache(),
    info:async force=>{if(!api.hasScope('slink.adhd.alerts'))throw Error('Your Efficiency permission is required.');const c=cache();if(!force&&c.catalog&&c.perks&&Date.now()-c.catalogAt<86400000&&Date.now()-c.perksAt<15*60000)return c;if(infoTask)return infoTask;
      infoTask=(async()=>{const catalog=!force&&c.catalog&&Date.now()-c.catalogAt<86400000?c.catalog:await itemCatalog();const perks=await api.tornJson('/v2/user/perks','SLINK page tools');const context=await profile(false);Object.assign(cache(),{catalog,perks,context,catalogAt:catalog===c.catalog?c.catalogAt:Date.now(),perksAt:Date.now(),profileAt:Date.now()});await api.save();return cache();})().finally(()=>infoTask=null);return infoTask;},
    updates:async()=>{
      const info=await api.releaseInfo();
      const version=info?.pda?.version;
      if(info?.schema===1&&!info.error&&typeof version==='string'&&Q.versionCompare(version,api.clientVersion)>0)
        global.SLINK_PDA_UPDATE_AVAILABLE?.(version);
      return info;
    },product:'pda',version:api.clientVersion||''
  });
  function render(){if(api.shouldRender(ID)){controller.mount(api.root(ID));void controller.sync();}}
  api.register({id:ID,title:'Page tools',shortTitle:'Page tools',scope:'slink.adhd.alerts',render,start(){void controller.sync();},refresh:()=>controller.refreshInfo(true),alerts:()=>[]});
})(globalThis);
