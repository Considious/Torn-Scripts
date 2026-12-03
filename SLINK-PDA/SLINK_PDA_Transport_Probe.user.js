// ==UserScript==
// @name         SLINK PDA Transport Probe
// @namespace    Considious SLINK diagnostics
// @version      1.0.0
// @description  Tests the Torn PDA bridge and public SLINK manifest without loading SLINK.
// @match        https://www.torn.com/*
// @connect      assets.sharedliveintelligencenetwork.app
// @connect      raw.githubusercontent.com
// @grant        none
// @run-at       document-end
// ==/UserScript==
(() => {
  'use strict';
  const stable='https://assets.sharedliveintelligencenetwork.app/pda/manifest.json';
  const control='https://raw.githubusercontent.com/Considious/Torn-Scripts/main/SLINK-PDA/source-manifest.json';
  const timeoutMs=6000;
  const storage=typeof PDA_storage==='undefined'?globalThis.PDA_storage:PDA_storage;
  let lastReport=null,readiness=null,readyState='unavailable',resumed=false,nativePending=false,storagePending=false;
  if(document.getElementById('slink-pda-transport-probe'))return;
  function safe(error){
    const value=typeof error==='string'?error:error?.message;
    return String(value||'').slice(0,1000)
      .replace(/\b(?:authorization|cookie|set-cookie|api[-_ ]?key|token|password|credential|secret)\b[\s"']*[:=]\s*[^\r\n]*/gi,'[redacted credential]')
      .replace(/(?:https?|wss?):\/\/[^\s<>"']+/gi,'[url]')
      .replace(/\bBearer\s+\S+/gi,'[redacted credential]')
      .replace(/\b[A-Za-z0-9+/=_-]{16,}\b/g,word=>/^(?:ERR_[A-Z_]+|SocketException|HandshakeException|ClientException|PlatformException)$/.test(word)?word:'[redacted]')
      .replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240);
  }
  function state(){
    const bridge=globalThis.flutter_inappwebview,tab=globalThis.__tornpda?.tab?.state;
    const promise=typeof __PDA_platformReadyPromise==='undefined'?globalThis.__PDA_platformReadyPromise:__PDA_platformReadyPromise;
    if(promise!==readiness){
      readiness=promise;readyState=typeof promise?.then==='function'?'pending':'unavailable';
      if(readyState==='pending')Promise.resolve(promise).then(
        ()=>{if(promise===readiness)readyState='resolved';},
        ()=>{if(promise===readiness)readyState='rejected';});
    }
    const ua=navigator.userAgent||'',pda=String(globalThis.__tornpda?.version||ua.match(/Torn[ -]?PDA[ /]v?([0-9.]+)/i)?.[1]||'');
    const flag=value=>typeof value==='boolean'?value:null;
    return {pdaVersion:/^\d+(?:\.\d+){1,3}$/.test(pda)?pda:null,platform:/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iOS':null,
      visibility:document.visibilityState,readyState:document.readyState,focused:document.hasFocus(),online:navigator.onLine,
      activePdaTab:flag(tab?.isActiveTab),pdaWebViewVisible:flag(tab?.isWebViewVisible),onScreen:flag(tab?.isOnScreen),resumed,
      bridgeReadyPromise:readyState,bridgeCallHandler:typeof bridge?.callHandler==='function',bridgePlatformReady:flag(bridge?._platformReady),
      fetch:typeof globalThis.fetch==='function',nativeHttp:typeof globalThis.PDA_httpGet==='function',nativeStorage:typeof storage?.get==='function'};
  }
  async function check(label,url,operation,cancel){
    const started=performance.now();let timer;
    const target=url?new URL(url):null;
    let result;
    try{
      result=await Promise.race([Promise.resolve().then(operation),new Promise(resolve=>{
        timer=setTimeout(()=>{cancel?.();resolve({result:'timed-out'});},timeoutMs);
      })]);
    }catch(error){result={result:'rejected',error:safe(error)||null};}
    finally{clearTimeout(timer);}
    return {label,hostname:target?.hostname??null,pathname:target?.pathname??null,elapsedMs:Math.round(performance.now()-started),...result};
  }
  async function native(url){
    if(typeof globalThis.PDA_httpGet!=='function')return {result:'unavailable'};
    if(nativePending)return {result:'earlier-native-request-unresolved'};
    nativePending=true;
    try{
      const response=await globalThis.PDA_httpGet(url,{});
      const status=Number(response?.status??response?.statusCode);
      const httpStatus=status>=100&&status<=599?status:null;
      return {result:response?.error?'rejected':httpStatus!==null?(httpStatus<300&&httpStatus>=200?'response':'http-error'):'no-http-status',
        httpStatus,error:safe(response?.error)||(!httpStatus?safe(response?.statusText):'')||null};
    }finally{nativePending=false;}
  }
  async function isolatedStorage(){
    if(!storage?.get)return {result:'unavailable'};
    if(storagePending)return {result:'earlier-storage-read-unresolved'};
    storagePending=true;
    try{
      // This script has its own namespace. Probe a dedicated key and discard the value.
      await storage.get('slink-pda-transport-probe:readiness');
      return {result:'read-responded'};
    }finally{storagePending=false;}
  }
  globalThis.addEventListener('pageshow',event=>{if(event.persisted)resumed=true;});
  const panel=document.createElement('section');
  panel.id='slink-pda-transport-probe';
  panel.style.cssText='position:fixed;bottom:12px;left:12px;background:#fff;color:#111;padding:8px;z-index:2147483646;max-width:90vw;';
  const run=document.createElement('button'), copy=document.createElement('button'), result=document.createElement('textarea');
  run.type=copy.type='button';run.textContent='Run PDA transport probe';copy.textContent='Copy report';copy.disabled=true;
  result.readOnly=true;result.hidden=true;result.rows=8;result.setAttribute('aria-label','PDA transport probe report');
  panel.append(run,copy,result);(document.body||document.documentElement).append(panel);
  run.addEventListener('click',async()=>{
    if(run.disabled)return;
    run.disabled=true;copy.disabled=true;
    run.textContent='Checking PDA…';
    const startedAt=new Date().toISOString(),before=state();
    const url=stable+'?t='+Date.now();let csp=false;
    const cspListener=event=>{
      if(event.disposition==='report'||event.effectiveDirective!=='connect-src')return;
      try{if(new URL(event.blockedURI).origin===new URL(stable).origin)csp=true;}catch{}
    };
    document.addEventListener('securitypolicyviolation',cspListener);
    try{
      const controller=new AbortController();
      const [browser,bridge,storage]=await Promise.all([
        check('fetch public manifest',url,async()=>{
          if(typeof fetch!=='function')return {result:'unavailable'};
          const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:controller.signal});
          return {result:response.ok?'response':'http-error',httpStatus:response.status};
        },()=>controller.abort()),
        check('native public manifest',url,()=>native(url)),
        check('isolated native storage read',null,isolatedStorage)
      ]);
      const external=await check('native GitHub control',control,()=>native(control));
      if(browser.result==='rejected'&&!csp)await new Promise(resolve=>setTimeout(resolve,60));
      lastReport=JSON.stringify({startedAt,before,after:state(),cspConnectViolation:csp,checks:[browser,bridge,external,storage]},null,2);
      result.value=lastReport;result.hidden=false;copy.disabled=false;
    }finally{
      document.removeEventListener('securitypolicyviolation',cspListener);
      run.disabled=false;run.textContent='Run PDA transport probe';
    }
  });
  copy.addEventListener('click',async()=>{
    if(!lastReport)return;
    try{await navigator.clipboard.writeText(lastReport);copy.textContent='Copied';}
    catch{result.focus();result.select();copy.textContent='Select and copy';}
  });
})();
