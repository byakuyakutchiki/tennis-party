// P3 lot 3 (Claude, 23/12) — sortie de balle selon la face et le geste (public/outgoing-law.js), module pur.
import test from 'node:test';
import assert from 'node:assert/strict';
import {solveOutgoing,FACE_LAW,forwardOf,toCourtVelocity,toEngineVelocity} from '../public/outgoing-law.js';
import {courtPoint} from '../public/court3d.js';

const DEG=Math.PI/180,close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps,`${a} ≠ ${b}`);
// Balle qui arrive sur J1 (slot 0) : elle va vers x moteur décroissant, à 12 m/s, un peu descendante.
const incoming={x:100,y:270,z:40,vx:-480,vy:0,vz:-60};
const rot=(v,axis,deg)=>{const c=Math.cos(deg*DEG),s=Math.sin(deg*DEG);if(axis==='y')return [c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]];return [v[0],c*v[1]-s*v[2],s*v[1]+c*v[2]];};
const flat=[0,0,-1]; // face de J1 tournée vers l'adversaire, donc vers la balle entrante
const speedOf=v=>Math.hypot(v.vx,v.vy,v.vz)/40;

test('repère : conversions vitesse aller-retour, cohérentes avec courtPoint', () => {
 const b={vx:123,vy:-45,vz:67},c=toCourtVelocity(b),e=toEngineVelocity(c);
 close(e.vx,b.vx);close(e.vy,b.vy);close(e.vz,b.vz);
 const p0=courtPoint(100,200,40),p1=courtPoint(100+b.vx/1000,200+b.vy/1000,40+b.vz/1000);
 for(let k=0;k<3;k++)close((p1[k]-p0[k])*1000,c[k],1e-6);
 assert.deepEqual(forwardOf(0),[0,0,-1]);assert.deepEqual(forwardOf(1),[0,0,1]);assert.equal(forwardOf(2),null);
});

test('face plate, raquette immobile : la balle repart droit devant, à plat, à la vitesse de la loi actuelle', () => {
 const r=solveOutgoing({ball:{...incoming,vz:0},normal:flat,headVelocity:[0,0,0],slot:0,power:.5});
 assert.equal(r.ok,true);close(r.azimuthDeg,0,1e-9);close(r.elevationDeg,0,1e-9);
 assert.ok(r.velocity.vx>0);close(r.velocity.vy,0,1e-9);close(r.velocity.vz,0,1e-9);
 close(speedOf(r.velocity),(FACE_LAW.minSpeed+.5*(FACE_LAW.maxSpeed-FACE_LAW.minSpeed))/40,1e-9);
});

test('la puissance garde la plage actuelle 10,6 → 14,25 m/s, sans changer la direction', () => {
 const a=solveOutgoing({ball:incoming,normal:flat,headVelocity:[0,0,-8],slot:0,power:0});
 const b=solveOutgoing({ball:incoming,normal:flat,headVelocity:[0,0,-8],slot:0,power:1});
 close(speedOf(a.velocity),10.625,1e-9);close(speedOf(b.velocity),14.25,1e-9);
 close(a.azimuthDeg,b.azimuthDeg);close(a.elevationDeg,b.elevationDeg);
});

test('direction : face tournée à droite → balle à droite ; à gauche → à gauche (symétrique)', () => {
 const right=solveOutgoing({ball:incoming,normal:rot(flat,'y',-15),headVelocity:[0,0,-10],slot:0,power:.5});
 const left=solveOutgoing({ball:incoming,normal:rot(flat,'y',15),headVelocity:[0,0,-10],slot:0,power:.5});
 assert.ok(right.ok&&left.ok);assert.ok(right.azimuthDeg>5,String(right.azimuthDeg));
 close(right.azimuthDeg,-left.azimuthDeg,1e-9);assert.ok(right.velocity.vy>0&&left.velocity.vy<0);
});

