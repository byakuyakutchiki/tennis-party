// A0-physique (contrat 0131-C amendé par 0132-G) — SYNTHETIC parity tests: the ball flight is moved into ONE module
// (public/ball-physics.js) WITHOUT changing a single bit. Each case runs the code under test AND the frozen reference
// (tests/fixtures/a0-reference/public = the exact files of 61be70f and all their imports, checked below by their git
// blob ids) on the same inputs, and compares every field with Object.is (−0 and NaN included). Green before and after the
// extraction by construction: a red here is a regression. Only tests/p17-a0-structure.test.mjs is red before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as now from '../public/room-rules.js';
import * as ref from './fixtures/a0-reference/public/room-rules.js';
import * as judgeNow from '../public/contact-resolver.js';
import * as judgeRef from './fixtures/a0-reference/public/contact-resolver.js';
import {createCourtRenderer as courtNow} from '../public/court3d.js';
import {createCourtRenderer as courtRef} from './fixtures/a0-reference/public/court3d.js';

const HERE=dirname(fileURLToPath(import.meta.url)),FIX=join(HERE,'fixtures','a0-reference','public');
// git ls-tree 61be70fffca7d2617445cc44f2053ad45ce9f88c public/ (blob ids of the whole files, not of extracted functions).
const BLOBS={'athlete-garments.js':'45e6fda54d46085f62d8bff42ce29f8f76358287','athlete-model.js':'87f6309e5dadfad63a770297181f8a1a8b2d0d11',
 'athlete3d.js':'ca56e85488c2eca7aac4a7101690adfc881cad03','contact-resolver.js':'0ac1adfdabf3e74f20e5a1f9360f5f80e8a980c4',
 'court3d.js':'61c2bd0f416a47d2642852c32f0a50cebcf14cb5','pose.js':'5ad7f7330d38e8921547ec6d0411a6ebd6e5f37c',
 'room-rules.js':'c99968f118354eff53d98a614dbbc2848d495976','strike-window.js':'df4f6746e642bf2bf373410747ee1202b8a308db',
 'string-contact.js':'6540805336987b509132ffca8aa1b91753915ca2','sync-diag.js':'8b3be228565072ab0e40cbbaa551c1140d51c74d'};
const blob=buf=>createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex');

// Bit identity, field by field (keys included), with the path of the first difference.
function diff(a,b,path='$'){
 if(typeof a==='number'||typeof b==='number')return Object.is(a,b)?null:path+' : '+(Object.is(a,-0)?'-0':a)+' ≠ '+(Object.is(b,-0)?'-0':b);
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return Object.is(a,b)?null:path+' : '+String(a)+' ≠ '+String(b);
 if(Array.isArray(a)!==Array.isArray(b))return path+' : array/object';
 const ka=Object.keys(a),kb=Object.keys(b);if(ka.join()!==kb.join())return path+' : keys '+ka+' ≠ '+kb;
 for(const k of ka){const d=diff(a[k],b[k],path+'.'+k);if(d)return d;}return null;
}
const same=(a,b,m)=>{const d=diff(a,b);assert.equal(d,null,(m?m+' — ':'')+d);};
const SEED=Number(process.env.TP_A0_SEED??20261220);
const prng=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};

test('A0 reference: the fixture files are byte for byte those of 61be70f (git blob ids), and they import only each other', ()=>{
 assert.deepEqual(readdirSync(FIX).sort(),Object.keys(BLOBS).sort());
 for(const [f,id] of Object.entries(BLOBS)){const src=readFileSync(join(FIX,f));assert.equal(blob(src),id,f);
  for(const m of src.toString().matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)){
   assert.ok(m[1].startsWith('./'),f+' imports '+m[1]+' (outside the frozen reference)');assert.ok(existsSync(resolve(FIX,m[1])),f+' → '+m[1]);}}
});

