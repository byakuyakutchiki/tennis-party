import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,swingResult} from '../engine.mjs';
import {strikeWindow,windowBounds,DEPTH_REACH,LATERAL_REACH} from '../public/strike-window.js';
import {drawStrikeGuide} from '../public/avatar.js';
function game(i,depth,lateral=0){const g=newGame();g.phase='playing';g.players=['A','B'];g.paddles=[270,270];const dir=i===0?1:-1;g.ball={x:(i===0?100:860)+depth*dir,y:270+lateral,vx:-400*dir,vy:0};return g;}
test('T0: signed depth distinguishes early and late symmetrically for J1/J2',()=>{for(const i of [0,1]){const e=strikeWindow(game(i,155),i);assert.equal(e.status,'early');assert.equal(e.etaMs,100);assert.equal(strikeWindow(game(i,-116),i).status,'late');assert.equal(strikeWindow(game(i,0,76),i).status,'lateral');const g=game(i,0);g.ball.vx*=-1;assert.equal(strikeWindow(g,i).status,'inactive');}});
test('T0: visual geometry matches unchanged engine acceptance at boundaries',()=>{for(const i of [0,1]){for(const d of [0,DEPTH_REACH,DEPTH_REACH+1,-DEPTH_REACH,-DEPTH_REACH-1])for(const y of [0,LATERAL_REACH,LATERAL_REACH+1]){const g=game(i,d,y),w=strikeWindow(g,i),r=swingResult(g,i,1000);assert.equal(r.hit,w.status==='in_window');}const b=windowBounds(i,270);assert.ok(b.near>=0&&b.far<=960);assert.equal(b.right-b.left,150);}});
test('T0: overlay draws only for incoming ball and uses finite canvas coordinates',()=>{let paths=0;const ctx=new Proxy({}, {get(t,k){return (...args)=>{if(k==='beginPath')paths++;for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));};},set(){return true;}});drawStrikeGuide(ctx,game(0,200),0);assert.ok(paths>0);const n=paths,g=game(0,0);g.phase='ready';drawStrikeGuide(ctx,g,0);assert.equal(paths,n);});
