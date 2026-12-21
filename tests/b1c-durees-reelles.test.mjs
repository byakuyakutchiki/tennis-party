// B1c (Claude, 21/12, relais pendant l'indisponibilité de ChatGPT/Codex) — pourquoi 0/6 profils en 0170-X ?
// La loi B1a (inferReturnIntent, inchangée) est rejouée avec les durées début→pic des 8 VRAIS gestes de Ludovic du 20/12
// (diag serveur p18 : 480, 199, 300, 244, 602, 118, 49, 211 ms) et des retards de réception réalistes : caméra +70 ms
// (0170-X mesure 52–96 ms d'âge de la dernière capture), téléphone +20 ms. Rien de postérieur à la décision n'est fourni.
// Aucun fichier du jeu modifié, rien d'activé : c'est une mesure de la condition causale, pas un réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inferReturnIntent } from '../public/return-intent.js';

export const REAL_SPANS=[480,199,300,244,602,118,49,211],CAMERA_LAG=70,PHONE_LAG=20;
const scope=(slot=0)=>({sessionId:'session-test',matchId:'match-test',gripId:'grip-test',slot});
const mul=([w,x,y,z],[a,b,c,d])=>[w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c-x*d+y*a+z*b,w*d+x*c-y*b+z*a];
const faceQ=tilt=>{const h=tilt*Math.PI/360;return mul([Math.cos(h),Math.sin(h),0,0],[Math.SQRT1_2,0,0,Math.SQRT1_2]);};
const cases={lob:{v:[.3,4,-4],tilt:25,y:1.0,ballZ:30},drive:{v:[1,.2,-4],tilt:0,y:1.1,ballZ:50},smash:{v:[.2,-4,-4],tilt:-25,y:2.4,ballZ:110}};
// G1 (start of the phone episode) at 1000, real peak at 1000+span. Camera every 33 ms (30 i/s), phone every 16 ms.
// `at` = decision instant (direct stroke, or release of a held stroke). Only packets RECEIVED by `at` are given; the
// phone summary is the provisional one known then (peak = latest sample if the real peak has not yet been reached).
export function gesture(kind,span,at,{slot=0}={}){
 const c=cases[kind],s=scope(slot),dir=slot===0?1:-1,start=1000,peak=start+span,id={...s,requestId:'0000000000000001',passSeq:7};
 const lastPhone=at-PHONE_LAG,seenPeak=Math.min(peak,lastPhone),through=Math.min(peak+40,lastPhone);
 const features={...id,startAt:start,peakAt:Math.max(start,seenPeak),throughAt:Math.max(start,through),received:Math.max(start,through)+PHONE_LAG,
  uncertainty:8,peakAccel:22,peakRotation:520,partial:false,provisional:seenPeak<peak};
 const arm=[],racket=[],anchor=[],head=t=>{const dt=(t-peak)/1000;return [dir*.45+dir*c.v[0]*dt,c.y+c.v[1]*dt,dir*c.v[2]*dt];};
 for(let t=start-200;t+CAMERA_LAG<=at;t+=33){const w=head(t);arm.push({t,received:t+CAMERA_LAG,timed:true,uncertainty:8,wrist:w,elbow:[w[0],w[1]-.22,w[2]+dir*.12]});anchor.push({t,received:t+CAMERA_LAG,a:[dir*.3,0,dir*9]});}
 for(let t=start-200;t+PHONE_LAG<=at;t+=16)racket.push({t,received:t+PHONE_LAG,q:faceQ(c.tilt),timed:true,uncertainty:8});
 return {ticket:{...id,detectAt:start,arrival:start+PHONE_LAG},decision:{...id,at,kind:'return'},features,history:{...s,arm,racket,anchor},
  ball:{x:slot===0?100:860,y:270,z:c.ballZ,vx:-dir*440,vy:0,vz:-60,bounces:1,hitter:1-slot}};
}
// Smallest decision delay after the REAL peak (1 ms steps) from which the profile is known for every kind and side.
const minDelayAfterPeak=span=>{for(let d=-span;d<=300;d++){const at=1000+span+d;if(Object.keys(cases).every(k=>[0,1].every(slot=>inferReturnIntent(gesture(k,span,at,{slot})).intent===k)))return d;}return null;};

test('B1c décision au début du geste (frappe directe, G1) : toujours inconnue — limite structurelle déjà vue en 0170-X',()=>{
 for(const span of REAL_SPANS)for(const kind of Object.keys(cases))assert.equal(inferReturnIntent(gesture(kind,span,1000+PHONE_LAG)).intent,null);
});
test('B1c avec les vrais gestes de Ludovic : le profil devient connu seulement quand la décision tombe APRÈS le pic réel + le retard caméra',()=>{
 const rows=REAL_SPANS.map(span=>({span,delay:minDelayAfterPeak(span)}));
 console.log('[B1c] délai minimal après le pic réel pour reconnaître (caméra +'+CAMERA_LAG+' ms) : '+rows.map(r=>r.span+' ms → '+(r.delay===null?'jamais':r.delay+' ms')).join(' · '));
 for(const r of rows){assert.ok(r.delay!==null,'reconnu à un moment : '+r.span);assert.ok(r.delay>=CAMERA_LAG-40&&r.delay<=CAMERA_LAG+40,'≈ retard caméra : '+JSON.stringify(r));}
 // and never before: a decision 50 ms before the real peak is unknown for every real gesture (the bracket does not exist yet)
 for(const span of REAL_SPANS)for(const kind of Object.keys(cases))assert.equal(inferReturnIntent(gesture(kind,span,1000+span-50)).intent,null);
});
