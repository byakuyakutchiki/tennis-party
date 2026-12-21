import {observeHeld,beforeObservedReturn,afterObservedReturn} from './return-observation.mjs';
import {DEPTH_REACH,LATERAL_REACH,playerLine,strikeWindow} from './public/strike-window.js';
import {initRoom,placeRoom,roomFresh,launchRoom,tickRoom} from './public/room-rules.js';
import {solveIntensityReturn} from './public/intensity-law.js';
export const W=960,H=540;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
// P1.9c (Ludovic, 21/12 : « je veux envoyer le coup juste après le rebond ») — en pièce, une frappe un peu tôt sur une balle qui
// arrive est GARDÉE PRÊTE et part quand la balle entre dans la fenêtre : jusqu'à HOLD_BOUNCED_MS si la balle a déjà rebondi,
// HOLD_MS sinon. Une balle qui passe hors de portée (côté, hauteur) ou dépasse le joueur reste manquée.
export const HOLD_MS=450,HOLD_BOUNCED_MS=900;
export const newGame=()=>({placement:'tilt',body:null,held:[null,null],strokes:[null,null],strokeSeq:0,players:[null,null],mode:'multi',aiSlot:null,score:[0,0],ball:{x:W/2,y:H/2,vx:0,vy:0},paddles:[H/2,H/2],targets:[null,null],poses:[null,null],inputs:[null,null],inputSeq:0,phase:'waiting',winner:null,serve:0,lastHit:[-1e9,-1e9]});
export function reset(g){const {players,mode,aiSlot,placement,exp}=g;Object.assign(g,newGame(),{players,mode,aiSlot,placement,...(exp?{exp}:{})});delete g.training;if(placement==='room')initRoom(g);else delete g.depths;g.phase=players.every(Boolean)?'ready':'waiting';if(mode==='solo'&&aiSlot!==null)g.serve=1-aiSlot;}
export function record(g,i,kind,reason){g.inputs[i]={seq:++g.inputSeq,kind,reason};}
export function pose(g,i,position,angle=0,source='touch'){
 if(![0,1].includes(i)||!g.players[i]||i===g.aiSlot||!Number.isFinite(position)||!Number.isFinite(angle))return false;
 // C3 : seule une pose « motion » pilote la raquette ; un bouton tactile règle la visée et garde le suivi automatique de la balle.
 g.targets[i]=g.placement==='tilt'&&source==='motion'?H/2+clamp(position,-1,1)*(H/2-55):null;
 g.poses[i]={position:clamp(position,-1,1),angle:clamp(angle,-90,90),source:source==='motion'?'motion':'touch'};
 record(g,i,'pose','accepted');return true;
}
export function setPlacement(g,mode){if(!['tilt','assist','camera','room'].includes(mode)||mode==='camera'&&(g.mode!=='solo'||g.aiSlot===null)||mode==='room'&&g.mode!=='solo')return false;const changed=g.placement!==mode;g.placement=mode;g.targets=[null,null];g.body=null;if(changed){if(mode==='room')initRoom(g);else delete g.depths;if(mode==='room'||g.ball.z!==undefined){g.ball=mode==='room'?g.ball:{x:W/2,y:H/2,vx:0,vy:0};g.phase=g.players.every(Boolean)?'ready':'waiting';}}return true;}
export function bodyPosition(g,position,now,cue={}){if(!['camera','room'].includes(g.placement)||g.mode!=='solo'||g.aiSlot===null||!Number.isFinite(now)||!Number.isFinite(position)||Math.abs(position)>1)return false;if(g.placement==='room'&&(!Number.isFinite(cue.depth)||Math.abs(cue.depth)>1))return false;g.body={position,at:now,hand:cue.hand==='left'?'left':'right',arm:Number.isFinite(cue.arm)&&Math.abs(cue.arm)<=1?cue.arm:null};if(g.placement==='room'){g.body.depth=cue.depth;placeRoom(g,1-g.aiSlot,position,cue.depth);}return true;}
// Player-relative right: toward screen bottom for J1, top for J2 (side view).
export function lateralTarget(i,right){return H/2+(i===0?1:-1)*clamp(right,-1,1)*(H/2-55);}
// Predict arrival in the current arcade court, including side-wall bounces.
export function intercept(g,i){const b=g.ball,dir=i===0?1:-1;if(g.phase!=='playing'||b.vx*dir>=0)return null;const t=Math.max(0,((i===0?100:W-100)-b.x)/b.vx);const span=H-50,z=((b.y-25+b.vy*t)%(2*span)+2*span)%(2*span);return clamp(25+(z>span?2*span-z:z),55,H-55);}
// 0177-G lot 2 — option expérimentale « intensité » (g.exp.intensity, coupée par défaut) : un renvoi HUMAIN de match en pièce suit la
// loi d'intensité SEULEMENT si sa puissance vient d'un rapport de raquette admis (0181-G : une balle plus rapide ne doit jamais être
// confondue avec une mesure de la raquette) ; sinon — renvoi direct, aucun rapport, timeout — la loi historique à l'identique.
// Service, IA et entraînements inchangés.
function launchReturn(g,i,aim,power,fromRacket=false){const v=fromRacket===true&&g.exp?.intensity===true&&g.placement==='room'&&i!==g.aiSlot&&!g.training?solveIntensityReturn(g.ball,i,{aim,power}):null;
 if(!v)return launchRoom(g,i,aim,power,'return');const b=g.ball;g.ball={x:b.x,y:b.y,z:b.z,...v,bounces:0,hitter:i};g.phase='playing';}
