const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const script=require('node:fs').readFileSync(require.resolve('../app/src/main/assets/controller/background-play.js'),'utf8');
test('PiP asks only the current single-video player and falls back on unsupported pages',()=>{
 const {window:w}=new JSDOM('<div id="movie_player"><video></video></div>',{url:'https://m.youtube.com/watch?v=test',runScripts:'outside-only'});
 try{
  w.eval(script);
  const d=w.document,v=d.querySelector('video'),p=v.parentNode;
  const request=()=>v.dispatchEvent(new w.Event('flowview-pip-resume',{bubbles:true,cancelable:true}));
  let calls=0;
  p.playVideo=()=>calls++;
  assert.equal(request(),true);
  d.documentElement.setAttribute('data-flowview-presentation','pip');
  assert.equal(request(),false);assert.equal(calls,1);
  const other=p.appendChild(d.createElement('video'));
  assert.equal(request(),true);assert.equal(calls,1);other.remove();
  p.playVideo=()=>{throw Error('unavailable');};assert.equal(request(),true);
  delete p.playVideo;assert.equal(request(),true);
 }finally{w.close();}
});

test('Home focus loss cannot repeatedly pause visible PiP, without affecting controls or normal tabs',()=>{
 const {window:w}=new JSDOM('<video></video><input>',{url:'https://m.youtube.com/watch?v=test',runScripts:'outside-only'});
 try{
  const d=w.document,root=d.documentElement,input=d.querySelector('input');
  w.eval(script);
  let pauses=0,blurs=0;
  w.addEventListener('blur',()=>pauses++);
  input.addEventListener('blur',()=>blurs++);
  const play=()=>{if(!d.hasFocus())pauses++;};
  assert.equal(d.hasFocus(),false);
  root.setAttribute('data-flowview-presentation','pip');
  w.dispatchEvent(new w.Event('blur'));
  input.dispatchEvent(new w.Event('blur'));
  for(let i=0;i<5;i++)play();
  assert.equal(pauses,0);assert.equal(blurs,1);
  w.history.pushState({},'','/');assert.equal(d.hasFocus(),false);
  w.history.pushState({},'','/watch?v=test');
  root.setAttribute('data-flowview-presentation','full');
  w.dispatchEvent(new w.Event('blur'));assert.equal(pauses,1);
  assert.equal(d.hasFocus(),false);
 }finally{w.close();}
});

test('PiP traces a page pause once, passes it through and restores the original method',()=>{
 const {window:w}=new JSDOM('<video></video><video></video>',{url:'https://m.youtube.com/watch?v=test',runScripts:'outside-only'});
 try{
  const d=w.document,[v,other]=d.querySelectorAll('video');
  let calls=0,signals=0;
  const original=w.HTMLMediaElement.prototype.pause=function(){calls++;};
  Object.defineProperty(v,'paused',{value:false});
  w.eval(script);
  d.documentElement.setAttribute('data-flowview-presentation','pip');
  d.addEventListener('flowview-pip-page-pause',()=>signals++);
  const watch=el=>el.dispatchEvent(new w.Event('flowview-pip-watch',{bubbles:true}));
  watch(v);watch(v);v.pause();other.pause();
  assert.equal(calls,2);assert.equal(signals,1);
  watch(other);assert.equal(v.pause,original);
  d.dispatchEvent(new w.Event('flowview-pip-unwatch'));assert.equal(other.pause,original);
  watch(v);w.dispatchEvent(new w.Event('pagehide'));assert.equal(v.pause,original);
 }finally{w.close();}
});

test('PiP keeps playing past 2.2s and honors Android pause, resume and exit',async()=>{
 const {window:w}=new JSDOM('<video></video>',{url:'https://m.youtube.com/watch?v=test',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  let handle,paused=false,pauses=0,plays=0;
  let time=0,id=0;
  const timers=new Map();
  w.performance.now=()=>time;
  w.setTimeout=(fn,ms)=>{timers.set(++id,{fn,at:time+ms});return id;};
  w.clearTimeout=i=>timers.delete(i);
  function advance(ms){
   const end=time+ms;
   for(const [key,t] of [...timers].sort((a,b)=>a[1].at-b[1].at)){
    if(t.at>end||!timers.delete(key))continue;
    time=t.at;t.fn();
   }
   time=end;
  }
  const messages=[],v=w.document.querySelector('video');
  w.browser={runtime:{connectNative:()=>({onMessage:{addListener(fn){handle=fn;}},
    onDisconnect:{addListener(){}},postMessage:m=>messages.push(m)})}};
  Object.defineProperty(v,'paused',{get:()=>paused});
  w.HTMLMediaElement.prototype.pause=function(){paused=true;pauses++;};
  w.HTMLMediaElement.prototype.play=function(){paused=false;plays++;return Promise.resolve();};
  for(const name of ['background-play','viewport-playback','content']){
   w.eval(require('node:fs').readFileSync(require.resolve('../app/src/main/assets/controller/'+name+'.js'),'utf8'));
  }
  handle({command:'presentation',mode:'full',revision:1});
  handle({command:'preparePip'});
  handle({command:'presentation',mode:'pip',revision:2});
  for(let i=0;i<40;i++){v.currentTime+=0.25;advance(250);v.pause();}
  assert.ok(messages.some(m=>m.signal==='page pause suppressed x32'));
  assert.ok(messages.some(m=>m.reason==='pip progress'&&m.ok));
  assert.equal(pauses,0);assert.equal(plays,0);assert.equal(paused,false);
  handle({command:'pause'});assert.equal(paused,true);assert.equal(pauses,1);
  handle({command:'preparePipPlay',revision:2});v.play();
  for(let i=0;i<40;i++){v.currentTime+=0.25;advance(250);v.pause();}
  assert.equal(paused,false);assert.equal(plays,1);
  assert.equal(messages.filter(m=>m.reason==='pip progress'&&m.ok).length,2);
  handle({command:'cancelPlaybackRecovery'});v.pause();assert.equal(paused,true);
  handle({command:'play'});v.pause();assert.equal(paused,false);
  handle({command:'presentation',mode:'full',revision:3});v.pause();assert.equal(paused,true);
  await new Promise(resolve=>setImmediate(resolve));
  w.dispatchEvent(new w.Event('pagehide'));
 }finally{w.close();}
});
