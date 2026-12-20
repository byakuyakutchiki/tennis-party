// P1.6 (0094-G) — SYNTHETIC tests: real court length, ball size, « Balle lente » (6a); ball vs moving string bed (6b).
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {newGame,reset,setPlacement,bodyPosition,tick} from '../engine.mjs';
import {roomBase,roomLine,launchRoom,BASELINE_HALF,SERVICE_HALF,BALL_SIZES,UNITS_PER_M,GRAVITY,NET_HEIGHT,LOB_Z,DEEP_TARGET,SLOW_TARGET} from '../public/room-rules.js';
import {strikeWindow} from '../public/strike-window.js';
import {sweepContact,bedDistance,ellipseGap,createPassTracker,passStep,contactLine,STRING_A,STRING_B,MAX_HOLE_MS} from '../public/string-contact.js';
import {createApp} from '../server.mjs';

function room(){const g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);bodyPosition(g,0,1000,{depth:0});return g;}
// Flight of one coach ball towards the player: first instant inside the strike window, arrival at his line, apex, first bounce.
function flight(g,{power=.32,slow=false}={}){
 g.training={kind:'forehand',ball:true,last:null};g.phase='ready';g.serve=1;launchRoom(g,1,0,power,'serve',{slow});
 const L=roomLine(g,0),r={window:null,line:null,apex:0,bounce:null,net:null};let t=0;
 for(let k=0;k<1500&&g.phase==='playing';k++){const x0=g.ball.x,b0=g.ball.bounces;g.body.at=1000+t*1000;tick(g,1/120,g.body.at);t+=1/120;const b=g.ball;
  r.apex=Math.max(r.apex,b.z);if(r.net===null&&x0>480&&b.x<=480)r.net=b.z;if(b0===0&&b.bounces===1)r.bounce=b.x;
  if(r.window===null&&strikeWindow(g,0)?.status==='in_window')r.window={t,z:b.z};if(r.line===null&&x0>L&&b.x<=L){r.line={t,z:b.z,vz:b.vz};break;}}
 return r;}
const m=u=>u/UNITS_PER_M;

