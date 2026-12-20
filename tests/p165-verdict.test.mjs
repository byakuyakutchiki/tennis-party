// Étape 1 (0124-G) — SYNTHETIC, pure resolver, independent of the clock: a « miss » must never be claimed across an interval
// where the BALL is not observable (server tick capped under load). Counter-example found by ChatGPT, reproduced here
// before any fix. Known path boundaries (ball not yet fed, new epoch) are NOT lost data and must keep their verdicts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveContact} from '../public/contact-resolver.js';
import {roomBase,GRAVITY} from '../public/room-rules.js';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,FACING=[.5,.5,.5,.5],ZA=(480-roomBase(0))/40,A=[0,0,ZA];
// Same geometry as p164/p165: contact at 1023.8095 ms when fully observed (oracle by hand in p163).
function scene({speed=3,dx=0,lift=0,margin=0,capped=[],from=967,noRacket=null}={}){
 const head=t=>[dx,1.5+lift,ZA-speed*(t-1000)/1000],arm=[];
 for(let t=904;t<=1460;t+=1000/30){const H=head(t),w=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[w[0]-A[0],w[1],w[2]-A[2]],elbow:[w[0]-A[0],w[1]-.3,w[2]-A[2]]});}
 const racket=[],anchor=[],ball=[];for(let t=900;t<=1460;t+=40)if(!(noRacket&&t>noRacket[0]&&t<noRacket[1]))racket.push({t,q:FACING,timed:true,uncertainty:5});for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
 for(let t=from;t<=1500;t+=33){const dt=(t-1000)/1000;ball.push({t,x:roomBase(0)+12-300*dt,y:270,z:60-GRAVITY*dt*dt/2,vx:-300,vy:0,vz:-GRAVITY*dt,bounces:1,epoch:1,...(capped.includes(t)?{capped:true}:{})});}
 return resolveContact({arm,racket,anchor,ball,epoch:1,side:1,radius:R,cand:{detect:1000},now:1700,params:{margin}});
}

