(function(g){
  'use strict';
  const LIMIT=1000;
  const playerId=v=>/^[1-9]\d{0,9}$/.test(String(v??''))?String(v):null;
  const clean=v=>typeof v==='string'?v.trim().slice(0,LIMIT):'';
  g.SLINK_PROFILE_NOTES=Object.freeze({playerId,clean});
  if(!g.document||location.pathname!=='/profiles.php')return;
  const ext=g.SLINK_EXTENSION,pda=g.SLINK_PDA_PLUGIN_API;
  if(!ext&&!pda&&!g.SLINK_PAGE_HOST)return;
  const bridge=g.SLINK_PAGE_HOST,signal=bridge?.signal;
  const id=()=>playerId(new URLSearchParams(location.search).get('XID'));
  const owner=async()=>{
    if(bridge)return bridge.owner();
    if(pda)return playerId(pda.accountId?.());
    const s=await ext.core.storage.get('access.session.v1',null);
    return s?.token&&s.expiresAt>Date.now()?playerId(s.userId):null;
  };
  const key=(account,target)=>'profile-note.local.v1:'+account+':'+target;
  const get=async(account,target)=>bridge?clean(await bridge.read(target)):pda?clean(pda.settings('profileNotes',{})[account]?.[target]):clean(await ext.core.storage.get(key(account,target),''));
  async function save(account,target,text){
    if(await owner()!==account||id()!==target)throw Error('The profile or signed-in account changed. Reopen the note before saving.');
    if(bridge)return bridge.save(target,text);
    if(!pda){await ext.core.storage.set(key(account,target),text);return;}
    const prefs=pda.settings('profileNotes',{}), previous=prefs[account], notes={...previous};
    if(text)notes[target]=text;else delete notes[target];
    prefs[account]=notes;
    try{await pda.save();}catch(e){const current=pda.settings('profileNotes',{});if(current[account]===notes){if(previous===undefined)delete current[account];else current[account]=previous;}throw e;}
  }
  const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
  let panel=null,queued=false,revision=0;
  function sync(){
    queued=false;
    if(signal?.aborted||document.visibilityState==='hidden')return;
    const target=id(), anchor=document.querySelector('.profile-wrapper:has(.profile-information-wrapper .box-value)');
    const parent=anchor?.parentElement;
    // Outer Torn containers can be flex rows shared with the sidebar.
    // Wait for profile content and use only a vertical flow inside that column.
    const flow=node=>node&&!node.matches('html,body,#mainContainer,#mainwrap')&&
      (['block','flow-root'].includes(getComputedStyle(node).display)||
       (getComputedStyle(node).display==='flex'&&getComputedStyle(node).flexDirection==='column'));
    const visible=anchor?.getClientRects().length;
    const column=anchor?.querySelector('.profile-left-wrapper');
    const host=visible&&flow(parent)?parent:visible&&flow(column)?column:null;
    if(panel?.target===target&&panel.node.parentNode===host&&
       (host===column||panel.node.previousElementSibling===anchor))return;
    panel?.node.remove();panel=null;
    const seq=++revision;if(!target||!host)return;
    const node=el('details');globalThis.SLINK_TORN_COMPONENTS?.card(node);
    const title=el('summary','SLINK · Private profile note');
    const label=el('label','Note for player #'+target);
    const field=el('textarea');field.rows=4;field.maxLength=LIMIT;field.disabled=true;field.style.cssText='display:block;width:100%;box-sizing:border-box;margin:.35rem 0;resize:vertical';
    label.append(field);
    const button=el('button','Save note');button.type='button';button.disabled=true;
    const status=el('p','Loading…');status.setAttribute('role','status');
    node.append(title,el('p','Only saved on this device. Clear the text and save to remove your note.'),label,button,status);
    globalThis.SLINK_HELP?.nativeEntry(node,'page-tools.notes');
    const instance={target,node,account:null};panel=instance;if(host===column)host.append(node);else anchor.after(node);
    let account=null,saved='';
    const current=()=>seq===revision&&node.isConnected&&id()===target;
    void (async()=>{
      try{
        account=await owner();
        if(!account){if(current())status.textContent='Verify Access in SLINK to use private profile notes.';return;}
        const value=await get(account,target);
        if(!current()||await owner()!==account||!current())return;
        instance.account=account;saved=value;field.value=value;field.disabled=false;button.disabled=false;status.textContent='';
      }catch{if(current())status.textContent='Could not load the saved note.';}
    })();
    field.addEventListener('input',()=>{status.textContent=clean(field.value)===saved?'':'Unsaved changes';});
    button.addEventListener('click',async event=>{
      if(bridge&&(!event.isTrusted||!document.hasFocus()||document.hidden))return;
      if(!current()||button.disabled||!account)return;
      const text=clean(field.value);
      field.disabled=button.disabled=true;status.textContent='Saving…';
      try{await save(account,target,text);if(current()){saved=text;field.value=text;status.textContent=text?'Note saved.':'Note cleared.';}}
      catch(e){if(current())status.textContent=e.message||'Could not save the note.';}
      finally{if(current())field.disabled=button.disabled=false;}
    });
  }
  function schedule(){if(!queued&&document.visibilityState!=='hidden'){queued=true;requestAnimationFrame(sync);}}
  function reset(){panel?.node.remove();panel=null;revision++;schedule();}
  function start(){
    const observer=new MutationObserver(schedule);
    signal?.addEventListener('abort',()=>{observer.disconnect();revision++;panel?.node.remove();panel=null;},{once:true});
    observer.observe(document.body,{childList:true,subtree:true});
    g.addEventListener('popstate',schedule,{signal});
    document.addEventListener('visibilitychange',()=>{
      if(signal?.aborted||document.visibilityState==='hidden')return;
      const current=panel;
      if(!current){schedule();return;}
      void owner().then(account=>{if(panel===current&&account!==current.account)reset();else schedule();}).catch(reset);
    },{signal});
    if(ext)g.chrome?.storage?.onChanged?.addListener(changes=>{if(Object.hasOwn(changes,ext.core.storage.fullKey('access.session.v1')))reset();});
    sync();
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})(globalThis);
