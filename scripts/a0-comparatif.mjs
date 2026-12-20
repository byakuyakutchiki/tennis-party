// A0-physique (0131-C §4h–j, 0132-G §3) — before/after table and cost, SYNTHETIC. « Avant » runs the frozen reference of
// 61be70f (tests/fixtures/a0-reference), « après » the current code, on the same scenarios and tick calendars; the whole tick
// sequence is compared to the bit. The « exact » columns come from the independent analytic reference (tests/oracles).
// Usage: node scripts/a0-comparatif.mjs   (prints Markdown; writes nothing)
import * as now from '../public/room-rules.js';
import * as ref from '../tests/fixtures/a0-reference/public/room-rules.js';
import * as judgeNow from '../public/contact-resolver.js';
import * as judgeRef from '../tests/fixtures/a0-reference/public/contact-resolver.js';
import * as X from '../tests/oracles/balistique-exacte.mjs';

const prng=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const bits=v=>{const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,v);return b.getBigUint64(0);};
const sameBits=(a,b)=>JSON.stringify(a,(k,v)=>typeof v==='number'?String(bits(v)):v)===JSON.stringify(b,(k,v)=>typeof v==='number'?String(bits(v)):v);
const m=u=>u/X.U;
function game(M,training=true){return {placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'ready',serve:0,score:[0,0],winner:null,paddles:[270,270],strokes:[null,null],
 depths:[M.roomBase(0),M.roomBase(1)],body:{position:0,at:0,hand:'right',arm:null,depth:0},ball:{x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null},...(training?{training:{kind:'forehand',ball:true,slow:false,last:null}}:{})};}
const SCENARIOS={
 'coach, balle normale':(M,g)=>M.launchRoom(g,1,.3,.32,'serve',{atLine:M.roomLine(g,0)}),
 'coach, balle lente (coach sur sa ligne de service, comme server.mjs)':(M,g)=>(g.depths[1]=480+M.SERVICE_HALF,M.launchRoom)(g,1,-.4,.32,'serve',{slow:true,atLine:M.roomLine(g,0)}),
 'coach, lob':(M,g)=>M.launchRoom(g,1,.2,.32,'lob',{atLine:M.roomLine(g,0)}),
 'service du joueur':(M,g)=>M.launchRoom(g,0,.5,.6,'serve'),
 ...Object.fromEntries([0,.5,1].map(P=>['retour P = '+P*100+' %',(M,g)=>{g.ball={x:M.roomLine(g,0)+20,y:300,z:48,vx:-300,vy:10,vz:-120,bounces:1,hitter:1};M.launchRoom(g,0,-.2,P,'return');}])),
};
const CALENDARS={'33 ms':()=>()=>.033,'47 ms':()=>()=>.047,'irrégulier':()=>(r=>()=>.03+.04*r())(prng(7))};
// One flight tick by tick: every state kept; observables read from the ticks only (same reading for both codes).
function fly(M,setup,next){const g=game(M);setup(M,g);const start={...g.ball},states=[];let t=0;
 for(let k=0;k<400&&g.phase==='playing';k++){const dt=next();t+=dt;g.body.at=t*1000-10;M.tickRoom(g,dt,t*1000,()=>false);states.push({t,ball:{...g.ball},phase:g.phase,last:g.training.last});}
 const b=states.find(s=>s.ball.bounces===1&&s.phase==='playing'),line=M.roomLine(g,1-start.hitter),dir=start.hitter===0?1:-1;
 let atLine=null;for(let i=1;i<states.length;i++){const a=states[i-1],c=states[i];if(a.phase==='playing'&&c.phase==='playing'&&(a.ball.x-line)*dir<0&&(c.ball.x-line)*dir>=0){const k=(line-a.ball.x)/(c.ball.x-a.ball.x);atLine={t:a.t+(c.t-a.t)*k,z:a.ball.z+(c.ball.z-a.ball.z)*k};break;}}
 return {start,states,bounce:b&&{t:b.t,x:b.ball.x},apex:Math.max(start.z,...states.filter(s=>s.ball.bounces===0&&s.phase==='playing').map(s=>s.ball.z)),atLine,end:states.at(-1)};}
