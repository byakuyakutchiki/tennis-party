// P2.0 (Claude, 0175-C — « raquette emblématique ») : rapport de pic de la raquette (téléphone) et journal passif (serveur).
// Rien n'agit sur la balle. Validé hors dépôt sur les 50 vraies frappes du 21/12 (données personnelles non versionnées) :
// 50/50 rapports, coup droit 21 / revers 17 / incohérent 9 / indécis 3, tête 24 km/h médiane (max 44), pic → rapport 48 ms médiane.
import {createRacketPeak,racketSample,PEAK_LIMITS} from '../public/racket-peak.js';
import {sideOf,pathOf,validReport,createRacketJournal} from '../racket-journal.mjs';
import test,{mock,after} from 'node:test';
import os from 'node:os';
import {syncBuiltinESMExports} from 'node:module';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join as joinPath,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApp} from '../server.mjs';
import {createStrokeFeatures} from '../public/stroke-features.js';
import {createIntentTransport} from '../intent-transport.mjs';
import {swingResult} from '../engine.mjs';
// Banc repris de tests/b1b-transport.test.mjs (ChatGPT, B1b.2) : vraies routes HTTP, horloge manuelle.
// Network discovery only is mocked; all actual HTTP/auth/game routes are used.
mock.method(os,'networkInterfaces',()=>({}));syncBuiltinESMExports();
after(()=>{mock.restoreAll();syncBuiltinESMExports();});
const rid='0123456789abcdef',bodyKey='abcdef0123456789',clock={offset:0,rtt:4};
const q=[Math.SQRT1_2,0,0,Math.SQRT1_2];
async function bench(on=true){
 let now=850;
 const dir=await mkdtemp(joinPath(tmpdir(),'tp-intent-test-'));
 const app=createApp({pin:'123456',clock:{manual:true,now:()=>now},captures:pathToFileURL(dir+sep),intentObservation:on});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const url='http://127.0.0.1:'+app.server.address().port;
 const get=async path=>(await fetch(url+path)).json();
 const post=async(path,data)=>{const r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()};};
 const host=await get('/api/host');assert.equal(typeof host.admin,'string',JSON.stringify(host));
 await post('/api/reset',{admin:host.admin,mode:'solo',immersive:true});
 const j=await post('/api/join',{pin:'123456',name:'test'});
 let epoch=j.intentObservation?.epoch;
 const phone=async(path,data={})=>{const r=await post(path,{token:j.token,intentEpoch:epoch,intentGrip:1,intentTimed:true,intentDetectTimed:true,...data});if(r.intentObservation)epoch=r.intentObservation.epoch;return r;};
 const arm=async(t,source='capture',extra={})=>{
  const z=-4*(t-980)/1000;
  return post('/api/body',{admin:host.admin,position:0,depth:0,hand:'right',at:now,intentEpoch:epoch,intentBodyKey:bodyKey,
   intentArm:[{t,source,uncertainty:2,wrist:[.45,1.1,z],elbow:[.45,.88,z+.12],...extra}]});
 };
 const pose=async(t,extra={})=>phone('/api/pose',{position:0,angle:0,source:'motion',at:t,intentAt:t,q,grip:1,clock,...extra});
 const time=t=>{now=t;};
 async function setup(source='capture'){
  time(860);await arm(860);assert.equal((await pose(860)).status,200);
  for(const t of [900,940,980]){time(t);assert.equal((await pose(t)).status,200);assert.equal((await arm(t,source)).status,200);}
 }
 const feature=(end=1000,peak=980)=>({start:900,peak,end,peakRotation:520,peakAccel:22,partial:false});
 const ball=(depth=120)=>{const g=app.g;g.phase='playing';g.ball={x:g.depths[0]+depth,y:270,z:50,vx:-400,vy:0,vz:0,bounces:1,hitter:1};};
 async function close(){assert.deepEqual(await readdir(dir),[]);const end=once(app.server,'close');app.close();await end;await rm(dir,{recursive:true,force:true});}
 return {app,post,phone,pose,arm,setup,time,feature,ball,close,host,epoch:()=>epoch};
}
// Téléphone tenu « comme un manche » à l'horizontale, écran vers le haut (beta=0, gamma=0 → haut = z de l'écran).
const flat={beta:0,gamma:0};
const sample=(t,{alpha=0,beta=0,gamma=0}={},orientation=flat)=>({t,timed:true,rotationRate:{alpha,beta,gamma},orientation});
test('P2.0 calcul : lacet = rotation autour de la verticale, face, vitesse verticale et intensité de la tête',()=>{
 // Rotation autour de z (vertical ici) : la tête (y) se déplace selon −x, horizontalement ; lacet = alpha.
 const k=racketSample(sample(0,{alpha:600}));assert.ok(Math.abs(k.yawDeg-600)<1e-9);assert.ok(Math.abs(k.vUp)<1e-9);
 assert.ok(Math.abs(k.headSpeed-600*Math.PI/180*PEAK_LIMITS.lever)<1e-9,'intensité = ω × levier');
 assert.equal(racketSample(sample(0,{alpha:-600})).yawDeg<0,true,'sens inverse');
 // Rotation autour de x (beta) : la tête monte (+z = haut) ou descend, et l'écran (z) est tourné vers ce mouvement ou non.
 const up=racketSample(sample(0,{beta:500})),down=racketSample(sample(0,{beta:-500}));
 assert.ok(up.vUp>5&&down.vUp<-5,'trajet vertical');assert.equal(up.screen,1);assert.equal(down.screen,-1);
 assert.equal(pathOf(up),'monte');assert.equal(pathOf(down),'descend');assert.equal(pathOf(racketSample(sample(0,{alpha:600}))),'à plat');
 // La rotation autour du manche (y) ne déplace pas la tête : intensité nulle.
 assert.ok(racketSample(sample(0,{gamma:800})).headSpeed<1e-9);
 // Jamais deviné : sans orientation ou sans rotation complète.
 assert.equal(racketSample({t:0,rotationRate:{alpha:1,beta:2,gamma:3}}),null);assert.equal(racketSample({t:0,rotationRate:{alpha:1},orientation:flat}),null);
});
test('P2.0 suivi : la préparation (pic faible) est remplacée par la vraie frappe (pic plus fort) ; un pic plus faible ensuite ne redit rien',()=>{
 const p=createRacketPeak(),out=[];p.arm('0123456789abcdef',1000);
 const prof=[[1016,200],[1032,400],[1048,250],[1064,300],[1080,700],[1096,1100],[1112,800],[1128,500],[1144,900],[1160,600]];
 for(const [t,a] of prof){const r=p.update(sample(t,{alpha:a}));if(r)out.push(r);}
 assert.deepEqual(out.map(r=>[r.seq,r.peakAt,r.reason]),[[1,1032,'peak'],[2,1096,'peak']]);
 assert.equal(out[1].confirmedAt,1112,'confirmé à la première mesure sous 85 % du maximum');
 assert.ok(out[1].rotDeg===1100&&out[1].armedAt===1000&&out[1].requestId==='0123456789abcdef');
 assert.equal(p.update(sample(1800,{alpha:50})),null,'fin à maxMs sans nouveau maximum : rien de plus');assert.equal(p.armed(),null);
});
test('P2.0 suivi : non armé → rien ; un nouvel envoi remplace le geste précédent ; fin de fenêtre → rapport « timeout » du maximum non dit',()=>{
 const p=createRacketPeak();assert.equal(p.update(sample(10,{alpha:900})),null);
 p.arm('aaaaaaaaaaaaaaaa',0);p.update(sample(16,{alpha:900}));p.arm('bbbbbbbbbbbbbbbb',20);
 assert.equal(p.update(sample(30,{alpha:100})),null);
 for(let t=40;t<=700;t+=16)assert.equal(p.update(sample(t,{alpha:100+t})),null,'la rotation monte encore');
 const r=p.update(sample(800,{alpha:10}));assert.equal(r.reason,'timeout');assert.equal(r.requestId,'bbbbbbbbbbbbbbbb');
});
test('P2.0 côté : coup droit = anti-horaire + écran vers le mouvement ; revers = l’inverse ; gaucher en miroir ; lacet faible = indécis',()=>{
 const r=(yawDeg,screen)=>({yawDeg,screen});
 assert.equal(sideOf(r(300,1)),'coup droit');assert.equal(sideOf(r(-300,-1)),'revers');assert.equal(sideOf(r(300,-1)),'incohérent');
 assert.equal(sideOf(r(-300,1),'left'),'coup droit');assert.equal(sideOf(r(30,1)),'indécis');
});
const report=(requestId,peakAt,extra={})=>({requestId,seq:1,reason:'peak',armedAt:peakAt-150,peakAt,confirmedAt:peakAt+40,rotDeg:900,yawDeg:400,vUp:2.5,vH:8,headSpeed:8.4,screen:1,timed:true,...extra});
test('P2.0 journal (vraies routes) : rapport relié à la frappe, côté/trajet/intensité, fenêtre au pic ; aucun effet sur le jeu ; rien d’identifiant',async()=>{
 const b=await bench();
 try{
  assert.equal((await fetch('http://127.0.0.1:'+b.app.server.address().port+'/racket-peak.js')).status,200,'module servi au téléphone');
  await b.setup();b.ball();b.time(1000);
  assert.equal((await b.phone('/api/swing',{at:1000,clock,requestId:rid,intentFeatures:b.feature(),aim:.2,power:.7})).reason,'return');
  b.time(1040);b.app.tick();// un tick : l'état de la balle avant le pic est connu du journal
  const before=structuredClone(b.app.g);b.time(1100);
  {const a=await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1060),clock});assert.equal(a.status,200);assert.equal(a.admitted,true);assert.equal(a.reason,'admis');}
  assert.deepEqual(b.app.g,before,'le rapport ne change rien au jeu');
  const r=(await b.post('/api/warmup-results',{admin:b.host.admin})).racket;
  assert.equal(r.gestures,1);assert.deepEqual(r.side,{'coup droit':1});assert.deepEqual(r.path,{'monte':1});assert.equal(r.headKmh.median,30);
  assert.equal(r.medianMs.peakToReceive,40);assert.equal(r.medianMs.arrivalToPeak,60);assert.deepEqual(r.swing,{return:1});assert.notDeepEqual(r.windowAtPeak,{inconnu:1},'fenêtre au pic lue sur l’état réel');assert.ok(!JSON.stringify(r).includes(rid));
  const why=async(t,r)=>{b.time(t);return (await b.phone('/api/racket-peak',{requestId:r.requestId,report:r,clock})).reason;};
  assert.equal(await why(1130,report(rid,1070,{headSpeed:-1})),'invalide');
  assert.equal(await why(1160,report('ffffffffffffffff',1070)),'non_relié');
  b.time(1170);assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1070),clock})).reason,'cadence','< 20 ms');
  assert.equal(await why(1200,report(rid,1070,{timed:false})),'non_daté');
  assert.equal(await why(1230,report(rid,1070)),'ordre','seq 1 déjà admis');
  assert.equal(await why(1800,report(rid,1100,{seq:2})),'tardif','pic vieux de 700 ms');
  assert.equal(await why(1830,report(rid,1810,{seq:3,armedAt:1700})),'futur','confirmé 20 ms APRÈS sa réception (0179-G §1)');
  assert.equal(await why(1860,report(rid,1810,{seq:3,armedAt:1700})),'admis','pic plus fort, confirmé avant réception, frais');
  const r2=(await b.post('/api/warmup-results',{admin:b.host.admin})).racket;assert.equal(r2.reports,8);assert.equal(r2.invalid,1);assert.equal(r2.unlinked,1);assert.equal(r2.untimed,1);assert.equal(r2.outOfOrder,1);assert.equal(r2.stale,1);assert.equal(r2.future,1);assert.equal(r2.peak,2);assert.equal(r2.gestures,1);
 }finally{await b.close();}
});
test('P2.0 journal coupé (par défaut) : route inexistante, aucun bilan',async()=>{
 const b=await bench(false);
 try{await b.setup();assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1060),clock})).status,404);
  assert.equal((await b.post('/api/warmup-results',{admin:b.host.admin})).racket,null);}finally{await b.close();}
});
test('P2.0 téléphone : suivi armé à l’envoi, nourri par chaque mesure avec l’orientation récente, envoyé seulement si le journal est actif',async()=>{
 const {readFileSync}=await import('node:fs'),js=readFileSync(new URL('../public/controller.js',import.meta.url),'utf8');
 assert.ok(js.includes('strokes.tag(rid);racketPeak.arm(rid,performance.now(),true);'),'armé sur l’horloge de réception (P0)');
 assert.ok(js.includes('const rt=performance.now(),pk=racketPeak.update({t:rt,timed:true,rotationRate:e.rotationRate,orientation:current&&rt-current.t>=0&&rt-current.t<=100?current:null});'),'mouvement et orientation sur la même horloge (P0)');
 assert.ok(js.includes('if(pk)sendPeak(pk);')&&js.includes("if(!session.intentObservation?.enabled){peakCount.last='journal coupé'"),'envoyé seulement si le journal est actif, sinon compté avec sa raison');
 assert.ok(js.includes('function stopMotion(){racketPeak.reset();'));
});

