// P3 lot 3 (Claude, 23/12, plan Kimi « contre-expertise raquette ») — la balle repart selon la FACE et le GESTE au contact.
// Module pur, coupé par défaut : seul le serveur l'appelle, en « Contact tamis », avec TP_EXP_FACE=1.
// Repère court (mètres, celui de racketGeometry / courtPoint) : x = latéral (y moteur − 270)/40, y = hauteur z/40,
// z = (480 − x moteur)/40. Le sens « vers l'adversaire » est FOURNI par le numéro du frappeur, jamais deviné.
// Physique : rebond sur un tamis mobile, r = v_in − v_raq, r_out = r − (1+e)(r·n)n, v_phys = r_out + v_raq.
// Première version jouable : on garde la DIRECTION de v_phys (bornée), et la vitesse de la loi actuelle (puissance),
// soit 10,6 à 14,25 m/s. Le filet n'est jamais corrigé : une face fermée envoie dans le filet, c'est une vraie faute.
import {UNITS_PER_M} from './ball-physics.js';
export const FACE_LAW=Object.freeze({e:.45,maxAzimuthDeg:35,minElevationDeg:-10,maxElevationDeg:35,minSpeed:425,maxSpeed:570});
const fin=Number.isFinite,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],vec=v=>Array.isArray(v)&&v.length===3&&v.every(fin);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),DEG=Math.PI/180;
// Vecteur « vers l'adversaire » dans le repère court : J1 (slot 0) frappe vers x moteur croissant, donc z court décroissant.
export const forwardOf=slot=>slot===0?[0,0,-1]:slot===1?[0,0,1]:null;
export const toCourtVelocity=b=>[b.vy/UNITS_PER_M,b.vz/UNITS_PER_M,-b.vx/UNITS_PER_M];
export const toEngineVelocity=v=>({vx:-v[2]*UNITS_PER_M,vy:v[0]*UNITS_PER_M,vz:v[1]*UNITS_PER_M});
// Raisons de refus (aucune sortie inventée) : 'données' (entrée invalide), 'approche' (la balle ne va pas vers la face
// retenue), 'arrière' (la face renvoie la balle vers le frappeur : erreur de geste, la balle n'est pas renvoyée).
export function solveOutgoing({ball,normal,headVelocity,slot,power}={}){
 const fwd=forwardOf(slot);
 if(!fwd||!ball||![ball.vx,ball.vy,ball.vz].every(fin)||!vec(normal)||!vec(headVelocity)||!fin(power))return {ok:false,reason:'données'};
 const nn=Math.hypot(...normal);if(!(nn>.5&&nn<1.5))return {ok:false,reason:'données'};const n=normal.map(x=>x/nn);
 const vin=toCourtVelocity(ball),r=vin.map((v,k)=>v-headVelocity[k]),rn=dot(r,n);
 if(!(rn<0))return {ok:false,reason:'approche'};
 const L=FACE_LAW,phys=r.map((v,k)=>v-(1+L.e)*rn*n[k]+headVelocity[k]),ahead=dot(phys,fwd);
 if(!(ahead>0))return {ok:false,reason:'arrière',phys};
 // Azimut = écart latéral par rapport à l'axe du court ; élévation = au-dessus de l'horizontale.
 const lateral=phys[0],horiz=Math.hypot(lateral,ahead);
 const az=Math.atan2(lateral,ahead),el=Math.atan2(phys[1],horiz);
 const azC=clamp(az,-L.maxAzimuthDeg*DEG,L.maxAzimuthDeg*DEG),elC=clamp(el,L.minElevationDeg*DEG,L.maxElevationDeg*DEG);
 const speed=(L.minSpeed+clamp(power,0,1)*(L.maxSpeed-L.minSpeed))/UNITS_PER_M;
 const out=[speed*Math.cos(elC)*Math.sin(azC),speed*Math.sin(elC),0];out[2]=fwd[2]*speed*Math.cos(elC)*Math.cos(azC);
 return {ok:true,velocity:toEngineVelocity(out),azimuthDeg:az/DEG,elevationDeg:el/DEG,clamped:azC!==az||elC!==el,phys};
}