// ---------- 1. Engine: tickRoom on the same game, the same dt sequence, the same swing stub.
const T=1e6;
function game(M,ball,{training=true,phase='playing'}={}){
 return {placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase,serve:0,score:[0,0],winner:null,paddles:[270,270],strokes:[null,null],
  depths:[M.roomBase(0),M.roomBase(1)],body:{position:0,at:T-10,hand:'right',arm:null,depth:0},ball:{...ball},...(training?{training:{kind:'forehand',ball:true,slow:false,last:null}}:{})};
}
// Runs both engines tick by tick; every intermediate state is compared (not only the end). Returns the reference game and
// what was observed (bounce seen, point over).
function run(ball,dts,{training=true,setup=null}={}){
 const calls={now:[],ref:[]},gN=game(now,ball,{training}),gR=game(ref,ball,{training});
 if(setup){setup(now,gN);setup(ref,gR);}
 const seen={bounce:false,over:false,ticks:0,winner:null};let t=T;
 for(const dt of dts){if(gR.phase!=='playing')break;t+=dt*1000;gN.body.at=gR.body.at=t-10;const b0=gR.ball.bounces;
  now.tickRoom(gN,dt,t,(...a)=>{calls.now.push(a.slice(1));return false;});ref.tickRoom(gR,dt,t,(...a)=>{calls.ref.push(a.slice(1));return false;});
  seen.ticks++;same(gN,gR,'tick '+seen.ticks+' dt '+dt);
  if(gR.phase==='playing'&&b0===0&&gR.ball.bounces===1)seen.bounce=true;
  if(gR.phase!=='playing'){seen.over=true;seen.winner=training?gR.training.last:gR.score.indexOf(1);}}
 same(calls.now,calls.ref,'AI swings');return seen;
}
const DT_MODES=[r=>1/120,r=>.033,r=>.047,r=>.03+.04*r(),r=>.2,r=>[0,.001,1/120,.033,.047,.2][Math.floor(r()*6)]];
const dtSeq=(r,n=240)=>{const m=DT_MODES[Math.floor(r()*DT_MODES.length)];return Array.from({length:n},()=>m(r));};
const U=(r,a,b)=>a+(b-a)*r();
// Families built so that the expected end is certain from the geometry (to COUNT the events met, not to test them):
// dir = direction of the hitter's shot (+1 for J1 toward x = 960).
const FAMILIES={
 net:(r,h,dir)=>({ball:{x:480-dir*U(r,10,60),y:U(r,60,480),z:U(r,10,30),vx:dir*U(r,400,700),vy:U(r,-50,50),vz:U(r,0,40),bounces:0,hitter:h},winner:1-h}),
 out:(r,h,dir)=>r()<.5?{ball:{x:U(r,100,860),y:U(r,520,535),z:U(r,60,140),vx:dir*U(r,0,200),vy:U(r,300,600),vz:U(r,0,100),bounces:0,hitter:h},winner:1-h}
  :{ball:{x:dir>0?U(r,1150,1250):U(r,-290,-190),y:U(r,100,440),z:U(r,100,150),vx:dir*U(r,300,600),vy:0,vz:U(r,0,50),bounces:1,hitter:h},winner:h},
 bounce:(r,h,dir)=>({ball:{x:480+dir*U(r,100,250),y:U(r,100,440),z:U(r,5,40),vx:dir*U(r,100,300),vy:U(r,-50,50),vz:U(r,-200,0),bounces:0,hitter:h},winner:null}),
 second:(r,h,dir)=>({ball:{x:480+dir*U(r,100,300),y:U(r,100,440),z:U(r,5,40),vx:dir*U(r,50,150),vy:U(r,-30,30),vz:U(r,-100,50),bounces:1,hitter:h},winner:h}),
 line:(r,h,dir)=>{const k=Math.floor(r()*3),b=k===0?{x:480+dir*U(r,480,520),y:U(r,100,440)}:k===1?{x:480+dir*U(r,100,300),y:r()<.5?U(r,20,50):U(r,490,520)}:{x:480-dir*U(r,50,200),y:U(r,100,440)};
  return {ball:{...b,z:U(r,5,30),vx:dir*U(r,20,60),vy:0,vz:U(r,-100,0),bounces:0,hitter:h},winner:1-h};},
 random:(r,h)=>({ball:{x:U(r,-300,1260),y:U(r,0,540),z:U(r,0,150),vx:U(r,-700,700),vy:U(r,-200,200),vz:U(r,-400,400),bounces:r()<.3?1:0,hitter:h},winner:undefined}),
};
test('A0 engine parity: 1 000 random states × random dt sequences (0 to 200 ms), every tick identical to the bit; each kind of event met', ()=>{
 const r=prng(SEED),count={net:0,out:0,bounce:0,second:0,line:0,random:0},fams=Object.keys(FAMILIES);
 for(let k=0;k<1000;k++){const fam=fams[k%fams.length],h=r()<.5?0:1,{ball,winner}=FAMILIES[fam](r,h,h===0?1:-1);
  const seen=run(ball,dtSeq(r),{training:k%4!==3});
  if(fam==='bounce'?seen.bounce:winner===undefined?true:seen.over&&seen.winner===winner)count[fam]++;}
 console.log('[A0 parité moteur] graine '+SEED+' · événements rencontrés '+JSON.stringify(count));
 for(const f of fams)assert.ok(count[f]>=150,f+' : '+count[f]+' (minimum 150 of ~167)');
});

