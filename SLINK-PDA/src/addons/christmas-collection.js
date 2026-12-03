(function installChristmasCollection(global) {
  'use strict';

  const WIKI='https://wiki.torn.com/wiki/Christmas_Town';
  const WALKTHROUGHS='https://www.torn.com/forums.php?p=threads&t=16525417';
  const HISTORICAL_WALKS='https://www.torn.com/forums.php?p=threads&t=16201437';
  const MAPS_URL='https://www.torn.com/christmas_town.php';
  const mapEntries=[
    ['official','Christmas Town',43,'Tree','5be8379b241ebe455993a48e','Amonette',['beginner','minigames','globes'],'Introductory'],
    ['festivus','Kiss My Festivus 19',30,'Car','5dcad3790bbda5818177f67a','Kata',['loot','globes','adventure']],
    ['terror','Holiday Terror',33,'Gravestone','5db1c849a86d0d10433ff89d','Alexiush',['globes','adventure'],'Puzzle-heavy'],
    ['doggo','DoggoQuest',32,'Gargoyle','5fe73b1684282e491c4c917e','Fizzloges',['globes','adventure']],
    ['gatlin','Winter in Gatlin',42,'Skates','5db19d3b0bbda5ba2672c0db','Heasleys4hemp',['globes','adventure']],
    ['among-us','Among Us +50% loot!',41,'Ship Wheel','5fadac5ca3778521ed06d5bb','',['loot','globes','adventure']],
    ['kidnapped','Kidnapped Santa',38,'Puzzle','5f8f1fce15d0f81cb74d138d','',['globes','adventure']],
    ['towers','Chedburn Towers',37,'Labyrinth','','',['globes','adventure']],
    ['stanley','Stanley Hotel',39,'Sawmill','','',['globes','adventure']],
    ['pokemon','Pokemon CT v2.0',34,'House','','',['globes','adventure']],
    ['maltese','Maltese Snow Globe',31,'Fairground','','',['globes','adventure']],
    ['long-way','Long Way From Home',36,'Jail','','',['globes','adventure'],'',true],
    ['navidad','Police Navidad',44,'Twinkle','','',['globes','adventure']],
    ['goblin','Goblin King Quest',35,'Industrial','','',['globes','adventure']],
    ['rickmas','Rickmas Torn',40,'Scarecrow','','',['globes','adventure']],
    ['christmystery','Christmystery Town',56,'Ambulance','','',['globes','adventure']],
    ['legend','Legend of Torn',59,'Seraphim','','',['globes','adventure'],'',true],
    ['snow-joke','It’s Snow Joke',null,'','5dd4028d0bbda519e37748ca','',['minigames','adventure'],'Large map']
  ];
  const MAPS=Object.freeze(mapEntries.map(([id,name,globeId,globe,nativeId,creator,categories,difficulty,retired])=>Object.freeze({
    id,name,globeId:globeId===null?null:String(globeId),globe,nativeId,creator,categories:Object.freeze(categories),difficulty,
    retired:retired===true,link:nativeId?MAPS_URL+'?q=joinToMapHUD&mapID='+nativeId:null,
    guide:id==='snow-joke'?'https://www.torn.com/forums.php?p=threads&t=16191094':
      (nativeId?HISTORICAL_WALKS:WALKTHROUGHS),
    evidenceDate:'2026-12-02',
    npcs:id==='official'?['Santa and Grinch roam the event map']:[],
    activities:id==='official'?['Mini-game stands and vendor shops']:id==='snow-joke'?['Historically advertised all games and shops']:[]
  })));
  const chestOrnaments=[
    [1,'Handgun',1],[2,'SMG',2],[3,'Shotgun',3],[4,'Rifle',4],[5,'Grenade',1],[6,'Dagger',1],
    [7,'Axe',1],[8,'Chainsaw',2],[9,'Crowbar',1],[10,'Taser',2],[11,'Sword',2],[12,'Shrooms',1],
    [13,'Cannabis',1],[14,'Ninja Star',2],[15,'Brick',1],[25,'T',5],[26,'O',5],[27,'R',5],[28,'N',5]
  ];
  const gameOrnaments=[
    [16,'Rope','Hangman'],[17,'Wreath','Christmas Wreath'],[18,'Present','Present Pick'],
    [19,'Snowball','Snowball Shooter'],[21,'Cat','Santa Claws'],[22,'Gingerbread','Gingerbread Men'],
    [24,'Word','Word Fixer'],[52,'Typing','Typocalypse'],[53,'Garland','Garland Assemble']
  ];
  const speeds=[[45,'Snowshoes',30],[46,'Skis',85],[47,'Snowboard',120],[48,'Sleigh',270],[49,'Snowmobile',495]];
  const gifts=[
    ['holly','Sprig of Holly',3],['angel','Christmas Angel',5],['socks','Festive Socks',10],
    ['baster','Turkey Baster',50],['gingerbread-house','Gingerbread House',100],['mistletoe','Mistletoe',100]
  ];
  const CATALOG=Object.freeze([
    ...chestOrnaments.map(([id,name,spawn])=>({id:String(id),name:name+' Ornament',kind:'ornament',spawn,method:'Chests or Santa'})),
    ...gameOrnaments.map(([id,name,method])=>({id:String(id),name:name+' Ornament',kind:'ornament',spawn:3,method})),
    ...MAPS.flatMap(map=>map.globeId?[{id:map.globeId,name:map.globe+' Snow Globe',kind:'globe',spawn:1,map:map.id,
      method:map.retired?'Historically unavailable map. Check Santa’s rare rewards.':'Map reward'}]:[]),
    ...speeds.map(([id,name,cost])=>({id:String(id),name:name+' Ornament',kind:'speed',speed:5,cost,method:'Ornaments Shop'})),
    ...gifts.map(([id,name,cost])=>({id:'gift-'+id,name,kind:'gift',cost,method:'Gift Shop'}))
  ].map(Object.freeze));
  const itemsById=new Map(CATALOG.map(item=>[item.id,item]));
  const mapsById=new Map(MAPS.map(map=>[map.id,map]));
  const tidy=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const itemAliases=new Map(CATALOG.flatMap(item=>[[tidy(item.name),item],
    ...(item.kind==='globe'?[[tidy(item.name.replace('Snow Globe','Snowglobe')),item]]:[])]));
  itemAliases.set('snowshoe ornament',itemsById.get('45'));
  itemAliases.set('noel ornament',itemsById.get('24'));
  const mapAliases=new Map(MAPS.map(map=>[tidy(map.name),map]));
  mapAliases.set('kiss my festivus',mapsById.get('festivus'));
  mapAliases.set('among us in torn',mapsById.get('among-us'));
  mapAliases.set('pokemon red blue',mapsById.get('pokemon'));
  const itemFor=(id,label)=>itemsById.get(String(id??''))||itemAliases.get(tidy(label))||null;
  const mapFor=(nativeId,name)=>MAPS.find(map=>nativeId&&map.nativeId===nativeId)||mapAliases.get(tidy(name))||null;
  const selectable=(id,map=false)=>map?mapsById.has(id):itemsById.has(id);
  const balanceValid=value=>Number.isSafeInteger(value)&&value>=0&&value<=1_000_000;
  const yearValid=value=>Number.isSafeInteger(value)&&value>=2017&&value<=9999;
  const stamps=value=>Object.fromEntries(Object.entries(value||{}).filter(([,at])=>yearValid(at)));
  const flagIds=(value,accept)=>[...new Set(Array.isArray(value)?value.filter(accept):[])];

  function normalize(value) {
    const owned=Object.fromEntries(Object.entries(value?.owned||{}).flatMap(([id,status])=>{
      if (!itemsById.has(id)||!['owned','missing','unknown'].includes(status?.status)||!yearValid(status.year)) return [];
      const first=yearValid(status.first)&&status.first<=status.year?status.first:null;
      return [[id,{status:status.status,year:status.year,first,source:status.source==='visible'?'visible':'manual'}]];
    }));
    return {
      owned,
      favorites:flagIds(value?.favorites,id=>mapsById.has(id)),
      goals:flagIds(value?.goals,id=>Number.isInteger(itemsById.get(id)?.cost)),
      balance:balanceValid(value?.balance)?value.balance:null,
      maps:Object.fromEntries(Object.entries(stamps(value?.maps)).filter(([id])=>mapsById.has(id))),
      available:Object.fromEntries(Object.entries(stamps(value?.available)).filter(([id])=>itemsById.has(id))),
      prices:Object.fromEntries(Object.entries(value?.prices||{}).filter(([id,row])=>
        Number.isInteger(itemsById.get(id)?.cost)&&balanceValid(row?.cost)&&yearValid(row?.year)))
    };
  }

  function ownership(state,id,status,year,source) {
    const previous=state.owned[id];
    if (previous?.status===status) return false;
    state.owned[id]={status,year,source,first:previous?.first??(status==='owned'?year:null)};
    return true;
  }

  function edit(value,command,year) {
    const state=normalize(value),id=String(command.id||'');
    switch(command.action) {
      case 'ownership':
        if (!selectable(id)||!['owned','missing','unknown'].includes(command.value)) throw Error('Choose a collectible and ownership status.');
        return {state,changed:ownership(state,id,command.value,year,'manual')};
      case 'favorite':
      case 'goal': {
        const favorite=command.action==='favorite',key=favorite?'favorites':'goals';
        if (favorite?!selectable(id,true):!Number.isInteger(itemsById.get(id)?.cost)) throw Error('This entry is unavailable.');
        const selected=state[key].includes(id);
        if (selected===command.value) return {state,changed:false};
        if (command.value===true) state[key].push(id);
        else state[key]=state[key].filter(value=>value!==id);
        return {state,changed:true};
      }
      case 'balance':
        if (command.value!==null&&!balanceValid(command.value)) throw Error('Enter a valid Christmas Bucks balance.');
        return {state:{...state,balance:command.value},changed:command.value!==state.balance};
      default:throw Error('Unknown Christmas collection action.');
    }
  }

  function observe(value,reading,year) {
    const state=normalize(value),acquired=[];
    let changed=false;
    for (const id of flagIds(reading?.owned,id=>itemsById.has(id))) {
      if (ownership(state,id,'owned',year,'visible')) {
        acquired.push(id);changed=true;
      }
    }
    for (const [key,accept] of [['maps',id=>mapsById.has(id)],['available',id=>itemsById.has(id)]]) {
      for (const id of flagIds(reading?.[key],accept)) {
        if (state[key][id]===year) continue;
        state[key][id]=year;changed=true;
      }
    }
    for (const quote of Array.isArray(reading?.prices)?reading.prices.slice(0,CATALOG.length):[]) {
      const {id,cost}=quote||{};
      if (!Number.isInteger(itemsById.get(id)?.cost)||!balanceValid(cost)) continue;
      if (state.prices[id]?.year===year&&state.prices[id].cost===cost) continue;
      state.prices[id]={cost,year};changed=true;
    }
    return {state,changed,acquired};
  }

  function price(item,state,year) {
    const observed=state.prices[item.id];
    return observed?.year===year?{cost:observed.cost,current:true}:{cost:item.cost,current:false};
  }

  function plan(value,year,observedBalance) {
    const state=normalize(value);
    const chosen=state.goals.map(id=>itemsById.get(id)).filter(item=>state.owned[item.id]?.status!=='owned');
    const quotes=chosen.map(item=>price(item,state,year));
    const cost=quotes.reduce((sum,row)=>sum+row.cost,0);
    const balance=balanceValid(observedBalance)?observedBalance:state.balance;
    return {cost,chosen,estimated:quotes.some(row=>!row.current),balance,
      remaining:balance===null?null:Math.max(0,balance-cost),needed:balance===null?null:Math.max(0,cost-balance),
      speed:chosen.reduce((sum,item)=>sum+(item.speed||0),0)};
  }

  function completion(state) {
    const owned=CATALOG.filter(item=>state.owned[item.id]?.status==='owned');
    return {owned:owned.length,total:CATALOG.length,spawn:owned.reduce((sum,item)=>sum+(item.spawn||0),0),
      speed:owned.reduce((sum,item)=>sum+(item.speed||0),0)};
  }

  global.SLINK_CHRISTMAS_COLLECTION=Object.freeze({CATALOG,MAPS,WIKI,WALKTHROUGHS,MAPS_URL,
    itemFor,mapFor,normalize,edit,observe,price,plan,completion});
})(globalThis);