function acceptedStroke(g,i,now,kind){g.strokes[i]={seq:++g.strokeSeq,at:now,kind};}
export function swingResult(g,i,now,aim=0,power=.5,observationTicket=null){
 const reject=reason=>({hit:false,reason});
 if(![0,1].includes(i)||!g.players[i])return reject('not_joined');
 if(!g.players.every(Boolean)||g.phase==='waiting')return reject('waiting_players');
 if(g.phase==='finished')return reject('finished');
 // Training without a ball: the gesture is only classified, it never launches a ball (no demo serve).
 if(g.training&&!g.training.ball)return reject('practice_no_ball');
 if(g.phase==='ready'&&g.serve!==i)return reject('other_serve');
 if(g.placement==='room'&&!roomFresh(g,now))return reject('tracking_lost');
 if(now-g.lastHit[i]<180)return reject('cooldown');
 const b=g.ball,dir=i===0?1:-1;
 if(g.placement==='room'){
  if(g.phase==='ready'){g.lastHit[i]=now;launchRoom(g,i,aim,power,'serve');acceptedStroke(g,i,now,'serve');return {hit:true,reason:'serve'};}
  const w=strikeWindow(g,i);if(!w?.active)return reject('other_turn');
  if(!w.inDepth&&w.status==='early'){const lim=(b.bounces??0)>=1?HOLD_BOUNCED_MS:HOLD_MS;if(w.etaMs!==null&&w.etaMs<=lim){g.held??=[null,null];g.held[i]={until:now+w.etaMs+400,aim,power,seq:g.strokeSeq};observeHeld(g,i,now,g.held[i],observationTicket);g.lastHit[i]=now;return {hit:false,reason:'held'};}}
  if(!w.inDepth)return reject('too_far');if(!w.inLateral)return reject('out_of_reach');if(!w.inHeight)return reject('height');
  g.lastHit[i]=now;const observed=beforeObservedReturn(g,i,now,aim,power,observationTicket);launchReturn(g,i,aim,power);acceptedStroke(g,i,now,'return');afterObservedReturn(g,observed);return {hit:true,reason:'return'};
 }
 if(g.phase==='ready'){g.lastHit[i]=now;b.x=i===0?110:W-110;b.y=g.paddles[i];b.vx=dir*420;b.vy=aim*180;g.phase='playing';acceptedStroke(g,i,now,'serve');return {hit:true,reason:'serve'};}
 if(g.phase!=='playing'||Math.sign(b.vx)===dir)return reject('other_turn');
 if(Math.abs(b.x-playerLine(i))>DEPTH_REACH)return reject('too_far');
 if(Math.abs(b.y-g.paddles[i])>LATERAL_REACH)return reject('out_of_reach');
 g.lastHit[i]=now;b.vx=dir*(430+clamp(power,0,1)*290);b.vy=clamp(aim*300+(b.y-g.paddles[i])*2,-340,340);
 acceptedStroke(g,i,now,'return');return {hit:true,reason:'return'};
}
export function swing(g,i,now,aim=0,power=.5){return swingResult(g,i,now,aim,power).hit;}
// P1.9c: a held stroke leaves as soon as the ball is in the window (same rule as a live swing), or is dropped as missed.
// 0160-G §4a: it never leaves without a FRESH body (camera) at that instant, and only on the same ball passage (no stroke since).
function releaseHeld(g,now){const fresh=roomFresh(g,now);for(const i of [0,1]){const h=g.held?.[i];if(!h)continue;const w=g.phase==='playing'?strikeWindow(g,i):null;
  if(!w?.active||w.status==='late'||now>h.until||h.seq!==g.strokeSeq){g.held[i]=null;record(g,i,'swing','too_far');continue;}
  if(fresh&&w.inDepth&&w.inLateral&&w.inHeight){g.held[i]=null;g.lastHit[i]=now;const observed=beforeObservedReturn(g,i,now,h.aim,h.power,null,h);launchReturn(g,i,h.aim,h.power,h.powerFrom==='raquette');acceptedStroke(g,i,now,'return');record(g,i,'swing','return');afterObservedReturn(g,observed);}}}
