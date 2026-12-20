import {roomLine,HEIGHT_MIN,HEIGHT_MAX} from './room-rules.js';
// Shared geometry of the existing arcade strike window. No gameplay changes.
export const DEPTH_REACH=115,LATERAL_REACH=75;
// P1.9 (Ludovic, 20/12) : en pièce, un vrai joueur prend la balle un peu tôt ou au ras du sol sans que son corps soit dans
// l'axe. Fenêtre commune (repère affiché ET juge) : ~1 m plus tôt (155 au lieu de 115) et jusqu'au sol ; tard, côté et haut inchangés.
export const ROOM_EARLY_REACH=155,ROOM_HEIGHT_MIN=0;
export const playerLine=i=>i===0?100:860;
export function strikeWindow(state,i){
 const b=state?.ball,y=state?.paddles?.[i];
 if(![0,1].includes(i)||!b||![b.x,b.y,b.vx,y].every(Number.isFinite))return null;
 const direction=i===0?1:-1,depth=(b.x-roomLine(state,i))*direction,lateral=b.y-y;
 const incoming=b.vx*direction<0,active=state.phase==='playing'&&incoming;
 const room=state.placement==='room',early=room?ROOM_EARLY_REACH:DEPTH_REACH,inDepth=depth<=early&&depth>=-DEPTH_REACH,inLateral=Math.abs(lateral)<=LATERAL_REACH,inHeight=!room||Number.isFinite(b.z)&&b.z>=ROOM_HEIGHT_MIN&&b.z<=HEIGHT_MAX;
 return {depth,lateral,distance:Math.abs(depth),incoming,inDepth,inLateral,active,
  ...(room?{height:b.z,inHeight}:{}),status:!active?'inactive':depth>early?'early':depth< -DEPTH_REACH?'late':!inLateral?'lateral':!inHeight?'height':'in_window',
  etaMs:active&&depth>early?(depth-early)/Math.abs(b.vx)*1000:null};
}
export function windowBounds(i,y,state){
 const x=state?roomLine(state,i):playerLine(i),room=state?.placement==='room';return {near:room?x-(i===1?ROOM_EARLY_REACH:DEPTH_REACH):Math.max(0,x-DEPTH_REACH),far:room?x+(i===0?ROOM_EARLY_REACH:DEPTH_REACH):Math.min(960,x+DEPTH_REACH),left:Math.max(0,y-LATERAL_REACH),right:Math.min(540,y+LATERAL_REACH)};
}