test('P1.6a: real court length; the player stands 1 m behind his baseline; framing anchored on that position',()=>{
 assert.ok(Math.abs(m(2*BASELINE_HALF)-23.77)<.03,'23.77 m between baselines');assert.ok(Math.abs(m(SERVICE_HALF)-6.40)<.01,'service line 6.40 m from the net');
 const g=room();assert.deepEqual(g.depths.map(m),[-35/40,995/40]);assert.equal(roomBase(0),480-BASELINE_HALF-40);assert.equal(roomBase(1),480+BASELINE_HALF+40);
 assert.ok(Math.abs(BALL_SIZES.real-.0335)<1e-9,'real ball radius');assert.ok(BALL_SIZES.visible<BALL_SIZES.old/1.9,'default ball at most half the old one');
});
// Reference, P1.5.2 (20 m court), measured with the same loop: window at 1.23–1.26 s, player line at 1.49–1.52 s, z 0.78 m.
test('P1.6a: more time to get ready on the real court; the ball reaches the player around chest height',()=>{
 for(const power of [.32,.4]){const r=flight(room(),{power});
  assert.ok(r.net>NET_HEIGHT,'clears the net');assert.ok(r.bounce<480&&r.bounce>480-BASELINE_HALF,'first bounce inside the player court');
  assert.ok(r.window.t>=1.7,'strike window opens after ≥ 1.7 s (was 1.23 s): '+r.window.t.toFixed(2));
  assert.ok(r.line.t>=2,'at the player line after ≥ 2 s (was 1.49 s): '+r.line.t.toFixed(2));
  assert.ok(m(r.line.z)>.8&&m(r.line.z)<1.6,'height at the line '+m(r.line.z).toFixed(2)+' m');}
});
test('P1.6a: « Balle lente » is a real ballistic ball from the coach service line, coming DOWN to hip height later',()=>{
 const g=room();g.depths[1]=480+SERVICE_HALF;const r=flight(g,{slow:true}),n=flight(room());
 assert.ok(r.net>NET_HEIGHT);assert.ok(Math.abs(r.bounce-(480-SLOW_TARGET))<12,'bounces where aimed');
 // P1.9 (déclaré) : la fenêtre en pièce s'ouvre ~1 m plus tôt ; la balle lente, plus lente, y gagne davantage — écart mesuré
 // 0,24 s (2,07 vs 1,83). Seuil 0,25 → 0,20 s : la balle lente reste nettement plus tardive, c'est ce que le test garde.
 assert.ok(r.window.t>n.window.t+.2,'window opens later than a normal ball: '+r.window.t.toFixed(2)+' vs '+n.window.t.toFixed(2));
 assert.ok(r.line.vz<0&&m(r.line.z)>.8&&m(r.line.z)<1.3,'descending at hip height: '+m(r.line.z).toFixed(2)+' m');
 assert.ok(m(r.apex)<4.5,'no moonball: apex '+m(r.apex).toFixed(1)+' m');
});
test('P1.6a: a first bounce beyond the baseline is out (the painted line is the physical one); lob apex stays plausible',()=>{
 const g=room();g.phase='playing';g.ball={x:930,y:270,z:6,vx:300,vy:0,vz:0,bounces:0,hitter:0};
 for(let k=0;k<200&&g.phase==='playing';k++){g.body.at+=8;tick(g,1/120,g.body.at);}
 assert.deepEqual(g.score,[0,1],'long ball: point to the receiver');
 const h=room();h.training={kind:'smash',ball:true,last:null};h.phase='ready';launchRoom(h,1,0,.32,'lob');let apex=0;
 for(let k=0;k<600&&h.phase==='playing';k++){h.body.at+=8;tick(h,1/120,h.body.at);apex=Math.max(apex,h.ball.z);}
 assert.ok(m(apex)<8&&m(apex)>m(LOB_Z),'lob apex '+m(apex).toFixed(1)+' m');assert.ok(DEEP_TARGET<BASELINE_HALF);
});
test('P1.6a server: « Balle lente » moves the coach to his service line only while that exercise runs',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp16-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});await post('/api/join',{name:'Ludo',pin:'123456'});
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:'oui'})).status,400);
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'forehand',ball:false,slow:true})).status,200);assert.equal(app.g.training.slow,false,'no ball: nothing slow');
 await post('/api/practice',{admin,action:'stop'});
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true})).status,200);assert.equal(app.g.depths[1],480+SERVICE_HALF);
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});assert.equal((await post('/api/practice',{admin,action:'feed',aim:0})).status,200);assert.equal(Math.abs(app.g.ball.vx),300);
 await post('/api/practice',{admin,action:'stop'});assert.equal(app.g.depths[1],roomBase(1),'coach back on his baseline');
});

