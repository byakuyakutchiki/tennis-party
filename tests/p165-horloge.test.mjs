// Étape 1 (contrat 0122-C amendé par 0123-G) — SYNTHETIC tests: the « Contact tamis » routes on an explicit simulation
// clock. No wall-clock timer, no wait(): every request and tick is dated on independent calendars (camera capture +
// latency, phone sensor + latency, server ticks). Oracles are written by hand BEFORE execution, from the fixture geometry,
// never from the code under test. Red on 9a9a142 (createApp ignores { clock }, app.tick does not exist), green after.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {resolveContact} from '../public/contact-resolver.js';
import {roomBase,GRAVITY} from '../public/room-rules.js';
import {STRING_A} from '../public/string-contact.js';
import {createCapture,append} from '../public/capture.js';
import {frame,JOINTS} from '../public/body-rec.js';
import {createApp} from '../server.mjs';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,FACING=[.5,.5,.5,.5];
// T0 far from performance.now(): a hidden wall clock anywhere in the chain shows up as a gap of ~5000 s.
const T0=5_000_000,TB=T0+1000,TC=TB+211.3,END=TB+900,REPEAT=Number(process.env.TP_REPEAT??200);
const manualClock=(t=T0)=>({t,manual:true,now(){return this.t;}});

// One server per scenario, disposed explicitly: sockets closed, server closed and awaited, folder removed — also when the
// setup fails (0124-G: no artificial load accumulated by the 200 repetitions).
async function openServer({contact=true,D=150}={}){
 const dir=mkdtempSync(join(tmpdir(),'tp165-')),clock=manualClock(),app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),clock});
 const dispose=async()=>{try{app.close();app.server.closeAllConnections?.();if(app.server.listening)await once(app.server,'close');}finally{rmSync(dir,{recursive:true,force:true});}};
 try{
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  assert.equal(typeof app.tick,'function','horloge manuelle : app.tick absent (createApp ignore { clock })');
  const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
  const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});
  const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
  await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
  const start=await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true,...(contact?{contact:{D,margin:0}}:{})});assert.equal(start.status,200,JSON.stringify(start.body));
  return {app,clock,post,base,admin,token,D,dispose};
 }catch(e){await dispose();throw e;}
}
async function simServer(t,o){const env=await openServer(o);t.after(env.dispose);return env;}

// Tick calendars AFTER TB (before TB: regular 33 ms, with a tick exactly at TB where the ball is placed).
const every=ms=>{const a=[];for(let t=TB+ms;t<=END;t+=ms)a.push(t);return a;};
function irregular(seed=7){let s=seed;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;const a=[];for(let t=TB+30+40*rnd();t<=END;t+=30+40*rnd())a.push(t);return a;}
// A delayed TICK only (requests keep arriving on time): `gap` ms without tick from the last tick before `at`.
function stall(gap,at){const a=[];let t=TB;while(t+33<at){t+=33;a.push(t);}t+=gap;a.push(t);while(t+33<=END){t+=33;a.push(t);}return a;}
const CALENDARS={'33 ms':every(33),'47 ms':every(47),'irrégulier 30–70 ms':irregular(),'tick retardé 250 ms (option)':stall(250,TC-100)};

