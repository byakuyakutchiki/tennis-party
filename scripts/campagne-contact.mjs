// P1.6.3 lot A — SYNTHETIC playability campaign for « Contact tamis » (0113-G point 4). No person, no device, no file
// written: node scripts/campagne-contact.mjs prints a table.
// Ball: the real engine (launchRoom + tick) for coach balls left/centre/right, slow and normal. Player: compact mode,
// standing at the ball's lateral line (± placement error), stroke = head path of 0.9 m forward and 0.4 m across in 180 ms
// (≈ 5 m/s, a gentle living-room stroke), forehand face or backhand face, ± timing error; negatives: still racket, armed
// racket moving away. Sources sampled like the real ones: camera frames (period, jitter, drops, latency), phone
// orientation every 50 ms (+20 ms), G1 detection 60 ms before mid-stroke; the server resolves at every arrival and tick
// (47 ms on Windows) and applies a contact at the next tick when it is later than the last one.
// TRUTH (independent of the resolver): continuous head path and ball, 0.1 ms steps, own ellipse distance.
import {newGame,setPlacement,bodyPosition,tick} from '../engine.mjs';
import {launchRoom,roomLine,BALL_SIZES} from '../public/room-rules.js';
import {resolveContact,deliverable,separates,CONTACT_DEFAULTS} from '../public/contact-resolver.js';
import {STRING_A,STRING_B} from '../public/string-contact.js';
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const W=b=>[(b.y-270)/40,b.z/40,(480-b.x)/40];// court metres, same mapping as courtPoint
// Phone quaternions (side +1): vertical shaft, face normal −z (forehand face) or +z (backhand face). See tests p163.
const Q={fh:[.5,.5,.5,.5],bh:null};
{// backhand face from the same construction as the tests (court→phone [c0,−c2,c1])
 const ph=c=>[c[0],-c[2],c[1]],y=ph([0,1,0]),x=ph([0,0,1]),z=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],m=[[x[0],y[0],z[0]],[x[1],y[1],z[1]],[x[2],y[2],z[2]]];
 const s=Math.sqrt(1+m[1][1]-m[0][0]-m[2][2])*2;Q.bh=m[1][1]>m[2][2]&&m[1][1]>m[0][0]?[(m[0][2]-m[2][0])/s,(m[0][1]+m[1][0])/s,s/4,(m[1][2]+m[2][1])/s]:(()=>{const s2=Math.sqrt(1+m[0][0]+m[1][1]+m[2][2])*2;return [s2/4,(m[2][1]-m[1][2])/s2,(m[0][2]-m[2][0])/s2,(m[1][0]-m[0][1])/s2];})();}
