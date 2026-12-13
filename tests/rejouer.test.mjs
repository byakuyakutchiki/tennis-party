import test from 'node:test';
import assert from 'node:assert/strict';
import {createCapture,append} from '../public/capture.js';
import {rejouer,createPoseTracker} from '../scripts/rejouer-pose.mjs';

test('Rejeu de pose : la référence v0.2.0 saute quand gamma bascule (trace synthétique)',()=>{
  const c=createCapture({label:'play',durationMs:1000});
  [[0,30,0],[20,30,10],[40,30,85],[60,30,-85],[80,30,-80]].forEach(([t,beta,gamma])=>append(c,'orientation',{alpha:0,beta,gamma,absolute:false},t));
  const r=rejouer(c,createPoseTracker);assert.equal(r.poses,5);assert.equal(r.sauts,2,'10→85 (75°) puis 85→-85');
});

test('Rejeu de pose : un suivi qui lisse ne compte aucun saut',()=>{
  const c=createCapture({label:'play',durationMs:1000});for(let t=0;t<=400;t+=20)append(c,'orientation',{alpha:0,beta:30,gamma:t/20,absolute:false},t);
  assert.equal(rejouer(c,createPoseTracker).sauts,0);
});
