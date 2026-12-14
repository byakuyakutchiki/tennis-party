import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {estimate,createClockSync} from '../public/clock.js';
import {JOINTS,frame,validateBody,createBodyRecorder} from '../public/body-rec.js';
import {validate} from '../public/capture.js';
import {createApp} from '../server.mjs';
import {charger,auditer} from '../scripts/audit-synchro.mjs';

const lm=(x=.5)=>Array.from({length:33},(_,j)=>({x:x+j/1000,y:.5,z:-.1,visibility:.9}));
const wl=()=>Array.from({length:33},(_,j)=>({x:j/100,y:0,z:j===12?.2:0}));

test('clock: keeps the shortest round trip and its midpoint',()=>{
 const e=estimate([{sent:0,server:1050,received:40},{sent:100,server:1108,received:110},{sent:200,server:NaN,received:201}]);
 assert.equal(e.rtt,10);assert.equal(e.offset,1108-105);assert.equal(e.samples,2);assert.equal(estimate([]),null);
});
test('clock: sync against a server 5000 ms ahead with 8 ms round trip',async()=>{
 let t=0;const s=createClockSync({clock:()=>t,fetchTime:async()=>{t+=4;const v=t+5000;t+=4;return v;}});
 const c=await s.sync();assert.equal(c.offset,5000);assert.equal(c.rtt,8);assert.equal(s.get().offset,5000);
});
test('clock: network timestamps, when provided, replace script times delayed by a busy page',async()=>{
 let t=0;const s=createClockSync({clock:()=>t,fetchTime:async()=>{t+=60;return {t:5004+2,sent:t-60+1,received:t-60+5};}});
 const c=await s.sync();assert.equal(c.rtt,4);assert.equal(c.offset,5006-3);
});
test('body frame: 23 joints without face details, rounded; validation of segment',()=>{
 assert.equal(JOINTS.length,23);assert.ok(!JOINTS.some(j=>j>=1&&j<=10));
 const f=frame(12.345,lm(),wl());assert.equal(f.t,12.3);assert.equal(f.c.length,92);assert.equal(f.w.length,69);assert.equal(f.c[0],.5);
 assert.equal(frame(1,lm().slice(0,20),null),null);
 const seg={schema:1,kind:'body',hand:'right',calibration:null,joints:JOINTS,durationMs:10000,clock:{origin:1,offset:2,rtt:1},frames:[f],markers:[{t:1,marker:'calibration-center'}]};
 assert.equal(validateBody(seg),seg);assert.throws(()=>validateBody({...seg,clock:null}));assert.throws(()=>validateBody({...seg,frames:[{...f,c:f.c.slice(1)}]}));
});
test('body recorder: 10 s segments carry the clock; failed send retried with the same id',async()=>{
 let t=0,fail=true;const sent=[];const later=[];
 const r=createBodyRecorder({clock:()=>t,timebase:()=>({offset:100,rtt:2}),meta:()=>({hand:'left',calibration:{center:.5,left:.6,right:.4}}),render(){},later:(f)=>later.push(f),
  send:async b=>{sent.push(b.id);if(fail){fail=false;throw Error('PC absent');}return {file:'x',frames:b.capture.frames.length};}});
 r.start();for(;t<10500;t+=33)r.add(t,lm(),wl());r.stop();await new Promise(x=>setTimeout(x,0));
 assert.equal(r.state().error,'PC absent');later.shift()();await new Promise(x=>setTimeout(x,20));
 assert.equal(sent[0],sent[1]);assert.equal(r.state().sent,2);assert.equal(r.state().queue.length,0);
});
test('phone capture: optional clock accepted when finite, refused otherwise',()=>{
 const c={schema:1,label:'play',hand:'right',durationMs:10000,screenAngle:null,events:[{kind:'marker',t:0,marker:'start',screenAngle:null,info:null}]};
 assert.equal(validate({...c,clock:{origin:5,offset:-3,rtt:9}}).clock.rtt,9);assert.equal(validate(c),c);assert.throws(()=>validate({...c,clock:{origin:5,offset:'x',rtt:9}}));
});
test('server: time, host-only body capture without duplicate, game trace written on stop',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'synchro-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://localhost:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 const t1=(await (await fetch(url+'/api/time')).json()).t;assert.ok(Number.isFinite(t1));
 const host=await (await fetch(url+'/api/host')).json();
 assert.equal((await post('/api/trace',{admin:'bad',on:true})).status,403);
 assert.equal((await post('/api/trace',{admin:host.admin,on:true})).status,200);assert.equal(app.g.traceOn,true);
 await post('/api/reset',{admin:host.admin,mode:'solo'});const j=await (await post('/api/join',{pin:'123456',name:'J'})).json();
 assert.equal((await post('/api/pose',{token:j.token,position:.2,angle:10,source:'motion',at:1234.5})).status,200);
 assert.equal((await post('/api/swing',{token:j.token})).status,200);
 const seg={schema:1,kind:'body',hand:'right',calibration:null,joints:JOINTS,durationMs:10000,clock:{origin:1,offset:2,rtt:1},frames:[frame(5,lm(),wl())],markers:[]};
 assert.equal((await post('/api/body-capture',{admin:'bad',id:'0123456789abcdef',capture:seg})).status,403);
 const a=await (await post('/api/body-capture',{admin:host.admin,id:'0123456789abcdef',capture:seg})).json();assert.match(a.file,/^body-.*-0123456789abcdef\.json$/);
 assert.equal((await (await post('/api/body-capture',{admin:host.admin,id:'0123456789abcdef',capture:seg})).json()).duplicate,true);
 await new Promise(r=>setTimeout(r,120));
 assert.equal((await post('/api/trace',{admin:host.admin,on:false})).status,200);assert.equal(app.g.traceOn,false);
 const g=readdirSync(dir).find(f=>f.startsWith('game-'));assert.ok(g);const d=JSON.parse(readFileSync(join(dir,g),'utf8'));
 assert.ok(d.samples.length>=2);assert.deepEqual(d.events.map(e=>e.kind),['pose','swing']);assert.equal(d.events[0].at,1234.5);assert.equal(d.events[1].reason,'serve');
 assert.equal(readdirSync(dir).filter(f=>f.startsWith('body-')).length,1);
});
test('audit: phone, body and game aligned on server time; 1–1 pairing with label; refused kept; latency recovered',()=>{
 // Téléphone : horloge locale = serveur − 1000 ; frappe envoyée à 500 local (= 1500 serveur), arrivée 1508 ; puis un refus.
 const ph={label:'forehand',clock:{origin:0,offset:1000,rtt:16},events:[{kind:'marker',t:0,marker:'start'},{kind:'motion',t:400,rotation:{alpha:300,beta:0,gamma:0}},{kind:'marker',t:500,marker:'swing',info:'envoi'},{kind:'motion',t:520,rotation:{alpha:100,beta:0,gamma:0}},{kind:'marker',t:900,marker:'swing',info:'envoi'}]};
 const fr=[];for(let ts=700;ts<=2400;ts+=33)fr.push(frame(ts+200,lm(),wl()));
 const bo={kind:'body',hand:'right',clock:{origin:0,offset:-200,rtt:1},frames:fr,markers:[]};
 const ga={kind:'game',samples:[{t:1000,b:[100,300,-400,0],p:[290,270]},{t:1508,b:[100,300,400,0],p:[290,270]}],events:[{t:1450,kind:'pose',slot:0,at:430},{t:1300,kind:'body',at:1450},{t:1508,kind:'swing',slot:0,reason:'return'},{t:1910,kind:'swing',slot:0,reason:'too_far'}]};
 const files=[{name:'play-20261213-200000-aaaa.json',data:{...ph,label:'play',clock:undefined}},{name:'forehand-20261213-200000-aaaa.json',data:ph},{name:'body-20261213-200000-bbbb.json',data:bo},{name:'game-20261213-200000-cccc.json',data:ga}];
 const a=auditer(charger(files));
 assert.equal(a.inventaire.segmentsTelephoneNonSynchroExclus,1);
 assert.equal(a.controleSynchro.apparies,2);assert.equal(a.controleSynchro.envoiVersArriveeMs.min,8);assert.equal(a.controleSynchro.envoiVersArriveeMs.max,10);assert.equal(a.controleSynchro.negatifs,0);
 assert.equal(a.latenceJusquAuServeurMs.pose.p50,20);assert.equal(a.latenceJusquAuServeurMs.corps.p50,50);
 const [g1,g2]=a.gestes.detail;assert.equal(g1.label,'forehand');assert.equal(g1.acceptee,true);assert.equal(g2.resultat,'too_far');assert.equal(g2.acceptee,false);
 assert.equal(g1.picGyroDegS,300);assert.equal(g1.picGyroAvantArriveeMs,108);assert.equal(g1.balleRaquettePxTickProche,10);assert.equal(a.gestes.parEtiquette.forehand.refuses,1);
});
test('audit: ambiguous pairing excluded, shoulder rotation unwrapped across ±180°, coverage counts gaps',async()=>{
 const {couverture,intersection}=await import('../scripts/audit-synchro.mjs');
 assert.deepEqual(couverture([0,50,100,400,450],100),[[0,100],[400,450]]);assert.deepEqual(intersection([[0,100],[400,450]],[[50,420]]),[[50,100],[400,420]]);
 const ph={label:'backhand',clock:{origin:0,offset:0,rtt:2},events:[{kind:'marker',t:1000,marker:'swing',info:'envoi'}]};
 const ga={kind:'game',samples:[],events:[{t:1010,kind:'swing',slot:0,reason:'return'},{t:1020,kind:'swing',slot:0,reason:'cooldown'}]};
 assert.equal(auditer(charger([{name:'backhand-20261213-200000-aaaa.json',data:ph},{name:'game-20261213-200000-cccc.json',data:ga}])).controleSynchro.ambigusExclus,1);
 // Épaules : yaw de 175° à −175° = rotation de +10°, pas −350°.
 const w=deg=>{const a=Array.from({length:33},()=>({x:0,y:0,z:0}));const r=deg*Math.PI/180;a[11]={x:0,y:0,z:0};a[12]={x:Math.cos(r)*.4,y:0,z:Math.sin(r)*.4};return a;};
 const fr=[frame(300,lm(),w(175)),frame(600,lm(),w(-175))];const bo={kind:'body',hand:'right',clock:{origin:0,offset:0,rtt:1},frames:fr,markers:[]};
 const ph2={label:'forehand',clock:{origin:0,offset:0,rtt:2},events:[{kind:'marker',t:990,marker:'swing',info:'envoi'}]};
 const a=auditer(charger([{name:'forehand-20261213-200000-aaaa.json',data:ph2},{name:'body-20261213-200000-bbbb.json',data:bo},{name:'game-20261213-200000-cccc.json',data:{kind:'game',samples:[],events:[{t:1000,kind:'swing',slot:0,reason:'return'}]}}]));
 assert.equal(a.gestes.detail[0].rotationTroncPreparationDeg,10);
});
test('server: game trace closes itself without heartbeat from the camera window, and reports the files written',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'synchro-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://localhost:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 const host=await (await fetch(url+'/api/host')).json();await post('/api/trace',{admin:host.admin,on:true});await new Promise(r=>setTimeout(r,100));
 const off=await (await post('/api/trace',{admin:host.admin,on:false})).json();assert.equal(off.files,1);assert.equal(off.error,null);
 // Bail : on simule 16 s sans signe de vie.
 await post('/api/trace',{admin:host.admin,on:true});const realNow=performance.now.bind(performance);const t0=realNow();
 performance.now=()=>realNow()+16000;try{await new Promise(r=>setTimeout(r,80));}finally{performance.now=realNow;}
 assert.equal(app.g.traceOn,false);
});
test('server: a late heartbeat only extends an open trace and never reopens one after stop (0031-G)',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'synchro-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://localhost:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 const host=await (await fetch(url+'/api/host')).json();
 assert.equal((await post('/api/trace',{admin:host.admin,on:true,beat:true})).status,409);assert.ok(!app.g.traceOn);
 await post('/api/trace',{admin:host.admin,on:true});assert.equal((await post('/api/trace',{admin:host.admin,on:true,beat:true})).status,200);assert.equal(app.g.traceOn,true);
 await post('/api/trace',{admin:host.admin,on:false});
 assert.equal((await post('/api/trace',{admin:host.admin,on:true,beat:true})).status,409);assert.ok(!app.g.traceOn);
});
