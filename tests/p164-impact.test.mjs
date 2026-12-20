// P1.6.4 jalon 1 (0115-G, contract 0116-C amended by 0117-G) — SYNTHETIC tests: the ball seen TOUCHING the drawn string
// bed. Expected values computed by hand here, never by the code under test. Red on ec130dd, green after.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {resolveContact} from '../public/contact-resolver.js';
import {createViewTrack,pushBall,applyContact,presentAt} from '../public/view-time.js';
import {roomBase,GRAVITY} from '../public/room-rules.js';
import {STRING_A} from '../public/string-contact.js';
import {createApp} from '../server.mjs';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,L=roomBase(0),ZA=(480-L)/40,A=[0,0,ZA],FACING=[.5,.5,.5,.5];
// Same fixture as p163 (0110-G): ball 0.30 m in front of the bed plane at t = 1000, 7.5 m/s toward the player, height 1.5 m;
// vertical shaft and forearm, face normal along z; head moving toward the ball at `speed` m/s, lateral offset dx.
const BALL0={x:L+12,y:270,z:60};
function scene({speed=3,dx=0}={}){
 const head=t=>[dx,1.5,ZA-speed*(t-1000)/1000],arm=[],racket=[],anchor=[],ball=[];
 for(let t=904;t<=1460;t+=33){const H=head(t),w=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[w[0]-A[0],w[1],w[2]-A[2]],elbow:[w[0]-A[0],w[1]-.3,w[2]-A[2]]});}
 for(let t=900;t<=1460;t+=40)racket.push({t,q:FACING,timed:true,uncertainty:5});
 for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
 for(let t=967;t<=1500;t+=33){const dt=(t-1000)/1000;ball.push({t,x:BALL0.x-300*dt,y:270,z:BALL0.z-GRAVITY*dt*dt/2,vx:-300,vy:0,vz:-GRAVITY*dt,bounces:1,epoch:1});}
 return {arm,racket,anchor,ball,epoch:1,side:1,radius:R,cand:{detect:1000}};
}
const run=(s,o={})=>resolveContact({...s,now:o.now??1460,params:{margin:0,...o.params}});

test('A04 red→green: t_c refined on the real positive → non-positive transition, signed gap at t_c within 0.5 mm', ()=>{
 // Hand oracle: gap(t) = 0.30 − 10.5·(t−1000)/1000 − 0.05 (ball surface to the bed plane, centre in the ellipse) → 0 at 1023.8095 ms.
 const c=run(scene());assert.equal(c.status,'contact');
 const gap=.30-10.5*(c.t-1000)/1000-R;assert.ok(Math.abs(gap)<=.0005,'signed gap at t_c '+(gap*1000).toFixed(3)+' mm');
 close(c.t,1023.8095,.05,'t_c');
});

test('A04: grazing the rim (sphere just reaches the ellipse edge, 0.1 mm of overlap) → contact at the zero crossing, not at a plane step', ()=>{
 // Head 0.1 mm closer than tangent: |dx| = STRING_A + R − 0.0001 across the bed (u = −x). Overlap only while |n| ≤ √(R² − (R−0.0001)²) ≈ 3.2 mm,
 // i.e. ~0.6 ms around the plane crossing at 1028.571 ms (gap 0.30 m at 10.5 m/s): a 1 ms grid alone can miss it.
 const dx=STRING_A+R-.0001,c=run(scene({dx}));assert.equal(c.status,'contact',JSON.stringify(c));
 const n=.30-10.5*(c.t-1000)/1000,d=Math.hypot(R-.0001,n)-R;assert.ok(Math.abs(d)<=.0005,'signed distance at t_c '+(d*1000).toFixed(3)+' mm');
 // 0.1 mm OUTSIDE tangency: never a contact (no margin in strict mode).
 assert.notEqual(run(scene({dx:STRING_A+R+.0001})).status,'contact');
});

