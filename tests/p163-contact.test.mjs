// P1.6.3 lot A (0110-G, 0112-C amended by 0113-G) — SYNTHETIC tests. The ball is returned only when the moving string
// bed meets it with a real stroke toward the ball. Expected values are computed BY HAND here (independent oracle), never
// by the resolver under test. Part 1: the pure resolver. Part 2: the real server routes (red on 0a73990, green after).
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {resolveContact,deliverable,separates,racketAt,CONTACT_DEFAULTS} from '../public/contact-resolver.js';
import {racketAxes} from '../public/pose.js';
import {roomBase,GRAVITY} from '../public/room-rules.js';
import {STRING_A} from '../public/string-contact.js';
import {createApp} from '../server.mjs';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,L=roomBase(0),ZA=(480-L)/40,A=[0,0,ZA],G=GRAVITY/40;// court metres; player 0 (side +1) anchor
// Phone quaternion whose racketAxes (side +1) are the wanted court shaft S and court normal N (court→phone: [c0,−c2,c1]).
function quatFor(S,N){const ph=c=>[c[0],-c[2],c[1]],y=ph(S),x=ph(N),z=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const m=[[x[0],y[0],z[0]],[x[1],y[1],z[1]],[x[2],y[2],z[2]]],tr=m[0][0]+m[1][1]+m[2][2];
 if(tr>0){const s=Math.sqrt(tr+1)*2;return [s/4,(m[2][1]-m[1][2])/s,(m[0][2]-m[2][0])/s,(m[1][0]-m[0][1])/s];}
 if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){const s=Math.sqrt(1+m[0][0]-m[1][1]-m[2][2])*2;return [(m[2][1]-m[1][2])/s,s/4,(m[0][1]+m[1][0])/s,(m[0][2]+m[2][0])/s];}
 if(m[1][1]>m[2][2]){const s=Math.sqrt(1+m[1][1]-m[0][0]-m[2][2])*2;return [(m[0][2]-m[2][0])/s,(m[0][1]+m[1][0])/s,s/4,(m[1][2]+m[2][1])/s];}
 const s=Math.sqrt(1+m[2][2]-m[0][0]-m[1][1])*2;return [(m[1][0]-m[0][1])/s,(m[0][2]+m[2][0])/s,(m[1][2]+m[2][1])/s,s/4];}
const UP=[0,1,0],FACING=quatFor(UP,[0,0,-1]),BACK=quatFor(UP,[0,0,1]);
// Wrist/elbow (relative to the anchor) that put the racket head at H with a vertical forearm and a vertical shaft:
// hand = wrist + 0.052·up, head = hand + 0.43·shaft (athlete3d.js racketGeometry) → wrist = H − 0.482·up.
const armFor=(t,H,shaft=UP)=>{const wrist=[H[0]-.43*shaft[0],H[1]-.052-.43*shaft[1],H[2]-.43*shaft[2]];return {t,wrist:wrist.map((v,i)=>v-A[i]),elbow:[wrist[0]-A[0],wrist[1]-.3,wrist[2]-A[2]]};};
// 0110-G fixture: ball 0.30 m in front of the bed plane at t = 1000, 7.5 m/s toward the player, ball centre height 1.5 m.
const BALL0={x:L+12,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1};
const ballTicks=(t0=1000,t1=1500)=>{const out=[];for(let t=t0-33;t<=t1;t+=33){const dt=(t-t0)/1000;out.push({t,x:BALL0.x+BALL0.vx*dt,y:270,z:BALL0.z-GRAVITY*dt*dt/2,vx:BALL0.vx,vy:0,vz:-GRAVITY*dt,bounces:1,epoch:1});}return out;};
const anchorTicks=(t0=940,t1=1500)=>{const o=[];for(let t=t0;t<=t1;t+=33)o.push({t,a:A});return o;};
// Head moving toward the ball (−z) at `speed` m/s from the bed plane z = ZA at t = 1000; lateral offset dx; arm samples every 33 ms
// at times that never coincide with the contact (contact BETWEEN two camera frames).
function scene({speed=3,dx=0,q=FACING,qs=null,t1=1460,armEvery=33,armFrom=904,hole=null,uncertainty=5,timed=true,shaft=null}={}){
 const head=t=>[dx,1.5,ZA-speed*(t-1000)/1000],arm=[];
 for(let t=armFrom;t<=t1;t+=armEvery)if(!(hole&&t>hole[0]&&t<hole[1]))arm.push(armFor(t,head(t),shaft?.(t)));
 const racket=[];for(let t=900;t<=t1;t+=40)racket.push({t,q:qs?qs(t):q,timed,uncertainty});
 return {arm,racket,anchor:anchorTicks(),ball:ballTicks(),epoch:1,side:1,radius:R,cand:{detect:1000}};
}
const run=(s,o={})=>resolveContact({...s,now:o.now??1110,params:{margin:0,...o.params}});