// The ball is placed at TB on the server state, 0.30 m + 7.5 m/s × 0.2113 s in front of the bed plane at TC; the head comes
// toward it at `speed` m/s along the face normal, so the ball surface reaches the bed centre EXACTLY at TC (analytic).
// cam / phone: delivery latencies (ms) after capture / sensing; drop*: ]from, to[ capture times never delivered.
// backlog [S, E[: the whole server is blocked (event loop busy): nothing it receives in that span is handled before E; at E
// one tick runs first (timers before I/O), then the queued requests in their arrival order — nothing invented, nothing reordered.
// probe(at, app): called before each delivery (state checks BEFORE a given arrival).
async function play(env,{ticks,cam=20,phone=10,dropArm=null,dropPhone=null,speed=3,dx=0,backlog=null,probe=null}){
 const {app,clock,post,admin,token}=env,L=app.g.depths[0],za=(480-L)/40,s=(TC-TB)/1000,x0=L+72,bx=x0-300*s,bz=60-GRAVITY*s*s/2,Zp=(480-bx)/40+R;
 const head=t=>[dx,bz/40,Zp-speed*(t-TC)/1000],ev=[],responses=[],sent={arm:0,phone:0};
 const send=(p,b)=>post(p,b).then(r=>{responses.push({p,status:r.status,reason:r.body?.reason??r.body?.error});return r;});
 const pre=[];for(let t=T0+33;t<TB;t+=33)pre.push(t);
 for(const t of [...pre,TB,...ticks])ev.push({at:t,o:0,run:()=>{app.tick();if(t===TB){app.g.ball={x:x0,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';}}});
 for(let k=0;;k++){const cap=T0+10+k*100/3;if(cap>END)break;if(dropArm&&cap>dropArm[0]&&cap<dropArm[1])continue;
  const H=head(cap),arm=cap>=TB?[{t:cap,wrist:[H[0],H[1]-.482,H[2]-za],elbow:[H[0],H[1]-.782,H[2]-za]}]:null;if(arm)sent.arm++;
  ev.push({at:cap+cam,o:1,arm:!!arm,run:()=>send('/api/body',{admin,position:0,depth:0,hand:'right',at:1,...(arm?{arm}:{})})});}
 for(let sensed=TB-200;sensed<=END;sensed+=40){if(dropPhone&&sensed>dropPhone[0]&&sensed<dropPhone[1])continue;sent.phone++;
  ev.push({at:sensed+phone,o:2,run:()=>send('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:sensed,clock:{offset:0,rtt:2}})});}
 ev.push({at:TC-45,o:3,run:()=>send('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:TC-60,clock:{offset:0,rtt:2}})});
 ev.sort((a,b)=>a.at-b.at||a.o-b.o);
 let run=ev;if(backlog){const [S,E]=backlog,inside=e=>e.at>=S&&e.at<E;run=[...ev.filter(e=>e.at<S),{at:E,o:0,run:()=>app.tick()},...ev.filter(e=>inside(e)&&e.o!==0).map(e=>({...e,at:E})),...ev.filter(e=>e.at>=E)];}
 for(const e of run){probe?.(e.at,app,e);clock.t=e.at;await e.run();}
 const decs=app.contact.decisions;
 return {D:env.D,decs,dec:decs.at(-1),event:app.g.contactEvent??null,ball:{...app.g.ball},phase:app.g.phase,body:app.g.body,track:app.contact.ball,anchor:app.contact.anchor,geo:{bx,bz,Zp,x0},responses,sent,admitted:{arm:app.contact.arm.filter(a=>a.t>=TB).length,phone:app.contact.racket.length}};
}
const show=r=>JSON.stringify({decs:r.decs,event:r.event&&{t:r.event.t,seq:r.event.seq},tc:TC,bad:r.responses?.filter(x=>x.status!==200)});
// Every request answered 200 and every stimulus sent was admitted into the history (not only sent).
function delivered(r){assert.deepEqual(r.responses.filter(x=>x.status!==200),[],'HTTP');assert.equal(r.admitted.arm,r.sent.arm,'camera frames admitted');assert.equal(r.admitted.phone,r.sent.phone,'phone samples admitted');}

// ---------- 1. Hidden clocks (0123-G point 1): the injected clock reaches every consumer.
test('Clock: in manual mode no wall-clock timer runs (the state never moves between two explicit ticks)', async t=>{
 const env=await simServer(t),{app}=env;app.g.ball={x:400,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';
 const before=JSON.stringify(app.g.ball);await new Promise(r=>setTimeout(r,150));
 assert.equal(JSON.stringify(app.g.ball),before,'ball moved without a tick');assert.equal(app.contact.ball.length,0,'tick recorded without app.tick');
});
test('Clock: /api/time, the body freshness and the engine tick all read the injected clock (no performance.now default)', async t=>{
 const env=await simServer(t),{app,clock,post,base,admin}=env;
 assert.equal((await (await fetch(base+'/api/time')).json()).t,T0,'/api/time');
 clock.t=T0+500;await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});assert.equal(app.g.body?.at,T0+500,'body dated by the clock');
 // engine.mjs tick(g,dt,now=performance.now()): with the default, now − body.at ≈ −5000 s and the body is dropped.
 clock.t=T0+533;app.tick();assert.ok(app.g.body,'body kept by a tick dated on the same clock');
 clock.t=T0+500+349;app.tick();assert.ok(app.g.body,'still fresh at 349 ms');clock.t=T0+500+351;app.tick();assert.equal(app.g.body,null,'stale at 351 ms (ROOM_MAX_AGE 350)');
});
test('Clock: the trial preflight (createTrials) uses the same clock as the uploads it judges', async t=>{
 const env=await simServer(t,{contact:false}),{app,clock,post,admin,token}=env;await post('/api/practice',{admin,action:'stop'});
 await post('/api/trace',{on:true,admin});const {body:{trial}}=await post('/api/trial',{admin,action:'prepare',label:'smash',hand:'left'});assert.ok(trial?.id,'trial prepared');
 const from=T0+10,to=T0+1010,c=createCapture({label:'smash',hand:'left',durationMs:10000});c.trialId=trial.id;c.clock={origin:from,offset:0,rtt:4};
 for(let ts=from;ts<=to;ts+=30){append(c,'motion',{rotationRate:{alpha:10,beta:0,gamma:0},acceleration:{x:1,y:0,z:0}},ts-from);append(c,'orientation',{alpha:0,beta:0,gamma:0},ts-from);}
 const lm=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
 const b={schema:1,kind:'body',hand:'left',trialId:trial.id,joints:JOINTS,durationMs:10000,clock:{origin:from,offset:0,rtt:1},calibration:null,markers:[],frames:Array.from({length:Math.floor((to-from)/30)+1},(_,i)=>frame(i*30,lm,null))};
 for(let tt=T0+33;tt<=to+1100;tt+=33){clock.t=tt;app.tick();}
 clock.t=to+1100;assert.equal((await post('/api/capture',{token,id:'0000000000000011',capture:c})).status,200);assert.equal((await post('/api/body-capture',{admin,id:'0000000000000012',capture:b})).status,200);
 for(let tt=to+1133;tt<=to+2300;tt+=33){clock.t=tt;app.tick();}
 const {body:{trial:v}}=await post('/api/trial',{admin,action:'status'});assert.equal(v?.ready,true,'preflight judged on the injected clock: '+JSON.stringify(v));
});
test('Clock: static check — no performance.now() in server.mjs outside the default clock, every tick() call is dated, trials get the clock', ()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
 assert.equal((src.match(/performance\.now\(\)/g)??[]).length,1,'exactly one performance.now(): the default clock');
 // A1 (0136-G §1, declared, strengthened): every call carries the real instant (body freshness) AND the simulated start t0.
 // The arguments may contain one level of parentheses (nowMs()): the former pattern stopped at the first « ) ».
 for(const m of src.matchAll(/\btick\(g,((?:[^()]|\([^()]*\))*)\)/g))assert.equal(m[1].split(',').length,3,'tick(g,'+m[1]+') without its instant and its simulated start');
 assert.match(src,/createTrials\(\{[^}]*clock/,'createTrials receives the clock');
});

// ---------- 2. Calendars (0123-G point 2): oracle per calendar, written before execution.
// Contact oracle (also migrates the assertions of the wall-clock routes TP-C01 P1 and A04, 0124-G): one decision per stroke,
// t_c analytic, event = recorded restart = incoming ball centre at t_c (analytic from the state placed at TB), the drawn-bed
// reference, no double tick (every later tick of the new path is the outgoing ballistic from the restart), body kept.
function contactOracle(r){
 delivered(r);assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'contact',show(r));close(r.dec.t,TC,.05,'t_c');
 assert.deepEqual(r.decs.filter(d=>d.requestId===r.dec.requestId).map(d=>d.status),['contact'],'one decision per requestId');
 assert.ok(r.event&&r.event.seq===1&&r.event.t===r.dec.t,show(r));
 assert.ok(Array.isArray(r.event.ref?.head)&&r.event.ref.head.length===3&&Array.isArray(r.event.ref.v)&&Number.isFinite(r.event.radius),'bed reference');
 const c=r.track.find(b=>b.t===r.event.t&&b.epoch===r.dec.epoch);assert.ok(c,'event = recorded restart');assert.equal(r.event.x,c.x);assert.equal(r.event.z,c.z);
 const s=(r.dec.t-TB)/1000;close(c.x,r.geo.x0-300*s,1e-6,'restart x = incoming centre at t_c');close(c.z,60-GRAVITY*s*s/2,1e-6,'restart z');
 // Oracle corrected after the first green run (declared): the restart is recorded at t_c in a NEW epoch, after a tick of the
 // old epoch past t_c — by design (0116-C/0117-G). The invariant is: strictly increasing WITHIN each epoch.
 for(const e of new Set(r.track.map(b=>b.epoch))){const times=r.track.filter(b=>b.epoch===e).map(b=>b.t);assert.ok(times.every((x,i)=>i===0||x>times[i-1]),'ball history strictly increasing in epoch '+e);}
 const path=r.track.filter(b=>b.epoch===r.dec.epoch);assert.equal(path[0].t,r.event.t,'the returned path starts exactly at t_c');
 const later=path.slice(1).filter(b=>!b.capped&&b.bounces===c.bounces&&b.phase==='playing');assert.ok(later.length>3,'ticks after the contact');
 for(const b of later){const d=(b.t-c.t)/1000;close(b.x,c.x+c.vx*d,1e-6,'x '+Math.round(b.t-c.t)+' ms after');close(b.z,c.z+c.vz*d-GRAVITY*d*d/2,1e-6,'z (no double tick)');}
 assert.ok(r.ball.vx>0&&r.ball.hitter===0,'returned toward the coach');assert.ok(r.body,'body never dropped by the post-contact advance');
}
for(const name of ['33 ms','47 ms','irrégulier 30–70 ms'])test('Calendar '+name+': contact at the analytic t_c (± 0.05 ms), one decision, exact event, no double tick, every stimulus admitted', async t=>{
 contactOracle(await play(await simServer(t),{ticks:CALENDARS[name]}));
});
const capped60=async env=>{const {app,clock}=env;for(const x of [T0+33,T0+66])(clock.t=x,app.tick());app.g.ball={x:400,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';for(const x of [T0+99,T0+159,T0+192])(clock.t=x,app.tick());return app;};
function capped60Oracle(app){close(app.g.ball.x,400-300*(.033+.050+.033),1e-9,'33 + 50 (capped) + 33 ms of flight');assert.equal(app.contact.ball.length,0,'option off: no contact history');}
test('Calendar blocage 60 ms WITHOUT the option: the tick is capped at 50 ms exactly as before (the ball flies 50 ms, not 60), nothing recorded', async t=>{
 capped60Oracle(await capped60(await simServer(t,{contact:false})));
});
function cappedOracle(r){
 delivered(r);assert.ok(r.track.some(b=>b.capped),'capped tick marked');assert.equal(r.event,null,show(r));assert.notEqual(r.ball.hitter,0,'no return');
 assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'unobservable',show(r));assert.ok(r.dec.reasons.some(x=>/balle/.test(x)),show(r));
}
test('Delayed TICK 250 ms with the option (requests keep arriving; stall over t_c): capped tick marked, no impact across the hole, no return, « unobservable » (ball)', async t=>{
 cappedOracle(await play(await simServer(t),{ticks:CALENDARS['tick retardé 250 ms (option)']}));
});
test('Isolated anchor hole: one tick 120 ms late over t_c (not capped, ball ballistic) → player anchor link 120 > anchorLink 100 → « unobservable » (anchor), no event', async t=>{
 const r=await play(await simServer(t),{ticks:stall(120,TC-40)});delivered(r);
 assert.ok(!r.track.some(b=>b.capped),'not capped');assert.equal(r.event,null,show(r));assert.equal(r.dec?.status,'unobservable',show(r));assert.ok(r.dec.reasons.some(x=>/ancre/.test(x)),show(r));
});
// Oracle CORRECTED (0128-G, option A, declared): my first oracle « contact at t_c + 90 » contradicted the isolated anchor hole
// above — same mechanism (no tick for 169 ms > anchorLink 100 over t_c). The anchor is sampled at ticks only, so the hole
// covers the impact: « unobservable » = measure insufficient, never a missed or a successful stroke. Thresholds and calendar unchanged.
test('Server backlog 150 ms over t_c ([t_c − 60, t_c + 90[): one tick then the queued requests at t_c + 90, in order → every request admitted, anchor hole > 100 ms over t_c, no capped tick → one « unobservable » (anchor), no event, no return', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],backlog:[TC-60,TC+90]});delivered(r);
 assert.ok(!r.track.some(b=>b.capped),'no capped tick');
 const a=r.anchor.filter(x=>x.t<=TC).at(-1),b=r.anchor.find(x=>x.t>TC);assert.ok(a&&b&&b.t-a.t>100,'anchor hole over t_c: '+(b?.t-a?.t));
 assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'unobservable',show(r));assert.ok(r.dec.reasons.some(x=>/ancre/.test(x)),show(r));
 assert.equal(r.event,null,show(r));assert.ok(!r.track.some(b=>b.hitter===0),'ball never returned by the player');
});
test('Server backlog 250 ms over t_c ([t_c − 60, t_c + 190[): the single tick after it is capped (269 ms > 200) → ball hole over t_c → « unobservable », never a late impact', async t=>{
 cappedOracle(await play(await simServer(t),{ticks:CALENDARS['33 ms'],backlog:[TC-60,TC+190]}));
});
// 0128-G §1 — POSITIVE control: a small real backlog the game must survive. Calendar chosen by hand, before execution:
// ticks every 33 ms from TB (…, TB+165, [TB+198, TB+231 swallowed], TB+262, TB+264, …); server blocked over [TB+168, TB+262[.
// Tick gap 165 → 262 = 97 ms ≤ anchorLink 100, not capped (< 200). Phone samples sensed at TB+160, +200, +240 arrive at
// +170, +210, +250 (phone +10 ms): all three are queued and handled at the SAME server instant TB+262, after its tick.
// Camera frames queued likewise (no limiter). Decision at TB+262 = t_c + 50.7 ≤ t_c + D − δ = t_c + 125.
const SMALL=[TB+168,TB+262];
test('Server backlog 97 ms over t_c (positive control): three phone samples handled in one burst, all admitted → one analytic contact, applied in budget', async t=>{
 const queued=[];for(let sensed=TB-200;sensed<=END;sensed+=40)if(sensed+10>=SMALL[0]&&sensed+10<SMALL[1])queued.push(sensed);
 assert.deepEqual(queued.map(x=>x-TB),[160,200,240],'three samples in the burst');
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],backlog:SMALL});
 assert.ok(!r.track.some(b=>b.capped),'no capped tick');
 const a=r.anchor.filter(x=>x.t<=TC).at(-1),b=r.anchor.find(x=>x.t>TC);assert.ok(b.t-a.t<=100,'anchor gap over t_c '+(b.t-a.t));close(b.t-a.t,97,1e-6,'tick gap');
 contactOracle(r);// includes delivered(r): every pose answered 200 and admitted into the history (the 3 of the burst included)
 assert.ok(r.dec.tDec>=SMALL[1]&&r.dec.tDec<=TC+r.D-25,'t_dec '+(r.dec.tDec-TC)+' after t_c');
});
// Gain over the old limiter (EMULATED, declared: the old code is not run): it kept only the first of a same-instant burst
// (25 ms between two arrivals), so the samples sensed at TB+200 and TB+240 were refused (429). Without them the racket
// samples around t_c are 120 ms apart (> racketLink 100): the same scene could not be measured.
test('Server backlog 97 ms, old limiter emulated (the two later samples of the burst refused) → « unobservable » (orientation), no event: the bucket is what makes the positive control measurable', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],backlog:SMALL,dropPhone:[TB+190,TB+250]});
 assert.equal(r.sent.phone,r.admitted.phone);assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'unobservable',show(r));
 assert.ok(r.dec.reasons.some(x=>/orientation/.test(x)),show(r));assert.equal(r.event,null,show(r));
});

