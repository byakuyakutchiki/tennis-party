import test from 'node:test';
import assert from 'node:assert/strict';
import {headFrame,cameraView,drawAthlete} from '../public/athlete-skin.js';
const p=(x,y,z=0)=>({x,y,z});
const base={0:p(0,1.4,.15),11:p(-.35,1),12:p(.35,1),23:p(-.25,0),24:p(.25,0),13:p(-.6,.6),15:p(-.2,.4),14:p(.7,.6),16:p(.9,.9,.4),25:p(-.25,-.6),27:p(-.25,-1.2),26:p(.25,-.6),28:p(.25,-1.2)};
test('athlete: neck anchored and head offset bounded even when nose moves',()=>{const a=headFrame(base),b=headFrame({...base,0:p(5,1.4,.2)});assert.ok(a&&b);assert.deepEqual(a.neck,b.neck);assert.ok(Math.abs(Math.hypot(b.center.x-b.neck.x,b.center.y-b.neck.y,b.center.z-b.neck.z)-.235)<1e-10);assert.ok(Math.abs(b.center.x)<.1);assert.ok(headFrame({...base,0:null}));assert.equal(headFrame({...base,11:null}),null);});
test('athlete: profile depth and front lateral coordinates are distinct',()=>{assert.equal(cameraView(p(1,2,3),'front').x,1);assert.ok(Math.abs(cameraView(p(1,2,3),'side').x-3)<1e-10);});
test('athlete: finite drawings across viewpoints and missing limbs without modifying pose',()=>{const calls=[];const ctx=new Proxy({}, {get(t,k){return (...args)=>{calls.push(k);for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));};},set(){return true;}});const before=JSON.stringify(base);for(const view of ['front','side','three-quarter']){drawAthlete(ctx,base,{view,debug:true,trail:[p(0,0),p(1,1)]});drawAthlete(ctx,{...base,14:null,16:null,0:null},{view});}assert.equal(JSON.stringify(base),before);assert.ok(calls.includes('ellipse'));});