test('setup check: the fixture quaternion gives a vertical shaft and a face normal along −z (court frame)', ()=>{
 const ax=racketAxes(FACING,1);close(ax.shaft[1],1,1e-12);close(ax.normal[2],-1,1e-12);
 const r=racketAt(1000,{...scene(),now:1110});close(r.geo.head[2],ZA,1e-9,'head on the bed plane at t=1000');close(r.geo.head[1],1.5,1e-9);
});

test('TP-C01 P1: bed moving toward the ball at 3 m/s + real stroke → contact at 1023.81 ms (hand oracle), between two camera frames', ()=>{
 // Closing speed 7.5 + 3 = 10.5 m/s; gap 0.30 − 0.05 = 0.25 m → 23.81 ms (0113-G). 1 ms steps → first step at or after it: 1024.
 const c=run(scene({speed:3}));assert.equal(c.status,'contact',c.reasons.join());close(c.t,1023.8095,.05,'t_c, hand oracle 0.25/10.5 s');assert.equal(c.assisted,false);
 close(c.headToward,3,1e-6,'head speed toward the ball');assert.equal(c.face,-1);[0,0,-1].forEach((v,i)=>close(c.normal[i],v,1e-9,'normal toward the ball'));
 // The ball state at contact is the incoming ball (centre 0.12143 m from its start, hand oracle), not a point on the strings.
 close(c.ball.x,BALL0.x-300*.0238095,1e-3,'300 u/s × 23.81 ms = 7.143 u of travel');
});

test('TP-C03: same ball, same zone, same G1 — still bed or receding bed never returns the ball (0113-G point 2)', ()=>{
 const still=run(scene({speed:0}),{now:1460});assert.equal(still.status,'gesture');close(still.t,1033.333,.05,'geometric meeting at 33.33 ms (static plane oracle)');
 const back=run(scene({speed:-2}),{now:1460});assert.equal(back.status,'gesture');close(back.t,1045.4545,.05,'closing 5.5 m/s → 45.45 ms');
 assert.ok(back.headToward<0);
 // Head speed threshold is a swept hypothesis (1.5 / 2.9 / 5 m/s; 2.9 rather than exactly 3 = the head speed itself).
 for(const [hm,ok] of [[1.5,true],[2.9,true],[5,false]])assert.equal(run(scene({speed:3}),{params:{headMin:hm}}).status,ok?'contact':'gesture','headMin '+hm);
});

test('TP-C02 N1: same body and stroke, bed 1 m to the side → no contact (miss), min distance by hand', ()=>{
 const c=run(scene({dx:1}),{now:1460});assert.equal(c.status,'miss');
 // Across the bed (u = −x): in-plane gap 1 − 0.116, closest at n = 0 → 0.884 − 0.05 = 0.834 m (margin 0).
 close(c.minDistance,1-STRING_A-R,.002);
});

test('TP-C02 margin: rim touch is real contact; 2 cm beyond the ball radius is ASSISTED with 3 cm, missed with 0 and beyond 3 cm', ()=>{
 const rim=run(scene({dx:STRING_A+.02}));assert.equal(rim.status,'contact');assert.equal(rim.assisted,false,'ball radius overlaps the rim');
 const ext=STRING_A+R+.02;
 const a=run(scene({dx:ext}),{params:{margin:.03}});assert.equal(a.status,'contact');assert.equal(a.assisted,true);close(a.gap,R+.02,1e-3);
 assert.equal(run(scene({dx:ext}),{now:1460}).status,'miss','margin 0');
 assert.equal(run(scene({dx:STRING_A+R+.04}),{now:1460,params:{margin:.03}}).status,'miss','beyond the margin');
});

