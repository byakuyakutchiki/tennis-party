// P1.5 (0087-G) — SYNTHETIC tests of the solo gesture training: verdicts, sequence, engine practice mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createTraining,judge,trainingChecks,diagnoseNone,REST_MS,ANSWER_MS,BALL_ANSWER_MS,SWING_WAIT_MS,FEEDBACK_MS} from '../public/training.js';
import {newGame,reset,setPlacement,bodyPosition,swingResult,tick} from '../engine.mjs';
import {LOB_Z,roomLine} from '../public/room-rules.js';
import {strikeWindow} from '../public/strike-window.js';
import {createApp} from '../server.mjs';
import {createRecorder} from '../public/rec.js';
// A corroborated gesture by default: started 200 ms before its peak, camera involved (fusion / raised arm seen).
const G=(label,peak,extra={})=>({label,peak,start:peak-200,sources:['serve','smash'].includes(label)?'camera+context':'fusion',reasons:['raison test'],...extra});
test('judge: right, wrong, undetermined, too small, none — each with an explanation',()=>{
 assert.deepEqual([judge('forehand',false,{gesture:G('forehand',1)}).success,judge('forehand',false,{gesture:G('forehand',1)}).title],[true,'✓ COUP DROIT RÉUSSI']);
 const w=judge('forehand',false,{gesture:G('backhand',1)});assert.equal(w.success,false);assert.equal(w.title,'✗ LU : REVERS');assert.match(w.help,/côté revers/);
 assert.equal(judge('backhand',false,{gesture:G('unknown',1)}).title,'? GESTE INDÉTERMINÉ');assert.match(judge('backhand',false,{gesture:G('no_stroke',1)}).help,/plus ample/);
 const n=judge('forehand',false,{diag:'téléphone non connecté — scanne le QR code'});assert.equal(n.title,'AUCUN GESTE DÉTECTÉ');assert.match(n.help,/QR/);
 const o=judge('smash',false,{gesture:G('serve',1)});assert.equal(o.success,true,'without a ball serve/smash are one raised-arm gesture');assert.match(o.help,/se décide par le jeu/);
});
test('judge with a ball: recognised gesture and returned ball are two lines; a refusal says what to change',()=>{
 const ok=judge('forehand',true,{gesture:G('forehand',1),swing:{reason:'return'}});assert.equal(ok.success,true);assert.equal(ok.ballLine,'✓ BALLE RENVOYÉE');
 const far=judge('forehand',true,{gesture:G('forehand',1),swing:{reason:'too_far'}});assert.equal(far.success,false);assert.equal(far.title,'✓ COUP DROIT RECONNU');assert.equal(far.ballLine,'✗ BALLE NON RENVOYÉE');assert.match(far.help,/plus tôt ou plus tard/);
 assert.equal(judge('forehand',true,{gesture:G('forehand',1)}).success,false,'no G1 hit for this gesture');
 assert.equal(judge('serve',true,{gesture:G('serve',1),swing:{reason:'return'}}).success,false);assert.equal(judge('serve',true,{gesture:G('serve',1),swing:{reason:'serve'}}).success,true);
 assert.equal(judge('smash',true,{gesture:G('serve',1),swing:{reason:'return'}}).success,false,'with a ball the game context must say smash');
});
test('sequence: rest, cue, only the first gesture after the cue counts, verdict, 1/5 → 5/5',()=>{
 const t=createTraining({kind:'forehand'});let now=0;
 assert.equal(t.tick(now,{quietSince:0}),null,'no cue before a rest');
 assert.equal(t.stroke(G('forehand',500)),false,'gesture before the cue: ignored, never credited');
 now=REST_MS;assert.equal(t.tick(now,{quietSince:0}),'cue');
 assert.equal(t.stroke(G('forehand',now-10)),false,'an old event is not reused');
 assert.equal(t.stroke(G('forehand',now+400,{at:now+700})),true);assert.equal(t.stroke(G('backhand',now+900)),false,'a duplicate does not change the verdict');
 assert.equal(t.tick(now+700,{quietSince:now+700}),'verdict');assert.equal(t.state.successes,1);assert.equal(t.state.ignored,3);
 assert.equal(t.tick(now+700+FEEDBACK_MS,{quietSince:now+700}),'rest');
 const r0=now+700+FEEDBACK_MS;assert.equal(t.tick(r0+REST_MS-1,{quietSince:0}),null,'rest shown at least REST_MS even when already quiet');assert.equal(t.tick(r0+REST_MS,{quietSince:0}),'cue');t.stroke(G('forehand',r0+REST_MS+300,{at:r0+REST_MS+600}));t.tick(r0+REST_MS+600,{});t.tick(r0+REST_MS+600+FEEDBACK_MS,{});now=r0+REST_MS+600+FEEDBACK_MS;
 for(let k=3;k<=5;k++){now+=10000;assert.equal(t.tick(now,{quietSince:now-REST_MS}),'cue');t.stroke(G('forehand',now+300,{at:now+600}));t.tick(now+600,{});t.tick(now+600+FEEDBACK_MS,{});}
 assert.equal(t.state.successes,5);assert.equal(t.state.phase,'done');
 t.restart();assert.deepEqual([t.state.phase,t.state.successes,t.state.attempts],['rest',0,0]);
});
test('sequence: a wrong gesture is not credited; no gesture gives the diagnosis; a busy player gets no cue',()=>{
 const t=createTraining({kind:'backhand'});t.tick(0,{quietSince:0});t.tick(REST_MS,{quietSince:0});t.stroke(G('forehand',REST_MS+300,{at:REST_MS+600}));t.tick(REST_MS+600,{});
 assert.equal(t.state.verdict.result,'wrong');assert.equal(t.state.successes,0);assert.equal(t.state.attempts,1);
 t.tick(REST_MS+600+FEEDBACK_MS,{});const c=20000;assert.equal(t.tick(c,{quietSince:c-200}),null,'still moving: wait for the rest');
 t.tick(c+REST_MS,{quietSince:c-200});assert.equal(t.tick(c+REST_MS+ANSWER_MS,{diag:'aucun geste assez rapide'}),'verdict');assert.equal(t.state.verdict.title,'AUCUN GESTE DÉTECTÉ');assert.match(t.state.verdict.help,/assez rapide/);
});
test('sequence with a ball: waits for the game, links the G1 hit that arrived BEFORE the classification',()=>{
 const t=createTraining({kind:'forehand',ball:true});t.tick(0,{quietSince:0,ready:false});assert.equal(t.tick(5000,{quietSince:0,ready:false}),null,'ball still in play: no cue');
 assert.equal(t.tick(5000,{quietSince:0,ready:true}),'cue');
 t.swing({requestId:'r2',reason:'return'});t.swing({requestId:'r1',reason:'return'});t.stroke(G('forehand',6500,{requestId:'r1',at:6800}));
 assert.equal(t.tick(6800,{}),'verdict');assert.equal(t.state.verdict.success,true);assert.equal(t.state.history[0].swing,'return');
 const u=createTraining({kind:'forehand',ball:true});u.tick(0,{quietSince:0});u.tick(0+REST_MS,{quietSince:0});u.stroke(G('forehand',REST_MS+1500,{requestId:'x',at:REST_MS+1800}));
 assert.equal(u.tick(REST_MS+1800,{}),null,'waits for its hit');assert.equal(u.tick(REST_MS+1800+SWING_WAIT_MS,{}),'verdict');assert.equal(u.state.verdict.ballLine,'✗ BALLE NON RENVOYÉE');
 const v=createTraining({kind:'smash',ball:true});v.tick(0,{quietSince:0});v.tick(REST_MS,{quietSince:0});assert.equal(v.tick(REST_MS+BALL_ANSWER_MS,{diag:'x'}),'verdict');
});
test('preflight: each failing link names its action; diagnosis takes the first broken link',()=>{
 const ok={room:true,phone:true,sensorsAgeMs:50,centred:true,body:true};assert.ok(trainingChecks(ok).every(c=>c.ok));
 const c=trainingChecks({...ok,sensorsAgeMs:5000});assert.match(c.find(x=>!x.ok).action,/Activer ma raquette/);
 assert.match(diagnoseNone({checks:trainingChecks({...ok,phone:false,body:false})}),/^téléphone non connecté — scanne/);
 assert.match(diagnoseNone({checks:trainingChecks(ok),swings:1}),/frappe reçue mais geste non mesuré/);
});
function room(){const g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);return g;}
// ---------- 0089-G: strict training (lost sources, time window, recording separation)
import {classifyStroke} from '../public/stroke-classifier.js';
test('0089-G: phone-only forehand (body not tracked) is NOT credited — exact case of the review',()=>{
 const t=createTraining({kind:'forehand'});t.tick(0,{quietSince:0});assert.equal(t.tick(1000,{quietSince:0}),'cue');
 const c=classifyStroke({features:{start:1050,peak:1200,end:1600,peakRotation:650,upRate:600,horizRate:100,partial:false},samples:[],context:{hand:'right'}});
 assert.equal(c.label,'forehand');assert.equal(c.sources,'phone');
 t.stroke({start:1050,peak:1200,label:c.label,reasons:c.reasons,sources:c.sources,at:1700});t.tick(1700,{quietSince:1700});
 assert.equal(t.state.verdict.result,'unobservable');assert.equal(t.state.verdict.success,false);assert.equal(t.state.successes,0);assert.equal(t.state.attempts,0,'not counted as a player attempt');assert.equal(t.state.unverified,1);
 assert.match(t.state.verdict.help,/caméra n’a pas vu ton bras/);
 const o=judge('smash',false,{gesture:G('smash',1,{sources:'context'})});assert.equal(o.success,false,'raised arm inferred from context only: not credited');
});
test('0089-G: a source lost AFTER the start pauses the exercise; the open attempt is void; resumes with a rest',()=>{
 const t=createTraining({kind:'forehand'}),lost={fail:'corps non suivi par la caméra',action:'replace-toi'};t.tick(0,{quietSince:0});t.tick(1000,{quietSince:0});
 assert.equal(t.tick(1200,{blocked:lost}),'paused');assert.equal(t.state.phase,'paused');assert.equal(t.state.voided,1);
 assert.equal(t.stroke(G('forehand',1500,{start:1300})),false,'no gesture accepted during a pause');
 assert.equal(t.tick(3000,{blocked:lost}),null);assert.equal(t.tick(3100,{quietSince:0}),'rest');
 assert.equal(t.tick(3100+REST_MS-1,{quietSince:0}),null,'a full rest before the next cue');assert.equal(t.tick(3100+REST_MS,{quietSince:0}),'cue');
 assert.equal(t.state.successes+t.state.attempts,0);
 const w=createTraining({kind:'backhand'});assert.equal(w.tick(0,{quietSince:-5000,blocked:lost}),'paused','no cue while a source is missing, even without a ball');
});
test('0089-G: only a gesture STARTED after the cue counts; undated or late gestures are never credited',()=>{
 const t=createTraining({kind:'forehand'});t.tick(0,{quietSince:0});t.tick(1000,{quietSince:0});
 assert.equal(t.stroke(G('forehand',1200,{start:800})),false,'start 800 < cue 1000 < peak 1200: ignored (review case)');
 assert.equal(t.stroke({label:'forehand',peak:null,start:null,arrival:900,sources:'fusion'}),false,'undated and arrived before the cue');
 assert.equal(t.stroke({label:'forehand',peak:null,start:null,arrival:1400,sources:'fusion',at:1500}),true);t.tick(1500,{});
 assert.equal(t.state.verdict.result,'unobservable');assert.match(t.state.verdict.help,/non daté/);assert.equal(t.state.successes,0);
 t.tick(1500+FEEDBACK_MS,{});const c=1500+FEEDBACK_MS+REST_MS;t.tick(c,{quietSince:0});
 assert.equal(t.stroke(G('forehand',c-50,{start:c-300})),false,'previous episode received late after the new cue');
 t.restart();assert.equal(t.stroke(G('forehand',c+500,{start:c+100})),false,'after Rejouer: no cue yet, nothing credited');
});
test('0089-G: « geste reçu » feedback only for a movement started after the cue',()=>{
 const t=createTraining({kind:'forehand'});t.tick(0,{quietSince:0});t.tick(1000,{quietSince:0});
 t.received({start:900},1100);assert.equal(t.state.received,null);t.received({start:1050},1150);assert.equal(t.state.received,1150);
});
test('0089-G server: training and recordings never mix (PC trace, phone REC, measured trial); nothing is deleted',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp15r-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 await post('/api/trace',{admin,on:true});const a=await post('/api/practice',{admin,action:'start',kind:'forehand',ball:false});
 assert.equal(a.status,409);assert.match(a.body.error,/Enregistrement PC en cours/);assert.equal(app.g.training,undefined);
 // 0090-G: the consented PC trace is non-empty (samples every 33 ms) and its file is written at its stop, BEFORE the training.
 await new Promise(r=>setTimeout(r,150));await post('/api/trace',{admin,on:false});
 const snap=()=>readdirSync(dir).sort().map(f=>[f,readFileSync(join(dir,f),'utf8')]),before=snap();assert.ok(before.length>=1,'consented trace written at its stop');
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'forehand',ball:false})).status,200);
 const tr=await post('/api/trace',{admin,on:true});assert.equal(tr.status,409,'no PC recording while training');assert.match(tr.body.error,/Retour/);
 const tri=await post('/api/trial',{admin,action:'prepare',label:'forehand',hand:'right',mode:'play',profile:'drill',bust:true});assert.equal(tri.status,409,'no measured trial while training');
 const cap=await post('/api/capture',{token,id:'0011223344556677',capture:{}});assert.equal(cap.status,409);assert.match(cap.body.error,/gardé sur le téléphone/);
 assert.deepEqual(snap(),before,'nothing written, changed or deleted during the training');
 await post('/api/practice',{admin,action:'stop'});
});
test('TEMPS RÉEL 0090-G server: phone REC is an explicit state — declared before the first segment, refused during training; consented segments kept and written later',{skip:process.env.npm_lifecycle_event==='test:charge'?false:'temps mural : étape « charge réelle » à part (npm run test:charge), non bloquante et publiée ; assertions migrées sur l’horloge déterministe (même fichier, « horloge simulée »)'},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp152-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),recBeatMs:300});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 const start=()=>post('/api/practice',{admin,action:'start',kind:'forehand',ball:false});
 // REC switched on, no segment uploaded yet: the training is refused all the same (no inference from uploads).
 assert.equal((await post('/api/rec',{token,on:true})).status,200);
 const a=await start();assert.equal(a.status,409);assert.match(a.body.error,/téléphone/);assert.equal(app.g.training,undefined);
 // A consented segment recorded before the training, still queued on the phone (the PC did not answer yet).
 let tt=0;const timers=[],ev={acceleration:{x:1,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.8,z:0},rotationRate:{alpha:0,beta:50,gamma:0},interval:16};
 let online=false,last=null;const r=createRecorder({send:async b=>{if(!online)throw Error('PC injoignable');const x=await post('/api/capture',{token,...b});if(x.status!==200)throw Error(x.body.error);return x.body;},render:s=>{last=s;},clock:()=>tt,later:f=>timers.push(f)});
 r.start();for(let k=0;k<20;k++){tt+=16;r.motion(ev);r.orientation({alpha:1,beta:20,gamma:0});}r.stop();await new Promise(res=>setTimeout(res,0));assert.equal(last.queue,1);
 assert.equal((await post('/api/rec',{token,on:false})).status,200);
 assert.equal((await start()).status,200,'REC declared off → free training allowed');
 const b=await post('/api/rec',{token,on:true});assert.equal(b.status,409,'REC refused during the training, with a visible reason');assert.match(b.body.error,/Retour/);
 online=true;timers.shift()();await new Promise(res=>setTimeout(res,50));
 assert.equal(last.queue,1,'segment refused during the training but KEPT on the phone');assert.match(last.error,/gardé sur le téléphone/);assert.equal(readdirSync(dir).length,0);
 await post('/api/practice',{admin,action:'stop'});timers.shift()();await new Promise(res=>setTimeout(res,100));
 assert.equal(last.queue,0);assert.equal(last.sent,1);assert.equal(readdirSync(dir).length,1,'consented segment written after the training');
 // A REC that stopped beating (phone closed) expires: it never locks the training forever.
 assert.equal((await post('/api/rec',{token,on:true})).status,200);assert.equal((await start()).status,409);
 await new Promise(res=>setTimeout(res,350));assert.equal((await start()).status,200,'stale REC declaration expired');
});
// 0128-G §2 — MIGRATION of the test above (kept as « TEMPS RÉEL » in test:charge). The REC beats run on an injected manual
// clock (declaration limit 300 ms checked at 299 / 300 ms), and the phone queue is awaited through the recorder's own
// signals — the HTTP promise of the upload, then the render it triggers — bounded at 5 s (an explicit failure), never a sleep.
test('0090-G server (horloge simulée): phone REC is an explicit state — declared before the first segment, refused during training; consented segments kept and written later',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp152s-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const clock={t:5_000_000,manual:true,now(){return this.t;}};
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),recBeatMs:300,clock});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>{app.close();app.server.closeAllConnections?.();});
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
 const start=()=>post('/api/practice',{admin,action:'start',kind:'forehand',ball:false});
 assert.equal((await post('/api/rec',{token,on:true})).status,200);
 const a=await start();assert.equal(a.status,409);assert.match(a.body.error,/téléphone/);assert.equal(app.g.training,undefined);
 // Recorder signals: every upload promise is kept; nextRender(pred) resolves on the first render matching pred, or fails at 5 s.
 let tt=0,online=false,last=null,upload=null;const timers=[],waiters=[],ev={acceleration:{x:1,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.8,z:0},rotationRate:{alpha:0,beta:50,gamma:0},interval:16};
 const nextRender=(pred,what)=>new Promise((res,rej)=>{const w={pred,res};waiters.push(w);const to=setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);rej(Error('recorder: no render '+what+' within 5 s'));},5000);w.res=x=>{clearTimeout(to);res(x);};});
 const render=st=>{last=st;for(const w of [...waiters])if(w.pred(st)){waiters.splice(waiters.indexOf(w),1);w.res(st);}};
 const r=createRecorder({send:b=>(upload=(async()=>{if(!online)throw Error('PC injoignable');const x=await post('/api/capture',{token,...b});if(x.status!==200)throw Error(x.body.error);return x.body;})()),render,clock:()=>tt,later:f=>timers.push(f)});
 r.start();for(let k=0;k<20;k++){tt+=16;r.motion(ev);r.orientation({alpha:1,beta:20,gamma:0});}
 let seen=nextRender(st=>!!st.error,'with the offline error');r.stop();await seen;assert.equal(last.queue,1);assert.equal(timers.length,1,'one retry scheduled');
 assert.equal((await post('/api/rec',{token,on:false})).status,200);
 assert.equal((await start()).status,200,'REC declared off → free training allowed');
 const b=await post('/api/rec',{token,on:true});assert.equal(b.status,409,'REC refused during the training, with a visible reason');assert.match(b.body.error,/Retour/);
 online=true;seen=nextRender(st=>/gardé sur le téléphone/.test(st.error??''),'with the refusal');timers.shift()();await upload.catch(()=>{});await seen;
 assert.equal(last.queue,1,'segment refused during the training but KEPT on the phone');assert.match(last.error,/gardé sur le téléphone/);assert.equal(readdirSync(dir).length,0);
 await post('/api/practice',{admin,action:'stop'});seen=nextRender(st=>st.sent===1,'after the upload');timers.shift()();await upload;await seen;
 assert.equal(last.queue,0);assert.equal(last.sent,1);assert.equal(readdirSync(dir).length,1,'consented segment written after the training');
 // A REC that stopped beating (phone closed) expires after exactly recBeatMs on the server clock: fresh at 299, expired at 300.
 const beat=clock.t;assert.equal((await post('/api/rec',{token,on:true})).status,200);assert.equal((await start()).status,409);
 clock.t=beat+299;assert.equal((await start()).status,409,'REC still fresh at 299 ms');
 clock.t=beat+300;assert.equal((await start()).status,200,'stale REC declaration expired at 300 ms');
});
test('engine practice: no coach serve, no coach return, no score; no ball launched without the ball option',()=>{
 const g=room();bodyPosition(g,0,1000,{depth:0});g.serve=1;g.training={kind:'forehand',ball:false,last:null};tick(g,.016,1010);assert.equal(g.phase,'ready','coach waits');
 assert.equal(swingResult(g,0,1020).reason,'practice_no_ball');assert.equal(g.phase,'ready');
 g.training.ball=true;g.serve=0;assert.equal(swingResult(g,0,1300).reason,'serve');const before=[...g.score];
 for(let t=1310;t<9000&&g.phase==='playing';t+=16){bodyPosition(g,0,t,{depth:0});tick(g,.016,t);}
 assert.equal(g.phase,'ready');assert.deepEqual(g.score,before,'training points never change the score');assert.notEqual(g.training.last,null);
 reset(g);assert.equal(g.training,undefined,'a new game ends the training');
 const m=room();bodyPosition(m,0,1000,{depth:0});tick(m,.016,1010);if(m.serve===1)assert.equal(m.phase,'playing','normal match unchanged: the coach serves');
});
test('engine practice: the smash lob reaches the player line descending at hitting height',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp15-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});await post('/api/join',{name:'Ludo',pin:'123456'});
 assert.equal((await post('/api/practice',{action:'start',kind:'smash',ball:true})).status,403,'host PC only');
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'lob',ball:true})).status,400);
 assert.equal((await post('/api/practice',{admin,action:'start',kind:'smash',ball:true})).status,200);
 assert.equal((await post('/api/practice',{admin,action:'feed',aim:0})).status,409,'body not tracked: explained refusal');
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 assert.equal((await post('/api/practice',{admin,action:'feed',aim:0})).status,200);const g=app.g;assert.equal(g.phase,'playing');
 const line=roomLine(g,0);let best=null;
 for(let k=0;k<400&&g.phase==='playing';k++){const b=g.ball,x0=b.x;g.body.at=performance.now();tick(g,1/120,performance.now());if(x0>line&&g.ball.x<=line){best={z:g.ball.z,vz:g.ball.vz,w:strikeWindow(g,0)};break;}}
 assert.ok(best,'reached the player line');assert.ok(Math.abs(best.z-LOB_Z)<6&&best.vz<0,JSON.stringify(best));assert.equal(best.w.inHeight,true);
 assert.equal((await post('/api/practice',{admin,action:'stop'})).status,200);assert.equal(app.g.training,undefined);
});