test('A04 red→green: ONE frame presented exactly at t_c when the display time crosses it; monotonic, consumed once', ()=>{
 const v=createViewTrack(),tc=1100.37,D=100,shown=[];
 for(let t=1000;t<=1300;t+=47)pushBall(v,t,{x:600-.3*(t-1000),y:270,z:60});
 applyContact(v,{seq:1,t:tc,x:600-.3*(tc-1000),y:270,z:60});
 for(let now=1150;now<=1260;now+=16.7){const f=presentAt(v,now,D);shown.push(f);if(f.impact)v.impact=null;}
 const at=shown.filter(f=>f.T===tc);assert.equal(at.length,1,'exactly one frame at t_c');assert.ok(at[0].impact,'flagged as the impact frame');
 for(let i=1;i<shown.length;i++)assert.ok(shown[i].T>shown[i-1].T,'strictly increasing (no repeated or frozen frame)');
 close(at[0].ball.x,600-.3*(tc-1000),1e-9,'ball exactly at the contact centre');
});

test('A04: an impact event arriving after the screen passed t_c shows NO impact frame and is counted', ()=>{
 const v=createViewTrack();for(let t=1000;t<=1300;t+=47)pushBall(v,t,{x:600,y:270,z:60});
 presentAt(v,1250,100);applyContact(v,{seq:1,t:1100,x:600,y:270,z:60});const f=presentAt(v,1267,100);
 assert.equal(f.impact,null);assert.equal(v.violations,1);
});

// ---------- Routes (same scene as p163): precision of the published event, reset of a pending contact.
async function server(t){
 const dir=mkdtempSync(join(tmpdir(),'tp164-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true,contact:{D:150,margin:0}});
 const keep=setInterval(()=>post('/api/body',{admin,position:0,depth:0,hand:'right',at:1}).catch(()=>{}),80);t.after(()=>clearInterval(keep));
 return {app,post,admin,token};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Wait for the server's decision itself (≤ 800 ms) rather than a fixed delay: under CPU load the test's own requests are slow.
const decided=async(app,n=1)=>{for(let k=0;k<80&&app.contact.decisions.length<n;k++)await wait(10);};
test('TEMPS RÉEL A04 routes red→green: the published contact event carries the exact centre and time (no 2.5 mm rounding) and the drawn geometry reference',{skip:process.env.npm_lifecycle_event==='test:charge'?false:'temps mural : étape « charge réelle » à part (npm run test:charge), non bloquante et publiée ; assertions migrées sur l’horloge déterministe (tests/p165-horloge)'}, async t=>{
 const {app,post,admin,token}=await server(t),Lr=app.g.depths[0];
 app.g.ball={x:Lr+12+300*.12,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';
 for(let k=0;k<4;k++){await post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:performance.now(),clock:{offset:0,rtt:2}});await wait(30);}

 // Plan only once the server has recorded ≥ 3 ticks of THIS ball in play (a slow CI runner may have recorded only one).
 for(let k=0;k<100;k++){const l=app.contact?.ball?.at(-1);if(!app.contact||!app.g.training?.contact||app.contact.ball.filter(b=>b.epoch===l?.epoch&&b.phase==='playing').length>=3)break;await wait(10);}
 // Oracle from the last recorded tick BEFORE t_c (the server's own definition of the ball between ticks, see p163).
 const last=app.contact.ball.at(-1),tc=last.t-15,e=app.contact.ball.filter(b=>b.epoch===last.epoch&&b.t<=tc).at(-1)??last,dt=(tc-e.t)/1000,bx=e.x+e.vx*dt,bz=e.z+e.vz*dt-GRAVITY*dt*dt/2,Zp=(480-bx)/40+R,za=(480-Lr)/40;
 const head=tt=>[0,bz/40,Zp-3*(tt-tc)/1000],arm=[];for(let tt=tc-90;tt<=last.t;tt+=33){const H=head(tt),w=[H[0],H[1]-.482,H[2]];arm.push({t:tt,wrist:[w[0],w[1],w[2]-za],elbow:[w[0],w[1]-.3,w[2]-za]});}
 await post('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:tc-60,clock:{offset:0,rtt:2}});
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1,arm});
 await post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:performance.now(),clock:{offset:0,rtt:2}});
 await decided(app);await wait(20);
 const ev=app.g.contactEvent,c=app.contact.ball.find(b=>b.epoch===app.contact.decisions.at(-1)?.epoch&&b.t===app.contact.decisions.at(-1)?.t);
 assert.ok(ev&&c,JSON.stringify({ev,dec:app.contact.decisions.at(-1),tc:Math.round(tc),ball:app.contact.ball.slice(-12).map(b=>[Math.round(b.t-tc),b.epoch,b.phase[0],b.capped?'C':'',Math.round(b.x)])}));
 assert.equal(ev.t,c.t,'exact contact time');assert.equal(ev.x,c.x);assert.equal(ev.y,c.y);assert.equal(ev.z,c.z);
 // Reference geometry of the bed at t_c (court metres), for the drawn-frame check — never used to move the drawn racket.
 assert.ok(Array.isArray(ev.ref?.head)&&ev.ref.head.length===3&&Array.isArray(ev.ref.v)&&Number.isFinite(ev.radius),JSON.stringify(ev));
});