test('TP-C02 two faces, and a face spinning in its own plane between two phone samples (slerp) keeps the exact oracle', ()=>{
 const back=run(scene({q:BACK}));assert.equal(back.status,'contact');assert.equal(back.face,1);close(back.t,1023.8095,.05);
 // Shaft tilted by ±10° about the face normal from one phone sample to the next: the bed plane does not move, the head
 // moves within it (≤ 7.5 cm < semi-axis 11.6 cm) — contact time unchanged.
 const tilt=t=>{const a=(t<1010?-10:10)*Math.PI/180;return [Math.sin(a),Math.cos(a),0];};
 const spin=run(scene({qs:t=>quatFor(tilt(t),[0,0,-1]),shaft:t=>{const k=Math.min(1,Math.max(0,(t-980)/40));const a=(-10+20*k)*Math.PI/180;return [Math.sin(a),Math.cos(a),0];}}));
 assert.equal(spin.status,'contact',spin.reasons.join());close(spin.t,1023.8095,.05);
});

test('TP-C03 window, holes, clock: too early/late, 90 ms camera hole, undated or unknown-uncertainty phone → never a contact', ()=>{
 assert.equal(run(scene(),{now:1460,params:{}}).status,'contact');
 assert.notEqual(resolveContact({...scene(),cand:{detect:1110},now:1600,params:{margin:0}}).status,'contact','contact 86 ms before detection (window −80)');
 assert.notEqual(resolveContact({...scene(),cand:{detect:600},now:1100,params:{margin:0}}).status,'contact','contact after detection + 400');
 const hole=run(scene({hole:[990,1070]}),{now:1460});assert.equal(hole.status,'unobservable');
 assert.equal(run(scene({timed:false}),{now:1460}).status,'unobservable');
 assert.equal(run(scene({uncertainty:null}),{now:1460}).status,'unobservable');
 assert.equal(resolveContact({...scene(),cand:{detect:null},now:1460}).status,'unobservable','no phone clock');
 // Orientation cleared by a new grip epoch: nothing to wait for any more once the window + 200 ms is over → unobservable;
 // before that the resolver waits (data may still be on their way), it never guesses.
 assert.equal(run({...scene(),racket:[]},{now:1460}).status,'pending');assert.equal(run({...scene(),racket:[]},{now:1600}).status,'unobservable','orientation cleared by a new grip epoch');
 // Causality: samples received after `now` do not exist.
 const s=scene();for(const a of s.arm)a.received=a.t+60;assert.equal(run(s,{now:1060}).status,'pending','arm after contact not received yet');
});

test('delivery budget (0105-G counterexample): t_c 1000, D 100, δ 25 → 1075 ok, 1076 and 1140 late', ()=>{
 assert.equal(deliverable(1000,1074,100,25),true);assert.equal(deliverable(1000,1075,100,25),true);assert.equal(deliverable(1000,1076,100,25),false);assert.equal(deliverable(1000,1140,100,25),false);
 assert.equal(deliverable(1000,NaN,100),false);
});

test('0113-G point 3: the outgoing ball must leave the hit face faster than the head; a face turned sideways is rejected', ()=>{
 const res={normal:[0,0,-1],headToward:3};assert.equal(separates(res,{vx:497.5,vy:0,vz:100}),true);
 assert.equal(separates({normal:[1,0,0],headToward:3},{vx:497.5,vy:0,vz:100}),false);
});