// ---------- 3. Losses and late deliveries (0123-G point 2).
test('Loss near the impact only: camera frames captured in ]t_c − 40, t_c + 40[ never arrive → « unobservable », no event (never a contact across the hole)', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],dropArm:[TC-40,TC+40]});delivered(r);
 assert.equal(r.event,null,show(r));assert.equal(r.dec?.status,'unobservable',show(r));
});
test('Loss near the impact only: phone samples sensed in ]t_c − 60, t_c + 60[ never arrive → « unobservable », no event', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],dropPhone:[TC-60,TC+60]});delivered(r);
 assert.equal(r.event,null,show(r));assert.equal(r.dec?.status,'unobservable',show(r));
});
// Decisive frame: the first one captured after t_c + 5 (the head velocity needs t_c ± 5 ms), captured at t_b + 243.3 = t_c + 32.
const DECISIVE=TB+10+700/3;
test('Late camera (+60 ms): nothing decided and no event BEFORE the decisive frame arrives (t_c + 92), then contact at that arrival ≤ t_c + 125', async t=>{
 const early=[];const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],cam:60,probe:(at,app)=>{if(at<DECISIVE+60&&(app.contact.decisions.length||app.g.contactEvent))early.push(at-TC);}});
 assert.deepEqual(early,[],'decided before the decisive frame');contactOracle(r);close(r.dec.tDec,DECISIVE+60,.11,'decided at its arrival');assert.ok(r.dec.tDec<=TC+125);
});
test('Late camera (+110 ms): the decisive frame arrives at t_c + 142 > t_c + 125 → « late », no event, no return', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],cam:110});delivered(r);
 assert.equal(r.dec?.status,'late',show(r));assert.equal(r.event,null);assert.notEqual(r.ball.hitter,0);
});
test('Display delay D = 120 ms (visual reference, budget t_c + 95): camera +60 → arrival t_c + 92 → contact; camera +80 → t_c + 112 → « late » (contact with D = 150)', async t=>{
 const a=await play(await simServer(t,{D:120}),{ticks:CALENDARS['33 ms'],cam:60});contactOracle(a);assert.ok(a.dec.tDec<=TC+95);
 const b=await play(await simServer(t,{D:120}),{ticks:CALENDARS['33 ms'],cam:80});delivered(b);assert.equal(b.dec?.status,'late',show(b));assert.equal(b.event,null);
 const c=await play(await simServer(t,{D:150}),{ticks:CALENDARS['33 ms'],cam:80});contactOracle(c);
});

