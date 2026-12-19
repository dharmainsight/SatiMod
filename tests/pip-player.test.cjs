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
