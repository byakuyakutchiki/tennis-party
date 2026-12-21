// P1.9 — frappe naturelle (Ludovic, 20/12) : « le corps d'un joueur n'est pas toujours dans l'axe de la raquette, le coup doit
// être valide ; il faut visuellement réduire les chances que la balle ne touche pas la raquette, sans que ça fasse faux » et
// « qu'on voie la balle impacter sur la raquette ».
// 1. Fenêtre commune (repère ET juge), en pièce : ~1 m plus tôt et jusqu'au sol ; tard, côté et haut inchangés.
// 2. Vue du match, vraie voie de rendu court3d (GL factice) : la balle acceptée rejoint le centre du tamis DESSINÉ, sans saut,
//    puis repart de la raquette et retrouve exactement sa trajectoire ; rien à l'ouverture de page ni en « Contact tamis ».
import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {newGame,reset,setPlacement,bodyPosition,swingResult,tick,snapshot,HOLD_MS,HOLD_BOUNCED_MS} from '../engine.mjs';
import {roomLine,heldBall,launchRoom,roomBase,HEIGHT_MAX} from '../public/room-rules.js';
import {strikeWindow,DEPTH_REACH,LATERAL_REACH,ROOM_EARLY_REACH} from '../public/strike-window.js';
import {createCourtRenderer} from '../public/court3d.js';
import {idlePose,racketGeometry} from '../public/athlete3d.js';

function game(i){const g=newGame();g.mode='solo';g.players=['A','B'];g.aiSlot=1-i;setPlacement(g,'room');reset(g);bodyPosition(g,0,2000,{depth:1});g.phase='playing';return g;}
function judge(i,{depth=0,lateral=0,z=50,bounces=0}){const g=game(i),dir=i===0?1:-1;g.ball={...heldBall(g,i),x:roomLine(g,i)+dir*depth,y:g.paddles[i]+lateral,z,vx:-dir*440,vy:0,vz:0,bounces,hitter:1-i};
 const w=strikeWindow(g,i),r=swingResult(g,i,2000);assert.equal(r.hit,w.status==='in_window','repère et juge identiques');return r.reason;}

test('P1.9 fenêtre en pièce : un peu tôt et au ras du sol acceptés, trop tôt / tard / côté / haut toujours refusés (J1 et J2)',()=>{
 assert.equal(ROOM_EARLY_REACH,155);
 for(const i of [0,1]){
  assert.equal(judge(i,{depth:DEPTH_REACH+30}),'return','un peu tôt (~75 cm avant l’ancienne limite)');
  assert.equal(judge(i,{depth:ROOM_EARLY_REACH}),'return');
  // P1.9c : juste avant la fenêtre, la frappe est gardée prête ; bien trop tôt, elle reste refusée.
  assert.equal(judge(i,{depth:ROOM_EARLY_REACH+1}),'held','un poil tôt : gardée prête');
  assert.equal(judge(i,{depth:ROOM_EARLY_REACH+Math.ceil(440*(HOLD_MS+60)/1000)}),'too_far','trop tôt, sans rebond');
  assert.equal(judge(i,{depth:-DEPTH_REACH-1}),'too_far','trop tard, inchangé');
  assert.equal(judge(i,{lateral:LATERAL_REACH+1}),'out_of_reach','côté, inchangé');
  assert.equal(judge(i,{z:2}),'return','au ras du sol');
  assert.equal(judge(i,{z:HEIGHT_MAX+1}),'height','trop haut, inchangé');
 }
});

const gl=new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;if(typeof k==='string'&&k===k.toUpperCase())return 1;return ()=>({});}});
const court=()=>createCourtRenderer({getContext:()=>gl,clientWidth:960,clientHeight:540});
const dist=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
// Match : la balle arrive 1 m à droite du joueur et à 1,25 m de haut ; le serveur accepte le retour à t=1100.
function states(){const base={placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'playing',serve:0,score:[0,0],winner:null,paddles:[270,300],
 depths:[roomBase(0),roomBase(1)],body:{position:0,at:0,hand:'right',depth:0},poses:[null,null]};
 const before={...base,strokes:[null,null],ball:{x:roomBase(0)+60,y:310,z:50,vx:-300,vy:0,vz:0,bounces:1,hitter:1}};
 const after={...base,strokes:[{seq:1,at:1100,kind:'return'},null],ball:{...before.ball}};launchRoom(after,0,.2,.5,'return');
 return {before,after};}
