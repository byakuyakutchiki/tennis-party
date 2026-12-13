import test from 'node:test';
import assert from 'node:assert/strict';
import {createSwingGate} from '../public/swing-gate.js';
const loud={active:true,quiet:false,power:.8},quiet={active:false,quiet:true,power:0};
test('candidate rejects isolated spike, emits only once until sustained quiet',()=>{
 const g=createSwingGate();
 assert.equal(g.update(loud,0),null);assert.equal(g.update(quiet,16),null);
 assert.equal(g.update(loud,32),null);assert.equal(g.update(loud,48),null);
 assert.deepEqual(g.update(loud,64),{power:.8});assert.equal(g.update(loud,80),null);
 g.update(quiet,96);g.update(quiet,128);g.update(loud,144);assert.equal(g.update(loud,176),null);
 for(const t of [192,208,224,240,256,272])g.update(quiet,t);
 g.update(loud,288);assert.deepEqual(g.update(loud,320),{power:.8});
});
test('candidate refuses duplicate times and resets after hiatus until quiet',()=>{
 const g=createSwingGate();g.update(loud,0);assert.equal(g.update(loud,0),null);assert.equal(g.update(loud,200),null);assert.equal(g.update(loud,232),null);
 g.reset();g.update(loud,300);assert.deepEqual(g.update(loud,332),{power:.8});
});
