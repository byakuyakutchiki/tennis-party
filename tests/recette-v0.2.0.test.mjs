import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newGame,reset,pose,tick} from '../engine.mjs';
import {postureOk} from '../public/motion.js';
import {createApp} from '../server.mjs';

test('C3 : un bouton tactile règle la visée sans couper le suivi automatique de la balle',()=>{
  const g=newGame();g.players=['A','B'];reset(g);g.phase='playing';g.ball={x:300,y:150,vx:-400,vy:0};
  assert.equal(pose(g,0,1,40,'touch'),true);assert.equal(g.targets[0],null);assert.equal(g.poses[0].angle,40);
  for(let k=0;k<10;k++){tick(g,.03);g.ball.x=300;g.ball.y=150;}
  assert.ok(Math.abs(g.paddles[0]-150)<5,'la raquette rejoint la balle (y=150), pas la position fixe du bouton (y=485)');
  assert.equal(pose(g,0,1,0,'motion'),true);assert.equal(g.targets[0],485);
});

test('C4 : centrage refusé téléphone tenu vertical',()=>{
  assert.equal(postureOk({beta:20,gamma:0}),true);assert.equal(postureOk({beta:-60,gamma:10}),true);
  assert.equal(postureOk({beta:88,gamma:0}),false);assert.equal(postureOk({beta:-120,gamma:0}),false);assert.equal(postureOk(null),false);
});

test('C5 : la TV n\'ouvre aucune boîte de dialogue bloquante',()=>{
  assert.doesNotMatch(readFileSync(new URL('../public/screen.js',import.meta.url),'utf8'),/\balert\(/);
});

test('C6 : en solo, la deuxième manette reçoit un message exact',async t=>{
  const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;const post=(p,d)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});
  const host=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin:host.admin,mode:'solo'});
  assert.equal((await post('/api/join',{pin:'123456',name:'A'})).status,200);
  const r=await post('/api/join',{pin:'123456',name:'B'});assert.equal(r.status,409);assert.match((await r.json()).error,/solo/);
});
