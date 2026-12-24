// Vue « Immersion raquette » — tests synthétiques, mock GL. Ni webcam réelle ni téléphone réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCourtRenderer,courtPoint,roomView,racketView,projectPoint} from '../public/court3d.js';
import {idlePose,racketGeometry,compactAthleteWorld} from '../public/athlete3d.js';
import {racketAxes} from '../public/pose.js';
import {newGame,reset,setPlacement,bodyPosition} from '../engine.mjs';
import {roomLine} from '../public/room-rules.js';

const gl=new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;if(k==='uniformMatrix4fv'||k==='uniformMatrix3fv')return (l,t,a)=>assert.ok(a.every(Number.isFinite));if(k==='bufferData')return (l,a)=>assert.ok(a.every(Number.isFinite));return typeof k==='string'&&k===k.toUpperCase()?1:()=>({});}});
const court=()=>createCourtRenderer({getContext:()=>gl,clientWidth:960,clientHeight:540});
const dist=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
const mirror=v=>[-v[0],v[1],-v[2]];
function game(slot=0){const g=newGame();g.mode='solo';g.players=['A','B'];g.aiSlot=1-slot;setPlacement(g,'room');reset(g);bodyPosition(g,slot,1000,{depth:0});return g;}
function scene(slot=0){const g=game(slot),side=slot===0?1:-1,anchor=courtPoint(roomLine(g,slot),g.paddles[slot]);return {g,side,anchor,pose:idlePose(Infinity,0,'right'),orient:racketAxes([1,0,0,0],side)};}
function renderCourt(r,s,extra={}){return r.render(s.g,{pose:s.pose,tracking:true,compact:true,racket:s.orient,now:1000,...extra});}

test('vue raquette : cadrage fini, miroir J1/J2, verticale monde et indépendance à la normale de la face',()=>{
 const a=[0,0,11.875],b=[0,0,-11.875],head=[.6,1.3,11.475];
 const v1=racketView(a,1,16/9,{head,axis:[0,0,-1],normal:[1,0,0]}),v2=racketView(b,-1,16/9,{head:mirror(head)});
 assert.ok(v1&&v2);assert.deepEqual(v2.eye,mirror(v1.eye));assert.deepEqual(v2.target,mirror(v1.target));
 // Changer la face ne fait ni rotation ni translation de caméra : seul le point de tête borne le cadrage.
 assert.deepEqual(racketView(a,1,16/9,{head,axis:[0,1,0],normal:[0,0,1]}),v1);
 const p=projectPoint(head,v1.vp);assert.ok(p&&p.x>0&&p.x<1&&p.y>0&&p.y<1,'tête visible dans le cadrage');
 assert.equal(racketView(a,1,16/9,{head:[NaN,1,1]}),null);assert.equal(racketView(a,0,16/9,{head}),null);
 const extreme=racketView(a,1,16/9,{head:[100,100,100]});assert.ok(extreme&&[...extreme.eye,...extreme.target,...extreme.vp].every(Number.isFinite));
 assert.ok(Math.abs(extreme.eye[0]-a[0])<=1.7,'une donnée aberrante ne déplace pas la caméra à travers le terrain');
});

test('vue actuelle inchangée par défaut ; la vue raquette utilise la même géométrie que le tamis dessiné',()=>{
 globalThis.devicePixelRatio=1;try{for(const slot of [0,1]){
  const s=scene(slot),r=court(),before=JSON.stringify(s.g);
  renderCourt(r,s,{racket:null});let c=r.camera(),base=roomView(s.anchor,s.side,16/9);
  assert.equal(c.requested,'court');assert.equal(c.mode,'court');assert.deepEqual(c.eye,base.eye);assert.deepEqual(c.target,base.target);
  assert.equal(roomView(s.anchor,s.side,.8).fov,1.05,'plafond du cadrage historique conservé en portrait étroit');
  renderCourt(r,s,{viewMode:'racket',now:1300});const d=r.lastDraw();c=r.camera();
  assert.equal(c.requested,'racket');assert.equal(c.mode,'racket');assert.notDeepEqual(c.eye,base.eye);
  const rk=d.racket,geo=racketGeometry(rk.wrist,rk.elbow,rk.side,rk.angle,rk.orient),p=projectPoint(geo.head,c.vp);
  assert.ok(p&&p.x>0&&p.x<1&&p.y>0&&p.y<1,`tamis visible pour J${slot+1}`);assert.equal(JSON.stringify(s.g),before,'score, balle et moteur non modifiés');
 }}finally{delete globalThis.devicePixelRatio;}
});

