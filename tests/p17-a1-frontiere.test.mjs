// A1, last reserve (0140-G) — SYNTHETIC tests: (1) the exact sample just BEFORE a hole is a known point (view and judge),
// never the hole itself; (2) the three open scenarios through the real routes: a volley detected after a simulated
// bounce is REFUSED (guard kept, proved), a half-volley just after the bounce is judged and returned, a bounce during the
// replay that follows a contact is impossible with the current launch law (proved on its whole domain).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from './oracles/balistique-exacte.mjs';
import * as V from '../public/view-time.js';
import {ballAt as judgeBallAt,CONTACT_DEFAULTS} from '../public/contact-resolver.js';
import {launchRoom,roomBase,BALL_SIZES} from '../public/room-rules.js';
import {openServer,play,delivered,CALENDARS,TB,TC} from './aides/scenes-p165.mjs';

const A={x:600,y:270,z:80,vx:100,vy:0,vz:0,bounces:0},B={x:620,y:270,z:72.1,vx:100,vy:0,vz:-79,bounces:0};
test('Boundary (0140-G repro), view: the sample right before a capped interval is shown at its exact instant; the hole stays a hole', ()=>{
 const v=V.createViewTrack();v.surface=2;V.pushBall(v,1000,A,{epoch:4});V.pushBall(v,1250,B,{epoch:4,cappedAt:1250});
 assert.deepEqual(V.ballAt(v,1000),{x:600,y:270,z:80});assert.equal(V.ballAt(v,1000.001),null);assert.equal(V.ballAt(v,1240),null);
 assert.deepEqual(V.ballAt(v,1250),{x:620,y:270,z:72.1});
});
test('Boundary (0140-G repro), view: a bounce published exactly before a capped tick is presented at t_b (point known), nothing after it', ()=>{
 const v=V.createViewTrack();v.surface=2;V.pushBall(v,900,{x:590,y:270,z:10,vx:100,vy:0,vz:-80,bounces:0},{epoch:4});
 V.applyBounce(v,{seq:1,epoch:4,t:1000,x:600,y:270,z:2,vBefore:{vx:100,vy:0,vz:-80},vAfter:{vx:88,vy:0,vz:58.4},end:false,bounces:1});
 V.pushBall(v,1250,{...B,bounces:1},{epoch:4,cappedAt:1250});
 const f=V.presentAt(v,1120,120);assert.equal(f.T,1000);assert.deepEqual(f.ball,{x:600,y:270,z:2});assert.equal(f.bounce?.seq,1);
 assert.equal(v.bounceStats.missing,0);assert.equal(V.ballAt(v,1010),null,'inside the hole');
});
test('Boundary, view: the sample before a path change WITHOUT contact is known at its instant, nothing between', ()=>{
 const v=V.createViewTrack();v.surface=2;V.pushBall(v,1000,A,{epoch:4});V.pushBall(v,1100,A,{epoch:5});
 assert.deepEqual(V.ballAt(v,1000),{x:600,y:270,z:80});assert.equal(V.ballAt(v,1050),null);
});
test('Boundary, judge: the tick right before a capped one is read at its exact instant only (no fictitious state in the hole)', ()=>{
 const h=[{t:1000,...A,epoch:1},{t:1250,...B,epoch:1,capped:true}];
 const a=judgeBallAt(1000,{ball:h,epoch:1,surface:2});assert.ok(a&&a.x===600&&a.z===80&&a.vz===0,JSON.stringify(a));
 assert.equal(judgeBallAt(1000.5,{ball:h,epoch:1,surface:2}),null);assert.equal(judgeBallAt(1249,{ball:h,epoch:1,surface:2}),null);
 // A capped bounce event stays unreliable even at its own instant; an end-of-point stays closed after it.
 assert.equal(judgeBallAt(1000,{ball:[{...h[0],bounce:true,capped:true},h[1]],epoch:1,surface:2}),null);
});

// ---------- Routes: the p165 contact scene, with the incoming ball replaced at TB (right after the TB tick) by a state that
// passes through the SAME point at t_c (the bed geometry of the scene is unchanged), but meets the ground before or after.
async function scene(t,ball,o={}){const env=await openServer();t.after(env.dispose);let done=false;
 const r=await play(env,{ticks:CALENDARS['33 ms'],...o,probe:(at,app)=>{if(!done&&at>TB){done=true;app.g.ball=ball(app.g.depths[0]);}}});
 return {r,app:env.app};}
