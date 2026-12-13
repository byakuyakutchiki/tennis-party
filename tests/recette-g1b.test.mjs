import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {stableSample,createBodyTracker} from '../public/body.js';
import {createApp} from '../server.mjs';
import {campagne} from '../scripts/simuler-placement.mjs';
import {baseline,candidate,envois,comparer} from '../scripts/rejouer-frappe.mjs';
const hips=(x,v=1)=>{const p=Array(33).fill(null);p[23]={x:x-.025,y:.6,visibility:v};p[24]={x:x+.025,y:.6,visibility:v};return p;};
test('calibration: median of a still half-second, refused when moving or poorly tracked',()=>{
 const still=Array.from({length:15},(_,k)=>({x:.5+(k%3-1)*.003,t:1000+k*33}));assert.equal(stableSample(still,1462).x,.5);
 assert.match(stableSample(still.map((s,k)=>({...s,x:.4+k*.01})),1462).error,/bougeais/);
 assert.match(stableSample(still.slice(0,5),1462).error,/suivi/);assert.match(stableSample(still,3000).error,/suivi/);
});
test('body tracker: one missed frame keeps the filter, a long loss restarts from the measurement',()=>{
 const tr=createBodyTracker();tr.calibrate(.5,.3,.7);tr.update(hips(.5),0);const a=tr.update(hips(.7),33).position;
 assert.equal(tr.update(hips(.7,.1),66),null);const b=tr.update(hips(.7),100).position;assert.ok(b>a&&b<1,'continuité après une image perdue');
 assert.equal(tr.update(hips(.3),600).position,-1);
});
test('host-only routes refuse a foreign Host header (DNS rebinding) even from loopback',async t=>{
 const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const port=app.server.address().port;
 const get=(path,host)=>new Promise((ok,ko)=>http.get({host:'127.0.0.1',port,path,headers:{Host:host}},r=>{r.resume();ok(r.statusCode);}).on('error',ko));
 for(const path of ['/api/host','/camera'])assert.equal(await get(path,'evil.test:'+port),403);
 assert.equal(await get('/api/host','localhost:'+port),200);assert.equal(await get('/camera','127.0.0.1:'+port),200);
});
test('simulation: assisted placement reaches every synthetic ball with fewer reversals than ball following',()=>{
 const r=campagne(150);for(const k of ['assist_J1','assist_J2'])assert.equal(r[k].aPortee,'100 %');
 assert.ok(r.assist_J1.demiToursParBalle<r.touch_J1.demiToursParBalle&&r.assist_J2.courseMoyennePx<r.touch_J2.courseMoyennePx);
});
test('strike replay: reference fires on a single spike, candidate needs a sustained impulse; markers pair with reasons',()=>{
 const m=(t,a)=>({kind:'motion',t,acceleration:{x:a,y:0,z:0},rotation:{alpha:0,beta:0,gamma:0}}),mk=(t,info)=>({kind:'marker',t,marker:'swing',info});
 const spike={events:[m(0,0),m(16,20),m(33,0),m(50,0)]};assert.equal(baseline(spike).length,1);assert.equal(candidate(spike).length,0);
 const long={events:[m(0,0),m(16,20),m(33,20),m(50,20),m(66,0),mk(16,'envoi'),mk(30,'return')].sort((a,b)=>a.t-b.t)};
 assert.deepEqual(envois(long),[{t:16,reason:'return'}]);const c=comparer(long);assert.equal(c.envoiRetrouve,1);assert.deepEqual(c.gardes,[34]);assert.equal(c.validesPerdus,0);
});
test('camera page may only reach this server (MediaPipe usage log to Google is blocked by CSP)',async t=>{
 const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const r=await fetch('http://127.0.0.1:'+app.server.address().port+'/camera');const csp=r.headers.get('content-security-policy');
 assert.match(csp,/connect-src 'self'/);assert.match(csp,/default-src 'self'/);assert.doesNotMatch(csp,/googleapis|\*/);
});
