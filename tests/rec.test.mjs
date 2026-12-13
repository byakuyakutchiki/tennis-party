import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRecorder,SEGMENT_MS} from '../public/rec.js';
import {createCapture,append,validate} from '../public/capture.js';
import {createApp} from '../server.mjs';

const ev={acceleration:{x:1,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.8,z:0},rotationRate:{alpha:0,beta:50,gamma:0},interval:16};
function harness(send){let t=0;const timers=[],renders=[];const r=createRecorder({send,render:s=>renders.push(s),clock:()=>t,later:(f)=>timers.push(f)});
  return {r,renders,timers,advance:ms=>{t+=ms;},flushAsync:()=>new Promise(res=>setTimeout(res,0))};}

test('C9 : segments de 10 s, flux et marqueurs, rien sans REC',async()=>{
  const sent=[];const h=harness(async b=>{validate(b.capture);sent.push(b);return {file:'f',motion:1,orientation:1,complete:true};});
  h.r.motion(ev);assert.equal(h.r.state().seg,null,'aucun enregistrement avant REC');
  h.r.start();for(let i=0;i<700;i++){h.advance(16);h.r.motion(ev);h.r.orientation({alpha:1,beta:20,gamma:0});if(i===100)h.r.mark('return');}
  await h.flushAsync();assert.equal(sent.length,1,'un segment complet de 10 s envoyé');
  const c=sent[0].capture;assert.equal(c.label,'play');assert.ok(c.events.some(e=>e.marker==='swing'&&e.info==='return'));assert.match(sent[0].id,/^[0-9a-f]{16}$/);
  h.r.stop();await h.flushAsync();assert.equal(sent.length,2,'le segment partiel est envoyé à l\'arrêt');assert.equal(h.renders.at(-1).sent,2);
});

test('C9 : échec réseau → segment conservé, renvoyé avec le même id, compté une seule fois',async()=>{
  let fail=true;const ids=[];const h=harness(async b=>{ids.push(b.id);if(fail)throw Error('PC injoignable');return {file:'f',motion:5,orientation:5,complete:true};});
  h.r.start();h.advance(16);h.r.motion(ev);h.r.orientation({alpha:1,beta:2,gamma:3});h.r.stop();await h.flushAsync();
  assert.equal(h.renders.at(-1).error,'PC injoignable');assert.equal(h.renders.at(-1).queue,1);assert.equal(h.timers.length,1,'un seul nouvel essai programmé');
  fail=false;h.timers[0]();await h.flushAsync();assert.equal(ids[0],ids[1]);assert.equal(h.renders.at(-1).sent,1);assert.equal(h.renders.at(-1).queue,0);assert.equal(h.renders.at(-1).error,null);
});

test('C9 : serveur — même id renvoyé = pas de doublon ; flux manquant signalé incomplet ; compteur TV',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cap-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const app=createApp({pin:'123456',captures:pathToFileURL(dir+'/')});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port,post=(p,d)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}).then(r=>r.json());
  const {token}=await post('/api/join',{pin:'123456',name:'A'});
  const c=createCapture({label:'play',durationMs:SEGMENT_MS});append(c,'marker',{marker:'start'},0);append(c,'motion',ev,16);append(c,'marker',{marker:'swing',info:'return'},20);
  const a=await post('/api/capture',{token,id:'0123456789abcdef',capture:c});assert.equal(a.complete,false,'pas d\'orientation → incomplet');
  const b=await post('/api/capture',{token,id:'0123456789abcdef',capture:c});assert.equal(b.duplicate,true);assert.equal(readdirSync(dir).length,1);
  assert.equal(app.g.captureLog.count,1);assert.equal(app.g.captureLog.complete,0);
});
