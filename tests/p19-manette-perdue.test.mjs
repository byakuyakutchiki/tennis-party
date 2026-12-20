import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sessionLost} from '../public/join.js';
import {createApp} from '../server.mjs';

// P1.9 (20/12, Ludovic) : après un redémarrage du serveur ou « Libérer les places », le téléphone gardait son ancien jeton,
// affichait « Prêt ! » et chaque geste était refusé en silence — impossible de servir. Il doit revenir à la connexion.
const start=async t=>{const app=createApp();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());return {app,base:'http://127.0.0.1:'+app.server.address().port};};
const post=(base,p,d)=>fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});

test('P1.9 : un jeton d’un ancien serveur est refusé par « Session invalide » (403) et reconnu comme session perdue',async t=>{
 const a=await start(t);const pin=(await (await fetch(a.base+'/api/host')).json()).pin;
 const old=await (await post(a.base,'/api/join',{name:'Ludo',pin})).json();assert.ok(old.token);
 const b=await start(t);// nouveau serveur = redémarrage (nouveau code, sessions vides)
 const r=await post(b.base,'/api/gesture',{token:old.token,requestId:'g1',features:{}});const d=await r.json();
 assert.equal(r.status,403);assert.equal(d.error,'Session invalide');
 assert.equal(sessionLost(r.status,d.error),true);
 for(const [s,e] of [[403,'Code incorrect'],[403,'PC hôte uniquement'],[409,'Session invalide'],[200,undefined]])assert.equal(sessionLost(s,e),false,s+' '+e);
});

test('P1.9 : la manette, sur session perdue, oublie le jeton, coupe la raquette et réaffiche la connexion',()=>{
 const src=readFileSync(new URL('../public/controller.js',import.meta.url),'utf8');
 const post=/async function post\(path,data\)\{([^\r\n]*)/.exec(src)?.[1]??'';
 assert.match(post,/sessionLost\(r\.status,d\.error\)/,'post() détecte la session perdue');
 const lost=/function lost\(\)\{([^\r\n]*)\}/.exec(src)?.[1]??'';
 for(const k of ['session=null',"sessionStorage.removeItem('tennis-token')",'stopMotion()',"$('join').hidden=false","$('controls').hidden=true"])assert.ok(lost.includes(k),'lost() : '+k);
});
