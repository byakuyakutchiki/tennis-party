// 0177-G lot 2 (Claude) — OPTION EXPÉRIMENTALE « intensité », coupée par défaut (TP_EXP_INTENSITY=1) : une frappe forte part plus
// vite et plus tendue vers le fond, une frappe douce plus lente, plus haute et plus courte. Même méthode que la loi B0 de ChatGPT
// (return-law.js : gravité existante, cible explicite, AUCUNE correction au filet — une balle dans le filet est une vraie faute),
// mais une plage d'intensité nettement perceptible. Constantes = points de départ explicites, PAS un calibrage du joueur.
import {GRAVITY,NET_X,ROOM_H,ROOM_X_MIN,ROOM_X_MAX,UNITS_PER_M} from './ball-physics.js';

// Vitesse longitudinale 11 → 22 m/s et profondeur après le filet 250 → 420 u (6,25 → 10,5 m) selon la puissance 0 → 1.
export const INTENSITY_LAW=Object.freeze({minSpeed:11,maxSpeed:22,minDepth:250,maxDepth:420});
// Vitesse de la tête de raquette mesurée par le téléphone (m/s) → puissance 0…1 sur un intervalle EXPLICITE (21/12 : 0,8 à 12 m/s).
export const HEAD_RANGE=Object.freeze({min:2,max:11});
export const headToPower=v=>Number.isFinite(v)?Math.max(0,Math.min(1,(v-HEAD_RANGE.min)/(HEAD_RANGE.max-HEAD_RANGE.min))):null;

// Vitesse de départ d'un renvoi humain, ou null (le moteur garde alors la loi historique, à l'identique).
export function solveIntensityReturn(ball,slot,{aim,power}={}){
 if(slot!==0&&slot!==1||!ball||![ball.x,ball.y,ball.z,aim,power].every(Number.isFinite))return null;
 if(aim<-1||aim>1||power<0||power>1||ball.x<ROOM_X_MIN||ball.x>ROOM_X_MAX||ball.y<0||ball.y>ROOM_H||ball.z<=0)return null;
 const dir=slot===0?1:-1;if(dir*(NET_X-ball.x)<=0)return null;
 const L=INTENSITY_LAW,targetX=NET_X+dir*(L.minDepth+power*(L.maxDepth-L.minDepth)),targetY=ROOM_H/2+aim*172;
 const speed=UNITS_PER_M*(L.minSpeed+power*(L.maxSpeed-L.minSpeed)),t=dir*(targetX-ball.x)/speed;
 if(!(t>0)||!Number.isFinite(t))return null;
 const v={vx:dir*speed,vy:(targetY-ball.y)/t,vz:(GRAVITY*t*t/2-ball.z)/t};
 return Object.values(v).every(Number.isFinite)?v:null;
}