// ---------- 4. Negatives through the routes (N1 tightened, N5).
test('N1 routes: same stroke, ball 1 m beside the bed → « miss » (never « unobservable »), min distance 0.834 m (1 − 0.116 − 0.05, by hand)', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],dx:1});delivered(r);
 assert.equal(r.dec?.status,'miss',show(r));close(r.dec.minDistance,1-STRING_A-R,.001,'minDistance');assert.equal(r.event,null);
});
// Found by the first green run of N1: the ball's rally ends (second bounce → point → new epoch) at about t_c + 340, the end
// of the candidate window, while the camera frames of the window's last milliseconds are still in flight (+20 ms). The
// server must WAIT for them (they are on their way, not missing), then judge « miss ».
test('Pass over red→green: the rally ends while the last frames of the window are in flight → wait, then « miss »; decided only once they arrived', async t=>{
 const env=await simServer(t),r=await play(env,{ticks:CALENDARS['33 ms'],dx:1}),lastFrame=env.app.contact.arm.filter(a=>a.t<=TC+340).at(-1);
 assert.equal(r.dec?.status,'miss',show(r));assert.ok(r.dec.tDec>=lastFrame.received,'decided after the last frame of the window arrived');
});
test('Pass over: if the frames never come, the candidate is closed after the window + wait (t_c + 540) as « unobservable », never left pending', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],dx:1,dropArm:[TC+300,END+1]});delivered(r);
 assert.equal(r.dec?.status,'unobservable',show(r));assert.ok(r.dec.tDec>=TC-60+400+200,show(r));
});
test('N5 routes: bed held still on the ball path (G1 from the phone, arm immobile) → « gesture » at t_c, no return', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],speed:0});delivered(r);
 assert.equal(r.dec?.status,'gesture',show(r));close(r.dec.t,TC,.05);assert.equal(r.event,null);assert.notEqual(r.ball.hitter,0);
});
// 0128-G §2 — MIGRATION of the wall-clock routes TP-C03 (p163-contact, kept as « TEMPS RÉEL » in test:charge). Same G1,
// same ball; the wait is no longer a sleep: every tick and arrival is dated, and the run goes to END, past the window + wait.
// By hand: the ball surface reaches the bed plane at t_c whatever the head speed (the plane is there at t_c), so the first
// meeting is at t_c; still (0) or receding (−2 m/s) the head does not move toward the ball → « gesture », never returned.
for(const speed of [0,-2])test('TP-C03 migrated: same ball, same G1, bed '+(speed?'receding '+speed+' m/s':'still')+' → the ball meets it at t_c but is NOT returned (« gesture »), one decision, no event', async t=>{
 const r=await play(await simServer(t),{ticks:CALENDARS['33 ms'],speed});delivered(r);
 assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'gesture',show(r));close(r.dec.t,TC,.05,'t_c');
 assert.equal(r.event,null,show(r));assert.ok(!r.track.some(b=>b.hitter===0),'ball never returned by the player');
});
// D = 20 ms < δ = 25: the budget t_c + D − δ is before t_c itself — no decision can reach the screen in time.
test('TP-C03 migrated: display budget D = 20 ms < δ → « late », never applied, no event, ball not returned', async t=>{
 const r=await play(await simServer(t,{D:20}),{ticks:CALENDARS['33 ms']});delivered(r);
 assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'late',show(r));close(r.dec.t,TC,.05,'the contact exists at t_c, only too late');
 assert.equal(r.event,null,show(r));assert.ok(!r.track.some(b=>b.hitter===0),'ball never returned by the player');
});