const f=(v,d=2)=>v==null?'—':v.toFixed(d);
console.log('### Comparatif avant (61be70f) / après (A0) — synthétique\n');
console.log('| Scénario | Ticks | Identique au bit | 1er tick après le rebond t s / x m | Rebond exact t s / x m | Apex (ticks) / exact m | Ligne du joueur t s / hauteur m | Fin du point (gagnant, t s) |');
console.log('|---|---|---|---|---|---|---|---|');
let allSame=true;
for(const [name,setup] of Object.entries(SCENARIOS))for(const [cal,mk] of Object.entries(CALENDARS)){
 const A=fly(ref,setup,mk()),B=fly(now,setup,mk()),same=sameBits(A.states,B.states)&&sameBits(A.start,B.start);allSame&&=same;
 const s=B.start,tg=X.groundTime(s),xg=X.at(s,tg).x,ap=X.apex(s);
 console.log('| '+name+' | '+cal+' | '+(same?'oui':'**NON**')+' | '+(B.bounce?f(B.bounce.t,3)+' / '+f(m(B.bounce.x-480)):'—')+' | '+(s.bounces===0?f(tg,3)+' / '+f(m(xg-480)):'—')+' | '+f(m(B.apex))+' / '+f(m(ap.z))+' | '+(B.atLine?f(B.atLine.t,3)+' / '+f(m(B.atLine.z)):'—')+' | '+B.end.last+', '+f(B.end.t,3)+' |');}
console.log('\nToutes les séquences identiques au bit : '+(allSame?'oui':'NON')+'. Positions x données depuis le filet (m). « 1er tick après le rebond » est l’état publié au tick qui suit le rebond (granularité des ticks), pas l’instant du rebond : l’écart de détection lui-même est mesuré par tests/p17-a0-oracle.test.mjs.');

// Cost (0132-G §3): same workload, same runtime, warm-up, alternating order, absolute durations.
const ZA=(480-now.roomBase(0))/40,A=[0,0,ZA],FACING=[.5,.5,.5,.5];
function scene(J){const head=t=>[0,1.5,ZA-3*(t-1000)/1000],arm=[];
 for(let t=904;t<=1460;t+=1000/30){const H=head(t),w=[H[0],H[1]-.482,H[2]];arm.push({t,wrist:[w[0]-A[0],w[1],w[2]-A[2]],elbow:[w[0]-A[0],w[1]-.3,w[2]-A[2]]});}
 const racket=[],anchor=[],ball=[];for(let t=900;t<=1460;t+=40)racket.push({t,q:FACING,timed:true,uncertainty:5});for(let t=940;t<=1500;t+=33)anchor.push({t,a:A});
 for(let t=967;t<=1500;t+=33){const dt=(t-1000)/1000;ball.push({t,x:now.roomBase(0)+12-300*dt,y:270,z:60-now.GRAVITY*dt*dt/2,vx:-300,vy:0,vz:-now.GRAVITY*dt,bounces:1,epoch:1,...(t===1033?{capped:true}:{})});}
 return ()=>J.resolveContact({arm,racket,anchor,ball,epoch:1,side:1,radius:.05,cand:{detect:1000},now:1700,params:{margin:.03}});}
function flight(M){return ()=>{for(let k=0;k<100;k++){const g=game(M);M.launchRoom(g,1,.3,.32,'serve',{atLine:M.roomLine(g,0)});let t=0;while(g.phase==='playing'&&t<5){t+=.033;g.body.at=t*1000-10;M.tickRoom(g,.033,t*1000,()=>false);}}};}
function bench(name,a,b,{warm=50,n=400}={}){const ta=[],tb=[];for(let i=0;i<warm;i++){a();b();}
 for(let i=0;i<n;i++){const first=i%2?a:b,second=i%2?b:a;let s=performance.now();first();const d1=performance.now()-s;s=performance.now();second();const d2=performance.now()-s;(i%2?ta:tb).push(d1);(i%2?tb:ta).push(d2);}
 const q=(v,p)=>{const x=[...v].sort((u,w)=>u-w);return x[Math.min(x.length-1,Math.floor(p*x.length))];};
 console.log('| '+name+' | '+q(ta,.5).toFixed(3)+' / '+q(ta,.95).toFixed(3)+' | '+q(tb,.5).toFixed(3)+' / '+q(tb,.95).toFixed(3)+' | '+((q(tb,.5)/q(ta,.5)-1)*100).toFixed(1)+' % |');}
console.log('\n### Coût (ms, médiane / p95, ordre alterné, '+process.version+', '+process.platform+')\n');
console.log('| Charge | Avant | Après | Écart des médianes |');console.log('|---|---|---|---|');
bench('Décision du juge (scène de contact, tick plafonné sur l\'impact → pré-filtre)',scene(judgeRef),scene(judgeNow));
bench('100 vols complets d’une balle du coach (ticks de 33 ms)',flight(ref),flight(now));
