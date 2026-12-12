import test from 'node:test';import assert from 'node:assert/strict';import {newGame,reset,swing,tick} from '../engine.mjs';
function game(){const g=newGame();g.players=['A','B'];reset(g);return g;}
test('waiting until two players',()=>{const g=newGame();assert.equal(swing(g,0,1),false);assert.equal(g.phase,'waiting');});
test('only server serves, valid return and debounce',()=>{const g=game();assert.equal(swing(g,1,1000),false);assert.equal(swing(g,0,1000),true);g.ball.x=860;g.ball.y=g.paddles[1];assert.equal(swing(g,1,1300),true);assert.ok(g.ball.vx<0);assert.equal(swing(g,1,1400),false);});
test('miss awards point and changes service',()=>{const g=game();swing(g,0,1000);g.ball.x=959;tick(g,.05);assert.deepEqual(g.score,[1,0]);assert.equal(g.serve,1);assert.equal(g.phase,'ready');});
test('two point lead required',()=>{const g=game();g.score=[6,6];g.phase='playing';g.ball.x=961;tick(g,.01);assert.equal(g.phase,'ready');g.phase='playing';g.ball.x=961;tick(g,.01);assert.equal(g.winner,0);assert.equal(g.phase,'finished');});
test('out of range swing cannot return',()=>{const g=game();swing(g,0,1000);g.ball.x=500;assert.equal(swing(g,1,1300),false);});