// Hand catalogue (0132-G §2): boundaries, simultaneous events, both directions, dt = 0, stop right after the point.
const CASES=[
 ['net crossed exactly on a sub-step boundary (x = 480 at the end of the 3rd sub-step), centre below the net',{x:474,y:270,z:20,vx:256,vy:0,vz:0,bounces:0,hitter:0},[.03125]],
 ['net crossed exactly on a sub-step boundary, centre above the net',{x:474,y:270,z:60,vx:256,vy:0,vz:0,bounces:0,hitter:0},[.03125]],
 ['net, other direction (J2 → J1)',{x:500,y:270,z:20,vx:-300,vy:0,vz:0,bounces:0,hitter:1},[.033,.033]],
 ['ball starting exactly on the net plane (px = 480: no crossing counted)',{x:480,y:270,z:20,vx:300,vy:0,vz:0,bounces:0,hitter:0},[.033]],
 ['net and ground in the same sub-step (net first)',{x:478,y:270,z:.5,vx:600,vy:0,vz:-100,bounces:0,hitter:0},[.033]],
 ['out of the volume and ground in the same sub-step (out first)',{x:1258,y:270,z:.5,vx:600,vy:0,vz:-100,bounces:1,hitter:0},[.033]],
 ['x = −300 exactly (inside), then beyond',{x:-300,y:270,z:80,vx:0,vy:0,vz:0,bounces:1,hitter:1},[0,.001]],
 ['x just past −300',{x:-300.0000001,y:270,z:80,vx:0,vy:0,vz:0,bounces:1,hitter:1},[0]],
 ['y = 0 exactly, y = 540 exactly',{x:700,y:0,z:80,vx:0,vy:0,vz:0,bounces:0,hitter:0},[0,.001]],
 ['y = 540 exactly',{x:700,y:540,z:80,vx:0,vy:0,vz:0,bounces:0,hitter:0},[0]],
 ['y just past 540',{x:700,y:540.0000001,z:80,vx:0,vy:0,vz:0,bounces:0,hitter:0},[0]],
 ['dt = 0 with z = 0 and vz < 0: the ground is met in the single zero sub-step',{x:700,y:270,z:0,vx:100,vy:0,vz:-50,bounces:0,hitter:0},[0,.033]],
 ['z = 0 and vz > 0: no bounce',{x:700,y:270,z:0,vx:100,vy:0,vz:50,bounces:0,hitter:0},[.033]],
 ['z = 0 and vz = −0',{x:700,y:270,z:0,vx:100,vy:0,vz:-0,bounces:0,hitter:0},[.033]],
 ['first bounce exactly on the baseline (|x − 480| = 475: in)',{x:955,y:270,z:0,vx:0,vy:0,vz:-10,bounces:0,hitter:0},[0]],
 ['first bounce just past the baseline',{x:955.0000001,y:270,z:0,vx:0,vy:0,vz:-10,bounces:0,hitter:0},[0]],
 ['first bounce exactly on y = 55 and y = 485 (in)',{x:700,y:55,z:0,vx:0,vy:0,vz:-10,bounces:0,hitter:0},[0]],
 ['first bounce on y = 485',{x:700,y:485,z:0,vx:0,vy:0,vz:-10,bounces:0,hitter:0},[0]],
 ['first bounce on the hitter side (J2)',{x:600,y:270,z:5,vx:-20,vy:0,vz:-50,bounces:0,hitter:1},[.033,.033]],
 ['second bounce',{x:700,y:270,z:5,vx:100,vy:0,vz:-50,bounces:1,hitter:0},[.033,.033,.033]],
 ['point at the first sub-step of a 200 ms tick: nothing integrated after it',{x:479,y:270,z:10,vx:600,vy:0,vz:0,bounces:0,hitter:0},[.2,.2]],
 ['0132-G fixture: z + (vz·h − G·h²·0.5) at h = 1 ms',{x:700,y:270,z:1,vx:-200,vy:0,vz:-200,bounces:0,hitter:1},[.001]],
];
for(const [name,ball,dts] of CASES)test('A0 engine parity, hand case: '+name, ()=>{for(const training of [true,false])run(ball,dts,{training});});