test('0124-G red→green: the ball is unobservable over a capped tick spanning the contact → « unobservable » (ball), never « miss »', ()=>{
 const c=scene({capped:[1033]});
 assert.equal(c.status,'unobservable',JSON.stringify(c));
 assert.ok(c.reasons.some(r=>/balle/.test(r)),'reason names the ball: '+JSON.stringify(c.reasons));
});
test('0124-G control: the same scene fully observed is still a contact at 1023.8095 ms', ()=>{
 const c=scene();assert.equal(c.status,'contact');close(c.t,1023.8095,.05);
});
test('0124-G control: fully observed negatives keep their verdicts — 1 m beside → « miss » (0.834 m), still bed → « gesture »', ()=>{
 const m=scene({dx:1});assert.equal(m.status,'miss',JSON.stringify(m));close(m.minDistance,1-.116-R,.001);
 const g=scene({speed:0});assert.equal(g.status,'gesture',JSON.stringify(g));
});
test('0124-G control: a known path boundary is not a lost stream — ball fed after the window opens, 1 m beside → still « miss »', ()=>{
 const m=scene({dx:1,from:1000});assert.equal(m.status,'miss',JSON.stringify(m));
});
test('0124-G: only a RELEVANT ball hole counts — over the same capped tick, a ball whose whole possible path stays ≥ 0.8 m from the observed bed is still a « miss »', ()=>{
 // Inside the hole the ball is somewhere on its ballistic path from the tick before; the bed is observed all along.
 const m=scene({dx:1,capped:[1033]});assert.equal(m.status,'miss',JSON.stringify(m));
 // The closest approach falls inside the hole: the reported distance is the OBSERVED minimum, never below the true one.
 assert.ok(m.minDistance>=1-.116-R-.001,'observed min distance '+m.minDistance);
});
// A racket hole cannot be confined to the ball hole (samples every 40 ms are bridged up to racketLink 100 ms): control only.
test('0124-G control: ball hole + racket not observed around it → « unobservable », even 1 m beside', ()=>{
 const c=scene({dx:1,capped:[1033],noRacket:[950,1100]});assert.equal(c.status,'unobservable',JSON.stringify(c));
});
// 0126-G §2 — counter-example by ChatGPT: the relevance pre-filter of a ball hole ignored the assist margin, so a contact that
// exists only thanks to an allowed margin (3 cm) became a « miss » across a capped tick. Same scene, bed raised by 0.234 m.
test('0126-G red→green: assisted contact (margin 3 cm) over a capped tick → « unobservable » (ball), never « miss »', ()=>{
 const o=scene({lift:.234,margin:.03});assert.equal(o.status,'contact',JSON.stringify(o));assert.equal(o.assisted,true);close(o.t,1025.8886,.05);
 const c=scene({lift:.234,margin:.03,capped:[1033]});
 assert.equal(c.status,'unobservable',JSON.stringify(c));
 assert.ok(c.reasons.some(r=>/balle/.test(r)),'reason names the ball: '+JSON.stringify(c.reasons));
});
test('0126-G control: the strict version is unchanged — same raised bed, margin 0 → « miss » fully observed and across the hole', ()=>{
 const o=scene({lift:.234});assert.equal(o.status,'miss',JSON.stringify(o));
 const c=scene({lift:.234,capped:[1033]});assert.equal(c.status,'miss',JSON.stringify(c));
});
test('0126-G control: with the margin, a ball really far (1 m beside) is still a « miss » across the hole, a real hit still a contact', ()=>{
 const m=scene({dx:1,margin:.03,capped:[1033]});assert.equal(m.status,'miss',JSON.stringify(m));
 const h=scene({margin:.03});assert.equal(h.status,'contact',JSON.stringify(h));assert.equal(h.assisted,false);
});
// 0126-G §2 — rotation of the bed in the discretisation argument (a risk to check, not a measure). CONTROL, green before and
// after: no counter-example found (3 000 random scenes offline, 288 with the impact inside the hole). Property checked on a
// fixed sample: a racket turning fast (5–65 rad/s, any axis), with or without margin; whenever the fully observed scene has
// its impact INSIDE the capped interval, the same scene with the hole is never a « miss ».
test('0126-G control: fast-rotating bed — an impact lost inside a capped tick is never turned into a « miss »', ()=>{
 const qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
 const spin=({speed,dx,lift,margin,w,ax,ph,capped=[]})=>{
  const head=t=>[dx,1.5+lift,ZA-speed*(t-1000)/1000],arm=[],n=Math.hypot(...ax),u=ax.map(x=>x/n),racket=[],anchor=[],ball=[];
  for(let t=904;t<=1460;t+=1000/30){const H=head(t),wr=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[wr[0]-A[0],wr[1],wr[2]-A[2]],elbow:[wr[0]-A[0],wr[1]-.3,wr[2]-A[2]]});}
  for(let t=900;t<=1460;t+=10){const th=(ph+w*(t-1000)/1000)/2;racket.push({t,q:qmul([Math.cos(th),...u.map(x=>x*Math.sin(th))],FACING),timed:true,uncertainty:5});}
  for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
  for(let t=967;t<=1500;t+=33){const dt=(t-1000)/1000;ball.push({t,x:roomBase(0)+12-300*dt,y:270,z:60-GRAVITY*dt*dt/2,vx:-300,vy:0,vz:-GRAVITY*dt,bounces:1,epoch:1,...(capped.includes(t)?{capped:true}:{})});}
  return resolveContact({arm,racket,anchor,ball,epoch:1,side:1,radius:R,cand:{detect:1000},now:1700,params:{margin}});};
 let seed=1,inHole=0;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
 for(let i=0;i<400;i++){
  const o={speed:rnd()*3,dx:(rnd()-.5)*.6,lift:(rnd()-.5)*.6,margin:rnd()<.5?0:.03,w:(rnd()<.5?-1:1)*(5+rnd()*60),ax:[rnd()-.5,rnd()-.5,rnd()-.5],ph:rnd()*6.28};
  const full=spin(o);if(!(full.t>1000&&full.t<1033&&/contact|gesture/.test(full.status)))continue;inHole++;
  const h=spin({...o,capped:[1033]});assert.notEqual(h.status,'miss',JSON.stringify({o,full:full.status,h}));
 }
 assert.ok(inHole>=20,'sample covers impacts inside the hole: '+inHole);
});
