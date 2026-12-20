(function installChristmasTownUi(global) {
  'use strict';
  const C=global.SLINK_CHRISTMAS,T=global.SLINK_CHRISTMAS_TOWN;
  const L=global.SLINK_CHRISTMAS_COLLECTION;
  const rootSelector='.ct-wrap,[data-testid="christmas-town"]';
  const mapSelector='#map,[data-testid="ct-map"]';
  const playerSelector='[data-ct-player],.ct-user.current-player';
  const objectSelector='.items-layer .ct-item,.ct-user.npc,[data-ct-object],.hazards-layer [title]';
  const gameSelector='[data-ct-game],[role="dialog"],[class^="gameContainer"],[class*=" ctMiniGameWrapper"],[class^="ctMiniGameWrapper"]';
  const rewardSelector='[data-ct-reward],[data-testid="ct-reward"],[class^="santaMessageWrapper"],[class^="rewardsWrapper"],[class^="rewardModal"],[class^="prizeResults"]';
  const sourceKeys=Object.keys(T.SEARCHABLE_SOURCES);
  const gameNames={chest:/^(?:combination chest|chest combination)$/i,word:/^word fixer$/i,hangman:/^hangman$/i,
    snowball:/^snowball shooter$/i,animals:/^santa claw[sz]$/i,wreath:/^christmas wreath$/i,garland:/^garland assemble$/i};
  const palettes={present:'#ffd54f',bronze:'#e79d66',silver:'#e0edff',gold:'#ffbe29',combination:'#d595ff',
    key:'#5ce9fa',santa:'#64e683',grinch:'#ff686b',npc:'#ff9f3c',hazard:'#ff464f',collectible:'#ff99d5'};
  const STYLE=`
    [data-slink-town-kind]{outline:var(--slink-town-outline,2px) solid var(--slink-town-color);outline-offset:1px;
      filter:drop-shadow(0 0 1px #151515)}
    [data-slink-town-target]{outline:3px solid #77f292;outline-offset:-2px}
    [data-slink-garland-turns]{outline:3px solid #ffbf37;outline-offset:-3px}
    [data-slink-garland-turns="0"]{outline-color:#77f292}
    [data-slink-town-map="expanded"]{min-height:min(70vh,760px)}
    @supports (zoom:1){[data-slink-town-map]{zoom:var(--slink-town-zoom,1);max-width:var(--slink-town-width,100%)}}
    [data-slink-town-map][data-slink-town-contrast]{outline:2px solid currentColor;outline-offset:-2px}
    [data-slink-town-contrast] [data-slink-town-kind]{outline-width:max(3px,var(--slink-town-outline,2px));filter:drop-shadow(0 0 2px #000)}
    [data-slink-town-wreath] img[alt="christmas wreath" i]{opacity:.45}
    .slink-town-panel{box-sizing:border-box;max-width:100%;margin:4px 0;padding:7px;border:1px solid var(--sp-border,#777);overflow-wrap:anywhere}
    .slink-town-panel p,.slink-town-panel h4{margin:3px 0}.slink-town-panel label{display:block}
    .slink-town-panel ol{padding-inline-start:1.4em;margin:4px 0}
    .slink-town-panel input,.slink-town-panel select{max-width:100%}
    .slink-town-panel form{display:flex;gap:4px;flex-wrap:wrap;align-items:end}
    .slink-town-panel[data-slink-town-compact]{padding:3px}.slink-town-panel[data-slink-town-compact] ol{margin:2px 0}
  `;
  const NAVIGATION_STYLE=`
    .slink-town-navigation button,.slink-town-navigation summary{min-height:44px;max-width:100%}
    .slink-town-navigation button:focus-visible,.slink-town-navigation summary:focus-visible{outline:2px solid currentColor;outline-offset:2px}
    .slink-town-navigation summary{align-content:center;cursor:pointer}
  `;

  const text=node=>String(node?.textContent||'').trim().replace(/\s+/g,' ');
  const tagName=node=>node?.nodeType===1;
  const count=value=>/^\d[\d,]*$/.test(String(value||''))?Number(String(value).replace(/,/g,'')):0;
  const collectionSections='[data-ct-collection],[data-testid="ct-collection"],[class^="ownedOrnaments"]';
  const vendorSections='[data-ct-vendor],[data-testid="ct-vendor"],[class^="ornamentShop"]';
  const mapLists='[data-ct-map-list],[data-testid="ct-map-list"],[class^="mapsList"]';
  function coordinates(element) {
    const x=element?.dataset.x??element?.dataset.positionX,y=element?.dataset.y??element?.dataset.positionY;
    if (!/^-?\d+$/.test(x)||!/^-?\d+$/.test(y)) return null;
    const point={x:Number(x),y:Number(y)};
    return Number.isSafeInteger(point.x)&&Number.isSafeInteger(point.y)?point:null;
  }
  function objectInfo(element) {
    const image=element.querySelector('img');
    const npc=element.matches('.ct-user.npc');
    const label=element.dataset.ctObject||element.getAttribute('aria-label')||element.title||image?.alt||
      (npc&&element.querySelector('svg[fill="#fa5b27" i]')?'Santa':'');
    const kind=T.classify(label,image?.getAttribute('src')||'',npc);
    if (!kind) return null;
    return {kind,label:T.OBJECTS[kind],position:coordinates(element),id:element.dataset.objectId||''};
  }

  function screenDirection(from,to) {
    const dx=(to.left+to.right-from.left-from.right)/2;
    const dy=(to.top+to.bottom-from.top-from.bottom)/2;
    const horizontal=Math.abs(dx)>3?(dx<0?'to your left':'to your right'):'';
    const vertical=Math.abs(dy)>3?(dy<0?'above you':'below you'):'';
    return [vertical,horizontal].filter(Boolean).join(' and ');
  }

  function navigationReading(map,visible,showCoordinates) {
    const player=[...map.querySelectorAll(playerSelector)].find(visible);
    const point=coordinates(player);
    const bounds=map.getBoundingClientRect();
    const onMap=rect=>rect.width>0&&rect.height>0&&rect.right>bounds.left&&rect.left<bounds.right&&
      rect.bottom>bounds.top&&rect.top<bounds.bottom;
    const playerRect=player?.getBoundingClientRect();
    const rows=[];
    for (const node of map.querySelectorAll(objectSelector)) {
      if (!visible(node)) continue;
      const rect=node.getBoundingClientRect();
      if (!onMap(rect)) continue;
      const info=objectInfo(node);
      if (!info) continue;
      const location=T.location(point,info.position);
      const screen=(!location&&playerRect&&onMap(playerRect))?screenDirection(playerRect,rect):'';
      let label=info.label;
      if (location) label+=location.distance
        ? ', '+location.distance+' '+(location.distance===1?'tile':'tiles')+' '+location.direction
        : ', on your tile';
      else if (screen) label+=', '+screen+' on screen';
      if (showCoordinates&&info.position) label+=', column '+info.position.x+', row '+info.position.y;
      rows.push({label,distance:location?.distance??Infinity});
    }
    rows.sort((a,b)=>a.distance-b.distance||a.label.localeCompare(b.label));
    const summary=[];
    if (showCoordinates&&point) summary.push('Your position is column '+point.x+', row '+point.y+'.');
    else if (showCoordinates) summary.push('Your tile coordinates are unavailable.');
    if (!rows.length) summary.push('No recognized objects are visible on this map.');
    else {
      summary.push(rows.length+' visible map '+(rows.length===1?'object.':'objects.'));
      if (Number.isFinite(rows[0].distance)) summary.push('Nearest with tile coordinates: '+rows[0].label+'.');
    }
    return {summary:summary.join(' '),rows};
  }

  function gameFor(root,visible) {
    for (const candidate of root.querySelectorAll(gameSelector)) {
      if (!visible(candidate)) continue;
      const title=text(candidate.querySelector('h1,h2,h3,[role="heading"],.status-title'));
      const kind=Object.hasOwn(T.GAMES,candidate.dataset.ctGame)?candidate.dataset.ctGame:
        Object.keys(gameNames).find(key=>gameNames[key].test(title));
      if (kind) return {node:candidate,kind};
    }
    const heading=Array.from(root.querySelectorAll('.status-title')).find(el=>visible(el)&&Object.values(gameNames).some(pattern=>pattern.test(text(el))));
    if (!heading) return null;
    const kind=Object.keys(gameNames).find(key=>gameNames[key].test(text(heading)));
    const board=Array.from(root.querySelectorAll('[class^="game"] [class^="board"]')).find(visible);
    return board?{node:board,kind}:null;
  }

  function feedbackName(value) {
    const name=String(value||'').trim().toLowerCase().split(/__+/,1)[0];
    if (/\b(?:wrong position|incorrect position|misplaced|orange|yellow)\b/.test(name)) return 'y';
    if (/\b(?:absent|red|not in (?:the )?combination)\b/.test(name)) return 'r';
    if (/\b(?:correct|green)\b/.test(name)) return 'g';
    return '';
  }

  function chestHistory(root,visible) {
    const rows=[...root.querySelectorAll('[data-ct-attempt],[data-testid="chest-guess"]')].filter(visible);
    return rows.map(row=>{
      const digits=[...row.querySelectorAll('[data-digit],[data-feedback]')].filter(visible);
      const guess=digits.map(cell=>cell.dataset.digit||text(cell)).join('');
      const score=digits.map(cell=>feedbackName(cell.dataset.feedback||cell.getAttribute('aria-label'))||
        [...cell.classList].map(feedbackName).find(Boolean)||'').join('');
      return {guess,score};
    });
  }

  function readReward(node,visible) {
    const label=(node.dataset.source||node.querySelector('[data-reward-source]')?.dataset.rewardSource||'').trim();
    const santa=node.matches('[class^="santaMessageWrapper"]');
    const whole=text(node);
    const heading=text(node.querySelector('h1,h2,h3,[role="heading"],[class^="title"]'));
    let origin=sourceKeys.includes(label)?label:santa?'santa':null;
    const generic=/\b(?:you (?:found|won|received|earned|collected)|gave you|prizes? received)\b/i.test(whole);
    if (!origin&&generic) {
      const names={combination:/\bcombination chest\b/i,chest:/\b(?:keyed|golden?|silver|bronze) chest\b/i,
        coupon:/\bcoupon (?:exchange|redemption)\b/i,
        minigame:/\b(?:mini[ -]?game|game results|present pick|spin the wheel|gingerbread men|pot)\b/i,
        present:/\b(?:mystery gift|present)\b/i};
      origin=Object.keys(names).find(key=>names[key].test(heading));
    }
    if (!origin) return null;
    if (santa&&/no more presents for you today/i.test(whole)) return {origin,activity:'santa',items:[]};
    const items=[];
    for (const row of node.querySelectorAll('[data-ct-loot],[data-testid="ct-reward-item"]')) {
      if (!visible(row)) continue;
      const image=row.querySelector('img[src*="/images/items/"]');
      const itemId=row.dataset.itemId||image?.src.match(/\/images\/items\/(\d+)\//)?.[1];
      const itemName=row.dataset.itemName||image?.alt||text(row.querySelector('[data-item-name]'));
      const quantity=count(row.dataset.quantity||text(row.querySelector('[data-quantity]')))||1;
      if (itemId||itemName) items.push({itemId,itemName,quantity});
    }
    if (!items.length&&generic) for (const image of node.querySelectorAll('img[src*="/images/items/"]')) {
      if (!visible(image)) continue;
      const itemId=image.src.match(/\/images\/items\/(\d+)\//)?.[1];
      if (!itemId) continue;
      const quantity=count(text(image.parentElement).match(/(?:^|\s)(?:x(\d[\d,]*)|(\d[\d,]*)x)\b/i)?.slice(1).find(Boolean))||1;
      items.push({itemId,itemName:image.alt,quantity});
    }
    const coupons=count(node.dataset.coupons)||count(whole.match(/\b(\d[\d,]*)\s+prize coupons?\b/i)?.[1]);
    const bucks=count(node.dataset.bucks)||count(whole.match(/\b(\d[\d,]*)\s+christmas bucks?\b/i)?.[1]);
    const rewards={origin,items,coupons,bucks,keysFound:count(node.dataset.keysFound),keysUsed:count(node.dataset.keysUsed),
      opened:count(node.dataset.chestOpened)||Number((origin==='chest'||origin==='combination')&&items.length>0),
      failed:count(node.dataset.chestFailed),activity:node.dataset.activity||''};
    if (origin==='santa'&&(items.length||bucks||/\b(?:gives? you|you received)\b/i.test(whole))) rewards.activity='santa';
    if (origin==='minigame'&&!rewards.activity&&(items.length||bucks||coupons||/\bcompleted\b/i.test(whole))) {
      rewards.activity=Object.keys(T.ACTIVITIES).find(key=>heading.toLowerCase().includes(T.ACTIVITIES[key].toLowerCase()))||'';
    }
    return items.length||Object.entries(rewards).some(([key,value])=>key!=='origin'&&key!=='items'&&value)?rewards:null;
  }

  function balance(root,visible) {
    const balances={};
    for (const key of ['bucks','coupons','spawn','speed']) {
      const node=root.querySelector('[data-ct-balance="'+key+'"],[data-testid="ct-balance-'+key+'"]');
      if (!node||!visible(node)) continue;
      const value=text(node).match(/^\s*(\d[\d,]*(?:\.\d+)?)\s*%?\s*$/)?.[1];
      if (value) balances[key]=Number(value.replace(/,/g,''));
    }
    return balances;
  }

  function readCollection(root,visible) {
    if (!L) return null;
    const owned=new Set(),available=new Set(),maps=new Set(),prices=new Map();
    const identify=node=>{
      const image=node.matches('img')?node:node.querySelector('img');
      const id=node.dataset.ornamentId||node.dataset.collectibleId||
        image?.getAttribute('src')?.match(/\bornaments-(\d+)(?:-stall)?\.(?:png|webp)(?:[?#]|$)/i)?.[1];
      const name=node.dataset.collectibleName||image?.alt||text(node.querySelector('[data-item-name]'));
      return L.itemFor(id,name);
    };
    for (const inventory of root.querySelectorAll(collectionSections)) {
      if (!visible(inventory)) continue;
      const explicit=inventory.matches('[class^="ownedOrnaments"],[data-ct-collection="owned"]');
      const selector=explicit?'[data-ornament-id],[data-collectible-id],img[src*="ornaments-"]':
        '[data-ct-owned="true"],[data-owned="true"]';
      for (const row of inventory.querySelectorAll(selector)) {
        const item=visible(row)&&identify(row);
        if (item) owned.add(item.id);
      }
    }
    for (const shop of root.querySelectorAll(vendorSections)) {
      if (!visible(shop)) continue;
      for (const row of shop.querySelectorAll('[data-ct-offer],[data-testid="ct-shop-item"],[class^="shopItem"]')) {
        const item=visible(row)&&identify(row);
        if (!item) continue;
        if (row.matches('[data-ct-owned="true"],[data-owned="true"]')) owned.add(item.id);
        if (row.matches('[data-available="false"],[data-ct-owned="true"],[data-owned="true"]')) continue;
        const quote=row.dataset.price??text(row.querySelector('[data-ct-price]')).match(/^(\d[\d,]*)\s*(?:Christmas Bucks|bucks)?$/i)?.[1];
        if (!/^\d[\d,]*$/.test(quote)) continue;
        available.add(item.id);prices.set(item.id,count(quote));
      }
    }
    for (const list of root.querySelectorAll(mapLists)) {
      if (!visible(list)) continue;
      for (const row of list.querySelectorAll('[data-map-id],a[href*="mapID="]')) {
        if (!visible(row)||row.matches('[aria-disabled="true"],[data-available="false"]')) continue;
        const id=row.dataset.mapId||row.getAttribute('href')?.match(/[?&]mapID=([a-f0-9]{24})(?:&|$)/i)?.[1];
        const map=L.mapFor(id,row.dataset.mapName||text(row));
        if (!map) continue;
        maps.add(map.id);
        const reward=row.querySelector('[data-ct-map-reward]');
        const globe=visible(reward)&&L.itemFor(reward.dataset.collectibleId,text(reward));
        if (globe&&globe.id===map.globeId) available.add(globe.id);
      }
    }
    return {owned:[...owned].sort(),available:[...available].sort(),maps:[...maps].sort(),
      prices:[...prices].sort(([a],[b])=>a.localeCompare(b)).map(([id,cost])=>({id,cost}))};
  }

  function collectibleRewards(node,visible) {
    if (!L||!visible(node)) return [];
    return [...node.querySelectorAll('[data-ct-collectible-reward]')].flatMap(row=>{
      const item=visible(row)&&L.itemFor(row.dataset.collectibleId,row.dataset.collectibleName||text(row));
      return item?[item.id]:[];
    });
  }

  function create(options) {
    const doc=options.document||global.document;
    const nodes=new Map(),seen=new Map(),targets=new Set(),changes=new Set(),rewardSeen=new WeakMap();
    let root,map,style,nearby,helper,gameNode,gameKind,garland,manual=[],lastPuzzle='',lastNearby='',lastMap='',lastBalances='',lastCollection='';
    let observer,frame=0,idle=0,interaction=null,lastAlert=0,fullScan=false,mapDirty=false,gameDirty=false,settings=null,started=false;
    let navigationObserver,navigation,navigationMap,navigationPlacement,navigationIdentity='',navigationCoordinates,announcement=0;
    const listen=new AbortController();
    const element=(tag,value,attrs={})=>{
      const node=doc.createElement(tag);
      if (value!==undefined) node.textContent=value;
      for (const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
      return node;
    };
    function ready() {
      return started&&options.active()&&settings?.enabled&&
        global.location?.hostname==='www.torn.com'&&global.location.pathname==='/christmas_town.php'&&
        Boolean(C.activeWindow(options.calendar(),'town',Date.now()));
    }
    const visible=node=>Boolean(node?.isConnected&&node.getClientRects().length&&
      !node.closest('[hidden],[aria-hidden="true"]')&&global.getComputedStyle(node).visibility==='visible');

    function clearNavigation() {
      navigationObserver?.disconnect();
      global.clearTimeout(announcement);
      navigation?.remove();
      navigation=navigationMap=navigationPlacement=null;
      navigationIdentity='';
    }

    function syncNavigation() {
      if (!ready()||!settings.accessibleNavigation) {clearNavigation();return;}
      const townRoot=doc.querySelector(rootSelector);
      const next=(townRoot||doc).querySelector(mapSelector);
      const placement=next?.parentElement||townRoot||doc.body;
      const identity=next?.dataset.mapId||townRoot?.dataset.mapId||global.location.hash;
      if (next===navigationMap&&placement===navigationPlacement&&identity===navigationIdentity&&navigationCoordinates===settings.coordinates&&
          (!next||navigation?.isConnected)) return;
      clearNavigation();
      navigationMap=next;navigationPlacement=placement;navigationIdentity=identity;
      navigationCoordinates=settings.coordinates;
      if (next) {
        navigation=element('section',undefined,{class:'slink-town-panel slink-town-navigation slink-page-note',
          'aria-label':'Accessible Christmas Town map'});
        const read=element('button','Read map summary',{type:'button'});
        const status=element('p',undefined,{role:'status','aria-atomic':'true'});
        const details=element('details',undefined,{hidden:''});
        const title=element('summary','Visible map objects');
        const list=element('ol');
        details.append(title,list);
        navigation.append(element('style',NAVIGATION_STYLE),element('h4','Accessible map summary'),read,status,details);
        next.after(navigation);
        read.addEventListener('click',event=>{
          if (!event.isTrusted||!ready()||!settings.accessibleNavigation) return;
          global.clearTimeout(announcement);
          const reading=visible(next)?navigationReading(next,visible,settings.coordinates):
            {summary:'The map is currently unavailable.',rows:[]};
          list.replaceChildren(...reading.rows.slice(0,12).map(row=>element('li',row.label)));
          title.textContent=reading.rows.length>12?'Visible map objects (first 12)':'Visible map objects';
          details.hidden=!reading.rows.length;
          status.textContent='';
          // Clear the live region briefly so requesting the same summary announces it again.
          announcement=global.setTimeout(()=>{if (ready()&&status.isConnected) status.textContent=reading.summary;},100);
        });
      }
      if (!placement) return;
      navigationObserver||=new global.MutationObserver(records=>{
        if (!navigationMap?.isConnected||!navigation?.isConnected||
            records.some(record=>record.type==='attributes')) syncNavigation();
      });
      navigationObserver.observe(placement,{childList:true,subtree:!next});
      if (next) navigationObserver.observe(next,{attributes:true,attributeFilter:['data-map-id']});
      if (townRoot) {
        navigationObserver.observe(townRoot,{attributes:true,attributeFilter:['data-map-id'],childList:true,subtree:true});
        if (townRoot.parentElement) navigationObserver.observe(townRoot.parentElement,{childList:true});
      }
    }

    function cleanTargets() {
      for (const node of targets) node.removeAttribute('data-slink-town-target');
      targets.clear();
      gameNode?.removeAttribute('data-slink-town-wreath');
      garland?.stop();garland=null;
    }
    function removeObject(node) {
      node.removeAttribute('data-slink-town-kind');
      node.style.removeProperty('--slink-town-color');
      nodes.delete(node);
    }
    function restoreMap() {
      if (!map) return;
      for (const key of ['data-slink-town-map','data-slink-town-contrast']) map.removeAttribute(key);
      for (const key of ['outline','width','zoom']) map.style.removeProperty('--slink-town-'+key);
    }
    function clear() {
      observer?.disconnect();
      if (frame) global.cancelAnimationFrame(frame);
      global.clearTimeout(idle);
      frame=0;idle=0;interaction=null;changes.clear();
      for (const node of nodes.keys()) removeObject(node);
      cleanTargets();restoreMap();helper?.remove();nearby?.remove();style?.remove();
      root=map=gameNode=helper=nearby=style=null;
      gameKind=null;manual=[];lastPuzzle=lastNearby=lastMap=lastBalances='';
      lastCollection='';
      alertText='';
      fullScan=mapDirty=gameDirty=false;
      options.balances?.({});
    }

    function updateMapStyle() {
      if (!map) return;
      const next=JSON.stringify([settings.expand,settings.zoom,settings.outline,settings.contrast]);
      if (next===lastMap) return;
      lastMap=next;
      if (settings.expand||settings.zoom!==100) map.dataset.slinkTownMap=settings.expand?'expanded':'native';
      else map.removeAttribute('data-slink-town-map');
      map.toggleAttribute('data-slink-town-contrast',settings.contrast);
      map.style.setProperty('--slink-town-outline',settings.outline+'px');
      map.style.setProperty('--slink-town-zoom',String(settings.zoom/100));
      map.style.setProperty('--slink-town-width',10000/settings.zoom+'%');
    }

    function updateObject(node) {
      if (!map?.contains(node)) { if (nodes.has(node)) removeObject(node);return; }
      const next=objectInfo(node);
      if (!next) {if (nodes.has(node)) removeObject(node);return;}
      if (settings.objects[next.kind]&&node.dataset.slinkTownKind!==next.kind) {
        node.dataset.slinkTownKind=next.kind;
        node.style.setProperty('--slink-town-color',palettes[next.kind]);
      } else if (!settings.objects[next.kind]&&node.hasAttribute('data-slink-town-kind')) {
        node.removeAttribute('data-slink-town-kind');
        node.style.removeProperty('--slink-town-color');
      }
      nodes.set(node,next);
    }

    function scopedChanges(record) {
      const target=tagName(record.target)?record.target:record.target.parentElement;
      if (!target||target.closest('.slink-town-panel')) return false;
      if (record.attributeName==='style'&&(gameKind!=='garland'||!gameNode?.contains(target))) return false;
      const nativeNodes=[...record.addedNodes,...record.removedNodes].filter(tagName);
      if (nativeNodes.length&&nativeNodes.every(node=>node.matches('.slink-town-panel'))) return false;
      const mapChange=map?.contains(target)||!map?.isConnected||nativeNodes.some(node=>node.matches(mapSelector)||node.querySelector(mapSelector));
      if (mapChange) {
        mapDirty=true;
        const own=target.closest(objectSelector);
        if (own) changes.add(own);
        for (const node of record.addedNodes) if (tagName(node)) {
          if (node.matches(objectSelector)) changes.add(node);
          for (const child of node.querySelectorAll(objectSelector)) changes.add(child);
        }
      }
      if (!map?.contains(target)||target.closest(gameSelector+','+rewardSelector)) gameDirty=true;
      return true;
    }

    function scanMap() {
      const next=root.querySelector(mapSelector);
      if (next!==map) {
        restoreMap();
        for (const node of nodes.keys()) removeObject(node);
        map=next;lastMap='';fullScan=true;
      }
      if (!map) return;
      updateMapStyle();
      if (fullScan) for (const node of map.querySelectorAll(objectSelector)) changes.add(node);
      for (const node of nodes.keys()) if (!map.contains(node)) removeObject(node);
      for (const node of changes) updateObject(node);
      changes.clear();fullScan=false;
      const viewport=map.getBoundingClientRect();
      const player=coordinates(map.querySelector(playerSelector));
      const objects=[];
      for (const [node,info] of nodes) {
        if (!visible(node)) continue;
        const rect=node.getBoundingClientRect();
        if (rect.right<=Math.max(0,viewport.left)||rect.left>=Math.min(global.innerWidth,viewport.right)||
            rect.bottom<=Math.max(0,viewport.top)||rect.top>=Math.min(global.innerHeight,viewport.bottom)) continue;
        const position=info.position,location=T.location(player,position);
        objects.push({...info,location});
      }
      objects.sort((a,b)=>(a.location?.distance??Infinity)-(b.location?.distance??Infinity)||a.label.localeCompare(b.label));
      const mapId=map.dataset.mapId||root.dataset.mapId||global.location.hash;
      discover(objects,mapId);
      if (!settings.nearby&&!settings.coordinates&&!settings.alert) {nearby?.remove();nearby=null;lastNearby='';return;}
      if (!nearby) {
        nearby=element('section',undefined,{class:'slink-town-panel slink-page-note','aria-label':'Christmas Town nearby objects'});
        map.after(nearby);
      }
      nearby.toggleAttribute('data-slink-town-compact',settings.compact);
      const summary=objects.slice(0,12).map(info=>info.label+(info.location?' · '+info.location.direction+' · '+info.location.distance+' tiles':'')+
        (settings.coordinates&&info.position?' · '+info.position.x+', '+info.position.y:''));
      const nextList=JSON.stringify([summary,settings.nearby,settings.coordinates,player,alertText]);
      if (nextList===lastNearby) return;
      lastNearby=nextList;
      const parts=[];
      if (settings.coordinates&&player) parts.push(element('p','Position: '+player.x+', '+player.y));
      if (settings.nearby) {
        const list=element('ol');
        for (const label of summary) list.append(element('li',label));
        parts.push(element('h4','Visible nearby objects'),summary.length?list:element('p','None detected'));
      }
      if (settings.alert&&alertText) parts.push(element('p',alertText,{role:'status'}));
      nearby.replaceChildren(...parts);
    }

    let alertText='';
    function discover(objects,mapId) {
      const fresh=[];
      const now=Date.now();
      const companions=options.companions?.();
      for (const info of objects) {
        const point=info.position;
        if (!mapId||(!info.id&&!point)) continue;
        const id=JSON.stringify([mapId,info.kind,info.id,point?.x,point?.y]);
        if (seen.has(id)) continue;
        seen.set(id,now);
        const uncommon=!['present','npc','bronze'].includes(info.kind);
        const notify=uncommon?settings.rare:settings.common;
        if (notify||companions) fresh.push({id,info,notify});
      }
      while (seen.size>500) seen.delete(seen.keys().next().value);
      if (!fresh.length||now-lastAlert<5000||gameNode||activeMiniGame()) return;
      lastAlert=now;
      const alerts=fresh.filter(row=>row.notify);
      if (alerts.length) {
        alertText='Discovered: '+alerts.map(row=>row.info.label).join(', ');
        if (settings.sound) options.sound?.();
        if (settings.vibration) global.navigator?.vibrate?.(90);
      }
      if (companions) {
        const available=fresh.find(row=>row.info.kind==='present')||fresh.find(row=>C.reactionFallback('town-'+row.info.kind));
        if (available) options.react?.(C.signal('town-'+available.info.kind,available.id));
      }
    }

    function field(form,label,input) {
      const wrapper=element('label',label+' ');wrapper.append(input);form.append(wrapper);return input;
    }
    function fallbackForm(fields,label,onSubmit) {
      const form=element('form');
      const inputs=fields.map(fieldInfo=>field(form,fieldInfo.label,element('input',undefined,fieldInfo.attrs||{})));
      form.append(element('button',label,{type:'submit'}));
      form.addEventListener('submit',event=>{event.preventDefault();onSubmit(inputs.map(input=>input.value));});
      return form;
    }

    function ensureHelper(game) {
      if (helper?.isConnected) return;
      helper=element('section',undefined,{class:'slink-town-panel slink-page-note','aria-label':'SLINK '+T.GAMES[game.kind]});
      game.node.before(helper);
    }

    function showPuzzle(game,rows) {
      ensureHelper(game);
      const feedback=element('p','',{role:'status'});
      const report=value=>{feedback.textContent=value;};
      const signature=JSON.stringify([game.kind,rows]);
      if (signature===lastPuzzle) return;
      lastPuzzle=signature;
      helper.replaceChildren(element('h4',T.GAMES[game.kind]+' assistant'),feedback);
      if (game.kind==='chest') {
        const {history,alphabet}=rows;
        const show=()=>{
          const snapshot=history.length?history:manual;
          const result=T.chest(snapshot,alphabet);
          const description=result.error||[result.used+' of '+T.CHEST_ATTEMPTS+' attempts used',result.remaining+' left',
            result.candidates.length+' candidates',result.solved?'Solved':result.guess?'Try '+[...result.guess].join(' – '):'No attempts left',
            result.guess&&!result.guaranteed?'Success is uncertain':null,
            result.candidates.length>1&&result.candidates.length<=8?'Possible: '+result.candidates.join(', '):null].filter(Boolean).join(' · ');
          report(description);
        };
        if (!history.length) {
          helper.append(fallbackForm([{label:'Submitted digits',attrs:{required:'',inputmode:'numeric',maxlength:5}},
            {label:'Feedback (G, Y/O, R)',attrs:{required:'',maxlength:3}}],'Add feedback',([guess,score])=>{
              const entry={guess,score:score.toLowerCase().replace(/o/g,'y')};
              const updated=[...manual,entry];
              if (T.chest(updated,alphabet).error) {report('That feedback is inconsistent. Check the three digits and colors.');return;}
              manual=updated;show();
            }));
          const clear=element('button','Clear feedback',{type:'button'});
          clear.addEventListener('click',()=>{manual=[];show();});
          helper.append(clear,element('p','Green: correct position. Yellow or orange: wrong position. Red: absent.'));
        }
        show();
      }
      if (game.kind==='word') {
        const show=input=>{
          const words=T.wordFixer(input);
          report(words.length?'Possible answers: '+words.join(', '):'No match in the historical word list.');
        };
        if (rows.word) show(rows.word);
        else {
          report('Enter the scrambled letters shown in Torn.');
          helper.append(fallbackForm([{label:'Scrambled letters',attrs:{required:'',maxlength:80}}],'Suggest word',([value])=>show(value)));
        }
      }
      if (game.kind==='hangman') {
        const show=(pattern,wrong,attempted)=>{
          const {words,letters}=T.hangman(pattern,wrong,attempted);
          report(words.length?words.length+' candidates: '+words.slice(0,12).join(', ')+
            (letters.length?' · Next: '+letters.slice(0,5).map(row=>row.letter+' ('+row.hits+'/'+words.length+')').join(', '):''):
            'No match in the historical word list.');
        };
        if (rows.pattern) show(rows.pattern,rows.wrong,rows.attempted);
        else {
          report('Use underscores for hidden letters and spaces between words.');
          helper.append(fallbackForm([{label:'Visible pattern',attrs:{required:'',maxlength:50}},
            {label:'Wrong letters',attrs:{maxlength:26}}],'Suggest letter',([pattern,wrong])=>show(pattern,wrong)));
        }
      }
    }

    function markTargets(game) {
      const board=game.node;
      const desired=new Set();
      if (game.kind==='snowball') {
        for (const node of board.querySelectorAll('[data-ct-target="valid"],[data-testid="snowball-target"],[class^="moving-block"] img[alt*="grinch" i]')) {
          if (visible(node)) desired.add(node);
        }
      }
      if (game.kind==='animals') {
        const objective=text(board.querySelector('[data-ct-objective],[data-testid="game-objective"],[class^="objective"],[class^="gameDescription"]'));
        const type=/\b(?:find|pick|click|select|choose|catch|target|spot)\s+(?:all\s+)?(?:the\s+)?(cats|dogs)\b/i.exec(objective)?.[1]?.toLowerCase();
        if (type) for (const node of board.querySelectorAll('[data-ct-animal],button img,[class^="cell"] img')) {
          const actual=(node.dataset.ctAnimal||node.alt||'').trim().toLowerCase().replace(/s$/,'');
          if (visible(node)&&actual===type.slice(0,-1)) desired.add(node);
        }
      }
      if (game.kind==='wreath') {
        board.setAttribute('data-slink-town-wreath','');
        for (const node of board.querySelectorAll('[data-ct-target="valid"],[data-testid="wreath-decoration"],button[aria-label]:has(img)')) {
          if (visible(node)) desired.add(node);
        }
      }
      for (const node of targets) if (!desired.has(node)) {node.removeAttribute('data-slink-town-target');targets.delete(node);}
      for (const node of desired) if (!targets.has(node)) {node.setAttribute('data-slink-town-target','');targets.add(node);}
    }

    function scanGames() {
      const game=gameFor(root,visible);
      const enabled=game&&settings.games[game.kind];
      if (!enabled||game.node!==gameNode||game.kind!==gameKind) {
        cleanTargets();helper?.remove();helper=null;manual=[];lastPuzzle='';
        gameNode=enabled?game.node:null;gameKind=enabled?game.kind:null;
      }
      if (!enabled) return;
      if (game.kind==='chest') {
        const alphabet=T.digits(game.node.dataset.digits)||T.HISTORICAL_DIGITS;
        showPuzzle(game,{history:chestHistory(game.node,visible),alphabet});
      } else if (game.kind==='word') {
        const word=game.node.querySelector('[data-ct-scramble],[data-testid="scrambled-word"],[class^="scrambledWord"]');
        showPuzzle(game,{word:visible(word)?text(word):''});
      } else if (game.kind==='hangman') {
        const sample=selector=>{
          const node=game.node.querySelector(selector);
          return visible(node)?text(node):'';
        };
        showPuzzle(game,{pattern:sample('[data-ct-pattern],[data-testid="hangman-pattern"]'),
          wrong:sample('[data-ct-wrong],[data-testid="wrong-letters"]'),attempted:sample('[data-ct-tried],[data-testid="guessed-letters"]')});
      } else if (game.kind==='garland') {
        garland||=global.SLINK_CHRISTMAS_GARLAND_UI?.create(game.node,{visible,element});
        garland?.update();
      } else markTargets(game);
    }

    function activeMiniGame() {
      if (!root) return false;
      if (gameFor(root,visible)) return true;
      return [...root.querySelectorAll('[class^="ctMiniGameWrapper"],[data-ct-game]')].some(visible);
    }

    function scanRewards() {
      if (!interaction) return;
      const current=new Set();
      for (const node of root.querySelectorAll(rewardSelector)) {
        const collectibles=settings.collection?collectibleRewards(node,visible):[];
        const data=visible(node)?readReward(node,visible):null;
        if (!data&&!collectibles.length) {rewardSeen.delete(node);continue;}
        const identity=JSON.stringify([node.dataset.rewardId||'',data,collectibles]);
        current.add(identity);
        if (rewardSeen.get(node)===identity||interaction.before.has(identity)||interaction.recorded.has(identity)) continue;
        interaction.recorded.add(identity);
        rewardSeen.set(node,identity);
        const nativeId=node.dataset.rewardId;
        const stableId=/^[a-z0-9:_-]{1,110}$/i.test(nativeId||'')?'native:'+nativeId:
          interaction.id+':'+interaction.recorded.size;
        if (collectibles.length) options.collection?.({owned:collectibles,acquired:collectibles});
        if (data&&(settings.earnings||settings.daily)) options.reward({...data,id:stableId,at:Date.now(),mapId:map?.dataset.mapId||root.dataset.mapId||''});
      }
      // A result that visibly clears before being shown again may represent a new action.
      for (const identity of interaction.before) if (!current.has(identity)) interaction.before.delete(identity);
    }

    function scan() {
      frame=0;
      if (!ready()||!root?.isConnected) {clear();return;}
      if (gameDirty) {
        scanGames();scanRewards();
        const balances=balance(root,visible),signature=JSON.stringify(balances);
        if (signature!==lastBalances) {lastBalances=signature;options.balances?.(balances);}
        const collection=settings.collection?readCollection(root,visible):null;
        if (collection&&Object.values(collection).some(rows=>rows.length)) {
          const evidence=JSON.stringify(collection);
          if (evidence!==lastCollection) {lastCollection=evidence;options.collection?.(collection);}
        }
        gameDirty=false;
      }
      if (mapDirty) {mapDirty=false;scanMap();}
    }

    function schedule() {
      if (!frame) frame=global.requestAnimationFrame(scan);
    }

    function engage(event) {
      if (!event.isTrusted||!ready()) return;
      if (event.target.closest?.('.slink-town-navigation')) return;
      const next=doc.querySelector(rootSelector)||doc.querySelector(mapSelector)?.parentElement;
      if (!visible(next)||!next.contains(event.target)) return;
      global.clearTimeout(idle);idle=global.setTimeout(clear,30_000);
      if (event.target.closest?.('.slink-town-panel')) return;
      if (next!==root) {
        clear();root=next;
        idle=global.setTimeout(clear,30_000);
        style=element('style',STYLE);doc.head.append(style);
        observer||=new global.MutationObserver(records=>{
          if (!ready()) {clear();return;}
          let changed=false;
          for (const record of records) changed=scopedChanges(record)||changed;
          if (changed) schedule();
        });
        observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,
          attributeFilter:['class','style','src','alt','title','aria-label','aria-hidden','hidden','data-x','data-y','data-map-id',
            'data-ct-object','data-object-id','data-feedback','data-reward-id','data-source','data-quantity','data-activity',
            'data-coupons','data-bucks','data-ct-target','data-ct-animal','data-ct-game','data-position-x','data-position-y',
            'data-rotation','data-garland-rotation','data-garland-end','data-garland-tile','data-owned','data-ct-owned',
            'data-ornament-id','data-collectible-id','data-price','data-available']});
        fullScan=true;gameDirty=true;mapDirty=true;
      }
      const before=new Set();
      for (const node of root.querySelectorAll(rewardSelector)) {
        if (!visible(node)) continue;
        const reward=readReward(node,visible);
        const collectibles=settings.collection?collectibleRewards(node,visible):[];
        if (reward||collectibles.length) before.add(JSON.stringify([node.dataset.rewardId||'',reward,collectibles]));
      }
      interaction={id:global.crypto.randomUUID(),before,recorded:new Set()};
      mapDirty=true;
      schedule();
    }

    doc.addEventListener('click',engage,{capture:true,signal:listen.signal});
    doc.addEventListener('keydown',engage,{capture:true,signal:listen.signal});
    doc.addEventListener('scroll',()=>{if (root&&ready()) {mapDirty=true;schedule();}},
      {capture:true,passive:true,signal:listen.signal});
    return Object.freeze({
      sync(active,next){
        started=active;settings=next;
        syncNavigation();
        if (!ready()) {if (root) clear();return;}
        if (root) {fullScan=true;gameDirty=true;mapDirty=true;schedule();}
      },
      allowReactions:()=>!activeMiniGame(),
      suspend(){clearNavigation();clear();},
      stop(){started=false;listen.abort();clearNavigation();clear();}
    });
  }

  global.SLINK_CHRISTMAS_TOWN_UI=Object.freeze({create,objectInfo,chestHistory,gameFor,readReward,readCollection});
})(globalThis);
