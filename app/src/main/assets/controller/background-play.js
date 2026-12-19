/* Runs in the page world. No extension APIs, messaging, credentials, or native handles. */
(() => {
  'use strict';
  if(window.top!==window)return;
  const viewing=()=>location.pathname==='/watch'||location.pathname.startsWith('/shorts/');
  // Android PiP is still visible when Home owns keyboard focus. Keep the
  // actual OS focus and all element-level events (including text inputs).
  const inPip=()=>viewing()&&document.documentElement?.getAttribute('data-flowview-presentation')==='pip';
  const nativeFocus=document.hasFocus;
  if(typeof nativeFocus==='function'){
    try{
      Object.defineProperty(document,'hasFocus',{configurable:true,writable:true,value:function(){
        return (this===document&&inPip())||nativeFocus.call(this);
      }});
    }catch(_){}
  }
  window.addEventListener('blur',event=>{
    if(event.target===window&&inPip())event.stopImmediatePropagation();
  },true);

  // Ask the controller synchronously before the selected video actually
  // pauses. With no live controller or no matching intent, pause normally.
  let observed=null,restore=()=>{};
  document.addEventListener('flowview-pip-watch',event=>{
    const v=event.target;
    if(!inPip()||!(v instanceof HTMLVideoElement)||!v.isConnected||v===observed)return;
    restore();
    const original=v.pause,own=Object.getOwnPropertyDescriptor(v,'pause');
    if(typeof original!=='function'||own)return;
    function pause(...args){
      if(this===v&&observed===v&&inPip()&&!v.paused&&
         !v.dispatchEvent(new Event('flowview-pip-page-pause',{bubbles:true,cancelable:true})))return;
      return Reflect.apply(original,this,args);
    }
    try{Object.defineProperty(v,'pause',{configurable:true,writable:true,value:pause});}
    catch(_){return;}
    observed=v;
    restore=()=>{
      observed=null;
      if(Object.getOwnPropertyDescriptor(v,'pause')?.value===pause)Reflect.deleteProperty(v,'pause');
      restore=()=>{};
    };
    v.dispatchEvent(new Event('flowview-pip-watching',{bubbles:true}));
  },true);
  document.addEventListener('flowview-pip-unwatch',()=>restore(),true);
  window.addEventListener('pagehide',()=>restore(),true);
  // A suppressed pause can leave the player paused while the video runs.
  // Reconcile once after PiP, without pausing or seeking the video.
  document.addEventListener('flowview-pip-sync',event=>{
    const v=event.target;
    if(!viewing()||inPip()||!(v instanceof HTMLVideoElement)||!v.isConnected||
       v.paused||v.ended||v.error)return;
    const p=v.closest('.html5-video-player, #movie_player');
    if(!p||p.querySelectorAll('video').length!==1)return;
    try{
      if(p.getPlayerState?.()===2&&typeof p.playVideo==='function'){
        p.playVideo();
        event.preventDefault();
      }
    }catch(_){}
  },true);
  // Keep the site's player state in sync with the media element in PiP.
  document.addEventListener('flowview-pip-resume',event=>{
    const v=event.target;
    if(!viewing()||document.documentElement.getAttribute('data-flowview-presentation')!=='pip'||
       !(v instanceof HTMLVideoElement)||!v.isConnected||!v.paused||v.ended||v.error)return;
    const player=v.closest('.html5-video-player, #movie_player');
    if(!player||typeof player.playVideo!=='function'||player.querySelectorAll('video').length!==1)return;
    try{player.playVideo();event.preventDefault();}catch(_){}
  },true);
  // Let Android/Gecko mark the tab inactive normally, while avoiding the site's
  // visibility-triggered pause. Explicit pause/play and fullscreen events remain intact.
  for(const [name,value] of [['hidden',false],['visibilityState','visible']]) {
    const original=Object.getOwnPropertyDescriptor(Document.prototype,name);
    if(!original?.get)continue;
    try{Object.defineProperty(document,name,{
      configurable:true,
      get:()=>viewing()?value:original.get.call(document)
    });}catch(_){}
  }
  window.addEventListener('visibilitychange',event=>{
    if(viewing())event.stopImmediatePropagation();
  },true);
})();
