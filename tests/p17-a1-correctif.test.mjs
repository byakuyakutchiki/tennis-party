// A1 corrective (0138-G) — SYNTHETIC tests of the three defects reproduced by ChatGPT on 7d9611b, plus the feed instant.
// Red on 7d9611b, green after. The snapshots go through the SAME pipeline as the page (ingestSnapshot, view-time.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../public/view-time.js';
import {advance} from '../public/ball-physics.js';
import {BALL_SIZES} from '../public/room-rules.js';
import {openServer,play,contactOracle,CALENDARS,END} from './aides/scenes-p165.mjs';

const ev=(seq,t,epoch)=>({seq,t,epoch,x:700,y:270,z:2,vBefore:{vx:100,vy:0,vz:-60},vAfter:{vx:88,vy:0,vz:43.8},end:false,bounces:1});
test('P0-1 (0138-G repro): after a return, the bounce of the NEXT rally (a later epoch) is accepted — only the replaced path is cancelled', ()=>{
 const v=V.createViewTrack();v.surface=2;
 V.pushBall(v,1000,{x:650,y:270,z:30,vx:100,vy:0,vz:0,bounces:0},{epoch:1});
 V.applyContact(v,{seq:1,t:1100,x:660,y:270,z:29,vx:-100,vy:0,vz:60,epoch:2});
 assert.equal(V.applyBounce(v,ev(1,1400,2)),true);
 V.pushBall(v,1600,null,{epoch:3});V.pushBall(v,1800,{x:800,y:270,z:30,vx:-100,vy:0,vz:-50,bounces:0},{epoch:4});
 assert.equal(V.applyBounce(v,ev(2,2090,4)),true,'next rally');assert.equal(v.bounceStats.cancelled,0);
 // A bounce of the REPLACED path (epoch 1) after t_c is still cancelled.
 assert.equal(V.applyBounce(v,{...ev(3,1150,1)}),false);assert.equal(v.bounceStats.cancelled,1);
});
test('P0-2 (0138-G repro): an interval the server simulated only partly (capped tick) is a HOLE in the view, even without a bounce', ()=>{
 const v=V.createViewTrack();v.surface=2;
 V.ingestSnapshot(v,{placement:'room',training:{contact:{radius:.05}},phase:'playing',ballAt:1000,t:1000,ball:{x:600,y:270,z:80,vx:100,vy:0,vz:0,bounces:0},ballEpoch:4});
 V.ingestSnapshot(v,{placement:'room',training:{contact:{radius:.05}},phase:'playing',ballAt:1250,t:1250,ball:{x:620,y:270,z:72.1,vx:100,vy:0,vz:-79,bounces:0},ballEpoch:4,ballCappedAt:1250});
 assert.equal(V.ballAt(v,1240),null,'inside the hole');assert.deepEqual(V.ballAt(v,1250),{x:620,y:270,z:72.1},'the capped tick itself is a real state');
 assert.ok(V.ballAt(v,1255),'flown again from the tick after the hole');
});
test('P0-2: a path change without contact (ball stopped on a lost body, new epoch) is a hole too, never flown across', ()=>{
 const v=V.createViewTrack();v.surface=2;
 V.pushBall(v,1000,{x:600,y:270,z:80,vx:100,vy:0,vz:0,bounces:0},{epoch:4});V.pushBall(v,1100,{x:600,y:270,z:80,vx:100,vy:0,vz:0,bounces:0},{epoch:5});
 assert.equal(V.ballAt(v,1050),null);
});
test('P1 (0138-G repro): two volume limits crossed in one sub-step — the FIRST crossing wins (out at 1 ms, before the ground)', ()=>{
 const g={ball:{x:1259.9,y:539.4,z:2.4,vx:100,vy:100,vz:-100,bounces:0},live:true},events=[];
 advance(.008,g,{live:h=>h.live,on(kind,q,h,t){events.push({kind,t});h.live=false;}},2);
 assert.equal(events.length,1);assert.equal(events[0].kind,'out');assert.ok(Math.abs(events[0].t-.001)<1e-9,String(events[0].t));
});

