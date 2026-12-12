export const W=960,H=540;
export const newGame=()=>({players:[null,null],score:[0,0],ball:{x:W/2,y:H/2,vx:0,vy:0},paddles:[H/2,H/2],phase:'waiting',winner:null,serve:0,lastHit:[-1e9,-1e9]});
export function reset(g){const players=g.players; Object.assign(g,newGame(),{players});g.phase=players.every(Boolean)?'ready':'waiting';}
export function swing(g,i,now,aim=0,power=0.5){
 if(![0,1].includes(i)||!g.players[i]||!g.players.every(Boolean)||now-g.lastHit[i]<180||g.phase==='finished')return false;
 g.lastHit[i]=now; const b=g.ball,dir=i===0?1:-1;
 if(g.phase==='ready'&&g.serve===i){b.x=i===0?110:W-110;b.y=g.paddles[i];b.vx=dir*420;b.vy=aim*180;g.phase='playing';return true;}
 if(g.phase!=='playing'||Math.sign(b.vx)===dir||Math.abs(b.x-(i===0?100:W-100))>115||Math.abs(b.y-g.paddles[i])>75)return false;
 b.vx=dir*(430+Math.max(0,Math.min(1,power))*290);b.vy=Math.max(-340,Math.min(340,aim*300+(b.y-g.paddles[i])*2));return true;
}
export function tick(g,dt){if(g.phase!=='playing')return; const b=g.ball;
 for(let i=0;i<2;i++){let target=Math.max(55,Math.min(H-55,b.y));let delta=target-g.paddles[i];g.paddles[i]+=Math.sign(delta)*Math.min(Math.abs(delta),dt*490);}
 b.x+=b.vx*dt;b.y+=b.vy*dt;
 if(b.y<25){b.y=25;b.vy=Math.abs(b.vy);}if(b.y>H-25){b.y=H-25;b.vy=-Math.abs(b.vy);}
 if(b.x<0||b.x>W){const i=b.x<0?1:0;g.score[i]++;g.serve=1-g.serve;g.ball={x:W/2,y:H/2,vx:0,vy:0};if(g.score[i]>=7&&g.score[i]-g.score[1-i]>=2){g.phase='finished';g.winner=i;}else g.phase='ready';}
}
export function snapshot(g){const {lastHit,...safe}=g;return safe;}
