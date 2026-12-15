import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrials} from '../trial.mjs';
import {createCapture,append,validate} from '../public/capture.js';
import {frame,JOINTS,createBodyRecorder,validateBody} from '../public/body-rec.js';
import {createRecorder} from '../public/rec.js';
import {createApp} from '../server.mjs';
import {charger,auditer} from '../scripts/audit-synchro.mjs';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const landmarks=()=>Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
const motion={rotationRate:{alpha:10,beta:0,gamma:0},acceleration:{x:1,y:0,z:0}};
const orientation={alpha:0,beta:0,gamma:0};
const ids=()=>{let n=0;return ()=> (++n).toString(16).padStart(16,'0');};
function phone(id,from,to,label='smash',hand='left',valid=true){
 const c=createCapture({label,hand,durationMs:10000});c.trialId=id;c.clock={origin:from,offset:0,rtt:4};
 for(let ts=from;ts<=to;ts+=30){append(c,'motion',valid?motion:{},ts-from);append(c,'orientation',orientation,ts-from);}
 return c;
}
function body(id,from,to,hand='left'){
 return {schema:1,kind:'body',hand,trialId:id,joints:JOINTS,durationMs:10000,clock:{origin:from,offset:0,rtt:1},calibration:null,markers:[],frames:Array.from({length:Math.floor((to-from)/30)+1},(_,i)=>frame(i*30,landmarks(),null))};
}
function game(id,from,to){return Array.from({length:Math.floor((to-from)/30)+1},(_,i)=>({t:from+i*30,trialId:id}));}
function setup(){
 let now=1000;const written=[],nextId=ids();
 const t=createTrials({clock:()=>now,id:nextId,write:(prefix,id,data)=>{written.push(data);return prefix+'-'+id+'.json';}});
 const tr=t.prepare({label:'smash',hand:'left',slot:0,serial:9});
 return {t,id:tr.id,written,at:n=>now=n};
}
const pre=(x)=>{x.at(2000);x.t.phone(phone(x.id,1100,1950),'p',9);x.t.body(body(x.id,1100,1950),'b');x.t.game(game(x.id,1100,1950),'g');};
test('M1: same attempt, valid samples, overlap and ownership required; stale and mismatched data cannot unlock',()=>{
 const x=setup(),{t,id}=x;x.at(2000);
 t.phone(phone(id,1100,1950),'p',8);
 t.phone(phone('0000000000000999',1100,1950),'old',9);
 t.body(body(id,1100,1950,'right'),'wrong');
 t.game(game(id,1100,1950),'g');
 assert.equal(t.view().ready,false);assert.throws(()=>t.start(id));
 t.phone(phone(id,1100,1950,'smash','left',false),'null-motion',9);
 t.body(body(id,1100,1950),'b');
 assert.equal(t.view().ready,false);t.phone(phone(id,1100,1950),'p',9);
 assert.equal(t.view().ready,true);
 const n=t.view().counts.motion;t.phone(phone(id,1100,1950),'p',9);assert.equal(t.view().counts.motion,n);
 x.at(7000);assert.equal(t.view().ready,false);
 assert.equal(t.player(8),null);assert.equal(t.player(9).id,id);
});
test('M1: attempts persist before swing, and no-swing with four streams is complete independently of recognition',()=>{
 const x=setup();pre(x);assert.equal(x.written[0].status,'preflight');assert.equal(x.t.start(x.id).phase,'countdown');
 // Exercise phases are server timed. Feed overlapping captured data incrementally.
 let previous=2010;
 for(let now=2800;now<=12200;now+=800){x.at(now);x.t.phone(phone(x.id,previous,now-10),'p'+now,9);x.t.body(body(x.id,previous,now-10),'b'+now);x.t.game(game(x.id,previous,now-10),'g'+now);previous=now;}
 x.at(20000);const result=x.t.view();assert.equal(result.phase,'complete');assert.equal(result.result.swings,0);assert.ok(result.result.coverageMs>=3600);assert.equal(x.written.length,2);
 assert.throws(()=>x.t.start(x.id));
});
test('M1: disappearance during hit cannot be masked by countdown coverage; cancellation stays explicit',()=>{
 const x=setup();pre(x);x.t.start(x.id);
 let previous=2010;
 for(let now=2800;now<=12200;now+=800){x.at(now);x.t.phone(phone(x.id,previous,now-10),'p'+now,9);if(previous<9000||previous>10300)x.t.body(body(x.id,previous,now-10),'b'+now);x.t.game(game(x.id,previous,now-10),'g'+now);previous=now;}
 x.at(20000);assert.equal(x.t.view().phase,'incomplete');
 const y=setup();pre(y);y.t.cancel(y.id);assert.equal(y.written.at(-1).status,'cancelled');assert.equal(y.t.view().ready,false);
});
test('M1: recorders cut metadata before/after attempt and preserve old schema and unique swing request',async()=>{
 let now=0,tr=null;const sent=[],bs=[];const rid='1234567890abcdef';
 const r=createRecorder({clock:()=>now,trial:()=>tr,timebase:()=>({offset:0,rtt:5}),render(){},send:async b=>{sent.push(b.capture);return {complete:true};}});
 const b=createBodyRecorder({clock:()=>now,timebase:()=>({offset:0,rtt:3}),meta:()=>({hand:tr?.hand??'right',trialId:tr?.id,calibration:null}),render(){},send:async d=>{bs.push(d.capture);return {};}});
 r.start();b.start();now=10;r.motion(motion);b.add(now,landmarks(),null);
 tr={id:'0000000000000001',hand:'left',label:'smash'};now=20;r.cut();b.cut();
 now=30;r.motion(motion);r.orientation(orientation);r.mark('envoi',rid);b.add(now,landmarks(),null);
 now=40;r.stop();b.stop();await new Promise(r=>setTimeout(r,20));
 assert.equal(sent[0].trialId,undefined);assert.equal(bs[0].trialId,undefined);
 assert.equal(validate(sent[1]).trialId,tr.id);assert.equal(sent[1].label,'smash');assert.equal(sent[1].hand,'left');assert.equal(sent[1].events.find(e=>e.info==='envoi').requestId,rid);
 assert.equal(validateBody(bs[1]).trialId,tr.id);
});
test('M1: audit correlates request ID, not nearest time, and includes failed/zero-swing attempts',()=>{
 const rid='1234567890abcdef',id='0000000000000001';
 const p=phone(id,1000,1900);p.events.push({kind:'marker',marker:'swing',t:900,info:'envoi',requestId:rid});
 const data=charger([{name:'smash-file',data:p},{name:'game-file',data:{samples:[],events:[{kind:'swing',t:1901,requestId:'0000000000000002',reason:'too_far'},{kind:'swing',t:1903,requestId:rid,clientTrialId:id,reason:'return',slot:0,before:{b:[213,270,0,0]}}]}},{name:'trial-1',data:{trialId:id,status:'preflight',label:'smash'}},{name:'trial-2',data:{trialId:id,status:'complete',swings:1,coverageMs:4000}}]);
 const a=auditer(data);assert.equal(a.controleSynchro.apparies,1);assert.equal(a.gestes.detail[0].resultat,'return');assert.equal(a.gestes.detail[0].distanceProfondeurPxArrivee,113);assert.equal(a.essais[0].statut,'complete');
});
test('M1 HTTP: local admin only, preflight blocks, request ID and before-ball state reach durable trace',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'m1-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://127.0.0.1:'+app.server.address().port,post=(p,d,headers={})=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(d)});
 const {admin}=await (await fetch(url+'/api/host')).json();
 await post('/api/reset',{admin,mode:'solo'});const j=await (await post('/api/join',{pin:'123456',name:'J'})).json();
 assert.equal((await post('/api/trial',{admin,action:'prepare',label:'smash',hand:'left'})).status,409);
 await post('/api/trace',{on:true,admin});
 assert.equal(await new Promise((ok,ko)=>{const req=http.request(url+'/api/trial',{method:'POST',headers:{Host:'remote.invalid','Content-Type':'application/json'}},res=>{res.resume();ok(res.statusCode);});req.on('error',ko);req.end(JSON.stringify({admin,action:'prepare',label:'smash',hand:'left'}));}),403);
 assert.equal((await post('/api/trial',{admin:'bad',action:'status'})).status,403);
 const {trial}=await (await post('/api/trial',{admin,action:'prepare',label:'smash',hand:'left'})).json();assert.ok(trial.id);
 assert.equal((await post('/api/trial',{admin,action:'start',trialId:trial.id})).status,409);
 assert.equal((await post('/api/trial-phone',{token:'bad'})).status,403);
 assert.equal((await (await post('/api/trial-phone',{token:j.token})).json()).trial.id,trial.id);
 // No proof if sources only historically present. Verify actual same-ID uploads plus a flushed game segment.
 const start=performance.now();await new Promise(r=>setTimeout(r,1000));const end=performance.now()-20;
 assert.equal((await post('/api/capture',{token:j.token,id:'0000000000000011',capture:phone(trial.id,start,end)})).status,200);
 assert.equal((await post('/api/body-capture',{admin,id:'0000000000000012',capture:body(trial.id,start,end)})).status,200);
 assert.equal((await post('/api/trial',{admin,action:'start',trialId:trial.id})).status,409);
 await new Promise(r=>setTimeout(r,1200));
 const s=await (await post('/api/trial',{admin,action:'start',trialId:trial.id})).json();assert.equal(s.trial?.phase,'countdown');
 const rid='1234567890abcdef';const result=await (await post('/api/swing',{token:j.token,requestId:rid,trialId:trial.id})).json();assert.equal(result.reason,'serve');
 await post('/api/trace',{on:false,admin});
 const data=readdirSync(dir).filter(f=>f.startsWith('game-')).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8')));
 const event=data.flatMap(x=>x.events).find(x=>x.requestId===rid);assert.equal(event.clientTrialId,trial.id);assert.equal(event.before.ph,'ready');assert.equal(event.reason,'serve');
 assert.equal((await (await post('/api/trial',{admin,action:'status'})).json()).trial.phase,'cancelled');
});
test('M1.1: collection-only requests never mutate match, including late requests, while normal match resumes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'m11-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://127.0.0.1:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 const {admin}=await (await fetch(url+'/api/host')).json();await post('/api/reset',{admin,mode:'solo'});
 const j=await (await post('/api/join',{pin:'123456',name:'J'})).json();await post('/api/trace',{on:true,admin});
 assert.equal((await post('/api/trial',{admin,action:'prepare',label:'rest',hand:'right',mode:'invalid'})).status,400);
 const {trial}=await (await post('/api/trial',{admin,action:'prepare',label:'rest',hand:'right',mode:'collect'})).json();
 assert.equal(trial.mode,'collect');const phoneTrial=(await (await post('/api/trial-phone',{token:j.token})).json()).trial;assert.equal(phoneTrial.mode,'collect');
 const state=()=>JSON.stringify([app.g.phase,app.g.ball,app.g.score,app.g.lastHit,app.g.strokes,app.g.inputs]);
 const before=state(),rid='1111111111111111';
 const r=await (await post('/api/swing',{token:j.token,requestId:rid,trialId:trial.id})).json();assert.equal(r.reason,'recorded');assert.equal(r.applied,false);assert.equal(r.hit,false);assert.equal(state(),before);
 // The playing phone may have not polled trial metadata yet. Still no match action.
 assert.equal((await (await post('/api/swing',{token:j.token})).json()).reason,'recorded');assert.equal(state(),before);
 await post('/api/trial',{admin,action:'cancel',trialId:trial.id});
 const late=await (await post('/api/swing',{token:j.token,trialId:trial.id})).json();assert.equal(late.reason,'recorded');assert.equal(state(),before);
 const normal=await (await post('/api/swing',{token:j.token})).json();assert.equal(normal.reason,'serve');assert.equal(normal.applied,undefined);assert.equal(app.g.phase,'playing');
 await post('/api/trace',{on:false,admin});
 const data=readdirSync(dir).filter(f=>f.startsWith('game-')).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8')));
 const event=data.flatMap(x=>x.events).find(x=>x.requestId===rid);assert.equal(event.applied,false);assert.equal(event.trialMode,'collect');assert.equal(event.before.ph,'ready');assert.equal(event.window.status,'inactive');
});
test('M1.1: T0 window on actual server reports signed early/late depth before unchanged swing decision',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'m11-t0-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://127.0.0.1:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 assert.equal((await fetch(url+'/strike-window.js')).status,200);
 const {admin}=await (await fetch(url+'/api/host')).json();
 await post('/api/reset',{admin,mode:'solo'});const j=await (await post('/api/join',{pin:'123456',name:'J'})).json();await post('/api/trace',{on:true,admin});
 app.g.phase='playing';app.g.ball={x:300,y:270,vx:-400,vy:0};app.g.paddles=[270,270];
 const r=await (await post('/api/swing',{token:j.token})).json();assert.equal(r.reason,'too_far');assert.equal(r.window.status,'early');assert.ok(r.window.etaMs>0);
 await post('/api/trace',{on:false,admin});
 const files=readdirSync(dir).filter(f=>f.startsWith('game-')).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8')));
 const e=files.flatMap(x=>x.events).find(e=>e.kind==='swing');assert.equal(e.window.status,'early');assert.equal(e.before.b[0]-100,Math.round(e.window.depth*10)/10);
});
test('M1.1: collection-only is counted separately from rejected game shots in audit',()=>{
 const rid='fedcba0987654321',id='0000000000000001';
 const p=phone(id,1000,1900);p.events.push({kind:'marker',marker:'swing',t:900,info:'envoi',requestId:rid});
 const data=charger([{name:'smash-file',data:p},{name:'game-file',data:{samples:[],events:[{kind:'swing',t:1902,requestId:rid,clientTrialId:id,reason:'recorded',applied:false,window:{status:'inactive',depth:380,etaMs:null}}]}}]);
 const a=auditer(data);assert.equal(a.gestes.parEtiquette.smash.collecteesSansJeu,1);assert.equal(a.gestes.parEtiquette.smash.refuses,0);assert.equal(a.gestes.detail[0].zoneFrappe,'inactive');assert.equal(a.gestes.detail[0].appliquee,false);
});