test('A05 routes red→green: « Retour » clears a contact accepted between two ticks (never applied to the next training)', async t=>{
 const {app,post,admin}=await server(t);
 app.contact.accepted={c:{requestId:'x'},r:{t:1}};await post('/api/practice',{admin,action:'stop'});
 assert.equal(app.contact.accepted??null,null);
});

test('Version proof: /api/health names the served commit, its local changes and start time (shown on TV and phone)', async t=>{
 const {app}=await server(t);const base='http://127.0.0.1:'+app.server.address().port,h=await (await fetch(base+'/api/health')).json();
 assert.match(h.build.commit,/^([0-9a-f]{7}|inconnu)$/);assert.equal(typeof h.build.dirty,'boolean');assert.ok(!Number.isNaN(Date.parse(h.build.started)));
 assert.equal(h.build.id,h.build.commit+(h.build.dirty?'+modifié':'')+'@'+h.build.started);
 for(const [f,id] of [['play.html','staleBanner'],['play.html','buildInfo'],['controller.html','staleBanner'],['controller.html','buildInfo']])assert.match(await (await fetch(base+'/'+(f==='play.html'?'play':'controller'))).text(),new RegExp('id="'+id+'"'),f);
});

test('Load (0115-G point 2, found by the flaky route test): a tick capped at 50 ms is not ballistic in wall time — the resolver never reads the ball inside it, and it is not a new ball path', async ()=>{
 const {ballAt}=await import('../public/contact-resolver.js');
 const ball=[{t:1000,x:600,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,epoch:1},{t:1080,x:585,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,epoch:1,capped:true},{t:1113,x:575.1,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,epoch:1}];
 assert.equal(ballAt(1040,{ball,epoch:1}),null,'inside the capped interval');
 close(ballAt(1100,{ball,epoch:1}).x,585-300*.020,1e-9,'after it, ballistic again from the capped tick');
 assert.equal(ballAt(1100,{ball,epoch:2}),null,'never across an epoch');
});

test('Found while producing the proof artifact: the player anchor of the NEXT tick is « on its way » too — pending, never unobservable', ()=>{
 // Anchor (server ticks) recorded up to 1020 only; contact at 1023.81 needs the anchor at t_c + 5 ms → wait for the next tick.
 // Ticks at 975, 1000 and 1025: t_c = 1023.81 is bracketed, t_c + 5 = 1028.81 is not (the 1050 tick has not happened yet).
 const s=scene();s.anchor=[{t:975,a:A},{t:1000,a:A},{t:1025,a:A}];
 assert.equal(run(s,{now:1100}).status,'pending','next tick not recorded yet');
 s.anchor.push({t:1050,a:A});const c=run(s,{now:1100});assert.equal(c.status,'contact');close(c.t,1023.8095,.05);
});
