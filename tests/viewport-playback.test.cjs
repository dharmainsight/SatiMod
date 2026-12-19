const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../app/src/main/assets/controller/viewport-playback.js');
function fixture(options={}){
  let time=0,href='https://m.youtube.com/watch?v=test',selected,plays=0,reject=false;
  const timers=new Map();let id=0;
  const v={paused:false,ended:false,error:null,isConnected:true,currentTime:53,play(){plays++;if(reject)return Promise.reject(Error('blocked'));this.paused=false;return Promise.resolve();}};
  selected=v;
  const recovery=create({...options,video:()=>selected,location:()=>href,now:()=>time,schedule:(fn,delay)=>{timers.set(++id,{fn,at:time+delay});return id;},unschedule:i=>timers.delete(i)});
  return {v,recovery,plays:()=>plays,reject:()=>reject=true,url:u=>href=u,replace:()=>selected={...v},tick(ms){const end=time+ms;while(true){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;time=next[1].at;timers.delete(next[0]);next[1].fn();}time=end;}};
}
test('shrinking below half resumes a resize-paused video without seeking or replacing it',()=>{
 const f=fixture();f.recovery.resize();f.v.paused=true;f.tick(120);
 assert.equal(f.plays(),1);assert.equal(f.v.paused,false);assert.equal(f.v.currentTime,53);
 f.tick(2000);assert.equal(f.plays(),1);
});
test('already-paused, ended and failed media do not acquire play intent',()=>{
 for(const key of ['paused','ended','error']){const f=fixture();f.v[key]=true;f.recovery.resize();f.tick(2000);assert.equal(f.plays(),0);}
});
test('explicit controls and audio-focus pause cancel all queued recovery',()=>{
 const f=fixture();f.recovery.resize();f.v.paused=true;f.recovery.cancel();f.tick(2000);assert.equal(f.plays(),0);
});
test('continuous divider movement cannot extend retries indefinitely',async()=>{
 const f=fixture();f.reject();f.recovery.resize();f.v.paused=true;
 for(let i=0;i<20;i++){f.tick(100);f.recovery.resize();}
 await Promise.resolve();assert.equal(f.plays(),2);
});
test('navigation, video replacement, end and teardown invalidate the resize snapshot',()=>{
 for(const change of [f=>f.url('https://m.youtube.com/watch?v=next'),f=>f.replace(),f=>f.v.ended=true,f=>f.v.isConnected=false,f=>f.recovery.cancel()]){
  const f=fixture();f.recovery.resize();f.v.paused=true;change(f);f.tick(2000);assert.equal(f.plays(),0);
 }
});
test('home and Shorts keep their own autoplay behavior',()=>{
 for(const url of ['https://m.youtube.com/','https://m.youtube.com/shorts/abc']){const f=fixture();f.url(url);f.recovery.resize();f.v.paused=true;f.tick(2000);assert.equal(f.plays(),0);}
});

test('PiP captures playback before fullscreen exit and recovers a late pause',()=>{
 const f=fixture();f.recovery.transition();f.tick(1300);f.v.paused=true;f.tick(500);assert.equal(f.plays(),1);assert.equal(f.v.currentTime,53);
 f.v.paused=true;f.tick(1000);assert.equal(f.plays(),1);
});
test('PiP extends a pending resize snapshot without losing play intent or retry budget',()=>{
 const f=fixture();f.recovery.resize();f.v.paused=true;f.tick(120);f.recovery.transition();f.v.paused=true;f.tick(120);assert.equal(f.plays(),2);
 f.v.paused=true;f.recovery.transition();f.recovery.resize();f.tick(2200);assert.equal(f.plays(),2);
});
test('PiP respects manual pause, source changes, navigation, replacement and cancellation',()=>{
 for(const change of [f=>f.recovery.cancel(),f=>f.v.currentSrc='blob:next',f=>f.url('https://m.youtube.com/watch?v=other'),f=>f.replace()]){
  const f=fixture();f.recovery.transition();f.v.paused=true;change(f);f.tick(2200);assert.equal(f.plays(),0);
 }
 const paused=fixture();paused.v.paused=true;paused.recovery.transition();paused.tick(2200);assert.equal(paused.plays(),0);
});

test('a replacement source cannot inherit a resize snapshot when PiP starts',()=>{
 const f=fixture();f.recovery.resize();f.v.paused=true;f.v.currentSrc='blob:new';f.recovery.transition();f.tick(2200);assert.equal(f.plays(),0);
});
test('Shorts resize does not arm recovery or erase an explicit PiP transition',()=>{
 const f=fixture();f.url('https://m.youtube.com/shorts/abc');f.recovery.transition();f.v.paused=true;f.recovery.resize();f.tick(120);assert.equal(f.plays(),1);
});

