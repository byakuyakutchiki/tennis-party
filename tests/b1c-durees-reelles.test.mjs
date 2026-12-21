// B1c (Claude, 21/12, relais pendant l'indisponibilité de ChatGPT/Codex) — pourquoi 0/6 profils en 0170-X ?
// La loi B1a (inferReturnIntent, inchangée) est rejouée avec les durées début→pic des 8 VRAIS gestes de Ludovic du 20/12
// (diag serveur p18 : 480, 199, 300, 244, 602, 118, 49, 211 ms) et des retards de réception réalistes : caméra +70 ms
// (0170-X mesure 52–96 ms d'âge de la dernière capture), téléphone +20 ms. Rien de postérieur à la décision n'est fourni.
// Aucun fichier du jeu modifié, rien d'activé : c'est une mesure de la condition causale, pas un réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inferReturnIntent } from '../public/return-intent.js';
import {positionEvidence,faceEvidence,classifyPosition,classifyFace,EARLY_LIMITS} from '../public/intent-early.js';
import {evaluateObservedReturn} from '../return-observation-eval.mjs';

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

// ---- Mesure passive des deux voies de 0171-C (position du tamis avant le pic, face du tamis au téléphone) ----
const KINDS=['lob','drive','smash'];
test('B1c voies 1 et 2 : DISPONIBLES à l’instant de la décision (contact réel = pic, et même au début du geste), là où B1a est inconnu',()=>{
 let n=0;
 for(const span of REAL_SPANS)for(const kind of KINDS)for(const slot of [0,1])for(const at of [1000+span,1000+PHONE_LAG+10]){
  const g=gesture(kind,span,at,{slot}),p=positionEvidence(g),f=faceEvidence(g);
  assert.equal(p.reason,'measured',JSON.stringify({span,kind,slot,at,p}));assert.equal(f.reason,'measured',JSON.stringify({span,kind,slot,at,f}));
  assert.ok(p.metrics.cameraAgeMs<=EARLY_LIMITS.maxCameraAgeMs&&f.metrics.phoneAgeMs<=EARLY_LIMITS.maxPhoneAgeMs);n++;
  if(at===1000+span)assert.equal(inferReturnIntent(g).intent,null,'B1a inconnu au contact (rappel)');}
 console.log('[B1c voies] '+n+'/'+n+' décisions mesurées (position + face), au contact et au début du geste');
});
test('B1c voies 1 et 2 : sens de variation — tamis plus haut avant un smash, plus bas avant une cuillère ; face ouverte / fermée ; deux côtés',()=>{
 for(const slot of [0,1])for(const span of REAL_SPANS){const at=1000+span,m=k=>gesture(k,span,at,{slot});
  // Hauteur ABSOLUE du tamis. La hauteur relative à la balle n'est pas testable ici : le banc B1a (mouvement) place le tamis
  // de sa « cuillère » AU-DESSUS de la balle au contact (1,0 m contre 0,75 m) — ce n'est pas une cuillère géométrique.
  const h=KINDS.map(k=>positionEvidence(m(k)).metrics.headHeight),a=KINDS.map(k=>faceEvidence(m(k)).metrics.faceDeg);
  assert.ok(h[0]<h[1]&&h[1]<h[2],'hauteur du tamis lob < drive < smash : '+h.map(x=>x.toFixed(2)));
  assert.ok(a[0]>a[1]&&a[1]>a[2],'face lob ouverte > drive > smash fermée : '+a.map(x=>x.toFixed(1)));}
});
test('B1c voies 1 et 2 : causales (un paquet reçu après la décision ne change rien) ; sources absentes ou trop vieilles → inconnu',()=>{
 const g=gesture('lob',300,1300),late=structuredClone(g);
 late.history.arm.push({...late.history.arm.at(-1),t:1290,received:1301,wrist:[9,9,9]});late.history.racket.push({...late.history.racket.at(-1),t:1295,received:1302,q:[0,0,0,1]});
 assert.deepEqual(positionEvidence(late),positionEvidence(g));assert.deepEqual(faceEvidence(late),faceEvidence(g));
 assert.equal(positionEvidence({...g,history:{...g.history,arm:[]}}).reason,'no_camera_frame');
 assert.equal(positionEvidence(gesture('lob',300,1300+400)).reason,'measured','contrôle');
 const old=structuredClone(g);old.decision.at+=EARLY_LIMITS.maxCameraAgeMs+80;old.history.racket.push({t:old.decision.at-20,received:old.decision.at-5,q:g.history.racket.at(-1).q,timed:true,uncertainty:8});
 assert.equal(positionEvidence(old).reason,'camera_frame_too_old');
 assert.equal(faceEvidence({...g,history:{...g.history,racket:[]}}).reason,'no_phone_orientation');
 const stale=structuredClone(g);stale.decision.at+=EARLY_LIMITS.maxPhoneAgeMs+40;assert.equal(faceEvidence(stale).reason,'phone_orientation_too_old');
});
test('B1c hypothèses de classement (NON validées) : ce que donneraient les seuils provisoires sur ce banc synthétique',()=>{
 const tally={position:0,face:0},n=REAL_SPANS.length*KINDS.length*2;
 for(const span of REAL_SPANS)for(const kind of KINDS)for(const slot of [0,1]){const g=gesture(kind,span,1000+span,{slot});
  if(classifyPosition(positionEvidence(g).metrics)===kind)tally.position++;if(classifyFace(faceEvidence(g).metrics)===kind)tally.face++;}
 console.log('[B1c hypothèses] banc synthétique, seuils provisoires : position '+tally.position+'/'+n+' · face '+tally.face+'/'+n+' — indicatif, pas une validation (face : inclinaison fixée par construction du banc, donc circulaire ; position : banc non géométrique pour la cuillère)');
 assert.ok(tally.position>=0&&tally.face>=0);
});

// ---- Branchement dans le journal passif (evaluateObservedReturn → stats.last.early / stats.early) ----
const event=g=>({ticket:g.ticket,at:g.decision.at,passSeq:g.ticket.passSeq,acceptedSeq:g.ticket.passSeq+1,incoming:g.ball,kind:'return'});
test('B1c journal passif : les deux indices sont journalisés à côté de B1a, sans changer son verdict ni sa qualité',()=>{
 for(const span of REAL_SPANS)for(const kind of KINDS)for(const slot of [0,1])for(const at of [1000+span,1000+span+100]){
  const g=gesture(kind,span,at,{slot}),r=evaluateObservedReturn(event(g),g.history,g.features),b1a=inferReturnIntent(g);
  assert.equal(r.intent,b1a.intent);assert.equal(r.reason,b1a.reason,'verdict B1a inchangé');
  assert.equal(r.early.position.reason,'measured');assert.equal(r.early.face.reason,'measured');
  assert.ok(['lob','drive','smash'].includes(r.early.face.candidate)&&['lob','drive','smash'].includes(r.early.position.candidate));
  for(const k of ['position','face'])assert.ok(!('q' in r.early[k])&&!('wrist' in r.early[k])&&!('requestId' in r.early[k]),'résumé scalaire seulement');}
});
test('B1c journal passif : perte explicite caméra / téléphone → inconnu, jamais deviné',()=>{
 const g=gesture('drive',300,1300);g.history.arm.push({t:1250,received:1290,lost:true});g.history.racket.push({t:1280,received:1290,lost:true});
 const r=evaluateObservedReturn(event(g),g.history,g.features);
 assert.deepEqual(r.early.position,{reason:'camera_lost',candidate:null});assert.deepEqual(r.early.face,{reason:'phone_lost',candidate:null});
});