test('stabilisation : le cadrage ne saute pas avec un déplacement du poignet et se recale après un trou',()=>{
 globalThis.devicePixelRatio=1;try{
  const s=scene(),r=court();renderCourt(r,s,{viewMode:'racket'});const first=[...r.camera().eye];
  s.pose={...s.pose,16:{...s.pose[16],x:s.pose[16].x+1.4}};renderCourt(r,s,{viewMode:'racket',now:1016});
  const smoothed=r.camera().eye,world=compactAthleteWorld(s.pose,s.anchor,s.side),geo=racketGeometry(world[16],world[14],s.side,0,s.orient),desired=racketView(s.anchor,s.side,16/9,geo).eye;
  assert.ok(dist(smoothed,first)>0,'la caméra suit');assert.ok(dist(smoothed,desired)<dist(first,desired),'elle se rapproche sans saut');assert.ok(dist(smoothed,first)<dist(desired,first),'elle reste entre les deux cadrages');
  renderCourt(r,s,{viewMode:'racket',now:1400});assert.deepEqual(r.camera().eye,desired,'un trou >250 ms réinitialise au lieu d’extrapoler');
 }finally{delete globalThis.devicePixelRatio;}
});

test('repli explicite : corps, orientation ou poignet manquant → vue court, jamais une caméra inventée',()=>{
 globalThis.devicePixelRatio=1;try{
  const s=scene(),r=court();
  renderCourt(r,s,{viewMode:'racket',racket:null});assert.equal(r.camera().mode,'court');assert.equal(r.camera().reason,'orientation');
  const lost={...s.pose};delete lost[16];renderCourt(r,{...s,pose:lost},{viewMode:'racket',now:1016});assert.equal(r.camera().mode,'court');assert.equal(r.camera().reason,'poignet');
  renderCourt(r,s,{viewMode:'racket',tracking:false,now:1033});assert.equal(r.camera().mode,'court');assert.equal(r.camera().reason,'corps');
  renderCourt(r,s,{viewMode:'racket',now:1300});assert.equal(r.camera().mode,'racket','reprise dès que les sources reviennent');
 }finally{delete globalThis.devicePixelRatio;}
});

test('contrôle visible en plein écran, coupé par défaut, et câblé uniquement au rendu',()=>{
 const html=readFileSync(new URL('../public/play.html',import.meta.url),'utf8'),play=readFileSync(new URL('../public/play.js',import.meta.url),'utf8');
 assert.match(html,/<input id="immersiveView" type="checkbox"> Vue raquette/);assert.doesNotMatch(html,/id="immersiveView" type="checkbox" checked/);
 assert.match(html,/id="viewStatus"/);assert.ok(play.includes("viewMode:$('immersiveView').checked?'racket':'court'"));
 assert.ok(play.includes("$('immersiveView').onchange="),'le contrôle a une action');
 assert.ok(play.includes('racketAx,racketTrusted,viewMode:'),'la confiance de provenance est séparée de la géométrie dessinée');
 assert.ok(play.includes('racketAx=q?racketAxes(q.q,side()):null;racketTrusted=qOk;'),'une provenance non fiable ne pilote pas la caméra différée');
 assert.ok(play.includes('racketViewUnavailable')&&play.includes("webglcontextlost"),'perte WebGL : option explicitement indisponible');
 assert.ok(play.includes("document.exitFullscreen():document.querySelector('.arena').requestFullscreen();pending?.catch?."),'les deux promesses du plein écran sont contenues');
});

test('entrées malformées : aucun NaN, repli court et raquette avant-bras historique',()=>{
 globalThis.devicePixelRatio=1;try{
  for(const aspect of [0,-1,NaN,Infinity])assert.equal(racketView([0,0,11.875],1,aspect,{head:[0,1,11]}),null);
  assert.equal(racketView({},1,16/9,{head:[0,1,11]}),null);assert.equal(roomView([0,0,11.875],1,Infinity),null);
  const invalid=[null,{}, {shaft:null,normal:[1,0,0]}, {shaft:[NaN,0,1],normal:[1,0,0]}, {shaft:[0,0,0],normal:[1,0,0]}, {shaft:[1,0,0],normal:[2,0,0]}];
  for(const racket of invalid){const s=scene(),r=court();assert.doesNotThrow(()=>renderCourt(r,s,{viewMode:'racket',racket}));
   assert.equal(r.camera().mode,'court');assert.equal(r.camera().reason,'orientation');assert.ok([...r.camera().eye,...r.camera().target,...r.camera().vp].every(Number.isFinite));
   assert.deepEqual(Object.keys(r.lastDraw()),['racket','ball']);assert.equal(r.lastDraw().racket.orient,null,'le dessin retombe sur l’avant-bras sans propager les axes invalides');}
 }finally{delete globalThis.devicePixelRatio;}
});

