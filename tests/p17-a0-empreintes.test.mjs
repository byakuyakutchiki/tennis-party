// A0-physique (0132-G §3) — the five determinism calendars of p165-horloge give the SAME VALUES as on 61be70f, not only
// one fingerprint each: the whole outcome (decisions, event, final ball, phase and the ball history of every tick through
// the real server routes) is encoded bit by bit (every number as its 64-bit pattern, −0 included) and hashed; the hashes
// were obtained by running this file on 61be70f (code unchanged at that commit) and are frozen in the fixture.
// The scenario helpers are VERBATIM copies of p165-horloge.test.mjs (that file stays unmodified); the first test checks
// that each copied block is still identical to the original.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {GRAVITY} from '../public/room-rules.js';
import {createApp} from '../server.mjs';

// <copie p165-horloge>
const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const R=.05,FACING=[.5,.5,.5,.5];
// T0 far from performance.now(): a hidden wall clock anywhere in the chain shows up as a gap of ~5000 s.
const T0=5_000_000,TB=T0+1000,TC=TB+211.3,END=TB+900,REPEAT=Number(process.env.TP_REPEAT??200);
const manualClock=(t=T0)=>({t,manual:true,now(){return this.t;}});

// One server per scenario, disposed explicitly: sockets closed, server closed and awaited, folder removed — also when the
// setup fails (0124-G: no artificial load accumulated by the 200 repetitions).
async function openServer({contact=true,D=150}={}){
 const dir=mkdtempSync(join(tmpdir(),'tp165-')),clock=manualClock(),app=createApp({pin:'123456',captures:pathToFileURL(dir+sep),clock});
 const dispose=async()=>{try{app.close();app.server.closeAllConnections?.();if(app.server.listening)await once(app.server,'close');}finally{rmSync(dir,{recursive:true,force:true});}};
 try{
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  assert.equal(typeof app.tick,'function','horloge manuelle : app.tick absent (createApp ignore { clock })');
  const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
  const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});
  const {body:{token}}=await post('/api/join',{name:'Ludo',pin:'123456'});
  await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1});
  const start=await post('/api/practice',{admin,action:'start',kind:'forehand',ball:true,slow:true,...(contact?{contact:{D,margin:0}}:{})});assert.equal(start.status,200,JSON.stringify(start.body));
  return {app,clock,post,base,admin,token,D,dispose};
 }catch(e){await dispose();throw e;}
}
async function simServer(t,o){const env=await openServer(o);t.after(env.dispose);return env;}

// Tick calendars AFTER TB (before TB: regular 33 ms, with a tick exactly at TB where the ball is placed).
const every=ms=>{const a=[];for(let t=TB+ms;t<=END;t+=ms)a.push(t);return a;};
function irregular(seed=7){let s=seed;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;const a=[];for(let t=TB+30+40*rnd();t<=END;t+=30+40*rnd())a.push(t);return a;}
// A delayed TICK only (requests keep arriving on time): `gap` ms without tick from the last tick before `at`.
function stall(gap,at){const a=[];let t=TB;while(t+33<at){t+=33;a.push(t);}t+=gap;a.push(t);while(t+33<=END){t+=33;a.push(t);}return a;}
const CALENDARS={'33 ms':every(33),'47 ms':every(47),'irrégulier 30–70 ms':irregular(),'tick retardé 250 ms (option)':stall(250,TC-100)};

