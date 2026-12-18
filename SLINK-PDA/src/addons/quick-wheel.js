(function installQuickWheel(global) {
  'use strict';
  const Q = global.SLINK_QOL;
  const assets = 'https://assets.sharedliveintelligencenetwork.app/api/';
  const css = `
    .qw-launch,.qw-dialog{
      --qw-text:var(--slink-text,var(--s-text,#eef4fc));
      --qw-panel:var(--slink-panel-bg,var(--s-panel,#121b25));
      --qw-control:var(--slink-bg-control,var(--s-control,#223140));
      --qw-border:var(--slink-border,var(--s-border,#637993));
      --qw-accent:var(--slink-accent,var(--s-accent,#84c7ff));
      --qw-selected:var(--slink-selected-bg,color-mix(in srgb,var(--qw-panel) 65%,var(--qw-accent)));
      font:14px/1.3 system-ui,sans-serif;color:var(--qw-text)
    }
    .qw-launch{position:fixed;z-index:2147483000;inset:auto auto max(14px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
      min-width:44px;min-height:44px;color:var(--qw-text);border:1px solid var(--qw-border);border-radius:99px;background:var(--qw-panel);
      padding:0 12px;box-shadow:0 3px 16px #0005;cursor:pointer}
    .qw-launch[hidden]{display:none!important}
    .qw-dialog{width:min(410px,calc(100vw - 20px),calc(100dvh - 60px));max-width:none;box-sizing:border-box;
      padding:10px;border:1px solid var(--qw-border);border-radius:20px;background:var(--qw-panel);box-shadow:0 20px 70px #0008;
      position:fixed;inset:0;margin:auto;overflow:auto;text-align:center}
    .qw-dialog::backdrop{background:#0008}
    .qw-dialog h2{margin:0;font:600 16px/1.3 system-ui;color:inherit}
    .qw-ring{position:relative;margin:0 auto;aspect-ratio:1;width:100%;max-width:365px}
    .qw-ring::before{content:'';position:absolute;inset:10%;border:1px solid var(--qw-border);border-radius:50%;pointer-events:none}
    .qw-ring :is(button,a){position:absolute;transform:translate(-50%,-50%);box-sizing:border-box;min-height:44px;min-width:44px;
      width:29%;max-width:106px;padding:4px;border-radius:13px;border:1px solid var(--qw-border);color:var(--qw-text);
      background:var(--qw-control);font:inherit;display:grid;place-content:center;text-decoration:none;font-size:clamp(11px,3.4vw,14px);overflow-wrap:anywhere;cursor:pointer}
    .qw-ring button:disabled{opacity:.38;cursor:default}
    .qw-ring :is(button:enabled,a):is(:focus-visible,:hover),.qw-launch:focus-visible{
      outline:2px solid var(--qw-accent);outline-offset:2px;background:var(--qw-selected)}
    .qw-ring .qw-center{width:auto;left:50%;top:50%;border-radius:99px}
    .qw-ring img,.qw-icon-sample{display:block;width:26px;height:26px;object-fit:contain;margin:0 auto 2px}
    .qw-dialog [role=status]:empty,.qw-chat:empty{display:none}
    .qw-chat{display:grid;gap:6px;margin:6px auto;max-width:100%}
    .qw-chat button{min-height:44px;color:inherit;background:var(--qw-control);border:1px solid var(--qw-border);
      border-radius:8px;padding:6px;font:inherit;cursor:pointer;overflow-wrap:anywhere}
    .qw-chat-preview{margin:0;padding:6px;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere;
      max-height:5.2em;overflow:auto;border:1px solid var(--qw-border);border-radius:8px}
    .qw-editor{display:grid;gap:9px;margin-block:12px}
    .qw-editor[open]>summary{margin-bottom:8px}
    .qw-editor summary{cursor:pointer}
    .qw-editor fieldset{border:1px solid var(--slink-border,var(--s-border,#637993));border-radius:9px;margin:6px 0;padding:7px;min-width:0}
    .qw-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(112px,100%),1fr));gap:7px;margin:6px 0}
    .qw-editor .qw-fields label{display:grid;grid-template-columns:1fr;min-width:0;margin:0}
    .qw-fields :is(input,select){box-sizing:border-box;width:100%;min-width:0}
    .qw-editor button{margin:2px 4px 2px 0}
    .qw-editor .qw-icon-sample{display:inline-block;vertical-align:middle;margin:0 4px}
  `;
  const positions = [[50,11],[79,28],[79,70],[50,87],[21,70],[21,28]];
  const editable = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';

  function create({document:doc, themeRoot, openModule, loadCatalog, save}) {
    let settings = Q.normalize(), armed = false, assetsTask, catalog = [], style, launcher, dialog, ring, heading, feedback;
    let editor, editorStyle, builtSettings, opener, branch = null;
    let chatPanel, focusedChat, queued, countdown;
    const chat = () => global.SLINK_WHEEL_CHAT;
    const make = (tag, name, attrs = {}) => {
      const el = doc.createElement(tag);
      if (name) el.textContent = name;
      for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
      return el;
    };
    const button = (name, action, attrs) => {
      const el = make('button',name,{type:'button',...attrs});
      el.addEventListener('click',event => {if(event.isTrusted) action(event);});
      return el;
    };
    const available = () => armed && settings.wheel.enabled && doc.visibilityState !== 'hidden';
    const byId = id => settings.links.find(link=>link.id===id);
    function slotName(slot){
      if(slot.name)return slot.name;
      if(slot.type==='saved')return byId(slot.target)?.name||'Removed Custom Link';
      if(slot.type==='module')return Q.wheelModules[slot.target];
      if(slot.type==='chat')return chat()?.buttons().find(button=>button.id===slot.target)?.label||'Saved chat button';
      const url=new URL(slot.target);
      return Q.wheelLocations[url.pathname+url.search]||url.hostname;
    }
    function iconImage(key, className=''){
      const image=make('img','',{src:assets+key,alt:'',class:className,referrerpolicy:'no-referrer'});
      image.addEventListener('error',()=>image.hidden=true,{once:true});
      return image;
    }
    async function loadIcons(){
      if(assetsTask)return assetsTask;
      assetsTask=Promise.resolve().then(loadCatalog).then(value=>{
        if(value?.schema!==1||!Array.isArray(value.rows)||value.rows.length>512)throw Error('The sticker catalog is unavailable.');
        const icons=new Map();
        for(const row of value.rows){
          const key=Q.wheelIcon(row?.preview)||Q.wheelIcon(row?.image);
          if(key&&typeof row.title==='string')icons.set(key,{key,label:(key.includes('/gobfather/')?'GobFather':'Jack')+' · '+row.title.slice(0,90)});
        }
        catalog=[...icons.values()].sort((a,b)=>a.label.localeCompare(b.label));
        return catalog;
      }).catch(error=>{assetsTask=null;throw error;});
      return assetsTask;
    }
    function render(){
      clearChat();
      const slot = branch===null ? null : settings.wheel.slots[branch];
      if(slot?.type!=='wheel')branch=null;
      const slots = branch===null ? settings.wheel.slots : slot.slots;
      heading.textContent=branch===null?'Quick Wheel':slot.name;
      feedback.textContent='';
      ring.replaceChildren();
      const center=button(branch===null?'Close':'Back',()=>branch===null?close():(branch=null,render()),{class:'qw-center'});
      ring.append(center);
      slots.forEach((entry,i)=>{
        const name=entry ? slotName(entry) : 'Empty';
        const attrs={'data-qw-slot':String(i+1),'aria-label':(i+1)+'. '+name};
        const link=linkFor(entry);
        const point=link
          ? make('a',name,{...attrs,href:link.href,...(link.newTab?{target:'_blank',rel:'noopener noreferrer'}:{})})
          : button(name,event=>activate(entry,i,event),attrs);
        if(link)point.addEventListener('click',()=>close());
        if(point.tagName==='BUTTON')point.disabled=!entry||(entry.type==='saved'&&!byId(entry.target));
        if(entry?.icon)point.prepend(iconImage(entry.icon));
        point.style.left=positions[i][0]+'%';
        point.style.top=positions[i][1]+'%';
        ring.append(point);
      });
      if(dialog.open)(ring.querySelector('[data-qw-slot]:is(button:enabled,a)')||center).focus({preventScroll:true});
    }
    function linkFor(slot){
      if(slot?.type==='link')return {href:slot.target};
      if(slot?.type==='saved')return byId(slot.target);
      return null;
    }
    function clearChat(){
      clearInterval(countdown);
      if(queued){
        queued.point.replaceChildren(...queued.label);
        queued.point.setAttribute('aria-label',queued.ariaLabel);
      }
      queued=null;
      chatPanel?.replaceChildren();
    }
    function stageChat(slot,index,target){
      clearChat();
      try{
        const ticket=chat().prepare(slot.target,target);
        const point=ring.querySelector('[data-qw-slot="'+(index+1)+'"]');
        queued={ticket,slot,index,point,label:[...point.childNodes],ariaLabel:point.getAttribute('aria-label'),
          expires:Date.now()+15000,sending:false};
        const send='Send to '+ticket.title;
        point.textContent=send;
        point.setAttribute('aria-label',send);
        const preview=make('p',ticket.message,{class:'qw-chat-preview',tabindex:'0','aria-label':'Queued message'});
        const time=make('div','',{ 'aria-hidden':'true' });
        chatPanel.append(preview,time);
        feedback.textContent='Queued for '+ticket.title+'. Select the same slot within 15 seconds to send.';
        point.focus({preventScroll:true});
        const refresh=()=>{
          const seconds=Math.ceil((queued.expires-Date.now())/1000);
          if(seconds<=0||!chat()?.valid(queued.ticket)){
            clearChat();
            feedback.textContent=seconds<=0?'Confirmation expired. Select the slot to queue it again.':'The chat or message changed. Queue it again.';
            return;
          }
          time.textContent=seconds+'s to confirm';
        };
        refresh();
        if(queued)countdown=setInterval(refresh,500);
      }catch(error){feedback.textContent=error.message;}
    }
    async function activateChat(slot,index,event){
      if(queued?.slot===slot&&queued.index===index&&Date.now()<queued.expires){
        if(queued.sending)return;
        const request=queued;
        request.sending=true;
        const current=()=>queued===request&&dialog.open&&available()&&Date.now()<request.expires;
        try{
          await chat().send(request.ticket,current,event);
          if(queued===request)close();
        }catch(error){
          if(queued===request){clearChat();feedback.textContent=error.message;}
        }
        return;
      }
      clearChat();
      if(!chat()?.buttons().some(button=>button.id===slot.target)){
        feedback.textContent='This saved chat button is unavailable. Pick another in Quick Wheel settings.';
        return;
      }
      let targets;
      try{targets=chat().targets(slot.target);}
      catch(error){feedback.textContent=error.message;return;}
      const focused=targets.find(target=>target.composer===focusedChat?.composer&&target.root===focusedChat.root
        &&target.id===focusedChat.id&&target.title===focusedChat.title);
      if(focused||(!focusedChat&&targets.length===1)){stageChat(slot,index,focused||targets[0]);return;}
      if(!targets.length){feedback.textContent='Open a Torn chat with a visible message box and try again.';return;}
      feedback.textContent='Choose which chat to send to.';
      const choices=targets.map(target=>button(target.title,()=>stageChat(slot,index,target)));
      chatPanel.append(...choices);
      choices[0].focus();
    }
    function activate(slot,index,event){
      if(!available()||!slot||!event.isTrusted)return;
      if(slot.type==='chat'){void activateChat(slot,index,event);return;}
      clearChat();
      if(slot.type==='wheel'){branch=index;render();return;}
      if(slot.type==='module'){
        try{openModule(slot.target);close(false);}catch(error){feedback.textContent=error.message;}
        return;
      }
      ring.querySelector('a[data-qw-slot="'+(index+1)+'"]')?.click();
    }
    function ensureSurface(){
      const root=themeRoot();
      if(!root)return false;
      if(launcher?.parentNode===root)return true;
      close(false);
      launcher?.remove();dialog?.remove();style?.remove();
      style=make('style',css);
      let pointerChat;
      launcher=button('Quick Wheel',event=>{
        toggle(event.detail ? pointerChat : undefined);
        pointerChat=null;
      },{class:'qw-launch','aria-haspopup':'dialog','data-slink-quick-wheel':''});
      launcher.addEventListener('pointerdown',event=>{
        if(event.isTrusted)pointerChat=chat()?.focused(doc.activeElement);
      });
      launcher.addEventListener('pointercancel',()=>{pointerChat=null;});
      launcher.hidden=!available();
      dialog=make('dialog','',{class:'qw-dialog','aria-label':'SLINK Quick Wheel'});
      heading=make('h2','Quick Wheel');
      ring=make('div','',{class:'qw-ring'});
      feedback=make('div','',{role:'status'});
      chatPanel=make('div','',{class:'qw-chat'});
      dialog.append(heading,ring,feedback,chatPanel);
      dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
      dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
      root.append(style,launcher,dialog);
      return true;
    }
    function close(restore=true){
      if(!dialog?.open)return;
      clearChat();
      dialog.close();
      if(restore&&opener?.isConnected)opener.focus({preventScroll:true});
      opener=null;
      focusedChat=null;
      branch=null;
    }
    function toggle(target){
      if(!available()||!ensureSurface())return;
      if(dialog.open){close();return;}
      opener=dialog.getRootNode().activeElement||doc.activeElement;
      focusedChat=target||chat()?.focused(doc.activeElement)||null;
      branch=null;
      render();
      dialog.showModal();
      (ring.querySelector('[data-qw-slot]:is(button:enabled,a)')||ring.querySelector('button')).focus({preventScroll:true});
    }
    const chord = event => Q.wheelHotkey({key:event.key,ctrl:event.ctrlKey,alt:event.altKey,shift:event.shiftKey,meta:event.metaKey});
    const match = (a,b) => a&&b&&Object.keys(a).every(key=>a[key]===b[key]);
    const format = value => value ? [value.ctrl&&'Ctrl',value.alt&&'Alt',value.shift&&'Shift',value.meta&&'Meta',value.key.toUpperCase()].filter(Boolean).join(' + ') : 'Unassigned';
    function onKey(event){
      if(!event.isTrusted||event.isComposing||event.repeat||event.defaultPrevented||!available())return;
      const editing=event.composedPath().some(node=>node.matches?.(editable));
      if(match(chord(event),settings.wheel.hotkey)){
        const target=editing ? chat()?.focused(event.composedPath()[0]) : null;
        if(editing&&!target)return;
        event.preventDefault();
        toggle(target);
        return;
      }
      if(editing)return;
      if(!dialog?.open||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
      if(/^[1-6]$/.test(event.key)){
        event.preventDefault();
        const index=Number(event.key)-1;
        activate((branch===null?settings.wheel.slots:settings.wheel.slots[branch].slots)[index],index,event);
      }else if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key)){
        event.preventDefault();
        const choices=[...ring.querySelectorAll('button:enabled,a')];
        const index=choices.indexOf(dialog.getRootNode().activeElement);
        const delta=['ArrowRight','ArrowDown'].includes(event.key)?1:-1;
        choices[(index+delta+choices.length)%choices.length].focus({preventScroll:true});
      }
    }
    const onHidden=()=>{if(doc.visibilityState==='hidden')close(false);};
    doc.addEventListener('keydown',onKey);
    doc.addEventListener('visibilitychange',onHidden);
    const onPageHide=()=>close(false);
    doc.defaultView.addEventListener('pagehide',onPageHide);

    function control(label,element){
      if(!element.hasAttribute('aria-label'))element.setAttribute('aria-label',label);
      const wrap=make('label');
      wrap.append(make('span',label),element);
      return wrap;
    }
    function select(rows,value){
      const el=make('select');
      for(const [key,label] of rows)el.append(make('option',label,{value:key}));
      el.value=value;
      return el;
    }
    function editorRow(initial, index, nested, status){
      const field=make('fieldset','',nested?{}:{'data-qw-top-slot':String(index+1)}), fields=make('div','',{class:'qw-fields'}), targetArea=make('div');
      const types=[['','Empty'],['location','Torn location or shop'],['link','Custom URL'],['saved','Saved Custom Link'],['module','SLINK module'],['chat','Saved chat button']];
      if(!nested)types.push(['wheel','Sub-wheel']);
      const kind=select(types,initial?.type==='link'&&Object.hasOwn(Q.wheelLocations,initial.target.replace('https://www.torn.com',''))?'location':initial?.type||'');
      const label=make('input','',{type:'text',maxlength:'40',placeholder:'Optional name'});
      label.value=initial?.name||'';
      const chosenIcon=make('span');
      let iconKey=initial?.icon||'', target, children=[];
      function showIcon(){
        chosenIcon.replaceChildren();
        if(iconKey)chosenIcon.append(iconImage(iconKey,'qw-icon-sample'));
        const pick=button('Choose icon',async ()=>{
          pick.disabled=true;
          try{
            const options=await loadIcons();
            if(!field.isConnected)return;
            const choices=select([['','No icon'],...options.map(item=>[item.key,item.label])],iconKey);
            choices.setAttribute('aria-label','Slot '+(index+1)+' icon');
            choices.addEventListener('change',()=>{iconKey=choices.value;showIcon();});
            chosenIcon.append(choices);
            choices.focus();
          }catch{status.textContent='Could not load sticker icons. Try again.';pick.disabled=false;}
        });
        chosenIcon.append(pick);
        if(iconKey)chosenIcon.append(button('Clear icon',()=>{iconKey='';showIcon();}));
      }
      function update(initialValue){
        targetArea.replaceChildren();
        target=undefined;children=[];
        label.disabled=!kind.value;
        chosenIcon.hidden=!kind.value||nested;
        const value=initialValue?.target||'';
        switch(kind.value){
          case 'location':
            target=select(Object.entries(Q.wheelLocations),value.replace('https://www.torn.com','')||'/item.php');
            targetArea.append(control('Destination',target));break;
          case 'module':
            target=select(Object.entries(Q.wheelModules),value||'page-tools');
            targetArea.append(control('Module',target));break;
          case 'saved':
            target=select([['','Choose saved link'],...settings.links.map(link=>[link.id,link.name]),...(value&&!byId(value)?[[value,'Removed Custom Link']]:[])],value);
            targetArea.append(control('Custom Link',target));break;
          case 'chat': {
            target=select([],value);
            const refresh=selected=>{
              const buttons=chat()?.buttons()||[];
              const rows=[['',buttons.length?'Choose saved chat button':'Add a button in Quality of Life → Chat']];
              rows.push(...buttons.map(item=>[item.id,item.label]));
              if(selected&&!buttons.some(item=>item.id===selected))rows.push([selected,'Unavailable saved chat button']);
              target.replaceChildren(...rows.map(([id,name])=>make('option',name,{value:id})));
              target.value=selected;
            };
            refresh(value);
            target.addEventListener('focus',()=>refresh(target.value));
            targetArea.append(control('Chat button',target));break;
          }
          case 'link':
            target=make('input','',{type:'text',maxlength:'2048',placeholder:'https://… or /item.php'});target.value=value;
            targetArea.append(control('Link URL',target));break;
          case 'wheel': {
            const sub=make('details'), summary=make('summary','Edit six slots');
            children=Array.from({length:6},(_,i)=>editorRow(initialValue?.slots?.[i],i,true,status));
            sub.append(summary,...children.map(item=>item.field));
            if(!initialValue)sub.open=true;
            targetArea.append(sub);break;
          }
        }
      }
      field.append(make('legend','Slot '+(index+1)),fields,targetArea,chosenIcon);
      fields.append(control('Action',kind),control('Name',label));
      kind.addEventListener('change',()=>update());
      update(initial);
      if(!nested)showIcon();
      return {field, read(){
        if(!kind.value)return null;
        const type=kind.value==='location'?'link':kind.value;
        const entry={type,name:label.value,icon:iconKey};
        if(type==='wheel')return {...entry,slots:children.map(child=>child.read())};
        const value=target?.value?.trim();
        if(!value||(type==='link'&&!Q.safeUrl(value)))throw Error('Slot '+(index+1)+' needs a valid destination.');
        return {...entry,target:value};
      }};
    }
    function mountEditor(root){
      if(!editorStyle)editorStyle=make('style',css);
      if(!editor){
        editor=make('details','',{class:'qw-editor','data-ui-explicit-commit':'true'});
        editor.addEventListener('toggle',()=>{
          if(editor.open&&builtSettings!==settings.wheel)buildEditor();
        });
        buildEditor();
      }
      root.append(editorStyle,editor);
    }
    function buildEditor(){
      builtSettings=settings.wheel;
      const status=make('div','',{role:'status','aria-live':'polite'}), enabled=make('input','',{type:'checkbox'});
      enabled.checked=builtSettings.enabled;
      const hotkey=make('input','',{type:'text',readonly:'','aria-label':'Quick Wheel hotkey'});
      let selected=builtSettings.hotkey;
      hotkey.value=format(selected);
      hotkey.addEventListener('keydown',event=>{
        if(!event.isTrusted||event.key==='Tab')return;
        event.preventDefault();
        event.stopPropagation();
        const value=chord(event);
        if(value){selected=value;hotkey.value=format(value);status.textContent='';}
        else status.textContent='Use Ctrl, Alt or Meta with a letter or number. Alt + Shift + S is reserved for the dashboard.';
      });
      const rows=builtSettings.slots.map((slot,i)=>editorRow(slot,i,false,status));
      const saveButton=button('Save Quick Wheel',async ()=>{
        try{
          const next=Q.normalizeWheel({enabled:enabled.checked,hotkey:selected,slots:rows.map(row=>row.read())});
          saveButton.disabled=true;
          await save(next);
          builtSettings=settings.wheel;
          status.textContent='Quick Wheel saved.';
        }catch(error){status.textContent=error.message;}
        finally{saveButton.disabled=false;}
      });
      editor.replaceChildren(make('summary','Quick Wheel'),control('Show Quick Wheel button',enabled),
        control('Press a hotkey',hotkey),button('Clear hotkey',()=>{selected=null;hotkey.value=format(null);}),
        ...rows.map(row=>row.field),saveButton,status);
    }
    return Object.freeze({
      mountEditor,
      update(value,enabled){
        const changed=dialog?.open&&(JSON.stringify(settings.wheel)!==JSON.stringify(value.wheel)
          || JSON.stringify(settings.links)!==JSON.stringify(value.links));
        settings=value;armed=enabled===true;
        if(armed&&settings.wheel.enabled)ensureSurface();
        if(launcher)launcher.hidden=!armed||!settings.wheel.enabled;
        if(!armed||!settings.wheel.enabled)close(false);
        else if(changed&&dialog?.open)render();
      },
      stop(){
        close(false);launcher?.remove();dialog?.remove();style?.remove();
        doc.removeEventListener('keydown',onKey);doc.removeEventListener('visibilitychange',onHidden);
        doc.defaultView.removeEventListener('pagehide',onPageHide);
      }
    });
  }
  global.SLINK_QUICK_WHEEL=Object.freeze({create});
})(globalThis);