test('vue différée : orientation dessinée conservée, mais provenance non fiable interdite à la caméra',()=>{
 globalThis.devicePixelRatio=1;try{const s=scene(),r=court();renderCourt(r,s,{viewMode:'racket',racketTrusted:false,exact:true,now:1000});
  assert.equal(r.camera().requested,'racket');assert.equal(r.camera().mode,'court');assert.equal(r.camera().reason,'orientation');
  assert.equal(r.lastDraw().racket.orient,s.orient,'le tamis historique reste dessiné avec la même orientation');
  renderCourt(r,s,{viewMode:'racket',racketTrusted:true,exact:true,now:1016});assert.equal(r.camera().mode,'racket','reprise dès que la provenance redevient fiable');
 }finally{delete globalThis.devicePixelRatio;}
});

test('horloges NaN/infinies et état caméra corrompu : recalage fini puis reprise',()=>{
 globalThis.devicePixelRatio=1;try{const s=scene(),r=court(),move=()=>{s.pose={...s.pose,16:{...s.pose[16],x:s.pose[16].x+.2}};},desired=()=>{const world=compactAthleteWorld(s.pose,s.anchor,s.side);return racketView(s.anchor,s.side,16/9,racketGeometry(world[16],world[14],s.side,0,s.orient)).eye;};
  renderCourt(r,s,{viewMode:'racket'});let at=1000;
  for(const now of [NaN,Infinity,-Infinity]){move();assert.doesNotThrow(()=>renderCourt(r,s,{viewMode:'racket',now}));assert.deepEqual(r.camera().eye,desired());assert.ok(r.camera().vp.every(Number.isFinite));at+=16;renderCourt(r,s,{viewMode:'racket',now:at});assert.deepEqual(r.camera().eye,desired());}
  r.camera().eye[0]=NaN;move();renderCourt(r,s,{viewMode:'racket',now:at+16});assert.deepEqual(r.camera().eye,desired(),'une référence de caméra altérée est détectée et remplacée');
  renderCourt(r,s,{viewMode:'racket',now:1000});assert.deepEqual(r.camera().eye,desired(),'une horloge rétrograde recale sans extrapoler');
 }finally{delete globalThis.devicePixelRatio;}
});

test('changement J1/J2 : aucune interpolation d’un bout du terrain à l’autre',()=>{
 globalThis.devicePixelRatio=1;try{const a=scene(0),b=scene(1),r=court(),expected=s=>{const world=compactAthleteWorld(s.pose,s.anchor,s.side);return racketView(s.anchor,s.side,16/9,racketGeometry(world[16],world[14],s.side,0,s.orient)).eye;};
  renderCourt(r,a,{viewMode:'racket',now:1000});renderCourt(r,b,{viewMode:'racket',now:1016});assert.deepEqual(r.camera().eye,expected(b));
  renderCourt(r,a,{viewMode:'racket',now:1032});assert.deepEqual(r.camera().eye,expected(a));
 }finally{delete globalThis.devicePixelRatio;}
});

test('dimensions invalides et perte de contexte : sortie sûre, sans matrice invalide',()=>{
 globalThis.devicePixelRatio=Infinity;try{let lost=false;const lossGl=new Proxy({}, {get(o,k){if(k==='isContextLost')return ()=>lost;return gl[k];}});
  const canvas={getContext:()=>lossGl,clientWidth:NaN,clientHeight:0},r=createCourtRenderer(canvas),s=scene();assert.doesNotThrow(()=>renderCourt(r,s,{viewMode:'racket'}));
  assert.equal(canvas.width,960);assert.equal(canvas.height,540);assert.ok(r.camera().vp.every(Number.isFinite));lost=true;assert.doesNotThrow(()=>renderCourt(r,s,{viewMode:'racket',now:1016}));assert.deepEqual(Object.keys(r.lastDraw()),['racket','ball']);
 }finally{delete globalThis.devicePixelRatio;}
});
