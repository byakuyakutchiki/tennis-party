import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,reset,pose,tick,setPlacement,bodyPosition,lateralTarget,intercept,swingResult} from '../engine.mjs';
import {calibrateAxis,bodyAxis,pelvis,createBodyTracker} from '../public/body.js';
import {createApp} from '../server.mjs';
function game(){const g=newGame();g.players=['Joueur','IA'];g.mode='solo';g.aiSlot=1;reset(g);return g;}
function points(x,visibility=1){const p=Array(33).fill(null);p[23]={x:x-.025,y:.6,visibility};p[24]={x:x+.025,y:.6,visibility};return p;}
test('camera: mirrored and nonmirrored calibration yield same player-relative sign',()=>{
 for(const [l,r] of [[.7,.3],[.3,.7]]){const c=calibrateAxis(.5,l,r);assert.equal(bodyAxis(l,c),-1);assert.equal(bodyAxis(r,c),1);assert.equal(bodyAxis(.5,c),0);assert.equal(bodyAxis(.505,c),0);}
 assert.throws(()=>calibrateAxis(.5,.51,.7));assert.equal(lateralTarget(0,1),485);assert.equal(lateralTarget(1,1),55);
});
test('camera: only pelvis moves position; wrists do not, and low confidence invalidates tracking',()=>{
 const tr=createBodyTracker();tr.calibrate(.5,.7,.3);const p=points(.5);p[15]={x:.1,y:.3,visibility:1};assert.equal(tr.update(p,0).position,0);p[15].x=.9;assert.equal(tr.update(p,20).position,0);
 assert.ok(tr.update(points(.65),40).position<0);assert.equal(tr.update(points(.65,.2),60),null);assert.equal(pelvis(null),null);assert.equal(tr.update(points(.3),500).position,1);
});
test('assist: rotation is separate from movement, anticipates incoming ball, holds outbound',()=>{
 const g=game();setPlacement(g,'assist');pose(g,0,1,80,'motion');assert.equal(g.targets[0],null);assert.equal(g.poses[0].angle,80);tick(g,.03,1000);assert.equal(g.paddles[0],270);
 g.phase='playing';g.ball={x:500,y:150,vx:-400,vy:0};assert.equal(intercept(g,0),150);tick(g,.03,1100);assert.ok(g.paddles[0]<270);const y=g.paddles[0];g.ball.vx=400;tick(g,.03,1200);assert.equal(g.paddles[0],y);
 setPlacement(g,'tilt');pose(g,0,1,0,'motion');assert.equal(g.targets[0],485);
});
test('camera: control only with fresh data, never from wrist; stale reverts to assist',()=>{
 const g=game();assert.equal(setPlacement(g,'camera'),true);assert.equal(bodyPosition(g,-1,1000),true);pose(g,0,1,60,'motion');tick(g,.04,1010);assert.ok(g.paddles[0]<270);assert.equal(g.targets[0],null);
 g.phase='playing';g.ball={x:500,y:400,vx:-400,vy:0};const y=g.paddles[0];tick(g,.04,1400);assert.equal(g.body,null);assert.ok(g.paddles[0]>y);assert.equal(bodyPosition(g,2,1401),false);
 g.mode='multi';assert.equal(setPlacement(g,'camera'),false);
});
test('a refused stroke does not consume server valid-hit cooldown',()=>{
 const g=game();g.phase='playing';g.ball={x:400,y:270,vx:-420,vy:0};assert.equal(swingResult(g,0,1000).reason,'too_far');g.ball.x=110;assert.equal(swingResult(g,0,1050).reason,'return');assert.equal(swingResult(g,0,1100).reason,'cooldown');
});
test('host-only placement API, camera lab and narrow vision asset path',async t=>{
 const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const url='http://127.0.0.1:'+app.server.address().port,post=(p,d)=>fetch(url+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 const host=await (await fetch(url+'/api/host')).json();assert.equal((await post('/api/placement',{admin:'bad',mode:'assist'})).status,403);
 assert.equal((await post('/api/placement',{admin:host.admin,mode:'camera'})).status,400);
 await post('/api/reset',{admin:host.admin,mode:'solo'});assert.equal(app.g.placement,'assist');await post('/api/join',{pin:'123456',name:'J'});
 assert.equal((await post('/api/placement',{admin:host.admin,mode:'camera'})).status,200);
 assert.equal((await post('/api/body',{admin:'bad',position:1})).status,403);
 assert.equal((await post('/api/body',{admin:host.admin,position:1})).status,200);
 assert.equal((await post('/api/body',{admin:host.admin,lost:true})).status,200);assert.equal(app.g.body,null);
 assert.equal((await fetch(url+'/camera')).status,200);assert.equal((await fetch(url+'/vision/not-allowed.js')).status,404);
});