test('Home remembers fullscreen playback across a pause before PiP and a resize',()=>{
 const f=fixture();f.recovery.captureLeave();f.v.paused=true;f.recovery.resize();
 f.tick(300);assert.equal(f.plays(),0);
 f.recovery.pip();f.tick(120);assert.equal(f.plays(),1);assert.equal(f.v.currentTime,53);
});
test('focus loss alone, expired snapshots and explicit pauses never start playback',()=>{
 for(const change of [f=>f.tick(1201),f=>f.recovery.cancel(),f=>f.replace(),f=>f.v.currentSrc='other',f=>f.url('https://m.youtube.com/watch?v=2')]){
  const f=fixture();f.recovery.captureLeave();f.v.paused=true;change(f);f.recovery.pip();f.tick(3000);assert.equal(f.plays(),0);
 }
 const f=fixture();f.v.paused=true;f.recovery.captureLeave();f.recovery.pip();f.tick(3000);assert.equal(f.plays(),0);
});
test('explicit PiP play backs up a failed media action but never duplicates a successful one',()=>{
 for(const success of [true,false]){
  const f=fixture();f.v.paused=true;f.recovery.pipPlay();if(success)f.v.paused=false;
  f.tick(2200);assert.equal(f.plays(),success?0:1);
 }
});
test('PiP play retries are bounded and cancelled by pause or media change',()=>{
 for(const change of [f=>f.recovery.cancel(),f=>f.replace(),f=>f.v.currentSrc='other',f=>f.v.ended=true]){
  const f=fixture();f.v.paused=true;f.recovery.pipPlay();change(f);f.tick(3000);assert.equal(f.plays(),0);
 }
 const f=fixture();f.reject();f.v.paused=true;f.recovery.pipPlay();f.tick(3000);assert.equal(f.plays(),1);
});

test('a real re-pause ends PiP recovery without a second play, a frozen frame also fails',()=>{
 for(const paused of [true,false]){
  const results=[],f=fixture({onResult:(...args)=>results.push(args)});
  f.recovery.pip();f.v.paused=true;f.tick(120);f.v.paused=paused;
  f.tick(2080);assert.equal(f.plays(),1);
  assert.deepEqual(results,[[false,'pip progress']]);
 }
});
test('PiP ends the retry timer at 2.2s but keeps the same playback intent',()=>{
 const results=[],f=fixture({onResult:(...args)=>results.push(args)});
 f.recovery.pip();f.tick(2199);assert.equal(f.recovery.keepPlaying(f.v),true);
 f.v.currentTime+=2;f.tick(1);assert.equal(f.recovery.keepPlaying(f.v),true);
 assert.equal(f.plays(),0);assert.deepEqual(results,[[true,'pip progress']]);
});
test('only live PiP intent on the same node, source and URL can suppress page pause',()=>{
 for(const change of [f=>f.recovery.cancel(),f=>f.replace(),f=>f.v.currentSrc='other',f=>f.v.ended=true,
  f=>f.v.error=true,f=>f.v.isConnected=false,f=>f.url('https://m.youtube.com/watch?v=2'),f=>f.recovery.transition()]){
  const f=fixture();f.recovery.resize();assert.equal(f.recovery.keepPlaying(f.v),false);
  f.recovery.pip();assert.equal(f.recovery.keepPlaying(f.v),true);
  change(f);assert.equal(f.recovery.keepPlaying(f.v),false);
 }
});
test('user pause after a brief PiP resume cancels the later attempt',()=>{
 const f=fixture();f.recovery.pip();f.v.paused=true;f.tick(120);
 f.recovery.cancel();f.v.paused=true;f.tick(2200);assert.equal(f.plays(),1);
});

test('long-running PiP needs no timer or automatic replay and drops intent on stop',()=>{
 for(const stop of [f=>f.recovery.cancel(),f=>f.recovery.transition(),f=>f.replace(),f=>f.v.ended=true,
  f=>f.v.error=true,f=>f.v.currentSrc='other',f=>f.url('https://m.youtube.com/watch?v=2'),
  f=>{f.v.paused=true;f.recovery.mediaPaused(f.v);f.v.paused=false;}]){
  const f=fixture();f.recovery.pip();f.v.currentTime+=3;f.tick(3000);
  f.recovery.resize();f.tick(3600000);
  assert.equal(f.recovery.keepPlaying(f.v),true);
  stop(f);assert.equal(f.recovery.keepPlaying(f.v),false);assert.equal(f.plays(),0);
 }
});
test('failed PiP play cannot protect a later unrelated play',()=>{
 const f=fixture();f.reject();f.v.paused=true;f.recovery.pipPlay();f.tick(3000);
 f.v.paused=false;assert.equal(f.recovery.keepPlaying(f.v),false);assert.equal(f.plays(),1);
});