// ---------- 5. Determinism: REPEAT runs per calendar (TP_REPEAT, 200 by default), EACH checked against its oracle, one
// server per run disposed before the next; the count, the distribution and every failure are printed.
const fingerprint=r=>JSON.stringify({decs:r.decs.map(({requestId,...d})=>d),event:r.event,ball:r.ball,phase:r.phase});
const RUNS={
 '33 ms':async env=>{const r=await play(env,{ticks:CALENDARS['33 ms']});contactOracle(r);return fingerprint(r);},
 '47 ms':async env=>{const r=await play(env,{ticks:CALENDARS['47 ms']});contactOracle(r);return fingerprint(r);},
 'irrégulier 30–70 ms':async env=>{const r=await play(env,{ticks:CALENDARS['irrégulier 30–70 ms']});contactOracle(r);return fingerprint(r);},
 'tick retardé 250 ms (option)':async env=>{const r=await play(env,{ticks:CALENDARS['tick retardé 250 ms (option)']});cappedOracle(r);return fingerprint(r);},
 'blocage 60 ms (sans option)':async env=>{const app=await capped60(env);capped60Oracle(app);return JSON.stringify(app.g.ball);},
};
for(const [name,runOnce] of Object.entries(RUNS))test('Determinism '+name+': '+REPEAT+' runs, each conforming to the oracle, one single fingerprint (t_c to the bit)', async ()=>{
 const seen=new Map(),failures=[];let ok=0;
 for(let k=0;k<REPEAT;k++){let env=null;
  try{env=await openServer({contact:!name.includes('sans option')});const f=await runOnce(env);seen.set(f,(seen.get(f)??0)+1);ok++;}
  catch(e){failures.push({run:k,error:String(e.message).slice(0,300)});}
  finally{await env?.dispose();}}
 console.log('[déterminisme] '+name+' : TP_REPEAT='+REPEAT+' · conformes à l’oracle '+ok+'/'+REPEAT+' · empreintes distinctes '+seen.size+' '+JSON.stringify([...seen.values()])+(failures.length?' · échecs '+JSON.stringify(failures.slice(0,5)):''));
 assert.deepEqual(failures,[]);assert.equal(ok,REPEAT);assert.equal(seen.size,1,'distribution: '+JSON.stringify([...seen.values()]));
});

