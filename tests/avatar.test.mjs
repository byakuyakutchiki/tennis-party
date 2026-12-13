import test from 'node:test';
import assert from 'node:assert/strict';
import {courtPoint,armTarget,strokeProgress,drawCourt,drawNet,drawAvatar,drawBall,ballHeight} from '../public/avatar.js';
import {armCue,calibrateAxis} from '../public/body.js';
import {newGame,reset,setPlacement,bodyPosition,pose,swingResult,snapshot,tick} from '../engine.mjs';
test('P0 camera perspective: player 1 right maps right on TV, near is larger than far',()=>{
 assert.ok(courtPoint(100,485).x>courtPoint(100,270).x);assert.ok(courtPoint(100,55).x<480);
 assert.ok(courtPoint(100,270).y>courtPoint(860,270).y);assert.ok(courtPoint(100,270).scale>courtPoint(860,270).scale);
 assert.equal(armTarget(0,'right',1,0),.7);assert.equal(armTarget(0,'right',1,1),-.7);
 assert.equal(strokeProgress(0),0);assert.equal(strokeProgress(440),null);
});
test('P0 arm cue is calibrated and rejects untracked shoulders/wrist',()=>{
 const points=Array(33).fill(null);const pt=x=>({x,y:.5,visibility:1});points[11]=pt(.6);points[12]=pt(.4);points[16]=pt(.3);points[15]=pt(.7);
 const cal=calibrateAxis(.5,.7,.3);assert.equal(armCue(points,cal,'right'),1);assert.equal(armCue(points,cal,'left'),-1);points[16].visibility=.1;assert.equal(armCue(points,cal,'right'),null);
});
test('P0 only accepted strikes animate; pose updates preserve stroke event; camera cue expires',()=>{
 const g=newGame();g.mode='solo';g.players=['J','Coach'];g.aiSlot=1;reset(g);
 assert.equal(setPlacement(g,'camera'),true);bodyPosition(g,.3,1000,{hand:'left',arm:-.5});
 assert.deepEqual(snapshot(g).bodyCue,{hand:'left',arm:-.5});assert.equal(swingResult(g,0,1000).reason,'serve');const e=g.strokes[0];assert.equal(e.kind,'serve');
 pose(g,0,.8,20,'motion');assert.equal(g.strokes[0],e);assert.equal(swingResult(g,0,1200).reason,'other_turn');assert.equal(g.strokes[0],e);
 tick(g,.01,1400);assert.equal(snapshot(g).bodyCue,null);reset(g);assert.equal(g.strokes[0],null);
});
test('P0 renderer runs without nonfinite canvas coordinates',()=>{
 const ctx=new Proxy({}, {get(t,k){if(k==='createLinearGradient')return ()=>({addColorStop(){}});return (...args)=>{for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));};},set(){return true;}});
 drawCourt(ctx);drawNet(ctx);drawAvatar(ctx,{i:0,lateral:55,angle:-90,hand:'left',cameraArm:-1,strokeAge:160});drawAvatar(ctx,{i:1,lateral:485,angle:90});drawBall(ctx,{x:480,y:270});
});
test('P0 ball is drawn at racket height at both baselines and higher over the net (visual only)',()=>{
 assert.equal(ballHeight(100),40);assert.ok(Math.abs(ballHeight(860)-40)<1e-9);assert.ok(ballHeight(480)>ballHeight(200));assert.equal(ballHeight(0),40);assert.ok(Math.abs(ballHeight(960)-40)<1e-9);
});