// ---------- 6b: ball vs moving string bed. Racket face in the plane z = 0 (normal +z), head at the origin.
const FLAT={head:[0,0,0],u:[1,0,0],axis:[0,1,0],v:[0,0,1]},R=BALL_SIZES.visible;
// Ball moving along -z at `speed` m/s through (x, y), at z = 0 at t = 100 ms.
const ballAt=(x,y,speed=15)=>t=>[x,y,speed*(100-t)/1000];
const run=(ball,{geo=()=>FLAT,hidden=()=>false,step}={})=>sweepContact({from:0,to:200,radius:R,step,sample:t=>hidden(t)?null:{ball:ball(t),geo:geo(t)}});
test('P1.6b: ball through the strings → contact, on either face; no tunnelling at large steps',()=>{
 const c=run(ballAt(.02,.03));assert.equal(c.status,'contact');assert.equal(c.face,1);assert.ok(Math.abs(c.t-100)<6);
 const back=sweepContact({from:0,to:200,radius:R,sample:t=>({ball:[.02,.03,-15*(100-t)/1000],geo:FLAT})});assert.equal(back.status,'contact');assert.equal(back.face,-1,'other face also hits');
 assert.equal(run(ballAt(.02,.03,40),{step:20}).status,'contact','40 m/s, 20 ms steps (80 cm per step): crossing still found');
});
test('P1.6b: beside / beyond the bed → near or miss with the distance; rim touched without crossing → contact',()=>{
 const side=run(ballAt(STRING_A+R+.09,0));assert.equal(side.status,'near');assert.ok(Math.abs(side.distance-.09)<.01);assert.match(contactLine(side,'return'),/FRÔLÉ — balle passée à 9 cm, à côté du tamis · balle renvoyée par le jeu/);
 const far=run(ballAt(0,STRING_B+R+.40));assert.equal(far.status,'miss');assert.match(contactLine(far,null),/RATÉ — balle passée à 40 cm, au-delà du haut du tamis · aucune frappe reçue/);
 const rim=sweepContact({from:0,to:200,radius:R,sample:t=>({ball:[STRING_A+R*.5,0,.3-.003*t],geo:FLAT})});assert.equal(rim.status,'contact');
 assert.ok(bedDistance({x:0,y:0,n:R},R)===0);
});
test('P1.6b: early / late racket → miss; a racket sweeping into a still ball → contact',()=>{
 // The racket reaches the ball path (x = 0) 50 ms after the ball crossed it, or left it 40 ms before.
 const late=run(ballAt(0,0),{geo:t=>({...FLAT,head:[Math.max(0,1-t/150),0,0]})});assert.ok(['near','miss'].includes(late.status),JSON.stringify(late));
 const early=run(ballAt(0,0),{geo:t=>({...FLAT,head:[Math.min(1,Math.max(0,(t-60)/60)),0,0]})});assert.ok(['near','miss'].includes(early.status),JSON.stringify(early));
 const jump=run(ballAt(.4,0),{geo:t=>({...FLAT,head:[0,0,t<150?-1:0]})});assert.equal(jump.status,'unobservable','a 1 m jump in 5 ms is not a crossing');assert.match(jump.reasons[0],/saut/);
 const swing=sweepContact({from:0,to:200,radius:R,sample:t=>({ball:[0,0,0],geo:{...FLAT,head:[0,0,.5-.005*t]}})});assert.equal(swing.status,'contact');
});
test('P1.6b: occlusion — a crossing inside a long hole is NOT observable; a short hole is interpolated; little data → unobservable',()=>{
 const hid=run(ballAt(0,0),{hidden:t=>t>70&&t<130});assert.equal(hid.status,'unobservable');assert.match(hid.reasons[0],/perte de suivi/);
 const brief=run(ballAt(0,0),{hidden:t=>t>90&&t<90+MAX_HOLE_MS-10});assert.equal(brief.status,'contact');
 const sparse=run(ballAt(.5,0),{hidden:t=>t%20!==0});assert.equal(sparse.status,'unobservable');assert.match(sparse.reasons[0],/incomplet/);
 const never=run(ballAt(0,0),{hidden:()=>true});assert.equal(never.status,'unobservable');
 const after=run(ballAt(.3,0),{hidden:t=>t>40&&t<100});assert.equal(after.status,'unobservable','closest approach right after a hole');
 assert.equal(sweepContact({from:5,to:5,radius:R,sample:()=>null}).status,'unobservable');
});
test('P1.6b: one pass per incoming ball, with the engine verdict kept apart (returned / no swing / refused)',()=>{
 const g=room(),p=createPassTracker({windowOf:strikeWindow});g.phase='playing';
 g.ball={x:600,y:270,z:40,vx:-400,vy:0,vz:0,bounces:1,hitter:1};assert.equal(p.update(g,0,0),null);assert.equal(p.current(),null,'far ball: no pass yet');
 g.ball.x=roomLine(g,0)+150;p.update(g,100,0);assert.equal(p.current().from,100);
 p.swing('too_far',110);p.swing('return',140);g.ball.vx=400;const d=p.update(g,150,0);assert.deepEqual(d,{id:1,from:100,to:150,engine:'return'});
 g.ball={x:roomLine(g,0)+100,y:270,z:40,vx:-400,vy:0,vz:0,bounces:1,hitter:1};p.update(g,200,0);g.phase='ready';assert.equal(p.update(g,260,0).engine,null,'point over without swing');
 g.phase='playing';g.ball={x:roomLine(g,0)+100,y:270,z:40,vx:-400,vy:0,vz:0,bounces:1,hitter:1};p.update(g,300,0);p.swing('height',320);g.ball.x=roomLine(g,0)-130;
 const gone=p.update(g,400,0);assert.equal(gone.engine,'height');assert.match(contactLine({status:'unobservable',reasons:['x']},gone.engine),/frappe refusée \(height\)/);
});

