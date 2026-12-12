import test from 'node:test';import assert from 'node:assert/strict';import {createApp,orderAddresses} from '../server.mjs';
// C1 : l'adresse de la route par défaut passe en tête, sans doublon ni perte.
test('C1: primary LAN address listed first',()=>{const l=['100.66.217.24','192.168.56.1','192.168.1.242','172.31.80.1'];const o=orderAddresses(l,'192.168.1.242');assert.equal(o[0],'192.168.1.242');assert.equal(o.length,4);assert.deepEqual(orderAddresses(l,null),l);});
// C2 : favicon sans erreur 404.
test('C2: favicon returns 204',async t=>{const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const r=await fetch('http://127.0.0.1:'+app.server.address().port+'/favicon.ico');assert.equal(r.status,204);});
