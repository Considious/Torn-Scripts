(function installChristmasUi(global) {
  'use strict';
  const C=global.SLINK_CHRISTMAS;
  const T=global.SLINK_CHRISTMAS_TOWN;
  const L=global.SLINK_CHRISTMAS_COLLECTION;
  const SECTIONS=T?['Overview','Christmas Town','Mini-Games',...(L?['Collection','Map Guides','Bucks Planner']:[]),'Earnings','Duke’s Dump','Settings']:
    ['Overview','Earnings','Duke’s Dump','Settings'];
  const searchControl='a[href*="step=search"],button[data-action="search"]';
  const pickupControl='a[href*="step=pickUp"],button[data-action="pickUp"]';
  const nativeMain='#mainContainer,.content-wrapper[role="main"],#mainwrap';

  function nativeStep(control, step) {
    if (control?.matches('button')) return control.dataset.action===step;
    if (!control?.href) return false;
    const url=new URL(control.href);
    return url.origin===global.location.origin&&url.pathname==='/dump.php'&&
      url.searchParams.get('step')?.toLowerCase()===step.toLowerCase();
  }

  function dumpResult(root, visible) {
    const pickup=Array.from(root.querySelectorAll(pickupControl)).find(el=>visible(el)&&nativeStep(el,'pickUp'));
    if (!pickup) return null;
    for (let parent=pickup.parentElement;parent&&root.contains(parent);parent=parent.parentElement) {
      const items=Array.from(parent.querySelectorAll('img[src*="images/items/"]')).filter(visible);
      if (items.length>1) return null;
      if (items.length===1) {
        const image=items[0],id=new URL(image.src).pathname.match(/^\/images\/items\/(\d+)\//)?.[1];
        return id?{pickup,image,itemId:id,itemName:String(image.alt||'').trim()}:null;
      }
      if (parent===root) break;
    }
    return null;
  }

  function create(options) {
    const doc=options.document||global.document;
    let state=null, panel=null, tab='Overview', selectedYear=null, pending=null, observer=null;
    let listener=null, expiry=null, boundary=null, status='', dead=false, busy=false, readSequence=0;
    let townBalances={},writeQueue=Promise.resolve();
    let townEntryAnnounced=false;
    let collectionFilter='all',mapFilter='all',collectionKind='all',collectionMap='all';
    const node=(tag,text,attrs={})=>{
      const element=doc.createElement(tag);
      if (text!==undefined) element.textContent=text;
      for (const [name,value] of Object.entries(attrs)) element.setAttribute(name,value);
      return element;
    };
    const monthDay=time=>new Intl.DateTimeFormat(undefined,{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'}).format(time)+' TCT';
    const calendar=()=>options.calendar();
    const isDump=()=>global.location?.pathname==='/dump.php'&&global.location.hostname==='www.torn.com';
    const isTown=()=>global.location?.pathname==='/christmas_town.php'&&global.location.hostname==='www.torn.com';
    const eligible=()=>!dead&&options.active()&&!doc.hidden&&doc.hasFocus();
    const dumpWindow=now=>C.activeWindow(calendar(),'dump',now,state?.settings.manualDump);
    const canTrack=()=>options.collect&&eligible()&&isDump()&&state?.settings.enabled&&state.settings.dump&&Boolean(dumpWindow(Date.now()));
    const visible=element=>element.isConnected&&element.getClientRects().length&&
      !element.closest('[hidden],[aria-hidden="true"]')&&global.getComputedStyle(element).visibility==='visible';
    const town=options.collect&&isTown()?global.SLINK_CHRISTMAS_TOWN_UI?.create({
      document:doc,active:eligible,calendar,sound:options.sound,react:options.react,
      companions:()=>state?.settings.companions,
      balances:value=>{townBalances=value; if (tab==='Overview'||tab==='Bucks Planner') render();},
      reward:entry=>command({type:'town-rewards',...entry}),
      collection:reading=>command({type:'collection-observe',reading,at:Date.now()})
    }):null;

    function cancelSearch() {
      pending=null;
      observer?.disconnect();
      global.clearTimeout(expiry);expiry=null;
    }

    function suspend() {
      listener?.abort();listener=null;
      global.clearTimeout(boundary);boundary=null;
      cancelSearch();
    }

    function showStatus(text) {
      status=text;
      const output=panel?.querySelector('[data-christmas-status]');
      if (output) output.textContent=text;
    }

    async function command(input) {
      const write=async()=>{
        if (dead) return;
        busy=true;
        try {
          readSequence++;
          const result=await options.change(input);
          if (dead) return;
          if (result.duplicate&&input.type==='collection-observe') return;
          state=C.history(result.state);
          if (eligible()&&town?.allowReactions()!==false) {
            const fallback=C.reaction(result.record,state.settings);
            const signals=result.signals||(fallback?[fallback]:[]);
            for (const signal of signals) if (options.react?.(signal)) break;
          }
          if (input.type!=='collection-observe') showStatus(result.duplicate?'Already recorded.':input.type==='record'?
            'Dump search recorded.':input.type==='town-rewards'?'Christmas Town results recorded.':'Saved.');
          if (input.type==='settings') sync();
          if (input.type!=='collection-observe'||['Collection','Map Guides','Bucks Planner'].includes(tab)) render();
        } catch (error) { if (!dead) showStatus(error.message||String(error)); }
        finally { busy=false; }
      };
      writeQueue=writeQueue.then(write);
      await writeQueue;
    }

    function record(item={}, id=global.crypto.randomUUID(), at=Date.now(), confirmed=false) {
      if (canTrack()) void command({type:'record',source:'dump',id,at,itemId:item.itemId,itemName:item.itemName,confirmed});
    }

    function inspect() {
      if (!pending||!canTrack()||!pending.root.isConnected) { cancelSearch();return; }
      const result=dumpResult(pending.root,visible);
      if (!result) { pending.transition=true;return; }
      if (!pending.transition&&result.pickup===pending.before?.pickup&&result.image===pending.before?.image&&
          result.itemId===pending.before?.itemId) return;
      const action=pending;cancelSearch();
      record(result,action.id,action.at,true);
    }

    function onSearch(event) {
      const control=event.target.closest?.(searchControl);
      if (!event.isTrusted||!control||!nativeStep(control,'search')||!canTrack()||busy) return;
      const root=control.closest('.dump.search-block')||control.closest(nativeMain);
      if (!root||!visible(control)) return;
      cancelSearch();
      pending={root,id:global.crypto.randomUUID(),at:Date.now(),before:dumpResult(root,visible),transition:false};
      observer||=new global.MutationObserver(inspect);
      observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href','hidden','aria-hidden','style','class']});
      expiry=global.setTimeout(cancelSearch,25_000);
    }

    function sync() {
      town?.sync(eligible()&&state?.settings.enabled,state?.settings.town);
      global.clearTimeout(boundary);boundary=null;
      if (!canTrack()) {
        suspend();
      } else if (!listener) {
        listener=new AbortController();
        doc.addEventListener('click',onSearch,{capture:true,signal:listener.signal});
      }
      if (!eligible()||!state?.settings.enabled) return;
      const source=isDump()&&state.settings.dump?'dump':isTown()&&state.settings.town?.enabled?'town':null;
      if (!source) return;
      const now=Date.now(),event=C.windowFor(calendar(),source,now,state.settings.manualDump);
      if(source==='town'&&town&&state.settings.companions&&!townEntryAnnounced&&event?.startAt<=now&&now<event.endAt){
        townEntryAnnounced=true;
        options.react?.(C.signal('town-entry',global.crypto.randomUUID()));
      }
      const next=event&&(event.startAt>now?event.startAt:event.endAt);
      if (next>now&&next-now<2_147_000_000) boundary=global.setTimeout(()=>{sync();render();},next-now);
    }

    async function refresh() {
      const sequence=++readSequence;
      try {
        const snapshot=await options.load();
        if (dead||sequence!==readSequence) return;
        state=C.history(snapshot);sync();render();
      } catch (error) { if (sequence===readSequence&&!dead) showStatus(error.message||String(error)); }
    }

    function totals(container, label, values, rates=false, townOnly=false) {
      const priced=C.money(values.value)+(values.unpriced?' + '+values.unpriced+' unpriced':'');
      const text=townOnly?[values.items+' items',priced+' estimated']:
        [values.searches+' searches',values.energy+' energy',values.items+' finds',priced+' estimated'];
      if (rates) {
        if (values.searches&&!values.unpriced) text.push(C.money(values.value/values.searches)+' per search');
        if (values.energy&&!values.unpriced) text.push(C.money(values.value/values.energy)+' per energy');
        text.push(values.valuable+' valuable finds');
        if (values.top) text.push('Best priced find: '+values.top.itemName+' ('+C.money(values.top.value)+')');
      }
      container.append(node('h4',label),node('p',text.join(' · ')));
    }

    function action(label,run) {
      const button=node('button',label,{type:'button'});
      button.addEventListener('click',run);
      return button;
    }
    function field(form,label,control) {
      const wrapper=node('label',label+' ');wrapper.append(control);form.append(wrapper);
      return control;
    }
    function form(contents) {
      const element=node('form');
      element.addEventListener('submit',event=>{event.preventDefault();contents();});
      return element;
    }
    function switchField(parent,key,label,nested) {
      const input=node('input',undefined,{type:'checkbox',role:'switch'});
      const read=()=>nested?state.settings.town[nested][key]:state.settings[key];
      input.checked=read();
      field(parent,label,input);
      global.SLINK_TORN_COMPONENTS?.switchRow(input.parentElement,input);
      input.addEventListener('change',()=>{
        const checked=input.checked;
        input.checked=read();
        const patch=nested?{town:{[nested]:{...state.settings.town[nested],[key]:checked}}}:{[key]:checked};
        void command({type:'settings',patch});
      });
    }

    function townSwitch(parent,key,label) {
      const input=node('input',undefined,{type:'checkbox',role:'switch'});
      field(parent,label,input);input.checked=state.settings.town[key];
      global.SLINK_TORN_COMPONENTS?.switchRow(input.parentElement,input);
      input.addEventListener('change',()=>{
        const checked=input.checked;
        input.checked=state.settings.town[key];
        void command({type:'settings',patch:{town:{[key]:checked}}});
      });
    }

    function renderSettings(container) {
      for (const [key,label] of [['enabled','Enable Christmas helpers'],['overview','Show seasonal overview'],
        ['dump','Track Dump searches'],['companions','React to valuable finds with the Christmas companion']]) {
        switchField(container,key,label);
      }
      if (T) for (const [key,label] of [['enabled','Enable Christmas Town helpers'],['daily','Track daily Town activities'],
        ['earnings','Track Christmas Town earnings'],['collection','Read visible collection and shop information']]) townSwitch(container,key,label);
      const manual=state.settings.manualDump;
      const save=form(()=>{
        if (Boolean(start.value)!==Boolean(end.value)) {showStatus('Enter both giveaway dates in Torn City Time.');return;}
        const manualDump=start.value?{startAt:Date.parse(start.value+'Z'),endAt:Date.parse(end.value+'Z'),
          item:item.value,forum:forum.value}:null;
        if (manualDump&&!C.settings({manualDump}).manualDump) {showStatus('Enter a giveaway window of up to 31 days.');return;}
        void command({type:'settings',patch:{valuable:Number(threshold.value),manualDump}});
      });
      const threshold=field(save,'Valuable find threshold',node('input',undefined,{type:'number',min:0,step:1,required:''}));
      threshold.value=state.settings.valuable;
      save.append(node('h4','Manual giveaway details'),node('p','A published Torn calendar window takes priority. Verify manual dates against the official announcement.'));
      const start=field(save,'Starts (TCT)',node('input',undefined,{type:'datetime-local'}));
      const end=field(save,'Ends (TCT)',node('input',undefined,{type:'datetime-local'}));
      const item=field(save,'Announced item',node('input',undefined,{maxlength:120}));
      const forum=field(save,'Torn forum announcement',node('input',undefined,{type:'url'}));
      if (manual) {
        start.value=new Date(manual.startAt).toISOString().slice(0,16);
        end.value=new Date(manual.endAt).toISOString().slice(0,16);
        item.value=manual.item||'';forum.value=manual.forum||'';
      }
      save.append(node('button','Save giveaway details',{type:'submit'}));
      container.append(save);
    }

    function renderDump(container, event, stats) {
      container.append(node('a','Open the Dump',{href:'https://www.torn.com/dump.php'}));
      container.append(node('p',windowText(event)));
      container.append(node('p',event?.origin==='manual'?'Manually configured giveaway details.':'Giveaway details come from the Torn calendar when published.'));
      const manual=state.settings.manualDump;
      if (event?.origin==='manual') {
        if (manual.item) container.append(node('p','Announced item: '+manual.item));
        if (manual.forum) container.append(node('a','Open the announcement',{href:manual.forum}));
      }
      totals(container,'Current session',stats.session,true);
      totals(container,'Today (TCT)',stats.today);
      totals(container,'Selected season',stats.season);
      container.append(action('Reset session',()=>void command({type:'reset'})));
      container.append(action('Copy session summary',()=>{
        const t=stats.session;
        const summary='Duke’s Dump · '+t.searches+' searches · '+t.energy+' energy · '+t.items+
          ' finds · '+C.money(t.value)+' estimated'+(t.unpriced?' · '+t.unpriced+' unpriced':'');
        Promise.resolve().then(()=>options.copy(summary)).then(copied=>{
          if (copied===false) throw Error();
          showStatus('Session summary copied.');
        })
          .catch(()=>showStatus('Could not copy the session summary.'));
      }));
      if (canTrack()) {
        const manualLog=form(()=>{cancelSearch();record({itemName:name.value.trim()});});
        manualLog.append(node('p','Record a completed search manually if SLINK missed it. Leave the item blank for a confirmed search with no find.'));
        const name=field(manualLog,'Item found',node('input',undefined,{maxlength:120}));
        manualLog.append(node('button','Record search',{type:'submit'}));
        container.append(manualLog);
      }
    }

    function windowText(event) {
      if (!event) return 'Schedule not published';
      return monthDay(event.startAt)+' – '+monthDay(event.endAt)+(event.origin==='manual'?' (manual)':'');
    }

    function townPanel(section,event) {
      section.append(node('a','Open Christmas Town',{href:'https://www.torn.com/christmas_town.php'}),
        node('p',windowText(event)));
      for (const [key,label] of [['nearby','Show nearby objects'],['coordinates','Show available coordinates'],
        ['accessibleNavigation','Accessible map summary'],
        ['expand','Expand map height'],['contrast','High-contrast highlights'],['compact','Compact nearby panel']]) {
        townSwitch(section,key,label);
      }
      const dimensions=form(()=>void command({type:'settings',patch:{town:{zoom:Number(zoom.value),outline:Number(outline.value)}}}));
      const zoom=field(dimensions,'Map zoom (%)',node('input',undefined,{type:'number',min:80,max:125,required:''}));
      const outline=field(dimensions,'Outline width (px)',node('input',undefined,{type:'number',min:1,max:5,required:''}));
      zoom.value=state.settings.town.zoom;outline.value=state.settings.town.outline;
      dimensions.append(node('button','Save map appearance',{type:'submit'}));section.append(dimensions);
      section.append(action('Reset map appearance',()=>void command({type:'settings',
        patch:{town:{expand:false,contrast:false,compact:false,zoom:100,outline:2}}})));
      section.append(node('h4','Highlight visible objects'));
      for (const [key,label] of Object.entries(T.OBJECTS)) switchField(section,key,label,'objects');
      section.append(node('h4','Discovery notifications'));
      for (const [key,label] of [['common','Common objects'],['rare','Rare objects'],['sound','Sound'],['vibration','Vibration'],
        ['alert','On-page discovery alert']]) townSwitch(section,key,label);
      if (town&&C.activeWindow(calendar(),'town',Date.now())&&state.settings.enabled&&state.settings.town.earnings) manualReward(section);
    }

    function manualReward(section) {
      const save=form(()=>void command({type:'town-rewards',origin:source.value,id:global.crypto.randomUUID(),at:Date.now(),
        items:[{itemName:name.value,quantity:Number(quantity.value)}]}));
      save.append(node('h4','Record a missed reward'));
      const source=field(save,'Source',node('select'));
      for (const [key,label] of Object.entries(T.SEARCHABLE_SOURCES)) source.append(node('option',label,{value:key}));
      const name=field(save,'Item name',node('input',undefined,{required:'',maxlength:120}));
      const quantity=field(save,'Quantity',node('input',undefined,{type:'number',min:1,max:10000,required:''}));
      quantity.value='1';save.append(node('button','Record reward',{type:'submit'}));section.append(save);
    }

    function dailyPanel(section,event,stats) {
      if (!state.settings.town.daily) return;
      section.append(node('h4','Daily progress (TCT)'));
      const canMark=C.activeWindow(calendar(),'town',Date.now())&&state.settings.enabled&&state.settings.town.enabled;
      for (const [activity,label] of Object.entries(T.ACTIVITIES)) {
        const completion=stats.completed[activity];
        const row=node('p',label+' · '+(completion==='observed'?'Complete':completion==='manual'?'Complete (manual)':'Not recorded')+' ');
        if (canMark&&event&&completion!=='observed') row.append(action((completion?'Clear ':'Mark complete: ')+label,
          ()=>void command({type:'town-daily',activity,complete:completion?null:true,at:Date.now()})));
        section.append(row);
      }
      const {bucks,coupons,spawn,speed}=townBalances;
      const display=value=>value===undefined?'Unknown':value.toLocaleString();
      const recorded=stats.couponsToday;
      section.append(node('p','Prize coupons recorded today: '+(recorded?recorded+' / '+T.COUPON_LIMIT:'Not recorded')),
        node('p','Available prize coupons: '+display(coupons)+' · Christmas Bucks: '+display(bucks)),
        node('p','Spawn bonus: '+(spawn===undefined?'Unknown':spawn+'%')+' · Movement bonus: '+(speed===undefined?'Unknown':speed+'%')),
        node('p','Today’s priced Town loot: '+C.money(stats.today.value)+(stats.today.unpriced?' + '+stats.today.unpriced+' unpriced':'')));
    }

    function panelSelect(section,label,choices,current,set) {
      const picker=field(section,label,node('select'));
      picker.dataset.christmasFilter=label;
      for (const [value,title] of choices) picker.append(node('option',title,{value}));
      picker.value=current;
      picker.addEventListener('change',()=>{
        set(picker.value);render();
        [...panel.querySelectorAll('[data-christmas-filter]')].find(next=>next.dataset.christmasFilter===label)?.focus();
      });
      return picker;
    }

    const collectionEdit=(kind,id,value)=>void command({type:'collection-edit',action:kind,id,value});
    const currentSeen=(entry,eventYear,running)=>entry===eventYear&&Boolean(running);
    function availability(seen,year,running) {
      return currentSeen(seen,year,running)?'Seen this season':seen?'Last seen in '+seen:'Current availability unverified';
    }
    function collectionPanel(section,year,running) {
      const book=state.settings.collection,summary=L.completion(book);
      section.append(node('p',summary.owned+' / '+summary.total+' documented collectibles owned'),
        node('p','Documented bonuses from recorded ownership · +'+summary.spawn+'% item spawn · +'+summary.speed+'% walking speed'),
        node('a','Collection reference',{href:L.WIKI+'#Ornaments'}));
      panelSelect(section,'Ownership filter',[['all','All'],['owned','Owned'],['missing','Marked missing'],
        ['unknown','Unverified ownership'],['available','Seen this season'],['shop','Purchasable']],collectionFilter,value=>{collectionFilter=value;});
      panelSelect(section,'Collectible type',[['all','All types'],['globe','Map and snow globe rewards'],['ornament','Spawn ornaments'],
        ['speed','Speed ornaments'],['gift','Gift shop']],collectionKind,value=>{collectionKind=value;});
      panelSelect(section,'Collectible map',[['all','All maps'],...L.MAPS.filter(map=>map.globeId).map(map=>[map.id,map.name])],
        collectionMap,value=>{collectionMap=value;});
      const matches=L.CATALOG.filter(item=>{
        if (collectionKind!=='all'&&item.kind!==collectionKind) return false;
        if (collectionMap!=='all'&&item.map!==collectionMap) return false;
        const saved=book.owned[item.id]?.status||'unknown';
        const seen=book.available[item.id];
        return collectionFilter==='all'||collectionFilter==='shop'&&Number.isInteger(item.cost)||
          collectionFilter==='available'&&currentSeen(seen,year,running)||collectionFilter===saved;
      });
      if (!matches.length) {section.append(node('p','No matching collectibles.'));return;}
      const listing=node('ul');
      for (const item of matches) {
        const saved=book.owned[item.id],seen=book.available[item.id];
        const row=node('li'),map=L.MAPS.find(entry=>entry.id===item.map);
        row.append(node('strong',item.name),
          node('p',[item.spawn?('+'+item.spawn+'% item spawn'):null,item.speed?('+'+item.speed+'% walking speed'):null,
            item.method,map?.name,availability(seen,year,running),saved?.first?'First recorded owned in '+saved.first:null].filter(Boolean).join(' · ')));
        if (map) row.append(node('a','Walkthrough for '+map.name,{href:map.guide}));
        const select=field(row,'Ownership for '+item.name,node('select'));
        for (const [value,title] of [['unknown','Unverified'],['owned','Owned'],['missing','Missing']]) {
          select.append(node('option',title,{value}));
        }
        select.value=saved?.status||'unknown';
        select.addEventListener('change',()=>collectionEdit('ownership',item.id,select.value));
        listing.append(row);
      }
      section.append(listing);
    }

    function guidePanel(section,year,running) {
      const book=state.settings.collection;
      section.append(node('a','Browse Torn’s current map list',{href:L.MAPS_URL}),
        node('a','Community walkthrough index',{href:L.WALKTHROUGHS}));
      panelSelect(section,'Map filter',[['all','All maps'],['favorites','Favorites'],['globes','Snow globe maps'],
        ['loot','Loot routes'],['minigames','Mini-game maps'],['adventure','Puzzle and adventure'],['beginner','Beginner-friendly'],
        ['available','Seen this season']],mapFilter,value=>{mapFilter=value;});
      const maps=L.MAPS.filter(map=>mapFilter==='all'||mapFilter==='favorites'&&book.favorites.includes(map.id)||
        mapFilter==='available'&&currentSeen(book.maps[map.id],year,running)||map.categories.includes(mapFilter));
      if (!maps.length) {section.append(node('p','No matching maps.'));return;}
      const list=node('ul');
      for (const map of maps) {
        const selected=book.favorites.includes(map.id),row=node('li');
        row.append(node('strong',map.name),node('p',[map.creator,map.globe?map.globe+' Snow Globe':null,map.difficulty,
          ...map.npcs,...map.activities,map.retired&&!book.maps[map.id]?'Historically unavailable':availability(book.maps[map.id],year,running),
          'Reference checked '+map.evidenceDate].filter(Boolean).join(' · ')));
        if (map.link) row.append(node('a','Open '+map.name,{href:map.link}));
        row.append(node('a','Open walkthrough',{href:map.guide}),action((selected?'Remove favorite: ':'Favorite: ')+map.name,
          ()=>collectionEdit('favorite',map.id,!selected)));
        list.append(row);
      }
      section.append(list);
    }

    function plannerPanel(section,year) {
      const book=state.settings.collection,plan=L.plan(book,year,townBalances.bucks);
      const formNode=form(()=>collectionEdit('balance',null,balance.value===''?null:Number(balance.value)));
      const balance=field(formNode,'Manual Christmas Bucks balance',node('input',undefined,{type:'number',min:0,max:1000000}));
      balance.value=book.balance??'';
      formNode.append(node('button','Save balance',{type:'submit'}));
      section.append(node('p','Available Bucks · '+(plan.balance===null?'Unknown':plan.balance.toLocaleString())+
        (townBalances.bucks===undefined?'':' (visible in Torn)')),formNode,
        node('p','Selected goal cost · '+plan.cost.toLocaleString()+(plan.estimated?' (includes historical prices)':'')),
        node('p','After purchase · '+(plan.remaining===null?'Unknown':plan.remaining.toLocaleString())+
          ' · Bucks still needed · '+(plan.needed===null?'Unknown':plan.needed.toLocaleString())),
        node('p','Documented walking speed gain · +'+plan.speed+'% · Projected total +'+(plan.speed+L.completion(book).speed)+'%'),
        node('a','Historical shop prices',{href:L.WIKI+'#Shops'}));
      const list=node('ul');
      for (const item of L.CATALOG.filter(item=>Number.isInteger(item.cost))) {
        const quote=L.price(item,book,year),row=node('li'),input=node('input',undefined,{type:'checkbox'});
        const owned=book.owned[item.id]?.status==='owned';
        input.disabled=owned;
        input.checked=!owned&&book.goals.includes(item.id);
        field(row,item.name,input);
        input.addEventListener('change',()=>collectionEdit('goal',item.id,input.checked));
        row.append(node('p',quote.cost+' Bucks · '+(quote.current?'Observed this season':'Historical price')+
          (item.speed?' · +'+item.speed+'% walking speed':'')+(owned?' · Owned':' · '+(book.owned[item.id]?.status==='missing'?'Missing':'Ownership unverified'))));
        list.append(row);
      }
      section.append(list);
    }

    function render() {
      if (!panel||dead) return;
      const focused=panel.contains(doc.activeElement)?doc.activeElement?.dataset?.christmasTab:null;
      panel.replaceChildren(node('h3','Christmas'));
      const navigation=node('nav',undefined,{'aria-label':'Christmas sections'});
      for (const name of SECTIONS) {
        const button=action(name,()=>{tab=name;render();});
        button.dataset.christmasTab=name;
        button.setAttribute('aria-pressed',String(name===tab));
        navigation.append(button);
      }
      panel.append(navigation,node('div',status,{role:'status','data-christmas-status':''}));
      if (focused) Array.from(navigation.children).find(button=>button.dataset.christmasTab===focused)?.focus();
      if (!state) { if (!status) panel.append(node('p','Loading Christmas settings…'));return; }
      const now=Date.now(),currentYear=C.year(now);
      const runningTown=T?C.activeWindow(calendar(),'town',now):null;
      const townYear=runningTown?C.year(runningTown.startAt):currentYear;
      const years=[...new Set([currentYear,townYear,...state.records.map(record=>record.year)])].sort((a,b)=>b-a);
      const eventYear=years.includes(selectedYear)?selectedYear:townYear;
      const stats=C.summarizeDump(state,eventYear,now);
      const dump=C.windowFor(calendar(),'dump',now,state.settings.manualDump);
      const townEvent=C.windowFor(calendar(),'town',now);
      const townStats=T?C.summarizeTown(state,tab==='Overview'?townYear:eventYear,now):null;
      const section=node('section',undefined,{'aria-label':tab});panel.append(section);
      if (tab==='Settings') {renderSettings(section);return;}
      if (tab==='Collection') {collectionPanel(section,townYear,runningTown);return;}
      if (tab==='Map Guides') {guidePanel(section,townYear,runningTown);return;}
      if (tab==='Bucks Planner') {plannerPanel(section,townYear);return;}
      if (tab==='Christmas Town') {townPanel(section,townEvent);return;}
      if (tab==='Mini-Games') {
        for (const [key,label] of Object.entries(T.GAMES)) switchField(section,key,label,'games');
        return;
      }
      if (tab==='Overview') {
        if (!state.settings.overview) {section.append(node('p','The seasonal overview is disabled in Christmas settings.'));return;}
        section.append(node('p','Christmas Town · '+windowText(townEvent)),node('a','Christmas Town guide',{href:C.GUIDE}),
          node('p','Duke’s Dump · '+windowText(dump)),node('a','Duke’s Dump guide',{href:C.DUMP_GUIDE}));
        if (townStats) dailyPanel(section,townEvent,townStats);
        return;
      }
      const season=field(section,'Season',node('select'));
      for (const value of years) season.append(node('option',value,{value}));
      season.value=String(eventYear);
      season.addEventListener('change',()=>{selectedYear=Number(season.value);render();});
      if (tab==='Earnings') {
        if (townStats) {
          totals(section,'Christmas Town estimated loot',townStats.season,false,true);
          totals(section,'Today’s Christmas Town loot (TCT)',townStats.today,false,true);
          for (const [source,label] of Object.entries(T.SEARCHABLE_SOURCES)) {
            const result=townStats.sources[source];
            if (result.items) totals(section,label,result,false,true);
          }
          const metrics=townStats.amounts;
          section.append(node('p','Coupons earned: '+metrics.coupons+' · Bucks earned: '+metrics.bucks+
            ' · Keys found: '+metrics.keysFound+' · Keys used: '+metrics.keysUsed+
            ' · Chests opened: '+metrics.opened+' · Combination failures: '+metrics.failed));
          if (townStats.season.top) section.append(node('p','Best Town find: '+townStats.season.top.itemName+' · '+C.money(townStats.season.top.value)));
          const previousYear=years.find(value=>value<eventYear);
          if (previousYear!==undefined) {
            const previous=C.summarizeTown(state,previousYear,now).season;
            section.append(node('p',previousYear+' priced Town loot: '+C.money(previous.value)+
              (previous.unpriced?' + '+previous.unpriced+' unpriced':'')));
          }
          const quantities=new Map();
          for (const row of townStats.rows) if (row.quantity) {
            const key=row.itemId||row.itemName;
            const item=quantities.get(key)||{name:row.itemName,quantity:0};
            item.quantity+=row.quantity;quantities.set(key,item);
          }
          if (quantities.size) {
            const details=node('details'),list=node('ul');
            details.append(node('summary','Town item quantities'),list);
            for (const item of [...quantities.values()].sort((a,b)=>b.quantity-a.quantity||a.name.localeCompare(b.name))) {
              list.append(node('li',item.name+' × '+item.quantity));
            }
            section.append(details);
          }
        }
        totals(section,'Duke’s Dump estimated finds',stats.season,true);
        const recent=state.records.filter(row=>row.year===eventYear&&row.quantity).slice(-12).reverse();
        if (recent.length) {
          const list=node('ul');
          for (const row of recent) list.append(node('li',row.itemName+' × '+row.quantity+' · '+
            (row.value===null?'Unpriced':C.money(row.value))+' · '+monthDay(row.at)));
          section.append(node('h4','Recent finds'),list);
        }
        return;
      }
      renderDump(section,dump,stats);
    }

    const lifecycle=new AbortController();
    const stop=()=>{dead=true;lifecycle.abort();suspend();town?.stop();};
    options.signal?.addEventListener('abort',stop,{once:true,signal:lifecycle.signal});
    if (options.collect) {
      for (const event of ['focus','blur','popstate','hashchange','pageshow','pagehide']) {
        global.addEventListener(event,event==='pagehide'?()=>{suspend();town?.suspend();}:sync,{signal:lifecycle.signal});
      }
      doc.addEventListener('visibilitychange',sync,{signal:lifecycle.signal});
    }
    return Object.freeze({
      mount(next){if (panel!==next) {panel=next;render();} if (!state&&!status) void refresh();},
      refresh,
      sync,
      render,
      stop
    });
  }
  global.SLINK_CHRISTMAS_UI=Object.freeze({create,dumpResult});
})(globalThis);