test('élévation : face ouverte + geste montant → balle qui monte ; face fermée → balle plongeante (filet possible, jamais corrigé)', () => {
 const open=solveOutgoing({ball:incoming,normal:rot(flat,'x',20),headVelocity:[0,3,-10],slot:0,power:.5});
 const closed=solveOutgoing({ball:incoming,normal:rot(flat,'x',-20),headVelocity:[0,-1,-10],slot:0,power:.5});
 assert.ok(open.ok&&closed.ok);assert.ok(open.elevationDeg>10,String(open.elevationDeg));
 assert.ok(closed.elevationDeg<-3,String(closed.elevationDeg));assert.ok(open.velocity.vz>0&&closed.velocity.vz<0);
});

test('le geste compte : balle croisée sur face plate — raquette immobile, elle garde son angle ; geste vif vers l’avant, elle repart plus droit', () => {
 const cross={...incoming,vy:160,vz:0}; // la balle arrive en biais (4 m/s latéral)
 const still=solveOutgoing({ball:cross,normal:flat,headVelocity:[0,0,0],slot:0,power:.5});
 const fast=solveOutgoing({ball:cross,normal:flat,headVelocity:[0,0,-15],slot:0,power:.5});
 assert.ok(still.ok&&fast.ok);assert.ok(still.azimuthDeg>15,String(still.azimuthDeg));
 assert.ok(fast.azimuthDeg<still.azimuthDeg/2,`${fast.azimuthDeg} vs ${still.azimuthDeg}`);
 // Face lisse (pas de frottement dans cette version) : un balayage latéral seul ne dévie pas la balle — limite déclarée.
 const sweep=solveOutgoing({ball:{...incoming,vz:0},normal:flat,headVelocity:[4,0,-6],slot:0,power:.5});
 close(sweep.azimuthDeg,0,1e-9);
});

test('bornes : azimut et élévation extrêmes plafonnés et signalés, sens conservé', () => {
 const r=solveOutgoing({ball:incoming,normal:rot(flat,'y',-60),headVelocity:[12,0,-4],slot:0,power:.5});
 assert.equal(r.ok,true);assert.equal(r.clamped,true);assert.ok(r.azimuthDeg>FACE_LAW.maxAzimuthDeg);
 close(Math.atan2(r.velocity.vy,r.velocity.vx)/DEG,FACE_LAW.maxAzimuthDeg,1e-9);
});

test('refus explicites : balle qui s’éloigne de la face, face qui renvoie vers le frappeur, données invalides', () => {
 assert.equal(solveOutgoing({ball:incoming,normal:[0,0,1],headVelocity:[0,0,0],slot:0,power:.5}).reason,'approche');
 // Raquette qui recule plus vite que la balle ne rebondit : la balle « rattrape » la face et repart vers le frappeur.
 const back=solveOutgoing({ball:{...incoming,vx:-400,vz:0},normal:flat,headVelocity:[0,0,5],slot:0,power:.5});
 assert.equal(back.ok,false);assert.equal(back.reason,'arrière');
 for(const bad of [{},{ball:incoming,normal:[0,0,0],headVelocity:[0,0,0],slot:0,power:.5},{ball:incoming,normal:flat,headVelocity:[0,NaN,0],slot:0,power:.5},
  {ball:incoming,normal:flat,headVelocity:[0,0,0],slot:2,power:.5},{ball:{...incoming,vx:Infinity},normal:flat,headVelocity:[0,0,0],slot:0,power:.5}])
  assert.equal(solveOutgoing(bad).reason,'données');
});

test('miroir J1/J2 : le même geste vu de l’autre bout donne la sortie miroir', () => {
 const m=v=>[-v[0],v[1],-v[2]]; // demi-tour autour de la verticale
 const n=rot(rot(flat,'y',-12),'x',-8),hv=[2,1.5,-9];
 const a=solveOutgoing({ball:incoming,normal:n,headVelocity:hv,slot:0,power:.7});
 const b=solveOutgoing({ball:{...incoming,vx:-incoming.vx,vy:-incoming.vy},normal:m(n),headVelocity:m(hv),slot:1,power:.7});
 assert.ok(a.ok&&b.ok);close(b.velocity.vx,-a.velocity.vx,1e-9);close(b.velocity.vy,-a.velocity.vy,1e-9);close(b.velocity.vz,a.velocity.vz,1e-9);
 close(b.azimuthDeg,-a.azimuthDeg,1e-9);close(b.elevationDeg,a.elevationDeg,1e-9);
});