test('A0 engine parity, 0132-G fixture: the engine height is 0.7998025 and the closed form 0.7998025000000001 — two evaluations kept as they are', ()=>{
 const ball={x:700,y:270,z:1,vx:-200,vy:0,vz:-200,bounces:0,hitter:1};
 for(const M of [now,ref]){const g=game(M,ball);M.tickRoom(g,.001,T,()=>false);assert.ok(Object.is(g.ball.z,.7998025),String(g.ball.z));}
 for(const J of [judgeNow,judgeRef]){const b=J.ballAt(1,{ball:[{t:0,...ball,epoch:1}],epoch:1});assert.ok(Object.is(b.z,0.7998025000000001),String(b.z));}
});

test('A0 engine parity, threshold scan: the centre at the net within ±40 ulp-sized steps of 37 u — both verdicts met, identical', ()=>{
 // Ball crossing x = 480 exactly at the end of a sub-step (t = 1 in the step), vz = 0: z(480) = z0 − G·Σ… ; scan z0 finely.
 const out=new Set();
 for(let k=-40;k<=40;k++){const z0=37+395*(3/128)**2/2+k*2e-14,ball={x:474,y:270,z:z0,vx:256,vy:0,vz:0,bounces:0,hitter:0};
  const seen=run(ball,[.03125]);out.add(seen.over?'fault':'pass');}
 assert.deepEqual([...out].sort(),['fault','pass']);
});

// Coach feeds, serve, return at P = 0 / 50 / 100: full flights through launchRoom (unchanged) and the engine.
for(const [name,setup] of [
 ['coach normal ball',(M,g)=>{g.phase='ready';M.launchRoom(g,1,.3,.32,'serve',{atLine:M.roomLine(g,0)});}],
 ['coach slow ball',(M,g)=>{g.phase='ready';M.launchRoom(g,1,-.4,.32,'serve',{slow:true,atLine:M.roomLine(g,0)});}],
 ['coach lob',(M,g)=>{g.phase='ready';M.launchRoom(g,1,.2,.32,'lob',{atLine:M.roomLine(g,0)});}],
 ['human serve',(M,g)=>{g.phase='ready';M.launchRoom(g,0,.5,.6,'serve');}],
 ...[0,.5,1].map(P=>['return P = '+P*100+' %',(M,g)=>{g.ball={x:M.roomLine(g,0)+20,y:300,z:48,vx:-300,vy:10,vz:-120,bounces:1,hitter:1};M.launchRoom(g,0,-.2,P,'return');}]),
])for(const [cal,dts] of [['33 ms',Array(200).fill(.033)],['47 ms',Array(200).fill(.047)],['irregular',(r=>Array.from({length:200},()=>.03+.04*r()))(prng(7))]])
 test('A0 engine parity, flight: '+name+' · ticks '+cal, ()=>{const seen=run({x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null},dts,{setup});assert.ok(seen.over,'flight played to the end of the point');});