// ---------- 0096-G: the two reproduced defects, and the reviewer's limits
const FLAT2={head:[0,0,0],u:[1,0,0],axis:[0,1,0],v:[0,0,1]};
test('0096-G: a contact candidate after a hole or a jump is NOT a contact (exact reproductions of the review)',()=>{
 const hole=sweepContact({from:0,to:200,radius:.05,sample:t=>t<60?{ball:[0,0,.8],geo:FLAT2}:t<150?null:{ball:[0,0,-.01],geo:FLAT2}});
 assert.equal(hole.status,'unobservable');assert.equal(hole.hole,90);assert.match(hole.reasons[0],/perte de suivi/);
 const jump=sweepContact({from:0,to:200,radius:.05,sample:t=>({ball:[0,0,t<100?1:-.01],geo:FLAT2})});
 assert.equal(jump.status,'unobservable');assert.match(jump.reasons[0],/saut/);
 const first=sweepContact({from:0,to:50,radius:.05,sample:t=>({ball:[0,0,0],geo:FLAT2})});assert.equal(first.status,'unobservable','touching from the first sample: no observed approach');
 // A contact observed with a linked approach is kept even if tracking is lost afterwards.
 const kept=sweepContact({from:0,to:200,radius:.05,sample:t=>t>110?null:{ball:[0,0,15*(100-t)/1000],geo:FLAT2}});assert.equal(kept.status,'contact');
});
test('0096-G: exact distance outside the string-bed ellipse (not the radial approximation)',()=>{
 assert.ok(Math.abs(ellipseGap(.3,0)-(.3-STRING_A))<1e-6);assert.ok(Math.abs(ellipseGap(0,-.4)-(.4-STRING_B))<1e-6);assert.equal(ellipseGap(.05,.05),0);
 const brute=(x,y)=>{let m=Infinity;for(let i=0;i<200000;i++){const a=i/200000*2*Math.PI;m=Math.min(m,Math.hypot(x-STRING_A*Math.cos(a),y-STRING_B*Math.sin(a)));}return m;};
 for(const [x,y] of [[.2,.2],[.13,.1],[-.3,.05],[.01,.25]])assert.ok(Math.abs(ellipseGap(x,y)-brute(x,y))<1e-4,x+','+y);
 assert.ok(Math.abs(bedDistance({x:.2,y:.2,n:.1},.05)-(Math.hypot(brute(.2,.2),.1)-.05))<1e-4);
});
test('0096-G: the return carried by the SAME snapshot that turns the ball is counted; never overwritten by a refused duplicate',()=>{
 const g=room(),p=createPassTracker({windowOf:strikeWindow}),L=roomLine(g,0);g.phase='playing';
 g.ball={x:L+150,y:270,z:40,vx:-400,vy:0,vz:0,bounces:1,hitter:1};g.ballAt=100;assert.equal(passStep(p,g,0),null);
 // Snapshot of the return: ball already outgoing, ballAt = last physics tick, the accepted swing arrives after it.
 g.ball.vx=400;g.ballAt=150;const d=passStep(p,g,0,{swings:[{slot:0,reason:'return',arrival:151}],endAt:149});
 assert.deepEqual(d,{id:1,from:100,to:149,engine:'return'},'pass ends at the last incoming sample, with the return');
 g.ball={x:L+150,y:270,z:40,vx:-400,vy:0,vz:0,bounces:1,hitter:1};g.ballAt=300;passStep(p,g,0);
 passStep(p,g,0,{swings:[{slot:0,reason:'too_far',arrival:310},{slot:0,reason:'return',arrival:330},{slot:0,reason:'cooldown',arrival:335},{slot:1,reason:'return',arrival:336}]});
 g.ball.vx=400;assert.equal(passStep(p,g,0).engine,'return','accepted return kept; other slot ignored');
});
test('P1.6a (found by the browser run): a training feed reaches the REQUESTED side at the player line, slow or normal',()=>{
 for(const slow of [true,false])for(const aim of [-.4,.3]){const g=room();if(slow)g.depths[1]=480+SERVICE_HALF;g.training={kind:'forehand',ball:true,last:null};g.phase='ready';
  const L=roomLine(g,0);launchRoom(g,1,aim,.32,'serve',{slow,atLine:L});let y=null,inWin=false;
  for(let k=0;k<1500&&g.phase==='playing';k++){const x0=g.ball.x;g.body.at+=8;tick(g,1/120,g.body.at);inWin||=strikeWindow(g,0)?.status==='in_window';if(x0>L&&g.ball.x<=L){y=g.ball.y;break;}}
  assert.ok(y!==null&&Math.abs(y-(270+aim*172))<3,(slow?'slow ':'normal ')+aim+' → y '+y);assert.ok(inWin||Math.abs(aim*172)>75,'reachable');}
});
