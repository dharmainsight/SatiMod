(function(root){
  'use strict';
  // A resize or fullscreen/PiP transition may pause an already-playing video.
  // Keep one bounded snapshot of that media; explicit controls always cancel it.
  function create({video,location,now=()=>performance.now(),schedule=setTimeout,unschedule=clearTimeout,resume=v=>v.play(),onResult=()=>{}}){
    let generation=0,timers=[],until=0,target=null,href='',attempts=0,reason='',source='',inPip=false;
    // Losing focus alone (e.g. notification shade) must never start playback.
    let leaving=null,pipIntent=null;
    function captureLeave(){
      const v=video();
      if(v&&!v.paused&&!v.ended&&!v.error)
        leaving={v,url:location(),src:v.currentSrc||'',expires:now()+1200};
    }
    // The deadline limits retries, not playback in a visible Android PiP.
    function finishRecovery(){generation++;timers.forEach(unschedule);timers=[];target=null;until=0;}
    function cancel(){leaving=null;pipIntent=null;finishRecovery();}
    function matchesPip(v){
      return !!pipIntent&&pipIntent.v===v&&v.isConnected&&video()===v&&
        location()===pipIntent.url&&(v.currentSrc||'')===pipIntent.src&&!v.ended&&!v.error;
    }
    function mediaPaused(v){
      if(pipIntent?.v===v&&v.paused&&!target)pipIntent=null;
    }
    function begin(kind,pip=false,explicit=false){
      const v=video(),url=location();
      if(!v||!(url.includes('/watch?')||url.includes('/shorts/'))){cancel();return;}
      if(kind==='resize'&&(url.includes('/shorts/')||matchesPip(v)))return;
      const wasPlaying=pip&&leaving?.v===v&&leaving.url===url&&
        leaving.src===(v.currentSrc||'')&&now()<leaving.expires;
      if(pip)leaving=null;
      const continuing=target===v&&href===url&&(v.currentSrc||'')===source&&now()<until;
      if(continuing&&(kind==='resize'||(reason==='presentation'&&pip===inPip)))return;
      const previousAttempts=continuing?attempts:0;
      if(!continuing&&v.paused&&!wasPlaying&&!explicit){
        if(kind!=='resize'||target)cancel();
        return;
      }
      cancel();
      if(v.ended||v.error||!v.isConnected)return;
      inPip=pip;reason=kind;const duration=kind==='presentation'?2200:1200;
      target=v;href=url;source=v.currentSrc||'';until=now()+duration;attempts=previousAttempts;
      if(pip)pipIntent={v,url,src:source};
      const token=generation;
      let position=pip?v.currentTime:null;
      function valid(){
        if(token!==generation)return false;
        if(!v.isConnected||video()!==v||location()!==href||(v.currentSrc||'')!==source||v.ended||v.error){cancel();return false;}
        return true;
      }
      const delays=pip?[120,1000,1800]:kind==='presentation'?[120,450,1000,1800]:[120,450,1000];
      for(const delay of delays)timers.push(schedule(()=>{
        if(!valid()||now()>until||!v.paused||attempts>=(pip?1:2))return;
        attempts++;
        position=v.currentTime;
        try{
          Promise.resolve(resume(v,pip,attempts)).then(()=>{
            if(!pip&&valid())onResult(!v.paused,kind);
          },()=>{if(valid())onResult(false,kind);});
        }catch(_){onResult(false,kind);}
      },delay));
      timers.push(schedule(()=>{
        if(!valid())return;
        if(pip&&position!==null)onResult(!v.paused&&v.currentTime>position,'pip progress');
        if(pip&&!v.paused)finishRecovery();
        else cancel();
      },duration));
    }
    function keepPlaying(v){
      if(!matchesPip(v)){pipIntent=null;return false;}
      return !v.paused;
    }
    function pipPlay(){
      cancel();
      begin('presentation',true,true);
    }
    return {keepPlaying,mediaPaused,captureLeave,pip:()=>begin('presentation',true),pipPlay,resize:()=>begin('resize'),transition:()=>begin('presentation'),cancel};
  }
  root.FlowViewportPlayback={create};
  if(typeof module!=='undefined')module.exports={create};
})(globalThis);