// ---------- Part 2: the REAL routes. Red on 0a73990 (the arbitration ignores the racket), green with the contact option.
async function server(t,{contact}={}){
 const dir=mkdtempSync(join(tmpdir(),'tp163-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 const start=await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true,...(contact?{contact}:{})});
 const keep=setInterval(()=>post('/api/body',{admin,position:0,depth:0,hand:'right',at:1}).catch(()=>{}),80);t.after(()=>clearInterval(keep));
 return {app,post,admin,token,start};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Wait for the server's decision itself (≤ 800 ms) rather than a fixed delay: under CPU load the test's own requests are slow.
const decided=async(app,n=1)=>{for(let k=0;k<80&&app.contact.decisions.length<n;k++)await wait(10);};
// Puts the 0110-G ball in play, lets the server tick, then plans a contact 50 ms in the PAST of the last recorded tick
// (so every sample can be sent at once, dated by the server clock, and the decision is still due before presentation).
async function playScene({app,post,admin,token},{dx=0,speed=3}){
 const Lr=app.g.depths[0];app.g.ball={x:Lr+12+300*.12,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';
 // The phone streams its orientation in real time while the ball comes (dated by its own clock = server clock here).
 for(let k=0;k<4;k++){await post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:performance.now(),clock:{offset:0,rtt:2}});await wait(30);}

 // Plan only once the server has recorded ≥ 3 ticks of THIS ball in play (a slow CI runner may have recorded only one).
 for(let k=0;k<100;k++){const l=app.contact?.ball?.at(-1);if(!app.contact||!app.g.training?.contact||app.contact.ball.filter(b=>b.epoch===l?.epoch&&b.phase==='playing').length>=3)break;await wait(10);}
 // Last ball state recorded by the server WITH its tick time (before the feature exists: current state, time ≈ now).
 const te=performance.now(),last=app.contact?.ball?.at(-1)??{...app.g.ball,t:te},tc=last.t-15;
 // Hand oracle from the authoritative ball (no resolver involved): ballistic from the last recorded tick BEFORE t_c — the
 // server defines the ball between ticks from that one (under CPU load the 50 ms dt cap makes ticks not exactly linear
 // in wall time, so another tick would give a slightly different point; that clock is jalon 2 work, 0115-G point 2).
 const e=app.contact?.ball?.filter(b=>b.epoch===last.epoch&&b.t<=tc).at(-1)??last;
 const dt=(tc-e.t)/1000,bx=e.x+e.vx*dt,bz=e.z+e.vz*dt-GRAVITY*dt*dt/2,Zb=(480-bx)/40,Zp=Zb+R,za=(480-Lr)/40;
 const head=t=>[dx,bz/40,Zp-speed*(t-tc)/1000],anchor=[0,0,za];
 // Camera frames every 33 ms, never at t_c (−24 ms and +9 ms around it), all already captured (≤ last tick, t_c + 15).
 const arm=[];for(let t=tc-90;t<=last.t;t+=33){const H=head(t),w=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[w[0]-anchor[0],w[1],w[2]-anchor[2]],elbow:[w[0]-anchor[0],w[1]-.3,w[2]-anchor[2]]});}
 const sw=await post('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:tc-60,clock:{offset:0,rtt:2}});
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1,arm});
 // The phone keeps streaming: the orientation after the contact is what tells the head motion through it.
 await post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:performance.now(),clock:{offset:0,rtt:2}});
 return {sw,tc,bx,bz,e};
}

test('TEMPS RÉEL ROUTES TP-C01 P1 (red before): real stroke + bed on the ball path → returned FROM the ball centre at t_c',{skip:process.env.npm_lifecycle_event==='test:charge'?false:'temps mural : étape « charge réelle » à part (npm run test:charge), non bloquante et publiée ; assertions migrées sur l’horloge déterministe (tests/p165-horloge)'}, async t=>{
 const s=await server(t,{contact:{D:150,margin:0}});assert.equal(s.start.status,200);
 const {sw,tc,e}=await playScene(s,{});
 assert.equal(sw.body.reason,'candidate','the stroke opens a candidate, it does not hit by itself');
 await decided(s.app);await wait(20);
 const k=s.app.contact,dec=k.decisions.at(-1);
 assert.equal(dec?.status,'contact',JSON.stringify({dec,cand:k.candidates.map(c=>c.detect-tc),arm:k.arm.map(a=>Math.round(a.t-tc)),racket:k.racket.map(r=>Math.round(r.t-tc)),ball:k.ball.slice(-6).map(b=>[Math.round(b.t-tc),b.epoch])}));close(dec.t,tc,1.01,'t_c');
 assert.ok(s.app.g.ball.vx>0,'ball going back to the coach');
 // ONE decision per stroke (the TV keeps the first one per requestId): the accepted stroke is never also a « duplicate ».
 assert.deepEqual(k.decisions.filter(d=>d.requestId===dec.requestId).map(d=>d.status),['contact']);
 // Restart point = incoming ball centre at the decided step (hand oracle: ballistic from the authoritative tick state), 1 mm (0.04 u).
 const c=k.ball.find(b=>b.epoch===dec.epoch),dt=(dec.t-e.t)/1000;close(c.x,e.x+e.vx*dt,.04,'x at t_c');close(c.z,e.z+e.vz*dt-GRAVITY*dt*dt/2,.04,'z at t_c');
 // 0113-G: no double tick — every later tick state of the new path is the outgoing ballistic from the contact entry
 // (same integrator, sub-steps of 1/120 s: < 0.6 u), with the state time of the snapshot (no stale ballAt).
 // Only ticks before the first one capped at 50 ms (server under load: that tick simulates less than the wall time, then
 // the path is behind the wall clock — marked `capped`, never read by the resolver).
 for(let n=0;n<30&&!k.ball.some(b=>b.epoch===dec.epoch&&b.t>c.t);n++)await wait(10);// the next tick after the contact
 const after=k.ball.filter(b=>b.epoch===dec.epoch&&b.t>c.t),cut=after.findIndex(b=>b.capped),later=cut<0?after:after.slice(0,cut);if(!later.length&&after.length)return;assert.ok(later.length>0,'ticks after the contact '+JSON.stringify(k.ball.slice(-5).map(b=>[Math.round(b.t-c.t),b.epoch,Math.round(b.x),Math.round(b.vx),b.phase,b.hitter])));
 for(const b of later){const d=(b.t-c.t)/1000;close(b.x,c.x+c.vx*d,.6,'x '+Math.round(b.t-c.t)+' ms after contact');close(b.z,c.z+c.vz*d-GRAVITY*d*d/2,.6,'z');}
});