const ellipseGapTrue=(x,y)=>{if((x/STRING_A)**2+(y/STRING_B)**2<=1)return 0;let best=Infinity;for(let a=0;a<2*Math.PI;a+=Math.PI/720)best=Math.min(best,Math.hypot(x-STRING_A*Math.cos(a),y-STRING_B*Math.sin(a)));return best;};
function ballPath({slow,aim}){
 const g=newGame();g.mode='solo';g.players=['J','Coach'];g.aiSlot=1;setPlacement(g,'room');g.training={kind:'forehand',ball:true,slow};g.phase='ready';
 bodyPosition(g,0,0,{depth:0});launchRoom(g,1,aim,.32,'serve',{slow,atLine:roomLine(g,0)});
 const ticks=[],fine=[];let t=0;const L=roomLine(g,0);
 for(let k=0;k<4000&&g.phase==='playing';k++){bodyPosition(g,0,t,{depth:0});tick(g,1/1000,t);t+=1;fine.push({t,...g.ball});if(t%47===0)ticks.push({t,...g.ball,epoch:1});if(g.ball.x<L-150)break;}
 return {g,ticks,fine,L};
}
function trial(P,o){
 const {fine,ticks,L}=P,Za=(480-L)/40,Zref=Za-.4,face=o.face,r=o.radius;
 const iRef=fine.findIndex(b=>W(b)[2]>=Zref);if(iRef<0)return null;const ref=fine[iRef],B=W(ref),tStar=ref.t;
 const anchorX=B[0]+o.lat,tMid=tStar+o.dt,dur=180;
 // Head path (truth): forward (−z) and across; still / armed variants for negatives.
 const P0=[anchorX+.2,B[1]+o.dh,Zref+.45],P1=[anchorX-.2,B[1]+o.dh,Zref-.45];
 const head=t=>{if(o.kind==='still')return [anchorX,B[1]+o.dh,Zref];const k=Math.max(0,Math.min(1,(t-(tMid-dur/2))/dur)),a=o.kind==='armed'?[P1,P0]:[P0,P1];return a[0].map((v,i)=>v+(a[1][i]-v)*k);};
 // TRUTH: earliest touch of the ball surface on the bed (vertical bed facing the net, both faces alike), continuous.
 // truthM: the same with the assistance margin added to the rim (what the option is ALLOWED to accept).
 let truth=null,truthM=null;for(const b of fine){if(b.t<tMid-dur||b.t>tMid+dur)continue;const c=W(b),h=head(b.t),d=[c[0]-h[0],c[1]-h[1],c[2]-h[2]],gap=ellipseGapTrue(Math.abs(d[0]),d[1]);if(!truthM&&Math.hypot(Math.max(0,gap-o.margin),d[2])-r<=0)truthM={t:b.t};if(Math.hypot(gap,d[2])-r<=0){truth={t:b.t};break;}}
 const moving=o.kind==='stroke',expect=!!truth&&moving,allowed=!!truthM&&moving;
 // Samples.
 const anchor=[];for(let t=tMid-900;t<=tMid+700;t+=47)anchor.push({t,a:[anchorX-o.lat,0,Za]});
 const rel=(t)=>{const h=head(t),w=[h[0],h[1]-.482,h[2]];return {wrist:[w[0]-(anchorX-o.lat),w[1],w[2]-Za],elbow:[w[0]-(anchorX-o.lat),w[1]-.3,w[2]-Za]};};
 const arm=[];for(let t=tMid-700+rnd()*o.cam.period;t<=tMid+600;t+=o.cam.period+(rnd()-.5)*2*o.cam.jitter){if(rnd()<o.cam.loss)continue;arm.push({t,...rel(t),received:t+o.cam.latency+rnd()*10});}
 const racket=[];for(let t=tMid-700+rnd()*50;t<=tMid+600;t+=50+(rnd()-.5)*10)racket.push({t,q:Q[face],timed:true,uncertainty:5,received:t+20});
 const detect=tMid-60+(rnd()-.5)*40,cand={detect,arrival:detect+15},ball=ticks.filter(b=>b.t>=tMid-900);
 // Server: resolves at every arrival and tick after the candidate; a contact later than the last tick waits for the next.
 const events=[...arm.map(a=>a.received),...racket.map(q=>q.received),...ball.map(b=>b.t)].filter(t=>t>=cand.arrival).sort((a,b)=>a-b);
 let out=null;const t0=performance.now();let calls=0;
 for(const now of events){calls++;const res=resolveContact({arm,racket,anchor,ball:ball.filter(b=>b.t<=now),epoch:1,side:1,radius:r,cand,now,params:{margin:o.margin}});
  if(res.status==='pending')continue;
  if(res.status!=='contact'){out={status:res.status,why:res.reasons?.[0]};break;}
  const lastTick=Math.floor(now/47)*47,tVis=res.t>lastTick?lastTick+47:now;
  if(!deliverable(res.t,tVis,o.D,CONTACT_DEFAULTS.delta)){out={status:'late',lag:tVis-res.t};break;}
  const probe={ball:{...res.ball,hitter:1},phase:'playing'};launchRoom(probe,0,0,.5,'return');
  out=separates(res,probe.ball)?{status:'contact',assisted:res.assisted,lag:tVis-res.t}:{status:'angle'};break;}
 const ms=(performance.now()-t0)/Math.max(1,calls);
 return {expect,allowed,truth:!!truth,status:out?.status??'pending',why:out?.why,assisted:!!out?.assisted,lag:out?.lag,ms};
}
const CAMS={'caméra 30 i/s, gigue 5, pertes 3 %, retard 50 ms':{period:33,jitter:5,loss:.03,latency:50},'caméra 25 i/s, gigue 10, pertes 8 %, retard 80 ms':{period:40,jitter:10,loss:.08,latency:80}};
const rows=[],times=[],whyUnobs={};
for(const [cam,c] of Object.entries(CAMS))for(const D of [60,80,100,120])for(const slow of [true,false]){
 const S={n:0,expect:0,ret:0,fp:0,miss:0,late:0,unobs:0,gesture:0,angle:0,assisted:0,margin:0,marginRet:0,lags:[],neg:0,negRet:0};
 for(const aim of [-.5,0,.5]){const P=ballPath({slow,aim});
  for(const kind of ['stroke','still','armed'])for(const face of ['fh','bh'])for(const dt of kind==='stroke'?[-60,-30,0,30,60]:[0])for(const lat of [0,.15])for(const radius of [BALL_SIZES.visible,BALL_SIZES.real])for(const margin of [.03]){
   const r=trial(P,{kind,face,dt,lat,dh:0,radius,margin,D,cam:c});if(!r)continue;S.n++;times.push(r.ms);
   if(kind!=='stroke'){S.neg++;if(r.status==='contact')S.negRet++;continue;}
   if(r.expect){S.expect++;if(r.status==='contact'){S.ret++;S.lags.push(r.lag);if(r.assisted)S.assisted++;}else if(r.status==='late')S.late++;else if(r.status==='unobservable'){S.unobs++;const k=(r.why??'?').replace(/[0-9]+(\.[0-9]+)?/g,'#');whyUnobs[k]=(whyUnobs[k]??0)+1;}else if(r.status==='gesture')S.gesture++;else if(r.status==='angle')S.angle++;else S.miss++;}
   else if(r.allowed){S.margin++;if(r.status==='contact'){S.marginRet++;if(r.assisted)S.assisted++;}}
   else if(r.status==='contact')S.fp++;
  }}
 const lag=S.lags.sort((a,b)=>a-b),p=x=>lag.length?Math.round(lag[Math.min(lag.length-1,Math.ceil(x*lag.length)-1)]):'—';
 rows.push(`| ${cam} | ${D} | ${slow?'lente':'normale'} | ${S.n} | ${S.expect} | ${S.ret} (${S.expect?Math.round(100*S.ret/S.expect):0} %) | ${S.late} | ${S.unobs} | ${S.gesture} | ${S.angle} | ${S.miss} | ${S.margin} → ${S.marginRet} | ${S.fp} | ${S.assisted} | ${S.neg} → ${S.negRet} | ${p(.5)} / ${p(.95)} |`);
}
console.log('| sources | D (ms) | balle | passages | contacts attendus (vérité) | renvoyés | trop tard | non observables | geste refusé | face incompatible | raté (résolveur) | frôlements ≤ marge → renvoyés | faux positifs (au-delà de la marge) | renvoyés assistés | négatifs (immobile/armé) → renvoyés | décision visible après t_c p50/p95 (ms) |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for(const r of rows)console.log(r);
console.log('Raisons des « non observables » parmi les contacts attendus :',JSON.stringify(whyUnobs));
const s=[...times].sort((a,b)=>a-b),pp=x=>s[Math.min(s.length-1,Math.ceil(x*s.length)-1)].toFixed(2);
console.log('\nCoût d’un appel du résolveur (Node, cette machine) : p50 '+pp(.5)+' ms · p95 '+pp(.95)+' ms · max '+s.at(-1).toFixed(2)+' ms');
