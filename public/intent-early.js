// B1c (Claude, 21/12, relais) — deux indices PASSIFS disponibles à l'instant de la décision, malgré le retard caméra.
// 0171-C : la géométrie du mouvement AU pic (B1a) n'est connue que 82–100 ms après le pic réel (caméra +~70 ms).
// Ici, rien n'attend et rien n'est extrapolé :
//  - position : hauteur du centre du tamis à la DERNIÈRE image caméra reçue (≤ MAX_CAMERA_AGE avant la décision), par
//    rapport à la hauteur de la balle à cet instant — la préparation dit déjà « sous la balle » / « au-dessus de la tête » ;
//  - face : élévation de la face utile du tamis (celle tournée vers le filet) au DERNIER quaternion téléphone reçu (~20 ms) —
//    tamis ouvert → balle qui monte, fermé → balle qui descend.
// Lecture seule : ni le moteur, ni l'affichage, ni la manette ne l'appellent. Les seuils de `classify*` sont des HYPOTHÈSES
// à calibrer sur une série étiquetée ; seules la disponibilité, la causalité et le sens de variation sont prouvés.
import {racketAt,CONTACT_DEFAULTS} from './contact-resolver.js';
import {racketAxes} from './pose.js';

export const EARLY_LIMITS=Object.freeze({maxCameraAgeMs:150,maxPhoneAgeMs:60,smashHead:1.9,lobBelowBall:.15,openDeg:12,closedDeg:-12});
const fin=Number.isFinite,unknown=reason=>({intent:null,reason,metrics:null});
const received=(list,at)=>Array.isArray(list)?list.filter(s=>s&&fin(s.t)&&fin(s.received)&&s.received<=at&&s.t<=at):[];
function context({history,decision,ticket,ball}){
 const at=decision?.at,slot=ticket?.slot;
 if(!fin(at)||![0,1].includes(slot)||!history)return null;
 if(!ball||![ball.x,ball.z].every(fin))return null;
 return {at,dir:slot===0?1:-1};
}
// Ball centre height (m) at a past instant t, from the state at the decision (straight ballistic back, no bounce crossing).
const ballHeightAt=(ball,dtMs)=>{const t=-dtMs/1000;return Math.max(0,(ball.z+(ball.vz??0)*t-395*t*t/2)/40);};

export function positionEvidence(input,L=EARLY_LIMITS){
 const c=context(input);if(!c)return unknown('invalid_input');
 const arm=received(input.history.arm,c.at),racket=received(input.history.racket,c.at),anchor=received(input.history.anchor,c.at);
 const last=arm.at(-1);if(!last)return unknown('no_camera_frame');if(last.lost)return unknown('camera_lost');
 const age=c.at-last.t;if(age>L.maxCameraAgeMs)return unknown('camera_frame_too_old');
 const r=racketAt(last.t,{arm,racket,anchor,side:c.dir,now:c.at,params:CONTACT_DEFAULTS});
 if(!r.geo)return unknown('racket_not_observed:'+r.missing);
 const head=r.geo.head[1],ballH=ballHeightAt(input.ball,age);
 return {intent:null,reason:'measured',metrics:{headHeight:head,ballHeight:ballH,headMinusBall:head-ballH,cameraAgeMs:age}};
}
export function faceEvidence(input,L=EARLY_LIMITS){
 const c=context(input);if(!c)return unknown('invalid_input');
 const last=received(input.history.racket,c.at).at(-1);if(!last)return unknown('no_phone_orientation');if(last.lost)return unknown('phone_lost');if(last.timed!==true)return unknown('phone_untimed');
 const age=c.at-last.t;if(age>L.maxPhoneAgeMs)return unknown('phone_orientation_too_old');
 const axes=racketAxes(last.q,c.dir);if(!axes)return unknown('invalid_orientation');
 // Useful face = the one turned toward the net (court depth: the net is at -dir·z from the player, see courtPoint).
 const n=axes.normal,toNet=-c.dir*n[2]>=0?n:n.map(v=>-v);
 return {intent:null,reason:'measured',metrics:{faceDeg:Math.asin(Math.max(-1,Math.min(1,toNet[1])))*180/Math.PI,phoneAgeMs:age}};
}
// HYPOTHESES (not validated): a racket head well above (smash) / below the ball (scoop), and an open / closed face.
export const classifyPosition=(m,L=EARLY_LIMITS)=>!m?null:m.headHeight>=L.smashHead&&m.headMinusBall>=0?'smash':m.headMinusBall<=-L.lobBelowBall?'lob':'drive';
export const classifyFace=(m,L=EARLY_LIMITS)=>!m?null:m.faceDeg>=L.openDeg?'lob':m.faceDeg<=L.closedDeg?'smash':'drive';
