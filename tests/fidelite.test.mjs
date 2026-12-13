import test from 'node:test';
import assert from 'node:assert/strict';
import {createCapture,append} from '../public/capture.js';
import {series,mesurer} from '../scripts/fidelite-pose.mjs';

test('Fidélité G1 : sur une oscillation lente synthétique, amplitude conservée et retard mesuré, borné',()=>{
  const c=createCapture({label:'play',durationMs:5000});
  for(let t=0;t<=4000;t+=20)append(c,'orientation',{alpha:0,beta:20,gamma:30*Math.sin(2*Math.PI*t/1000),absolute:false},t);
  const m=mesurer(series(c));
  assert.ok(m.amplitudeA>.85&&m.amplitudeA<1.05,'amplitude '+m.amplitudeA);
  assert.ok(m.retardMs>0&&m.retardMs<=100,'retard '+m.retardMs);
  assert.ok(m.saturation<.05,'enveloppe '+m.saturation);
});
