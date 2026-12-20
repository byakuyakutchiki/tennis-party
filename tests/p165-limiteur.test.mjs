// Étape 1 (0126-G §1, option A) — SYNTHETIC tests of the /api/pose rate limiter on the explicit simulation clock.
// With the « Contact tamis » option: a token bucket per player slot, on the SERVER arrival clock only (never the phone's
// `at` or clock offset): at most 8 samples in a row, refilled continuously by 1 every 25 ms (mean rate ≤ 40/s), never
// refilled backward, never refilled by leave/join, reset or option toggling. Without the option: unchanged (25 ms between
// two admitted arrivals). Red before the bucket for the burst cases, green after; the no-regression cases are controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApp} from '../server.mjs';

const T0=5_000_000,FACING=[.5,.5,.5,.5];
async function openServer(t,{contact=true}={}){
 const dir=mkdtempSync(join(tmpdir(),'tp165l-')),clock={t:T0,manual:true,now(){return this.t;}},app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),clock});
 const dispose=async()=>{try{app.close();app.server.closeAllConnections?.();if(app.server.listening)await once(app.server,'close');}finally{rmSync(dir,{recursive:true,force:true});}};
 t.after(dispose);
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();
 const env={app,clock,post,admin};
 env.join=async(name='Ludo')=>(await post('/api/join',{name,pin:'123456'})).body.token;
 env.option=async on=>{const r=await post('/api/practice',{admin,...(on?{action:'start',kind:'forehand',ball:true,slow:true,contact:{D:150,margin:0}}:{action:'stop'})});assert.equal(r.status,200,JSON.stringify(r.body));};
 // A phone sample arriving at server time `at` (ms after T0); the phone's own clock fields are free (they must not matter).
 env.pose=async(token,at,{sensed=at,offset=0}={})=>{clock.t=T0+at;return (await post('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:T0+sensed,clock:{offset,rtt:2}})).status;};
 await post('/api/reset',{admin,mode:'solo',immersive:true});env.token=await env.join();
 await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
 if(contact)await env.option(true);
 return env;
}
const burst=async(env,at,n,token=env.token)=>{const s=[];for(let k=0;k<n;k++)s.push(await env.pose(token,at));return s;};

test('0126-G §1 option A: 8 samples arriving at the same server instant are admitted, the 9th is refused (429)', async t=>{
 const env=await openServer(t);
 assert.deepEqual(await burst(env,1000,9),[200,200,200,200,200,200,200,200,429]);
});
test('0126-G §1 option A: continuous refill of one sample per 25 ms of server time, never more', async t=>{
 const env=await openServer(t);await burst(env,1000,8);
 assert.equal(await env.pose(env.token,1024.9),429,'0.996 token');
 assert.equal(await env.pose(env.token,1025),200,'1 token at +25 ms');
 assert.equal(await env.pose(env.token,1025),429,'spent');
 assert.deepEqual(await burst(env,1100,4),[200,200,200,429],'+75 ms → 3 tokens');
 assert.deepEqual(await burst(env,1400,9),[200,200,200,200,200,200,200,200,429],'capped at 8 after a long pause');
});
test('0126-G §1 option A: sustained cadence — every 25 ms always admitted; every 10 ms the mean rate stays ≤ 40/s after the burst', async t=>{
 const env=await openServer(t);
 for(let k=0;k<80;k++)assert.equal(await env.pose(env.token,1000+25*k),200,'sample '+k);
 const env2=await openServer(t);let ok=0;
 for(let k=0;k<=200;k++)if(await env2.pose(env2.token,1000+10*k)===200)ok++;
 // 2000 ms: 8 in the bucket + 2000 / 25 refilled = 88 at most, and at least the refill.
 assert.ok(ok<=88&&ok>=80,'admitted '+ok);
});
test('0126-G §1 option A: a falsified phone clock (sensing time, clock offset) buys nothing — only server arrivals count', async t=>{
 const env=await openServer(t);const s=[];
 for(let k=0;k<9;k++)s.push(await env.pose(env.token,1000,{sensed:-1e6+25*k*1000,offset:1e7*k}));
 assert.deepEqual(s,[200,200,200,200,200,200,200,200,429]);
 assert.equal(await env.pose(env.token,1010,{sensed:9e9}),429,'future sensing time');
});
test('0126-G §1 option A: no backward refill — a server clock going back does not create tokens', async t=>{
 const env=await openServer(t);await burst(env,1000,8);
 assert.equal(await env.pose(env.token,900),429,'clock back 100 ms');
 assert.equal(await env.pose(env.token,1024),429,'still below one token');
 assert.equal(await env.pose(env.token,1025),200);
});
test('0126-G §1 option A: no exploitable reset — leave + rejoin, practice stop/start and a reset keep the slot budget', async t=>{
 const env=await openServer(t);await burst(env,1000,8);
 // Leaving ends the training (option off): it is started again before checking that the slot budget was kept.
 await env.post('/api/leave',{token:env.token});const tk=await env.join();await env.option(true);
 assert.equal(await env.pose(tk,1000),429,'leave + rejoin');
 await env.option(false);await env.option(true);
 assert.equal(await env.pose(tk,1000),429,'option off then on');
 await env.post('/api/reset',{admin:env.admin,mode:'solo',immersive:true});await env.option(true);
 assert.equal(await env.pose(tk,1000),429,'reset');
});
test('0126-G §1 option A: sessions are independent — the human slot budget is per slot (two players, two budgets)', async t=>{
 // Two players exist only in « multi » (the option is solo-only): the 25 ms rule there is per session; and the solo slot
 // budget spent before is not shared with the other slot.
 const env=await openServer(t);await burst(env,1000,8);
 await env.option(false);await env.post('/api/leave',{token:env.token});
 await env.post('/api/reset',{admin:env.admin,mode:'multi'});
 const a=await env.join('A'),b=await env.join('B');
 assert.deepEqual([await env.pose(a,2000),await env.pose(b,2000),await env.pose(a,2000),await env.pose(b,2000)],[200,200,429,429]);
});
test('0126-G §1 control: without the option, the limiter is unchanged — 25 ms between two admitted arrivals', async t=>{
 const env=await openServer(t,{contact:false});
 assert.deepEqual(await burst(env,1000,2),[200,429]);
 assert.equal(await env.pose(env.token,1024.9),429);
 assert.equal(await env.pose(env.token,1025),200);
 assert.equal(await env.pose(env.token,1050),200);
});
test('0126-G §1 control: switching the option off after a burst is never more permissive than the old rule', async t=>{
 const env=await openServer(t);await burst(env,1000,3);await env.option(false);
 assert.equal(await env.pose(env.token,1010),429,'old rule: 25 ms after the last admitted');
 assert.deepEqual(await burst(env,1025,2),[200,429]);
});
test('0126-G §1 option A: the other sample checks still apply under the bucket (invalid pose → 400, nothing spent)', async t=>{
 const env=await openServer(t);
 env.clock.t=T0+1000;const bad=await env.post('/api/pose',{token:env.token,position:'x',angle:0});assert.equal(bad.status,400);
 assert.deepEqual(await burst(env,1000,9),[200,200,200,200,200,200,200,200,429]);
});