// ---------- 2. Judge: ballAt and the whole resolver (capped holes included, i.e. the pre-filter path).
test('A0 judge parity: ballAt on 2 000 random tick histories (epochs, bounces, capped ticks, extrapolation, now)', ()=>{
 const r=prng(SEED+1);
 for(let k=0;k<2000;k++){const ball=[];let t=1000,epoch=1,b={x:U(r,0,960),y:U(r,0,540),z:U(r,0,140),vx:U(r,-600,600),vy:U(r,-200,200),vz:U(r,-300,300),bounces:0};
  for(let i=0;i<12;i++){t+=r()<.1?U(r,100,300):U(r,20,70);if(r()<.08)epoch++;if(r()<.1)b={...b,bounces:1-b.bounces};ball.push({t,...b,z:U(r,-5,140),epoch,...(r()<.1?{capped:true}:{})});}
  const q=U(r,900,t+120),args={ball,epoch:Math.floor(U(r,1,epoch+1)),now:r()<.5?undefined:U(r,1000,t+100),params:r()<.5?{}:{extrapolate:U(r,0,100)}};
  same(judgeNow.ballAt(q,args),judgeRef.ballAt(q,args),'history '+k+' t '+q);}
});
const ZA=(480-now.roomBase(0))/40,A=[0,0,ZA],FACING=[.5,.5,.5,.5];
function scene(J,{speed=3,dx=0,lift=0,margin=0,capped=[],from=967,step=33,vx=-300,radius=.05}){
 const head=t=>[dx,1.5+lift,ZA-speed*(t-1000)/1000],arm=[];
 for(let t=904;t<=1460;t+=1000/30){const H=head(t),w=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[w[0]-A[0],w[1],w[2]-A[2]],elbow:[w[0]-A[0],w[1]-.3,w[2]-A[2]]});}
 const racket=[],anchor=[],ball=[];for(let t=900;t<=1460;t+=40)racket.push({t,q:FACING,timed:true,uncertainty:5});for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
 for(let t=from;t<=1500;t+=step){const dt=(t-1000)/1000;ball.push({t,x:now.roomBase(0)+12+vx*dt,y:270,z:60-now.GRAVITY*dt*dt/2,vx,vy:0,vz:-now.GRAVITY*dt,bounces:1,epoch:1,...(capped.includes(t)?{capped:true}:{})});}
 return J.resolveContact({arm,racket,anchor,ball,epoch:1,side:1,radius,cand:{detect:1000},now:1700,params:{margin}});
}
test('A0 judge parity: resolveContact on 300 random scenes (contact, miss, gesture, capped ticks over the impact → hole pre-filter)', ()=>{
 const r=prng(SEED+2),status={};let boundary=0;
 for(let k=0;k<300;k++){const o={speed:U(r,-2,5),dx:r()<.3?U(r,-1.2,1.2):U(r,-.2,.2),lift:U(r,-.2,.2),margin:r()<.5?0:U(r,0,.08),
  capped:r()<.4?[1000+33*Math.floor(U(r,-1,3))]:[],from:967,step:33,vx:U(r,-400,-200),radius:[.0335,.05,.1][k%3]};
  const a=scene(judgeNow,o),b=scene(judgeRef,o);
  // A1 (0140-G, amendment declared): right before a capped tick, the tick itself is now read at its exact instant — with a
  // capped tick the measured details may change (minimum distance, reasons), never the verdict; without one, the bit.
  if(o.capped.length&&diff(a,b)){boundary++;assert.equal(a.status,b.status,'scene '+k+' verdict');}else same(a,b,'scene '+k+' '+JSON.stringify(o));
  status[b.status]=(status[b.status]??0)+1;}
 console.log('[A0 parité juge] graine '+(SEED+2)+' · verdicts '+JSON.stringify(status)+' · scènes à tick plafonné lues à la frontière (A1, même verdict) '+boundary);
 for(const s of ['contact','miss','unobservable'])assert.ok(status[s]>=10,s+' : '+status[s]);
});