// Through the real routes and the page pipeline: two balls in one training (contact + return, then a new feed).
async function snapshots(env){const r=await fetch(env.base+'/api/events'),reader=r.body.getReader(),dec=new TextDecoder(),out=[];let buf='',stop=false;
 (async()=>{while(!stop){const {value,done}=await reader.read();if(done)break;buf+=dec.decode(value);let i;while((i=buf.indexOf('\n\n'))>=0){const m=buf.slice(0,i);buf=buf.slice(i+2);if(m.startsWith('data: '))out.push(JSON.parse(m.slice(6)));}}})().catch(()=>{});
 return {out,close:()=>{stop=true;reader.cancel().catch(()=>{});}};}
test('P0-1 routes: contact and return, then a NEW feed in the same training — both bounces reach the view and are shown at their exact instant, none cancelled', async t=>{
 const env=await openServer();t.after(env.dispose);const sse=await snapshots(env);t.after(sse.close);
 const r=await play(env,{ticks:CALENDARS['33 ms']});contactOracle(r);
 const {app,clock,post,admin}=env;let now=END;
 const step=async()=>{now+=33;clock.t=now;app.tick();clock.t=now+1;await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});};
 while(now<END+3000&&app.g.phase==='playing')await step();
 assert.equal(app.g.phase,'ready','first rally over');const seen=(app.g.bounceEvents??[]).length;
 clock.t=now+11;assert.equal((await post('/api/practice',{admin,action:'feed'})).status,200);
 while(now<END+7000&&(app.g.bounceEvents??[]).filter(e=>!e.end).length<=seen)await step();
 for(let k=0;k<10;k++)await step();
 await new Promise(r=>setTimeout(r,50));sse.close();
 const v=V.createViewTrack();let shown=[];
 for(const s of sse.out){if(s.placement==='room'&&s.training?.contact)V.ingestSnapshot(v,s);const f=V.presentAt(v,s.t,120);if(f.bounce)shown.push(f.bounce.seq);}
 const evs=sse.out.flatMap(s=>s.bounceEvents??[]).filter((e,i,a)=>!e.end&&!e.capped&&a.findIndex(x=>x.seq===e.seq)===i);
 assert.ok(evs.length>=2,'two bounces published: '+JSON.stringify(evs.map(e=>[e.seq,e.epoch])));
 assert.equal(v.bounceStats.cancelled,0,JSON.stringify(v.bounceStats));assert.deepEqual(shown,evs.map(e=>e.seq),'every bounce shown once, in order');
});
test('Feed between two ticks (« Contact tamis »): the ball is launched at the feed instant — the next tick flies it only from there', async t=>{
 const env=await openServer();t.after(env.dispose);const {app,clock,post,admin}=env;
 // The p165 server is in training « ready » after its start; one tick at T, feed at T + 20, next tick at T + 33.
 const T=clock.t+33;clock.t=T;app.tick();clock.t=T+20;await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 assert.equal((await post('/api/practice',{admin,action:'feed'})).status,200);const s={...app.g.ball};
 clock.t=T+33;app.tick();const b=app.g.ball,dt=.013;
 assert.ok(Math.abs(b.x-(s.x+s.vx*dt))<1e-6,'x flown 13 ms, not 33: '+(b.x-s.x)/s.vx*1000+' ms');
 assert.ok(app.contact.ball.some(x=>x.t===T+20&&x.phase==='playing'),'the new path starts at the feed instant in the judge history');
});
test('Radius of the view surface comes from the snapshot (one source with the page)', ()=>{
 const v=V.createViewTrack();V.ingestSnapshot(v,{placement:'room',training:{contact:{radius:BALL_SIZES.old}},phase:'ready',t:5});assert.equal(v.surface,BALL_SIZES.old*40);
});