// stroke:false — référence : mêmes états et mêmes instants, mais le coup n'est jamais signalé (trajectoire vraie seule).
function play(c,{exact=false,from=1000,stroke=true}={}){const {before,after:a}=states(),after=stroke?a:{...a,strokes:[null,null]},pose=idlePose(Infinity,0,'right'),frames=[];
 for(let now=from;now<1600;now+=1000/144){const s=now<1100?before:after;c.render(s,{pose,tracking:true,now,ballAge:0,exact});
  const d=c.lastDraw(),rk=d.racket,head=rk?racketGeometry(rk.wrist,rk.elbow,rk.side,rk.angle,rk.orient).head:null;frames.push({now,p:d.ball.p,hit:d.ball.hit,head});}
 return frames;}

test('P1.9 impact visible : la balle touche le centre du tamis dessiné, sans saut, puis repart et retrouve sa trajectoire',()=>{
 globalThis.devicePixelRatio=1;try{
  const f=play(court()),ref=play(court(),{stroke:false}),contact=f.filter(x=>x.hit==='contact');
  const before=f.filter(x=>x.now<1100);assert.ok(dist(before.at(-1).p,before.at(-1).head)>.5,'la balle arrivait loin du tamis (>50 cm)');
  assert.equal(contact.length,1,'une image de contact');assert.ok(dist(contact[0].p,contact[0].head)<1e-9,'balle au centre du tamis : '+dist(contact[0].p,contact[0].head));
  let jump=0;for(let k=1;k<f.length;k++)jump=Math.max(jump,dist(f[k].p,f[k-1].p));
  console.log('[P1.9 impact] écart avant frappe '+(dist(before.at(-1).p,before.at(-1).head)*100).toFixed(0)+' cm · contact '+(dist(contact[0].p,contact[0].head)*1000).toFixed(3)+' mm · plus grand pas entre deux images '+(jump*100).toFixed(1)+' cm');
  assert.ok(jump<.3,'aucun saut de plus de 30 cm entre deux images (144 Hz) : '+jump);
  // P1.9b : la balle reste écrasée sur le cordage ~70 ms (4 images à 60 Hz), toujours au centre du tamis dessiné.
  const dwell=f.filter(x=>x.hit==='dwell');assert.ok(dwell.length>=5,'balle tenue sur le cordage : '+dwell.length+' images à 144 Hz');
  for(const x of dwell)assert.ok(dist(x.p,x.head)<1e-9,'tenue au centre du tamis');
  // Après l'impact (70 + 70 + 150 ms), chaque image est identique AU BIT à la référence sans impact (mêmes instants).
  let same=0;for(let k=0;k<f.length;k++)if(f[k].now>=1100+70+70+150+1){assert.equal(f[k].now,ref[k].now);assert.deepEqual(f[k].p,ref[k].p,'trajectoire vraie retrouvée');assert.equal(f[k].hit,undefined);same++;}
  assert.ok(same>20,'images comparées : '+same);
  // Avant le coup, rien ne change non plus.
  for(let k=0;k<f.length;k++)if(f[k].now<1100)assert.deepEqual(f[k].p,ref[k].p);
 }finally{delete globalThis.devicePixelRatio;}
});

test('P1.9 impact visible : rien à l’ouverture de page sur un coup déjà joué, rien en « Contact tamis »',()=>{
 globalThis.devicePixelRatio=1;try{
  assert.ok(play(court(),{from:1100}).every(x=>x.hit===undefined),'ouverture après le coup');
  assert.ok(play(court(),{exact:true}).every(x=>x.hit===undefined),'image exacte');
 }finally{delete globalThis.devicePixelRatio;}
});

