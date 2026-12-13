import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createCapture,append} from '../public/capture.js';
import {createApp} from '../server.mjs';

test('C8 : envoi d\'une capture au PC, réservé à un joueur connecté, validé et rangé dans captures/',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'captures-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const app=createApp({pin:'123456',captures:pathToFileURL(dir+'/')});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;const post=(d,type='application/json')=>fetch(base+'/api/capture',{method:'POST',headers:{'content-type':type},body:typeof d==='string'?d:JSON.stringify(d)});
  const c=createCapture({label:'backhand'});append(c,'marker',{marker:'start'},0);append(c,'motion',{acceleration:{x:1,y:2,z:3},rotationRate:{alpha:0,beta:200,gamma:0},interval:16},16);
  assert.equal((await post({token:'faux',capture:c})).status,403);
  const {token}=await (await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'123456',name:'A'})})).json();
  assert.equal((await post({token,capture:{...c,label:'triche'}})).status,400);
  assert.equal((await post('x'.repeat(4_100_000))).status,413);
  assert.equal((await post({token,capture:c},'text/plain')).status,415);
  const r=await post({token,capture:c});assert.equal(r.status,200);const d=await r.json();
  assert.match(d.file,/^backhand-\d{8}-\d{6}-[0-9a-f]{16}\.json$/);assert.equal(d.events,2);
  assert.deepEqual(readdirSync(dir),[d.file]);assert.deepEqual(JSON.parse(readFileSync(join(dir,d.file),'utf8')),c);
  assert.deepEqual(app.g.players,['A',null],'la capture ne modifie pas la partie');
});

test('C8 : le dossier captures/ est exclu de Git',()=>{
  assert.match(execFileSync('git',['check-ignore','captures/forehand-x.json'],{cwd:new URL('..',import.meta.url)}).toString(),/captures\/forehand-x\.json/);
});
