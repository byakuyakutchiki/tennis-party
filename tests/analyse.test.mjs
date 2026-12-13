import test from 'node:test';
import assert from 'node:assert/strict';
import {createCapture,append} from '../public/capture.js';
import {analyse,rapport} from '../scripts/analyser-captures.mjs';

// Trace synthétique (pas une donnée réelle) : 1 s à 50 Hz, un pic de rotation sur gamma négatif à t=500 ms,
// et un basculement d'Euler simulé (gamma 85 → -85) à t=600 ms.
function trace(label){const c=createCapture({label,durationMs:1000});
  for(let t=0;t<=1000;t+=20){const pic=Math.max(0,400-Math.abs(t-500)*4);
    append(c,'orientation',{alpha:null,beta:30,gamma:t===600?-85:t===580?85:0,absolute:false},t);
    append(c,'motion',{acceleration:{x:pic/40,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.8,z:0},rotationRate:{alpha:5,beta:10,gamma:-pic},interval:20},t);}
  return c;}

test('Analyse G0 : cadence, valeurs nulles, sauts d\'Euler, pic et axe dominant',()=>{
  const a=analyse(trace('backhand'));
  assert.equal(Math.round(a.hzMotion),50);assert.equal(a.nulls.alpha,1);assert.equal(a.nulls.rotation,0);
  assert.equal(a.sauts,3,'0→85, 85→-85 puis -85→0');assert.equal(a.axePic,'-gamma');assert.ok(a.picRotation>=400);
  assert.equal(a.dureeActiveMs,100,'t=460…540 au-dessus de 240 °/s');assert.equal(a.betaDepart,30);
});

test('Analyse G0 : le rapport ne contient que des agrégats par classe',()=>{
  const r=rapport([analyse(trace('backhand')),analyse(trace('forehand'))]);
  assert.match(r,/\| backhand \| 1 \|/);assert.match(r,/\| forehand \| 1 \|/);assert.doesNotMatch(r,/"events"/);
});
