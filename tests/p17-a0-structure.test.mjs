// A0-physique (contrat 0131-C amendé par 0132-G §1) — STRUCTURAL test, the only one red before the extraction: the ball
// flight of the three mapped blocks lives in public/ball-physics.js only. Scope limited to those blocks: the inverse
// launch law (launchRoom), the server epoch predictor, the arcade engine, view-time and the tests are NOT targeted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const body=(src,head)=>{const i=src.indexOf(head);assert.ok(i>=0,head);return src.slice(i,src.indexOf('\n}',i));};

test('A0 structure: public/ball-physics.js holds the constants, the closed-form flight and the sub-step integrator', async ()=>{
 assert.ok(existsSync(new URL('../public/ball-physics.js',import.meta.url)),'public/ball-physics.js is missing');
 const M=await import('../public/ball-physics.js');
 for(const k of ['GRAVITY','NET_HEIGHT','NET_X','SUBSTEP_HZ','flight','advance'])assert.ok(k in M,k);
 const defs=readdirSync(new URL('../public/',import.meta.url)).filter(f=>f.endsWith('.js')&&/\bGRAVITY\s*=\s*\d/.test(read('public/'+f)));
 assert.deepEqual(defs,['ball-physics.js'],'the gravity is defined once');
});
test('A0 structure: room-rules.js tickRoom no longer integrates the ball itself (it calls advance)', ()=>{
 const t=body(read('public/room-rules.js'),'export function tickRoom');
 for(const p of ['GRAVITY*h','q.vz-=','*.73','*=.88','(480-px)'])assert.ok(!t.includes(p),'tickRoom still contains '+p);
 assert.match(t,/\badvance\(/);
});
test('A0 structure: the judge (ballAt and the hole pre-filter) uses flight, no parabola written in contact-resolver.js', ()=>{
 const src=read('public/contact-resolver.js');
 assert.ok(!/GRAVITY\*dt\*dt/.test(src),'a parabola is still written in contact-resolver.js');
 assert.match(body(src,'export function ballAt'),/\bflight\(/);assert.ok((src.match(/\bflight\(/g)??[]).length>=2,'ballAt and the hole path');
});
test('A0 structure: the renderer extrapolates with flight, no gravity written in court3d.js', ()=>{
 const src=read('public/court3d.js');
 assert.ok(!src.includes('197.5'),'court3d.js still contains the hard-coded 197.5');assert.match(src,/\bflight\(/);
});