// ---------- 3. Render: the REAL court3d render path (mock GL recording every call), lastDraw and every uniform/buffer.
function recorder(){const log=[];const gl=new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;
  if(typeof k==='string'&&k===k.toUpperCase())return 1;return (...a)=>{log.push([k,...a.map(x=>ArrayBuffer.isView(x)?Array.from(x):typeof x==='object'&&x!==null?'obj':x)]);return {};};}});
 return {gl,log};}
test('A0 render parity: same states, same clock → same lastDraw and the same GL calls (extrapolation 0–45 ms clamp, z/vz fallbacks, ready/playing, tracking/exact)', ()=>{
 globalThis.devicePixelRatio=1;try{
  const A1=recorder(),B1=recorder(),cN=courtNow({getContext:()=>A1.gl,clientWidth:960,clientHeight:540}),cR=courtRef({getContext:()=>B1.gl,clientWidth:960,clientHeight:540});
  const r=prng(SEED+3);let draws=0,extrapolated=0,floored=0;
  for(let k=0;k<400;k++){const g=game(now,{x:U(r,0,960),y:U(r,0,540),z:k%7===0?undefined:U(r,0,140),vx:U(r,-600,600),vy:U(r,-200,200),vz:k%5===0?undefined:U(r,-300,300),bounces:0,hitter:1},{phase:k%9===0?'ready':'playing'});
   if(k%11===0)g.placement='assist';const o={tracking:k%6!==0,exact:k%8===0,ballRadius:[.0335,.05,.1][k%3]};
   for(const dt of [0,U(r,0,45),45,U(r,45,200),-10]){const at=1000*k+5000+dt;A1.log.length=B1.log.length=0;
    cN.render(g,{...o,now:at});cR.render(g,{...o,now:at});
    // A1 (0135-C §2.5, amendment declared): the exact « Contact tamis » frame no longer floors the ball at its radius — a
    // centre under R is drawn where it is (the reference hid it); every other frame stays identical to the bit.
    if(o.exact&&g.phase==='playing'&&Number.isFinite(g.ball.z)&&g.ball.z<o.ballRadius*40){floored++;
     assert.equal(cN.lastDraw().ball.p[1],g.ball.z/40);assert.equal(cR.lastDraw().ball.p[1],Math.max(o.ballRadius*40,g.ball.z)/40);same(cN.lastDraw().racket,cR.lastDraw().racket);}
    else{same(cN.lastDraw(),cR.lastDraw(),'state '+k+' dt '+dt);same(A1.log,B1.log,'GL calls, state '+k+' dt '+dt);}draws++;
    if(dt>0&&o.tracking&&!o.exact&&g.placement==='room'&&g.phase==='playing')extrapolated++;}
   cN.render(g,{...o,now:1000*k+5000});cR.render(g,{...o,now:1000*k+5000});}
  console.log('[A0 parité rendu] graine '+(SEED+3)+' · images '+draws+' dont extrapolées '+extrapolated+' · vue exacte sous le rayon (A1) '+floored);assert.ok(extrapolated>=300,String(extrapolated));
 }finally{delete globalThis.devicePixelRatio;}
});
