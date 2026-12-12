import http from 'node:http';import https from 'node:https';import {readFileSync} from 'node:fs';import {randomBytes,timingSafeEqual} from 'node:crypto';import {networkInterfaces} from 'node:os';import {pathToFileURL} from 'node:url';import dgram from 'node:dgram';import {newGame,reset,swing,tick,snapshot} from './engine.mjs';
const files={'/':['screen.html','text/html'],'/controller':['controller.html','text/html'],'/style.css':['style.css','text/css'],'/screen.js':['screen.js','text/javascript'],'/controller.js':['controller.js','text/javascript']};
const token=()=>randomBytes(24).toString('hex');
// C1 : adresse de la route par défaut (Wi-Fi/Ethernet réel) en tête, avant VPN, VM et WSL. connect() UDP n'envoie aucun paquet.
export const primaryAddress=()=>new Promise(r=>{const s=dgram.createSocket('udp4');s.on('error',()=>{s.close();r(null);});s.connect(53,'192.0.2.1',()=>{const a=s.address().address;s.close();r(a);});});
export const orderAddresses=(list,primary)=>[...new Set(list)].sort((a,b)=>(b===primary)-(a===primary));
export function createApp({pin=String(randomBytes(4).readUInt32BE()%900000+100000),tls=null,port=3000}={}){
 const g=newGame(),sessions=[null,null],streams=new Set();let serial=0;const admin=token();
 const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 const broadcast=()=>{const data='data: '+JSON.stringify(snapshot(g))+'\n\n';for(const s of streams){if(s.writableLength>65536){s.destroy();streams.delete(s);}else s.write(data);}};
 const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
 const handler=async(req,res)=>{try{
 const u=new URL(req.url,'http://local');const p=u.pathname;res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(req.method==='GET'&&files[p]){const [f,m]=files[p];res.writeHead(200,{'Content-Type':m+'; charset=utf-8','Cache-Control':'no-store'});return res.end(readFileSync(new URL('./public/'+f,import.meta.url)));}
 if(req.method==='GET'&&p==='/favicon.ico'){res.writeHead(204);return res.end();} // C2 : plus de 404 dans la console
 if(req.method==='GET'&&p==='/api/health')return send(res,200,{ok:true,version:'0.1.0',secure:!!tls});
 if(req.method==='GET'&&p==='/api/host'){if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return send(res,403,{error:'PC hôte uniquement'});const addresses=orderAddresses(Object.values(networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address),await primaryAddress()).map(a=>`${tls?'https':'http'}://${a}:${server.address()?.port??port}/controller`);return send(res,200,{pin,admin,addresses});}
 if(req.method==='GET'&&p==='/api/events'){if(streams.size>=24)return send(res,503,{error:'Trop de connexions'});res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});streams.add(res);res.on('close',()=>streams.delete(res));return broadcast();}
 if(req.method!=='POST'||!['/api/join','/api/swing','/api/reset','/api/leave'].includes(p))return send(res,404,{error:'Route inconnue'});
 if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON requis'});
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>2048){return send(res,413,{error:'Trop volumineux'});}}let d;try{d=JSON.parse(body);}catch{return send(res,400,{error:'JSON invalide'});}if(!d||typeof d!=='object'||Array.isArray(d))return send(res,400,{error:'Objet requis'});
 if(p==='/api/reset'){if(!equal(d.admin,admin))return send(res,403,{error:'Hôte uniquement'});if(d.clear===true){sessions.fill(null);g.players.fill(null);}reset(g);broadcast();return send(res,200,{ok:true});}
 if(p==='/api/join'){const existing=sessions.findIndex(s=>s&&equal(d.token,s.token));if(existing>=0)return send(res,200,{slot:existing,token:sessions[existing].token});if(!equal(d.pin,pin))return send(res,403,{error:'Code incorrect'});if(typeof d.name!=='string'||!d.name.trim()||d.name.trim().length>24)return send(res,400,{error:'Prénom de 1 à 24 caractères'});const i=sessions.indexOf(null);if(i<0)return send(res,409,{error:'Deux joueurs déjà inscrits'});sessions[i]={token:token(),serial:++serial};g.players[i]=d.name.trim();reset(g);broadcast();return send(res,200,{slot:i,token:sessions[i].token});}
 const i=sessions.findIndex(s=>s&&equal(d.token,s.token));if(i<0)return send(res,403,{error:'Session invalide'});
 if(p==='/api/leave'){sessions[i]=null;g.players[i]=null;reset(g);broadcast();return send(res,200,{ok:true});}
 const aim=Number.isFinite(d.aim)?Math.max(-1,Math.min(1,d.aim)):0;const power=Number.isFinite(d.power)?Math.max(0,Math.min(1,d.power)):0.5;return send(res,200,{hit:swing(g,i,performance.now(),aim,power)});
 }catch(e){if(!res.headersSent)send(res,500,{error:'Erreur serveur'});else res.end();console.error(e.message);}};
 const server=tls?https.createServer(tls,handler):http.createServer(handler);let last=performance.now();const timer=setInterval(()=>{const now=performance.now();tick(g,Math.min((now-last)/1000,0.05));last=now;broadcast();},33);timer.unref();server.on('close',()=>{clearInterval(timer);});return {server,g,pin,close:()=>{for(const s of streams)s.end();server.close();}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT invalide');const tls=process.env.TLS_KEY&&process.env.TLS_CERT?{key:readFileSync(process.env.TLS_KEY),cert:readFileSync(process.env.TLS_CERT)}:null;const app=createApp({port,tls});app.server.on('error',e=>{console.error(e.code,e.message);process.exitCode=1;});app.server.listen(port,'0.0.0.0',()=>console.log(`Écran : ${tls?'https':'http'}://localhost:${port} | code : ${app.pin}`));}