export function tick(g,dt,now=performance.now(),t0){
 if(g.placement==='room'){const r=tickRoom(g,dt,now,swing,t0);releaseHeld(g,now);return r;}
 for(let i=0;i<2;i++){if(!g.players[i])continue;let target=g.targets[i];if(i!==g.aiSlot&&g.placement!=='tilt'){const fresh=g.placement==='camera'&&g.body&&now-g.body.at>=0&&now-g.body.at<350;target=fresh?lateralTarget(i,g.body.position):intercept(g,i);if(g.placement==='camera'&&!fresh&&g.body)g.body=null;}else if(target===null&&g.phase==='playing')target=clamp(g.ball.y,55,H-55);if(target!==null){const delta=target-g.paddles[i];g.paddles[i]+=Math.sign(delta)*Math.min(Math.abs(delta),dt*(i!==g.aiSlot&&g.placement!=='tilt'?750:g.targets[i]===null?490:1100));}}
 if(g.aiSlot!==null&&g.phase==='ready'&&g.serve===g.aiSlot){swing(g,g.aiSlot,now,0,.4);}
 if(g.phase!=='playing')return;const b=g.ball;
 if(g.aiSlot!==null){const i=g.aiSlot,dir=i===0?1:-1;if(Math.sign(b.vx)!==dir&&Math.abs(b.x-(i===0?100:W-100))<80&&Math.abs(b.y-g.paddles[i])<=75)swing(g,i,now,.3*Math.sin(now/700),.38);}
 b.x+=b.vx*dt;b.y+=b.vy*dt;
 if(b.y<25){b.y=25;b.vy=Math.abs(b.vy);}if(b.y>H-25){b.y=H-25;b.vy=-Math.abs(b.vy);}
 if(b.x<0||b.x>W){const i=b.x<0?1:0;g.score[i]++;g.serve=1-g.serve;g.ball={x:W/2,y:H/2,vx:0,vy:0};if(g.score[i]>=7&&g.score[i]-g.score[1-i]>=2){g.phase='finished';g.winner=i;}else g.phase='ready';}
}
export function snapshot(g){const {lastHit,targets,body,held,...safe}=g;return {...safe,bodyTracking:!!body,bodyCue:body?{hand:body.hand,arm:body.arm}:null};}