test('ROUTES TP-C02 N1 (red before): same stroke and body, bed 1 m beside the ball → never returned', async t=>{
 const s=await server(t,{contact:{D:150,margin:0}});const {sw}=await playScene(s,{dx:1});
 assert.equal(sw.body.reason,'candidate');await wait(120);
 assert.ok(!s.app.contact.decisions.some(d=>d.status==='contact'),JSON.stringify(s.app.contact.decisions));
 assert.ok(!(s.app.g.phase==='playing'&&s.app.g.ball.vx>0),'ball never sent back');
});

test('ROUTES link removed (option off) → the OLD arbitration returns the same 1 m case: the option is what changes it', async t=>{
 const s=await server(t,{});const {sw}=await playScene(s,{dx:1});
 assert.equal(sw.body.reason,'return','P1.6.1 behaviour kept when the option is off');
});

test('ROUTES TP-C05: the contact option is refused without ball, for the serve exercise, and validated', async t=>{
 const s=await server(t,{});
 for(const bad of [{D:'x'},{D:500},{D:100,margin:.2},'oui'])assert.equal((await s.post('/api/practice',{admin:s.admin,action:'start',kind:'forehand',ball:true,contact:bad})).status,400,JSON.stringify(bad));
 assert.equal((await s.post('/api/practice',{admin:s.admin,action:'start',kind:'forehand',ball:false,contact:{D:100}})).status,400,'no ball');
 assert.equal((await s.post('/api/practice',{admin:s.admin,action:'start',kind:'serve',ball:true,contact:{D:100}})).status,400,'serve exercise');
 assert.equal((await s.post('/api/practice',{admin:s.admin,action:'start',kind:'backhand',ball:true,contact:{D:100,margin:.03}})).status,200);
 // A1 (0135-C §2.1, declared): the training always fixes one physical radius — 5 cm when the page sends no size.
 assert.deepEqual(s.app.g.training.contact,{D:100,margin:.03,radius:.05});
});

test('TEMPS RÉEL ROUTES TP-C03: same ball, same G1, bed still or receding → the ball meets it but is NOT returned (gesture)',{skip:process.env.npm_lifecycle_event==='test:charge'?false:'temps mural : étape « charge réelle » à part (npm run test:charge), non bloquante et publiée ; assertions migrées sur l’horloge déterministe (tests/p165-horloge, « TP-C03 migrated »)'}, async t=>{
 for(const speed of [0,-2]){
  const s=await server(t,{contact:{D:150,margin:0}});const {sw}=await playScene(s,{speed});assert.equal(sw.body.reason,'candidate');await wait(60);
  const dec=s.app.contact.decisions.at(-1);assert.equal(dec?.status,'gesture',speed+' m/s : '+JSON.stringify(dec));assert.ok(s.app.g.ball.vx<0,'ball not returned');
  assert.equal(s.app.g.contactEvent,undefined);
 }
});

test('TEMPS RÉEL ROUTES TP-C03: decision that cannot reach the screen in time (D 20 ms < δ) → late, never applied',{skip:process.env.npm_lifecycle_event==='test:charge'?false:'temps mural : étape « charge réelle » à part (npm run test:charge), non bloquante et publiée ; assertions migrées sur l’horloge déterministe (tests/p165-horloge, « TP-C03 migrated »)'}, async t=>{
 const s=await server(t,{contact:{D:20,margin:0}});await playScene(s,{});await wait(60);
 assert.equal(s.app.contact.decisions.at(-1)?.status,'late');assert.ok(s.app.g.ball.vx<0);
});