const RU=BALL_SIZES.visible*X.U,s=(TC-TB)/1000;
const at_tc=L=>({x:L+72-300*s,z:60-X.G*s*s/2});// the scene's ball centre at t_c (p165: x0 = L + 72, z0 = 60, vx = −300)
// Oracle corrected after the first run (declared): in this scene the player stands 1 m BEHIND his baseline, so a ball that
// meets the ground after t_c bounces beyond the baseline — a fault that ENDS the point (end event, new epoch). The contact
// found later is then refused as « late » (pass over: never applied), not « discontinuity ». The in-court branch of the
// guard (bounce inside the court, same epoch) is unreachable here: the scene's body is fixed at depth 0 (declared).
test('Volley detected AFTER a simulated bounce (routes): the contact exists at t_c but is REFUSED — the bounce behind the player ended the point, « late », no return, no event', async t=>{
 // Falling fast through the same point at t_c, the ball meets the ground ≈ 45 ms later; the camera is 60 ms late, so the
 // decisive frame arrives at t_c + 92, after the server simulated the bounce.
 const ball=L=>{const c=at_tc(L),vz=-1000;return {x:c.x+300*s,y:270,z:c.z-vz*s+X.G*s*s/2,vx:-300,vy:0,vz,bounces:0,hitter:1};};
 const {r}=await scene(t,ball,{cam:60});
 const bounce=r.track.find(b=>b.bounce&&b.t>TC);assert.ok(bounce?.end,'the ball bounced after t_c on the server, beyond the baseline: end of the point');
 const dec=r.decs.at(-1);assert.equal(r.decs.length,1);assert.equal(dec?.status,'late',JSON.stringify(r.decs));assert.ok(Math.abs(dec.t-TC)<15,'contact found near t_c: '+(dec.t-TC));
 assert.ok(dec.tDec>bounce.t,'decided after the simulated bounce');assert.equal(r.event,null);assert.notEqual(r.ball.hitter,0,'never returned');
});
test('Half-volley (routes): the ball bounces 150 ms before t_c and rises through the bed — judged across the exact bounce segment and returned', async t=>{
 const ball=L=>{const c=at_tc(L),tb=s-.15,vza=(c.z-RU+X.G*.15*.15/2)/.15,vzb=-vza/X.E_VZ,vz0=vzb+X.G*tb,vx0=-300/X.E_VXY,xb=c.x+300*.15;
  return {x:xb-vx0*tb,y:270,z:RU-vz0*tb+X.G*tb*tb/2,vx:vx0,vy:0,vz:vz0,bounces:0,hitter:1};};
 const {r}=await scene(t,ball);delivered(r);
 const bounce=r.track.find(b=>b.bounce);assert.ok(bounce&&Math.abs(bounce.t-(TC-150))<1e-6,'bounce at t_c − 150: '+(bounce&&bounce.t-TC));
 const dec=r.decs.at(-1);assert.equal(dec?.status,'contact',JSON.stringify(r.decs));assert.ok(dec.t>bounce.t,'contact after the bounce');
 assert.ok(r.event&&r.ball.hitter===0,'returned by the player');
});
test('Bounce during the replay after a contact: impossible with the current launch law — the returned ball meets the ground ≥ 0.5 s after t_c, the replay lasts ≤ D − δ', ()=>{
 const maxReplay=(150-CONTACT_DEFAULTS.delta)/1000,r=(seed=>()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648)(42);let min=Infinity;
 for(let k=0;k<5000;k++){const g={placement:'room',depths:[roomBase(0),roomBase(1)],ball:{x:roomBase(0)+(r()*2-1)*115,y:55+r()*430,z:RU+r()*120,vx:-100-r()*600,vy:(r()*2-1)*200,vz:(r()*2-1)*400,bounces:r()<.5?1:0,hitter:1},phase:'playing'};
  launchRoom(g,0,r()*2-1,r(),'return');for(const R of [.0335,.05,.10])min=Math.min(min,X.groundTimeR(g.ball,R*X.U));}
 console.log('[A1 rejeu] plus court délai renvoi → sol : '+(min*1000).toFixed(1)+' ms ; rejeu au plus '+maxReplay*1000+' ms');
 assert.ok(min>=.5&&min>maxReplay*3,String(min));
});