// ---------- 6. Camera cadence (0123-G point 3) — CHARACTERISATION of the current thresholds (armLink 80 between two
// samples, armGap 40 to the nearest), pure resolver, same scene as p164: green expected on 9a9a142 too, thresholds unchanged.
const ZA=(480-roomBase(0))/40,A=[0,0,ZA];
function scene(frames){
 const head=t=>[0,1.5,ZA-3*(t-1000)/1000],arm=frames.map(t=>{const H=head(t),w=[H[0],H[1]-.482,H[2]];return {t,wrist:[w[0]-A[0],w[1],w[2]-A[2]],elbow:[w[0]-A[0],w[1]-.3,w[2]-A[2]]};});
 const racket=[],anchor=[],ball=[];for(let t=900;t<=1460;t+=40)racket.push({t,q:FACING,timed:true,uncertainty:5});for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
 for(let t=967;t<=1500;t+=33){const dt=(t-1000)/1000;ball.push({t,x:roomBase(0)+12-300*dt,y:270,z:60-GRAVITY*dt*dt/2,vx:-300,vy:0,vz:-GRAVITY*dt,bounces:1,epoch:1});}
 return resolveContact({arm,racket,anchor,ball,epoch:1,side:1,radius:R,cand:{detect:1000},now:1700,params:{margin:0}});
}
const grid=(ms,jit=()=>0)=>{const a=[];for(let t=904;t<=1460;t+=ms)a.push(t+jit(t));return a;};
for(const fps of [15,20,30,60])test('Cadence '+fps+' images/s régulière → contact at 1023.8095 ms (± 0.05): armLink 80 and armGap 40 are met', ()=>{
 const c=scene(grid(1000/fps));assert.equal(c.status,'contact',JSON.stringify(c));close(c.t,1023.8095,.05);
});
test('Cadence 20 images/s with ONE 100 ms hole over t_c → « unobservable » (the link 100 > 80), never contact', ()=>{
 const c=scene(grid(50).filter(t=>!(t>980&&t<1050)));assert.equal(c.status,'unobservable',JSON.stringify(c));
});
test('Cadence 30 images/s with ±8 ms jitter → contact at the same t_c (interpolation between irregular frames)', ()=>{
 const c=scene(grid(100/3,t=>8*Math.sin(t*12.9898)));assert.equal(c.status,'contact',JSON.stringify(c));close(c.t,1023.8095,.05);
});
