// A1 (0135-C amendé par 0136-G) — SYNTHETIC tests through the real server routes on the explicit simulation clock: one
// physical radius for the training, bounce events dated in SIMULATION time, attached to the right epoch, recorded in the
// judge history as an exact segment start, capped intervals declared. Red before A1, green after.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as X from './oracles/balistique-exacte.mjs';
import {BALL_SIZES} from '../public/room-rules.js';
import {openServer,play,contactOracle,CALENDARS,TB,TC,END} from './aides/scenes-p165.mjs';

const nl=s=>s.replace(/\r\n/g,'\n');
test('A1 helpers: tests/aides/scenes-p165.mjs blocks are verbatim copies of p165-horloge.test.mjs', ()=>{
 const orig=nl(readFileSync(new URL('./p165-horloge.test.mjs',import.meta.url),'utf8')),mine=nl(readFileSync(new URL('./aides/scenes-p165.mjs',import.meta.url),'utf8'));
 const blocks=[...mine.matchAll(/\/\/ <copie p165-horloge>\n([\s\S]*?)\n\/\/ <\/copie>/g)].map(m=>m[1]);
 assert.equal(blocks.length,4);for(const b of blocks)assert.ok(orig.includes(b),'block not verbatim: '+b.slice(0,80));
});

async function server(t,o){const env=await openServer(o);t.after(env.dispose);return env;}
test('A1 R5: the training always fixes ONE physical radius — 5 cm when the page sends no size, the requested size otherwise', async t=>{
 const env=await server(t);assert.equal(env.app.g.training.contact.radius,BALL_SIZES.visible,'no size sent → visible');
 const r=await env.post('/api/practice',{admin:env.admin,action:'start',kind:'forehand',ball:true,slow:true,contact:{D:150,margin:0,size:'old'}});assert.equal(r.status,200);
 assert.equal(env.app.g.training.contact.radius,BALL_SIZES.old);
});

// After the p165 contact, the returned ball flies to the coach and bounces there: the event must be the exact surface
// contact of the restart state (oracle from the recorded restart), in the epoch of the return, in the judge history.
async function rally(t,ticks,{stall=null}={}){
 const env=await server(t),r=await play(env,{ticks});contactOracle(r);
 // The restart sample, copied now: the server history keeps 2.5 s only.
 const start={...r.track.find(b=>b.t===r.event.t&&b.epoch===r.dec.epoch)};
 const {app,clock,post,admin}=env;let now=END;
 // The camera keeps sending the body (otherwise the room engine stops on a stale body after 350 ms).
 while(now<END+3000&&app.g.phase==='playing'){now+=stall&&now>=stall[0]&&now<stall[1]?stall[1]-now:33;clock.t=now;app.tick();clock.t=now+1;await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});}
 return {env,r,app,start};
}
for(const name of ['33 ms','47 ms','irrégulier 30–70 ms'])test('A1 R4 ('+name+'): the bounce at the coach is published at the exact SIMULATION instant and point, in the epoch of the return, and recorded for the judge', async t=>{
 const {r,app,start}=await rally(t,CALENDARS[name]),R=BALL_SIZES.visible*X.U,o=X.bounceR(start,R);
 const ev=(app.g.bounceEvents??[]).find(e=>!e.end);assert.ok(ev,'no bounce event: '+JSON.stringify(app.g.bounceEvents));
 assert.ok(Math.abs(ev.t-(start.t+o.t*1000))<=1e-6,'instant '+ev.t+' vs '+(start.t+o.t*1000));
 assert.ok(Math.abs(ev.x-o.at.x)/X.U<=1e-6&&Math.abs(ev.y-o.at.y)/X.U<=1e-6,'point');assert.equal(ev.z,R);
 assert.equal(ev.epoch,r.dec.epoch,'epoch of the return');assert.notEqual(ev.capped,true);
 const seg=app.contact.ball.find(b=>b.bounce&&b.t===ev.t);assert.ok(seg&&seg.epoch===ev.epoch&&seg.z===R,'segment start in the judge history');
 const same=app.contact.ball.filter(b=>b.epoch===ev.epoch).map(b=>b.t);assert.ok(same.every((x,i)=>i===0||x>same[i-1]),'strictly increasing in the epoch');
 assert.ok(app.contact.ball.some(b=>b.epoch===ev.epoch&&b.t>ev.t&&!b.bounce),'ticks after the bounce stay in the same epoch');
});
test('A1 R4: a bounce inside a capped interval (one 250 ms stall over it) is published marked « capped » — never shown as exact, a hole for the judge', async t=>{
 // Bounce of the return at the coach: 1.913 s after t_c in this calendar (first run, declared); the stall covers it.
 const {app}=await rally(t,CALENDARS['33 ms'],{stall:[TC+1800,TC+2050]});
 const ev=(app.g.bounceEvents??[]).find(e=>!e.end);assert.ok(ev,'no event');
 if(ev.t>TC+1800&&ev.t<TC+2050){assert.equal(ev.capped,true);assert.equal(app.contact.ball.find(b=>b.bounce&&b.t===ev.t)?.capped,true);}
 else assert.fail('the stall does not cover the bounce at '+(ev.t-TC)+' ms after t_c: move the stall (scenario)');
});
test('A1 R4: the replay after an accepted contact dates its steps from t_c (t0 = tt) and keeps the REAL now for the body freshness', ()=>{
 const src=nl(readFileSync(new URL('../server.mjs',import.meta.url),'utf8'));
 assert.match(src,/tick\(g,dt,nowMs\(\),tt\)/,'replay: tick(g, dt, nowMs(), tt)');// 0138-G (declared): t0 = last, or the feed instant when the coach launched the ball between two ticks.
 assert.match(src,/tick\(g,simDt,now,from\)/,'tick: t0 = from');assert.match(src,/from=contactOn\(\)&&feedAt>last\?feedAt:last/,'from = last or the feed instant');
});
// Oracle corrected after the first run (declared): this return leaves the volume (x > 1260) before its second bounce, so
// the point ends « out » and NO end event may be invented; the end event itself is tested on the engine (p17-a1-moteur).
test('A1 R4: the end of the rally follows the oracle — a second bounce before x = 1260 gives ONE end event, otherwise « out » and none', async t=>{
 const {app,start}=await rally(t,CALENDARS['33 ms']),R=BALL_SIZES.visible*X.U,o=X.bounceR(start,R),t2=X.groundTimeR(o.after,R),x2=o.after.x+o.after.vx*t2;
 const ends=(app.g.bounceEvents??[]).filter(e=>e.end);assert.equal(app.g.phase,'ready','the rally is over');
 assert.equal(ends.length,x2<=1260?1:0,'second bounce at x = '+x2.toFixed(1)+' : '+JSON.stringify(app.g.bounceEvents));
 assert.equal(app.g.training.last,0,'won by the player (out after a bounce, or second bounce)');
});