test('0177-G lot 1 : /build.js = version du code chargé, identique à /api/health ; journal inéligible pendant un enregistrement téléphone',async()=>{
 const b=await bench();
 try{const port=b.app.server.address().port,js=await (await fetch('http://127.0.0.1:'+port+'/build.js')).text(),h=await (await fetch('http://127.0.0.1:'+port+'/api/health')).json();
  const m=/^export const LOADED_BUILD=(.*);$/.exec(js);assert.ok(m,js);assert.deepEqual(JSON.parse(m[1]),h.build);
  await b.setup();b.ball();b.time(1000);await b.phone('/api/swing',{at:1000,clock,requestId:rid,intentFeatures:b.feature(),aim:0,power:.5});
  assert.equal((await b.phone('/api/rec',{on:true})).status,200);b.time(1100);
  assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1060),clock})).reason,'inéligible');
 }finally{await b.close();}
});
test('0177-G lot 1 : le départ réel d’une frappe gardée lui est attribué (coup suivant du même passage), jamais un autre coup',async()=>{
 const b=await bench();
 try{await b.setup();b.ball(190);b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,aim:0,power:.5,intentFeatures:null})).reason,'held');
  for(let n=1;n<=12&&!b.app.g.strokes[0];n++){b.time(1000+n*25);await b.arm(1000+n*25);b.app.tick();}
  const rel=b.app.g.strokes[0];assert.equal(rel?.kind,'return');b.time(rel.at+60);
  assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,rel.at+20),clock})).reason,'admis');
  const r=(await b.post('/api/warmup-results',{admin:b.host.admin})).racket;assert.equal(r.medianMs.releaseToPeak,20);assert.deepEqual(r.swing,{held:1});
 }finally{await b.close();}
});
test('0177-G lot 1 (téléphone) : version chargée affichée ; rechargement UNE fois par version, hors partie et hors enregistrement',async()=>{
 const {readFileSync}=await import('node:fs'),js=readFileSync(new URL('../public/controller.js',import.meta.url),'utf8');
 assert.ok(js.includes("import {LOADED_BUILD} from '/build.js';"));
 assert.ok(js.includes('const recIdle=()=>{const s=rec.state();return !s.on&&!s.seg&&!s.busy&&!s.queue.length;};'),'enregistrement, segment, envoi ou file : jamais (0179-G §3)');
 assert.ok(js.includes("if(session||!recIdle()){msg('Nouvelle version du jeu : rechargement dès que les enregistrements sont envoyés.');return;}"),'revérifié juste avant de recharger, avec un message');
 assert.ok(js.includes("sessionStorage.getItem('tp-reloaded-for')===id)return;")&&js.includes("sessionStorage.setItem('tp-reloaded-for',id);location.reload();"),'une seule fois par version');
 assert.ok(js.includes("reloadIfStale();}")&&js.includes('setTimeout(reloadIfStale,0);'),'à la reconnexion et à l’ouverture');
 assert.ok(js.includes("'Raquette : version téléphone '"),'contrôle visible');
});
test('0179-G §1 : horloge imprécise (aller-retour > 80 ms) refusée',async()=>{
 const b=await bench();
 try{await b.setup();b.ball();b.time(1000);await b.phone('/api/swing',{at:1000,clock,requestId:rid,intentFeatures:b.feature(),aim:0,power:.5});
  b.time(1100);assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1050),clock:{offset:0,rtt:200}})).reason,'horloge');
 }finally{await b.close();}
});
test('P0 (G du 21/12) : chaque maillon du suivi est compté — mesure sans orientation, armement, pics',()=>{
 const p=createRacketPeak();p.arm('0123456789abcdef',1000);
 p.update({t:1010,timed:true,rotationRate:{alpha:500,beta:0,gamma:0},orientation:null});
 for(const [t,a] of [[1020,300],[1036,900],[1052,500]])p.update(sample(t,{alpha:a}));
 assert.deepEqual(p.stats(),{armed:1,samples:3,noOrientation:1,noRotation:0,peaks:1,timeouts:0});
});
test('P0 : le bilan de chaîne du téléphone arrive au serveur et se lit depuis le PC hôte ; route absente si le journal est coupé',async()=>{
 const b=await bench(),off=await bench(false);
 try{await b.setup();await off.setup();const diag={build:'8ed4f3a',buildOk:true,journal:true,clock:true,motionOn:true,motion:120,orientation:90,orientationAgeMs:12,peak:{armed:2,samples:0,noOrientation:40,noRotation:0,peaks:0,timeouts:0},hits:2,computed:0,sent:0,admitted:0,last:'—'};
  b.time(1100);assert.equal((await b.phone('/api/phone-diag',{diag})).status,200);b.time(1250);
  const ph=(await b.post('/api/warmup-results',{admin:b.host.admin})).phone[0];assert.deepEqual({...ph,at:undefined,ageMs:undefined},{...diag,at:undefined,ageMs:undefined});assert.equal(ph.ageMs,150);
  assert.equal((await b.phone('/api/phone-diag',{diag:{x:'y'.repeat(1600)}})).status,400,'borné à 1 500 caractères');assert.equal((await b.phone('/api/phone-diag',{diag:{x:'y'.repeat(2100)}})).status,413,'limite générale du serveur (2 048 octets)');
  assert.equal((await off.phone('/api/phone-diag',{diag})).status,404);
 }finally{await b.close();await off.close();}
});
test('P0 (téléphone) : bilan envoyé toutes les 3 s même journal coupé, avec version, journal, horloge, cadences, âge de l’orientation et compteurs',async()=>{
 const {readFileSync}=await import('node:fs'),js=readFileSync(new URL('../public/controller.js',import.meta.url),'utf8');
 for(const k of ["fetch('/api/phone-diag'","buildOk:","journal:!!session.intentObservation?.enabled","clock:!!clockNow()","motion:motionCount","orientation:orientationCount","orientationAgeMs:","peak:racketPeak.stats()","},3000);"])assert.ok(js.includes(k),k);
});