test('ROUTES TP-C03: same requestId twice → one candidate; a stroke without phone clock is refused, not guessed', async t=>{
 const s=await server(t,{contact:{D:150,margin:0}});const Lr=s.app.g.depths[0];s.app.g.ball={x:Lr+60,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};s.app.g.phase='playing';await wait(60);
 const at=performance.now(),a=await s.post('/api/swing',{token:s.token,aim:0,power:.5,requestId:'aaaaaaaaaaaaaaaa',at,clock:{offset:0,rtt:2}});
 const b=await s.post('/api/swing',{token:s.token,aim:0,power:.5,requestId:'aaaaaaaaaaaaaaaa',at,clock:{offset:0,rtt:2}});
 assert.equal(a.body.reason,'candidate');assert.equal(b.body.reason,'duplicate');assert.equal(s.app.contact.candidates.length,1);
 const c=await s.post('/api/swing',{token:s.token,aim:0,power:.5,requestId:'bbbbbbbbbbbbbbbb',at});assert.equal(c.body.reason,'contact_no_clock');
});

// ---------- Part 3: the delayed common view (view-time.js) — what the TV shows around a contact.
import {createViewTrack,pushBall,applyContact,presentAt,pushPose,poseAt} from '../public/view-time.js';
// Server ticks every 47 ms (measured on Windows), ball −300 u/s; contact decided at t_c = 1100 (ball centre x_c), outgoing
// +497.5 u/s; display frames every 16.7 ms at T_vue = now − D. Hand oracle: incoming x(t) = 600 − 0.3·(t − 1000).
function viewRun({D,decideAt}){
 const v=createViewTrack(),xIn=t=>600-.3*(t-1000),tc=1100,xc=xIn(tc),xOut=t=>xc+.4975*(t-tc),frames=[];let decided=false;
 for(let now=1000;now<=1500;now+=1){
  if(now%47===0){if(!decided&&now>=decideAt){applyContact(v,{seq:1,t:tc,x:xc,y:270,z:60});decided=true;}pushBall(v,now,{x:decided&&now>tc?xOut(now):xIn(now),y:270,z:60});}
  if(Math.abs(now%16.7)<1&&now>1000+D){const f=presentAt(v,now,D);if(f.ball)frames.push({T:f.T,x:f.ball.x});}
 }
 return {v,frames,xc,tc};
}
test('VIEW TP-C01/C04: decision delivered before the screen reaches t_c → no frame beyond the bed, continuous path, T_vue never goes back', ()=>{
 const {v,frames,xc}=viewRun({D:100,decideAt:1150});// decided 50 ms after t_c, D − δ = 75 ms
 assert.equal(v.violations,0);assert.ok(frames.length>15);
 assert.ok(frames.every(f=>f.x>=xc-1e-9),'the ball never shown past the contact point before being returned');
 for(let i=1;i<frames.length;i++){assert.ok(frames[i].T>=frames[i-1].T,'monotonic');const dx=Math.abs(frames[i].x-frames[i-1].x),dt=frames[i].T-frames[i-1].T;assert.ok(dx<=.4975*dt+1e-6,'step '+dx.toFixed(3)+' u in '+dt.toFixed(1)+' ms ≤ fastest authoritative speed');}
});
test('VIEW: a decision arriving after the screen showed t_c is a counted violation (never redrawn, never hidden)', ()=>{
 const {v,frames,xc}=viewRun({D:60,decideAt:1199});
 assert.equal(v.violations,1);assert.ok(frames.some(f=>f.x<xc-1),'the late case really showed the ball past the bed: that is why it is refused upstream (deliverable)');
});
test('VIEW: pose interpolated joint by joint between two camera frames; no pose across a loss', ()=>{
 const v=createViewTrack();pushPose(v,100,{16:{x:0,y:0,z:0,visibility:1}});pushPose(v,133,{16:{x:.33,y:.66,z:0,visibility:.8}});
 const p=poseAt(v,122);close(p[16].x,.22,1e-12);close(p[16].y,.44,1e-12);assert.equal(p[16].visibility,.8);
 pushPose(v,166,null);assert.equal(poseAt(v,200),null);
});

test('TP-C03 causality (campaign finding): a frame captured but not yet received is « on its way », not a hole', ()=>{
 // Camera 60 ms behind: the frame of 1036 ms (just after the contact at 1024) arrives at 1096.
 const s=scene();for(const a of s.arm)a.received=a.t+60;for(const q of s.racket)q.received=q.t+20;
 assert.equal(run(s,{now:1090}).status,'pending','before the frame after the contact has arrived');
 const c=run(s,{now:1097});assert.equal(c.status,'contact','decided as soon as it arrives');close(c.t,1023.8095,.05);
});
