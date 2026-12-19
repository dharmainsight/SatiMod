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
