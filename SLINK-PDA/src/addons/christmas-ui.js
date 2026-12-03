(function installChristmasUi(global) {
  'use strict';
  const C=global.SLINK_CHRISTMAS;
  const SECTIONS=['Overview','Earnings','Duke’s Dump','Settings'];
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
      const items=Array.from(parent.querySelectorAll('img[src*="/images/items/"]')).filter(visible);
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
    const node=(tag,text,attrs={})=>{
      const element=doc.createElement(tag);
      if (text!==undefined) element.textContent=text;
      for (const [name,value] of Object.entries(attrs)) element.setAttribute(name,value);
      return element;
    };
    const monthDay=time=>new Intl.DateTimeFormat(undefined,{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'}).format(time)+' TCT';
    const calendar=()=>options.calendar();
    const isDump=()=>global.location?.pathname==='/dump.php'&&global.location.hostname==='www.torn.com';
    const eligible=()=>!dead&&options.active()&&!doc.hidden&&doc.hasFocus();
    const dumpWindow=now=>C.activeWindow(calendar(),'dump',now,state?.settings.manualDump);
    const canTrack=()=>options.collect&&eligible()&&isDump()&&state?.settings.enabled&&state.settings.dump&&Boolean(dumpWindow(Date.now()));
    const visible=element=>element.isConnected&&element.getClientRects().length&&
      !element.closest('[hidden],[aria-hidden="true"]')&&global.getComputedStyle(element).visibility==='visible';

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
      if (busy) return;
      busy=true;
      try {
        readSequence++;
        const result=await options.change(input);
        if (dead) return;
        state=C.history(result.state);
        const signal=C.reaction(result.record,state.settings);
        if (signal&&eligible()) options.react?.(signal);
        showStatus(result.duplicate?'Already recorded.':input.type==='record'?'Dump search recorded.':'Saved.');
        sync();
        render();
      } catch (error) { if (!dead) showStatus(error.message||String(error)); }
      finally { busy=false; }
    }

    function record(item={}, id=global.crypto.randomUUID(), at=Date.now()) {
      if (canTrack()) void command({type:'record',source:'dump',id,at,itemId:item.itemId,itemName:item.itemName});
    }

    function inspect() {
      if (!pending||!canTrack()||!pending.root.isConnected) { cancelSearch();return; }
      const result=dumpResult(pending.root,visible);
      if (!result) { pending.transition=true;return; }
      if (!pending.transition&&result.pickup===pending.before?.pickup&&result.image===pending.before?.image&&
          result.itemId===pending.before?.itemId) return;
      const action=pending;cancelSearch();
      record(result,action.id,action.at);
    }

    function onSearch(event) {
      const control=event.target.closest?.(searchControl);
      if (!event.isTrusted||!control||!nativeStep(control,'search')||!canTrack()||busy) return;
      const root=control.closest(nativeMain);
      if (!root||!visible(control)) return;
      cancelSearch();
      pending={root,id:global.crypto.randomUUID(),at:Date.now(),before:dumpResult(root,visible),transition:false};
      observer||=new global.MutationObserver(inspect);
      observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href','hidden','aria-hidden']});
      expiry=global.setTimeout(cancelSearch,25_000);
    }

    function sync() {
      global.clearTimeout(boundary);boundary=null;
      if (!canTrack()) {
        suspend();
      } else if (!listener) {
        listener=new AbortController();
        doc.addEventListener('click',onSearch,{capture:true,signal:listener.signal});
      }
      if (!eligible()||!isDump()||!state?.settings.enabled||!state.settings.dump) return;
      const now=Date.now(),event=C.windowFor(calendar(),'dump',now,state.settings.manualDump);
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

    function totals(container, label, values, rates=false) {
      const priced=C.money(values.value)+(values.unpriced?' + '+values.unpriced+' unpriced':'');
      const text=[values.searches+' searches',values.energy+' energy',values.items+' finds',priced+' estimated'];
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
    function switchField(parent,key,label) {
      const input=node('input',undefined,{type:'checkbox',role:'switch'});
      input.checked=state.settings[key];
      field(parent,label,input);
      global.SLINK_TORN_COMPONENTS?.switchRow(input.parentElement,input);
      input.addEventListener('change',()=>{
        const checked=input.checked;
        input.checked=state.settings[key];
        void command({type:'settings',patch:{[key]:checked}});
      });
    }

    function renderSettings(container) {
      for (const [key,label] of [['enabled','Enable Christmas helpers'],['overview','Show seasonal overview'],
        ['dump','Track Dump searches'],['companions','React to valuable finds with the Christmas companion']]) {
        switchField(container,key,label);
      }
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
      const years=[...new Set([currentYear,...state.records.map(record=>record.year)])].sort((a,b)=>b-a);
      const eventYear=years.includes(selectedYear)?selectedYear:currentYear;
      const stats=C.summarizeDump(state,eventYear,now);
      const dump=C.windowFor(calendar(),'dump',now,state.settings.manualDump);
      const section=node('section',undefined,{'aria-label':tab});panel.append(section);
      if (tab==='Settings') {renderSettings(section);return;}
      if (tab==='Overview') {
        if (!state.settings.overview) {section.append(node('p','The seasonal overview is disabled in Christmas settings.'));return;}
        const town=C.windowFor(calendar(),'town',now);
        section.append(node('p','Christmas Town · '+windowText(town)),node('a','Christmas Town guide',{href:C.GUIDE}),
          node('p','Duke’s Dump · '+windowText(dump)),node('a','Duke’s Dump guide',{href:C.DUMP_GUIDE}));
        return;
      }
      const season=field(section,'Season',node('select'));
      for (const value of years) season.append(node('option',value,{value}));
      season.value=String(eventYear);
      season.addEventListener('change',()=>{selectedYear=Number(season.value);render();});
      if (tab==='Earnings') {
        totals(section,'Duke’s Dump estimated finds',stats.season,true);
        const recent=state.records.filter(row=>row.year===eventYear&&row.source==='dump'&&row.quantity).slice(-12).reverse();
        if (recent.length) {
          const list=node('ul');
          for (const row of recent) list.append(node('li',row.itemName+' · '+
            (row.value===null?'Unpriced':C.money(row.value))+' · '+monthDay(row.at)));
          section.append(node('h4','Recent finds'),list);
        }
        return;
      }
      renderDump(section,dump,stats);
    }

    const lifecycle=new AbortController();
    const stop=()=>{dead=true;lifecycle.abort();suspend();};
    options.signal?.addEventListener('abort',stop,{once:true,signal:lifecycle.signal});
    if (options.collect) {
      for (const event of ['focus','blur','popstate','hashchange','pageshow','pagehide']) {
        global.addEventListener(event,event==='pagehide'?suspend:sync,{signal:lifecycle.signal});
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