test('P1.9b impact réaliste : un impact compté par frappe acceptée ; « pok » sur la TV à l’image du contact ; vibration courte du téléphone ; plus d’anneau lumineux',()=>{
 globalThis.devicePixelRatio=1;try{const c=court();play(c);assert.deepEqual(c.impacts(),{drawn:1,missed:0});const n=court();play(n,{stroke:false});assert.deepEqual(n.impacts(),{drawn:0,missed:0});}finally{delete globalThis.devicePixelRatio;}
 const src=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8'),pl=src('play.js');
 assert.ok(pl.includes("if(renderer?.lastDraw?.()?.ball?.hit==='contact')pock();"),'pok à l’image du contact');
 assert.ok(pl.includes('function pock(){try{audio??=new AudioContext();'),'pok synthétisé');
 assert.ok(src('controller.js').includes("if(d.reason==='return'||d.reason==='serve')navigator.vibrate?.(30);"),'vibration courte sur frappe acceptée — pas sur « gardée prête » (0160-G)');
 assert.ok(!/BURST_MS|#f4ffd0/.test(src('court3d.js')),'plus d’anneau lumineux');
});

// P1.9c — « je veux envoyer le coup juste après le rebond » : la frappe gardée part quand la balle arrive, sur le vrai moteur.
function rally(i,{eta,bounces=0,lateral=0}){const g=game(i),dir=i===0?1:-1,vx=-dir*440;
 g.ball={...heldBall(g,i),x:roomLine(g,i)+dir*(ROOM_EARLY_REACH+440*eta/1000),y:g.paddles[i]+lateral,z:50,vx,vy:0,vz:150,bounces,hitter:1-i};// montante, comme après un rebond
 const r=swingResult(g,i,2000);let now=2000,hitAt=null;
 for(let k=0;k<60&&hitAt===null&&g.phase==='playing';k++){now+=33;g.body.at=now-5;g.paddles[i]=g.ball.y-lateral;tick(g,.033,now);if(g.strokes[i]?.kind==='return')hitAt=now;}
 return {g,r,hitAt,i,dir};}
test('P1.9c frappe gardée : juste après le rebond (jusqu’à 0,9 s avant) ou un peu tôt (0,45 s), elle part quand la balle arrive ; J1 et J2',()=>{
 assert.equal(HOLD_MS,450);assert.equal(HOLD_BOUNCED_MS,900);
 for(const i of [0,1])for(const [eta,bounces] of [[300,0],[800,1],[60,1]]){const {g,r,hitAt,dir}=rally(i,{eta,bounces});
  assert.equal(r.reason,'held',eta+' ms, rebonds '+bounces);assert.ok(hitAt!==null,'la frappe gardée est partie');
  assert.ok(Math.sign(g.ball.vx)===dir,'balle renvoyée vers l’adversaire');assert.equal(g.held[i],null);assert.equal(g.inputs[i].reason,'return');}
 for(const i of [0,1]){const {r}=rally(i,{eta:600,bounces:0});assert.equal(r.reason,'too_far','0,6 s sans rebond : trop tôt');}
});
test('P1.9c frappe gardée : une balle hors de portée reste manquée ; rien ne fuit dans l’état publié ; une nouvelle partie oublie la frappe',()=>{
 for(const i of [0,1]){const {g,r,hitAt}=rally(i,{eta:300,bounces:1,lateral:LATERAL_REACH+30});
  assert.equal(r.reason,'held');assert.equal(hitAt,null,'pas de frappe hors de portée');assert.equal(g.held[i],null);assert.equal(g.inputs[i].reason,'too_far');}
 const g=game(0);g.ball={...heldBall(g,0),x:roomLine(g,0)+ROOM_EARLY_REACH+60,y:g.paddles[0],z:50,vx:-440,vy:0,vz:0,bounces:1,hitter:1};
 assert.equal(swingResult(g,0,2000).reason,'held');assert.ok(!('held' in snapshot(g)),'non publié');reset(g);assert.deepEqual(g.held,[null,null]);
});

// P1.9d — beauté et lisibilité de la trajectoire (Ludovic, 21/12 : « fluidité, beauté de la trajectoire, rebond, impact ») : vue du
// match en direct seulement (ballAge donné) ; la vue sans ballAge et l'image exacte restent identiques (parité A0 inchangée).
function shot(c,ball,{live=true,phase='playing'}={}){const {before}=states();c.render({...before,phase,ball:{...before.ball,...ball}},{pose:idlePose(Infinity,0,'right'),tracking:true,now:1000,...(live?{ballAge:0}:{})});return c.lastDraw();}
test('P1.9d ombre : elle dit la hauteur (plus large quand la balle monte), seulement en direct',()=>{
 globalThis.devicePixelRatio=1;try{
  const low=shot(court(),{z:6}),high=shot(court(),{z:100});
  assert.ok(high.shadow.radius>low.shadow.radius*1.4,'ombre plus large en hauteur : '+low.shadow.radius+' → '+high.shadow.radius);
  assert.ok(Math.abs(high.shadow.height-(100/40-high.ball.radius))<1e-9);
  assert.equal(shot(court(),{z:100},{live:false}).shadow,undefined,'vue sans ballAge inchangée');
 }finally{delete globalThis.devicePixelRatio;}
});
test('P1.9d rebond et flou : la balle s’écrase un peu au sol ; une balle rapide s’allonge dans sa course (≤ 1,5), une lente non',()=>{
 globalThis.devicePixelRatio=1;try{
  assert.equal(shot(court(),{z:0,vz:-200}).ball.shape,'ground');
  const fast=shot(court(),{z:50,vx:-600,vz:0}).ball;assert.equal(fast.shape,'stretch');assert.ok(fast.stretch>1.3&&fast.stretch<=1.5,String(fast.stretch));
  assert.equal(shot(court(),{z:50,vx:-10,vy:0,vz:0}).ball.shape,undefined,'lente : ronde');
  assert.equal(shot(court(),{z:0,vz:-200},{live:false}).ball.shape,undefined,'vue sans ballAge inchangée');
  const far=shot(court(),{z:50,vx:-600,vz:0});assert.deepEqual(far.ball.p,shot(court(),{z:50,vx:-600,vz:0},{live:false}).ball.p,'le centre dessiné ne bouge pas');
 }finally{delete globalThis.devicePixelRatio;}
});
test('P1.9d impact : la raquette cède de 3 cm au plus dans le sens de la balle puis revient ; la balle reste au centre du tamis',()=>{
 globalThis.devicePixelRatio=1;try{
  const f=play(court()),ref=play(court(),{stroke:false}),t0=f.find(x=>x.now>=1100).now;let max=0;// t0 : image où le coup est vu
  for(let k=0;k<f.length;k++){const d=dist(f[k].head,ref[k].head),a=f[k].now-t0-70;
   if(a<0||a>=120)assert.ok(d<1e-12,'raquette au repos hors recul');else max=Math.max(max,d);}
  assert.ok(max>.02&&max<=.03+1e-9,'recul max '+(max*100).toFixed(1)+' cm');
  for(const x of f.filter(x=>x.hit==='dwell'||x.hit==='contact'))assert.ok(dist(x.p,x.head)<1e-9);
  console.log('[P1.9d] recul max de la raquette '+(max*100).toFixed(2)+' cm');
 }finally{delete globalThis.devicePixelRatio;}
});

// 0160-G §4a — reproduction de ChatGPT : armée, puis la caméra n'envoie plus de pose ; la frappe gardée ne doit PAS partir.
test('0160-G §4a frappe gardée : jamais sans pose fraîche au départ ; repart si la caméra revient à temps ; jamais sur un autre passage',()=>{
 // Montage exact de 0160-G : joueur en profondeur 0, balle à ligne+199 ; il avance (profondeur 1) à 2010, la balle est alors dans la fenêtre.
 const arm=()=>{const g=game(0);bodyPosition(g,0,2000,{depth:0});g.ball={...heldBall(g,0),x:roomLine(g,0)+199,y:g.paddles[0],z:50,vx:-440,vy:0,vz:0,bounces:1,hitter:1};assert.equal(swingResult(g,0,2000,0,.4).reason,'held');return g;};
 let g=arm();bodyPosition(g,0,2010,{depth:1});assert.equal(strikeWindow(g,0).status,'in_window','balle dans la fenêtre (contrôle du montage)');tick(g,.033,2400);
 assert.notEqual(g.strokes[0]?.kind,'return','pas de départ sans pose fraîche');assert.equal(Math.sign(g.ball.vx),-1);
 g=arm();bodyPosition(g,0,2010,{depth:1});tick(g,.033,2400);bodyPosition(g,0,2420,{depth:1});tick(g,.033,2433);
 assert.equal(g.strokes[0]?.kind,'return','repart quand la caméra revient avant l’échéance');
 g=arm();g.strokeSeq++;g.body.at=2030;tick(g,.033,2033);assert.equal(g.held[0],null,'autre passage : oubliée');assert.equal(g.inputs[0].reason,'too_far');
});
// 0160-G §4b — impact compté « dessiné » seulement si une image met vraiment la balle sur le tamis ; sinon « manqué ».
test('0160-G §4b compteur d’impacts : dessiné / manqué selon les images réellement rendues',()=>{
 globalThis.devicePixelRatio=1;try{const {before,after}=states(),pose=idlePose(Infinity,0,'right'),o={pose,tracking:true,ballAge:0};
  const run=times=>{const c=court();for(const now of times)c.render(now<1100?before:after,{...o,now});return {c,last:c.lastDraw()};};
  assert.deepEqual(run([1000,1050,1101,1500]).c.impacts(),{drawn:0,missed:1},'aucune image pendant l’effet : manqué');
  const r=run([1000,1050,1101,1101+70+70+5]);assert.deepEqual(r.c.impacts(),{drawn:1,missed:0},'première image après la tenue : balle sur le tamis = contact');
  assert.equal(r.last.ball.hit,'contact');
 }finally{delete globalThis.devicePixelRatio;}
});
