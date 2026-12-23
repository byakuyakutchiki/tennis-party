// P3 lot 3 (Claude, 23/12) — VRAIES routes « Contact tamis » sur l'horloge manuelle (même scène que tests/p165-horloge) :
// avec TP_EXP_FACE, la balle repart selon la face et la vitesse de la tête AU CONTACT ; sans l'option, rien ne change.
// Oracle écrit à la main depuis la géométrie de la scène, jamais depuis le code testé.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {GRAVITY} from '../public/room-rules.js';
import {createApp} from '../server.mjs';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,FACING=[.5,.5,.5,.5],T0=5_000_000,TB=T0+1000,TC=TB+211.3,END=TB+900,DEG=Math.PI/180;

async function open(t,{expFace}){
 const dir=mkdtempSync(join(tmpdir(),'tp3-')),clock={t:T0,manual:true,now(){return this.t;}};
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),clock,...(expFace?{expFace:true}:{})});
 t.after(async()=>{try{app.close();app.server.closeAllConnections?.();if(app.server.listening)await once(app.server,'close');}finally{rmSync(dir,{recursive:true,force:true});}});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});
 const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 const start=await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true,contact:{D:150,margin:0}});assert.equal(start.status,200,JSON.stringify(start.body));
 return {app,clock,post,admin,token};
}
// Scène p165 : la balle (7,5 m/s vers le joueur) touche le centre du tamis exactement à TC ; la tête avance vers elle
// (−z court) à `speed` m/s ; ticks 33 ms, caméra +20 ms, téléphone +10 ms, G1 à TC − 60.
async function play({app,clock,post,admin,token},{speed=3}){
 const L=app.g.depths[0],za=(480-L)/40,s=(TC-TB)/1000,x0=L+72,bx=x0-300*s,bz=60-GRAVITY*s*s/2,Zp=(480-bx)/40+R;
 const head=t=>[0,bz/40,Zp-speed*(t-TC)/1000],ev=[];
 const ticks=[];for(let t=T0+33;t<TB;t+=33)ticks.push(t);ticks.push(TB);for(let t=TB+33;t<=END;t+=33)ticks.push(t);
 for(const t of ticks)ev.push({at:t,o:0,run:()=>{app.tick();if(t===TB){app.g.ball={x:x0,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';}}});
 for(let k=0;;k++){const cap=T0+10+k*100/3;if(cap>END)break;const H=head(cap),arm=cap>=TB?[{t:cap,wrist:[H[0],H[1]-.482,H[2]-za],elbow:[H[0],H[1]-.782,H[2]-za]}]:null;
  ev.push({at:cap+20,o:1,run:()=>post('/api/body',{admin,position:0,depth:0,hand:'right',at:1,...(arm?{arm}:{})})});}
 for(let sensed=TB-200;sensed<=END;sensed+=40)ev.push({at:sensed+10,o:2,run:()=>post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:sensed,clock:{offset:0,rtt:2}})});
 ev.push({at:TC-45,o:3,run:()=>post('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:TC-60,clock:{offset:0,rtt:2}})});
 ev.sort((a,b)=>a.at-b.at||a.o-b.o);for(const e of ev){clock.t=e.at;await e.run();}
 const dec=app.contact.decisions.at(-1),start=app.contact.ball.find(b=>b.epoch===dec?.epoch&&b.t===dec?.t);
 return {dec,start,event:app.g.contactEvent??null,s};
}

test('option FACE : face plate vers la balle, tête à 3 m/s → sortie par la loi de la face (oracle à la main)', async t=>{
 const r=await play(await open(t,{expFace:true}),{});
 assert.equal(r.dec?.status,'contact',JSON.stringify(r.dec));close(r.dec.t,TC,.05,'t_c');
 // À la main : v_in = [0, −G·s/40, 7,5] m/s, n = [0,0,−1], v_raq = [0,0,−3] ; r = v_in − v_raq ; r·n = −10,5 ;
 // v_phys = r − 1,45·(r·n)·n + v_raq = [0, −G·s/40, 10,5 − 15,225 − 3] → azimut 0, élévation atan2(−G·s/40, 7,725).
 const vy=-GRAVITY*r.s/40,el=Math.atan2(vy,7.725)/DEG;
 assert.equal(r.event?.law?.kind,'face');close(r.event.law.azimuthDeg,0,.05,'azimut');close(r.event.law.elevationDeg,el,.05,'élévation brute');
 // Élévation brute ≈ −15,1° (balle qui tombe sur une face verticale) → plafonnée à −10° et signalée ; vitesse de la loi actuelle (puissance 0,5).
 assert.ok(el<-10,'la scène sort bien sous la borne');assert.equal(r.event.law.clamped,true);
 const S=425+.5*145;close(r.start.vx,S*Math.cos(10*DEG),1e-3,'vx');close(r.start.vy,0,1e-6,'vy');close(r.start.vz,-S*Math.sin(10*DEG),1e-3,'vz');
 assert.equal(r.start.hitter,0);
});

test('option coupée : même scène → loi historique visée/puissance, aucun champ « law » (non-régression)', async t=>{
 const r=await play(await open(t,{expFace:false}),{});
 assert.equal(r.dec?.status,'contact');assert.equal(r.event?.law,undefined);
 assert.ok(r.start.vx>0&&r.start.vz>0,'loi historique : balle qui monte au-dessus du filet');
});

test('option FACE : tamis immobile → toujours « gesture », jamais renvoyé (la loi de la face ne crée pas de contact)', async t=>{
 const r=await play(await open(t,{expFace:true}),{speed:0});
 assert.equal(r.dec?.status,'gesture');assert.equal(r.event,null);
});