// The ball is placed at TB on the server state, 0.30 m + 7.5 m/s × 0.2113 s in front of the bed plane at TC; the head comes
// toward it at `speed` m/s along the face normal, so the ball surface reaches the bed centre EXACTLY at TC (analytic).
// cam / phone: delivery latencies (ms) after capture / sensing; drop*: ]from, to[ capture times never delivered.
// backlog [S, E[: the whole server is blocked (event loop busy): nothing it receives in that span is handled before E; at E
// one tick runs first (timers before I/O), then the queued requests in their arrival order — nothing invented, nothing reordered.
// probe(at, app): called before each delivery (state checks BEFORE a given arrival).
async function play(env,{ticks,cam=20,phone=10,dropArm=null,dropPhone=null,speed=3,dx=0,backlog=null,probe=null}){
 const {app,clock,post,admin,token}=env,L=app.g.depths[0],za=(480-L)/40,s=(TC-TB)/1000,x0=L+72,bx=x0-300*s,bz=60-GRAVITY*s*s/2,Zp=(480-bx)/40+R;
 const head=t=>[dx,bz/40,Zp-speed*(t-TC)/1000],ev=[],responses=[],sent={arm:0,phone:0};
 const send=(p,b)=>post(p,b).then(r=>{responses.push({p,status:r.status,reason:r.body?.reason??r.body?.error});return r;});
 const pre=[];for(let t=T0+33;t<TB;t+=33)pre.push(t);
 for(const t of [...pre,TB,...ticks])ev.push({at:t,o:0,run:()=>{app.tick();if(t===TB){app.g.ball={x:x0,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';}}});
 for(let k=0;;k++){const cap=T0+10+k*100/3;if(cap>END)break;if(dropArm&&cap>dropArm[0]&&cap<dropArm[1])continue;
  const H=head(cap),arm=cap>=TB?[{t:cap,wrist:[H[0],H[1]-.482,H[2]-za],elbow:[H[0],H[1]-.782,H[2]-za]}]:null;if(arm)sent.arm++;
  ev.push({at:cap+cam,o:1,arm:!!arm,run:()=>send('/api/body',{admin,position:0,depth:0,hand:'right',at:1,...(arm?{arm}:{})})});}
 for(let sensed=TB-200;sensed<=END;sensed+=40){if(dropPhone&&sensed>dropPhone[0]&&sensed<dropPhone[1])continue;sent.phone++;
  ev.push({at:sensed+phone,o:2,run:()=>send('/api/pose',{token,position:0,angle:0,source:'motion',q:FACING,at:sensed,clock:{offset:0,rtt:2}})});}
 ev.push({at:TC-45,o:3,run:()=>send('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:TC-60,clock:{offset:0,rtt:2}})});
 ev.sort((a,b)=>a.at-b.at||a.o-b.o);
 let run=ev;if(backlog){const [S,E]=backlog,inside=e=>e.at>=S&&e.at<E;run=[...ev.filter(e=>e.at<S),{at:E,o:0,run:()=>app.tick()},...ev.filter(e=>inside(e)&&e.o!==0).map(e=>({...e,at:E})),...ev.filter(e=>e.at>=E)];}
 for(const e of run){probe?.(e.at,app,e);clock.t=e.at;await e.run();}
 const decs=app.contact.decisions;
 return {D:env.D,decs,dec:decs.at(-1),event:app.g.contactEvent??null,ball:{...app.g.ball},phase:app.g.phase,body:app.g.body,track:app.contact.ball,anchor:app.contact.anchor,geo:{bx,bz,Zp,x0},responses,sent,admitted:{arm:app.contact.arm.filter(a=>a.t>=TB).length,phone:app.contact.racket.length}};
}
const show=r=>JSON.stringify({decs:r.decs,event:r.event&&{t:r.event.t,seq:r.event.seq},tc:TC,bad:r.responses?.filter(x=>x.status!==200)});
// Every request answered 200 and every stimulus sent was admitted into the history (not only sent).
function delivered(r){assert.deepEqual(r.responses.filter(x=>x.status!==200),[],'HTTP');assert.equal(r.admitted.arm,r.sent.arm,'camera frames admitted');assert.equal(r.admitted.phone,r.sent.phone,'phone samples admitted');}
// </copie>
// <copie p165-horloge>
function contactOracle(r){
 delivered(r);assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'contact',show(r));close(r.dec.t,TC,.05,'t_c');
 assert.deepEqual(r.decs.filter(d=>d.requestId===r.dec.requestId).map(d=>d.status),['contact'],'one decision per requestId');
 assert.ok(r.event&&r.event.seq===1&&r.event.t===r.dec.t,show(r));
 assert.ok(Array.isArray(r.event.ref?.head)&&r.event.ref.head.length===3&&Array.isArray(r.event.ref.v)&&Number.isFinite(r.event.radius),'bed reference');
 const c=r.track.find(b=>b.t===r.event.t&&b.epoch===r.dec.epoch);assert.ok(c,'event = recorded restart');assert.equal(r.event.x,c.x);assert.equal(r.event.z,c.z);
 const s=(r.dec.t-TB)/1000;close(c.x,r.geo.x0-300*s,1e-6,'restart x = incoming centre at t_c');close(c.z,60-GRAVITY*s*s/2,1e-6,'restart z');
 // Oracle corrected after the first green run (declared): the restart is recorded at t_c in a NEW epoch, after a tick of the
 // old epoch past t_c — by design (0116-C/0117-G). The invariant is: strictly increasing WITHIN each epoch.
 for(const e of new Set(r.track.map(b=>b.epoch))){const times=r.track.filter(b=>b.epoch===e).map(b=>b.t);assert.ok(times.every((x,i)=>i===0||x>times[i-1]),'ball history strictly increasing in epoch '+e);}
 const path=r.track.filter(b=>b.epoch===r.dec.epoch);assert.equal(path[0].t,r.event.t,'the returned path starts exactly at t_c');
 const later=path.slice(1).filter(b=>!b.capped&&b.bounces===c.bounces&&b.phase==='playing');assert.ok(later.length>3,'ticks after the contact');
 for(const b of later){const d=(b.t-c.t)/1000;close(b.x,c.x+c.vx*d,1e-6,'x '+Math.round(b.t-c.t)+' ms after');close(b.z,c.z+c.vz*d-GRAVITY*d*d/2,1e-6,'z (no double tick)');}
 assert.ok(r.ball.vx>0&&r.ball.hitter===0,'returned toward the coach');assert.ok(r.body,'body never dropped by the post-contact advance');
}
// </copie>
// <copie p165-horloge>
const capped60=async env=>{const {app,clock}=env;for(const x of [T0+33,T0+66])(clock.t=x,app.tick());app.g.ball={x:400,y:270,z:60,vx:-300,vy:0,vz:0,bounces:1,hitter:1};app.g.phase='playing';for(const x of [T0+99,T0+159,T0+192])(clock.t=x,app.tick());return app;};
function capped60Oracle(app){close(app.g.ball.x,400-300*(.033+.050+.033),1e-9,'33 + 50 (capped) + 33 ms of flight');assert.equal(app.contact.ball.length,0,'option off: no contact history');}
// </copie>
// <copie p165-horloge>
function cappedOracle(r){
 delivered(r);assert.ok(r.track.some(b=>b.capped),'capped tick marked');assert.equal(r.event,null,show(r));assert.notEqual(r.ball.hitter,0,'no return');
 assert.equal(r.decs.length,1,show(r));assert.equal(r.dec.status,'unobservable',show(r));assert.ok(r.dec.reasons.some(x=>/balle/.test(x)),show(r));
}
// </copie>
const canon=v=>{if(typeof v==='number'){const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,v);return 'n'+b.getBigUint64(0).toString(16);}
 if(v===undefined)return 'u';if(v===null||typeof v!=='object')return JSON.stringify(v);
 return (Array.isArray(v)?'[':'{')+Object.keys(v).map(k=>(Array.isArray(v)?'':JSON.stringify(k)+':')+canon(v[k])).join(',')+(Array.isArray(v)?']':'}');};
const hash=v=>createHash('sha256').update(canon(v)).digest('hex');
const outcome=r=>({decs:r.decs.map(({requestId,...d})=>d),event:r.event,ball:r.ball,phase:r.phase,track:r.track});
const RUNS={
 '33 ms':async env=>{const r=await play(env,{ticks:CALENDARS['33 ms']});contactOracle(r);return outcome(r);},
 '47 ms':async env=>{const r=await play(env,{ticks:CALENDARS['47 ms']});contactOracle(r);return outcome(r);},
 'irrégulier 30–70 ms':async env=>{const r=await play(env,{ticks:CALENDARS['irrégulier 30–70 ms']});contactOracle(r);return outcome(r);},
 'tick retardé 250 ms (option)':async env=>{const r=await play(env,{ticks:CALENDARS['tick retardé 250 ms (option)']});cappedOracle(r);return outcome(r);},
 'blocage 60 ms (sans option)':async env=>{const app=await capped60(env);capped60Oracle(app);return {ball:app.g.ball,phase:app.g.phase};},
};
const FROZEN=JSON.parse(readFileSync(new URL('./fixtures/a0-reference/empreintes-61be70f.json',import.meta.url),'utf8'));

test('A0 fingerprints: the scenario helpers are verbatim copies of p165-horloge.test.mjs', ()=>{
 const nl=s=>s.replace(/\r\n/g,'\n'),orig=nl(readFileSync(new URL('./p165-horloge.test.mjs',import.meta.url),'utf8')),mine=nl(readFileSync(new URL(import.meta.url),'utf8'));
 const blocks=[...mine.matchAll(/\/\/ <copie p165-horloge>\n([\s\S]*?)\n\/\/ <\/copie>/g)].map(m=>m[1]);
 assert.equal(blocks.length,4);for(const b of blocks)assert.ok(orig.includes(b),'block not found verbatim: '+b.slice(0,80));
});
// A1 (0136-G §4, amendment declared): with the option the ball now bounces at its SURFACE, so an outcome that contains a
// bounce differs from 61be70f AFTER it. The whole outcome of 61be70f is frozen value by value (issues-61be70f.json, each
// entry checked against the frozen hash above): without any bounce the outcome must be identical as a whole (hash);
// with one, decisions, contact event and every ball sample BEFORE the first bounce must be identical to the bit.
const ISSUES=JSON.parse(readFileSync(new URL('./fixtures/a0-reference/issues-61be70f.json',import.meta.url),'utf8'));
const unbits=v=>Array.isArray(v)?v.map(unbits):v&&typeof v==='object'?(v.undef?undefined:'bits' in v?new DataView(new BigUint64Array([BigInt('0x'+v.bits)]).buffer).getFloat64(0,true):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,unbits(x)]))):v;
test('A0 fingerprints: the frozen value-by-value outcomes ARE those of the frozen hashes (provenance 61be70f)', ()=>{
 for(const [name,o] of Object.entries(ISSUES))assert.equal(hash(unbits(o)),FROZEN[name],name);
});
for(const [name,runOnce] of Object.entries(RUNS))test('A0 fingerprints '+name+': 3 runs, each conforming to its oracle; identical to 61be70f to the bit (before the first bounce when there is one)', async ()=>{
 const got=new Map();
 for(let k=0;k<3;k++){let env=null;try{env=await openServer({contact:!name.includes('sans option')});const o=await runOnce(env);got.set(hash(o),o);}finally{await env?.dispose();}}
 console.log('[A0 empreintes] '+name+' : '+[...got.keys()].join(' '));
 assert.equal(got.size,1,'one outcome over the runs');const [h,o]=[...got][0],ref=unbits(ISSUES[name]);
 const cut=(o.track??[]).findIndex(b=>b.bounce||b.end);
 // A1 adds four fields to the contact event (outgoing velocities and path epoch, 0136-G §3): every field of 61be70f must
 // be identical to the bit and the added fields exactly these four.
 const ADDED=['vx','vy','vz','epoch'],old=e=>e&&Object.fromEntries(Object.keys(ref.event??{}).map(k=>[k,e[k]]));
 if(o.event&&ref.event)assert.deepEqual(Object.keys(o.event).filter(k=>!(k in ref.event)).sort(),[...ADDED].sort(),'added event fields');
 if(cut<0){if(h===FROZEN[name])return;assert.equal(canon({...o,event:old(o.event)}),canon(ref),'outcome of 61be70f (contact event without the A1 fields)');return;}
 const tb=o.track[cut].t,before=s=>s.filter(b=>b.t<tb);
 assert.equal(canon(o.decs),canon(ref.decs),'decisions');assert.equal(canon(old(o.event)),canon(ref.event),'contact event');
 assert.equal(canon(before(o.track)),canon(before(ref.track)),'ball history before the first bounce ('+(tb-ref.track[0].t).toFixed(1)+' ms)');
 console.log('[A1 empreintes] '+name+' : rebond à '+tb.toFixed(3)+' — décisions, événement et '+before(o.track).length+' échantillons avant lui identiques au bit à 61be70f');
});
