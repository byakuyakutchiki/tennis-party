import {strikeWindow,windowBounds} from './strike-window.js';
// P0: perspective presentation of the existing 2D arcade court, not a new physics engine.
// J1 faces away from the viewer; anatomical right is screen right. J2 faces J1.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function courtPoint(depth,lateral){
 const t=clamp(depth/960,0,1),scale=1.48-.80*t;
 return {x:480+(lateral-270)*scale,y:488-412*t,scale};
}
export function armTarget(angle,hand='right',cameraArm=null,i=0){
 const h=hand==='left'?-1:1,imu=clamp((Number.isFinite(angle)?angle:0)/90,-1,1);
 const side=Number.isFinite(cameraArm)?clamp(cameraArm,-1,1)*.70+imu*.30:clamp(h*.48+imu*.64,-1,1);
 return (i===0?1:-1)*side;
}
export function strokeProgress(age){return Number.isFinite(age)&&age>=0&&age<440?age/440:null;}
const line=(ctx,a,b,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();};
const oval=(ctx,x,y,rx,ry,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();};
const poly=(ctx,pts,color)=>{ctx.fillStyle=color;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();};
const courtLine=(ctx,x1,y1,x2,y2,color='#dcead4',width=2)=>{const a=courtPoint(x1,y1),b=courtPoint(x2,y2);line(ctx,[a.x,a.y],[b.x,b.y],color,width);};
export function drawCourt(ctx){
 const g=ctx.createLinearGradient(0,0,0,540);g.addColorStop(0,'#132b38');g.addColorStop(.28,'#416c71');g.addColorStop(.29,'#163b38');g.addColorStop(1,'#0e2e2e');ctx.fillStyle=g;ctx.fillRect(0,0,960,540);
 // Current collision limits (x depth, y lateral), presented without changing simulation.
 poly(ctx,[[0,25],[960,25],[960,515],[0,515]].map(([x,y])=>courtPoint(x,y)),'#347d6b');
 for(const y of [25,75,465,515])courtLine(ctx,0,y,960,y);
 for(const x of [100,270,480,690,860])courtLine(ctx,x,x===270||x===690?75:25,x,x===270||x===690?465:515);
 courtLine(ctx,270,270,690,270);
}
export function drawNet(ctx){
 const a=courtPoint(480,25),b=courtPoint(480,515);const h=20*a.scale;
 poly(ctx,[{x:a.x,y:a.y-h},{x:b.x,y:b.y-h},b,a],'#18383bd9');
 for(let i=0;i<=28;i++){const x=a.x+(b.x-a.x)*i/28;line(ctx,[x,a.y-h],[x,a.y],'#b4d2cc55',.7);}
 for(let i=1;i<4;i++){const y=a.y-h+i*h/4;line(ctx,[a.x,y],[b.x,y],'#b4d2cc55',.7);}
 line(ctx,[a.x,a.y-h],[b.x,b.y-h],'#f4f4e9',2.4);for(const p of [a,b])line(ctx,[p.x,p.y],[p.x,p.y-h-4],'#e8ebdd',4);
}
export function drawAvatar(ctx,{i=0,lateral=270,angle=0,hand='right',cameraArm=null,strokeAge=Infinity,walk=0,skin='#dca67e',shirt='#44a9de',hair='#25333d'}={}){
 const p=courtPoint(i===0?100:860,lateral),s=p.scale*.85,age=strokeProgress(strokeAge),hit=age===null?0:Math.sin(Math.PI*age),stride=clamp(walk,-1,1)*5;
 let reach=armTarget(angle,hand,cameraArm,i);if(age!==null)reach=clamp(reach*(1-hit)+((i===0?1:-1)*(hand==='left'?-1:1))*Math.cos(age*Math.PI)*hit,-1,1);
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);
 oval(ctx,0,2,23,7,'#102b2b88');
 const feet=[[-10-stride,-1],[10+stride,-1]],hips=[[-7,-31],[7,-31]];
 for(let j=0;j<2;j++){line(ctx,hips[j],[feet[j][0]*.9,-15],'#273949',10);line(ctx,[feet[j][0]*.9,-15],feet[j],skin,7);line(ctx,[feet[j][0]-5,-1],[feet[j][0]+5,-1],'#f5f2e7',7);}
 ctx.fillStyle=shirt;ctx.beginPath();ctx.moveTo(-17,-62);ctx.quadraticCurveTo(0,-70,17,-62);ctx.lineTo(12,-32);ctx.quadraticCurveTo(0,-28,-12,-32);ctx.closePath();ctx.fill();
 line(ctx,[-10,-33],[10,-33],'#273949',4);
 const h=(hand==='left'?-1:1)*(i===0?1:-1),shoulder=[h*15,-60],other=[-h*15,-60],elbow=[h*20+reach*9,-45-hit*4],wrist=[reach*39,-49-hit*10];
 line(ctx,other,[-h*20,-43],skin,7);line(ctx,[-h*20,-43],[-h*6,-40],skin,6);
 line(ctx,shoulder,elbow,skin,8);line(ctx,elbow,wrist,skin,7);
 const tilt=clamp(angle,-90,90)*Math.PI/180*(i===0?1:-1),rAngle=tilt*.60+reach*.55;
 const end=[wrist[0]+Math.sin(rAngle)*30,wrist[1]-Math.cos(rAngle)*30];line(ctx,wrist,end,'#e5e9e9',4);
 ctx.save();ctx.translate(...end);ctx.rotate(rAngle);ctx.strokeStyle='#e7e9ef';ctx.lineWidth=3;ctx.fillStyle='#bad7d33c';ctx.beginPath();ctx.ellipse(0,-10,11,16,0,0,Math.PI*2);ctx.fill();ctx.stroke();for(const x of [-5,0,5])line(ctx,[x,-22],[x,2],'#e1eded88',.8);for(const y of [-18,-11,-4])line(ctx,[-8,y],[8,y],'#e1eded88',.8);ctx.restore();
 oval(ctx,0,-77,11,13,skin);oval(ctx,0,-81,11,9,hair);
 if(i===1){oval(ctx,-4,-75,1.3,1.3,'#222');oval(ctx,4,-75,1.3,1.3,'#222');}
 ctx.restore();
}
// Visual height only (the engine has none): racket height at each baseline, arc over the net. The shadow keeps the true lateral position.
export function ballHeight(depth){const t=clamp((depth-100)/760,0,1);return 40+62*Math.sin(Math.PI*t);}
export function drawBall(ctx,ball){const p=courtPoint(ball.x,ball.y),z=ballHeight(ball.x)*p.scale*.85;oval(ctx,p.x,p.y+2,7*p.scale,2.7*p.scale,'#183b3888');oval(ctx,p.x,p.y-z,5.5*p.scale,5.5*p.scale,'#e1ff68');ctx.strokeStyle='#183b38';ctx.lineWidth=1;ctx.stroke();}

 // Training overlay follows authoritative paddle location, not the smoothed avatar.
 export function drawStrikeGuide(ctx,state,i){
  const w=strikeWindow(state,i);if(!w?.active)return;
  const b=windowBounds(i,state.paddles[i]),ready=w.status==='in_window';
  const corners=[[b.near,b.left],[b.far,b.left],[b.far,b.right],[b.near,b.right]].map(([x,y])=>courtPoint(x,y));
  ctx.save();poly(ctx,corners,ready?'#d9f56a55':'#5abddc28');
  ctx.strokeStyle=ready?'#edff97':'#83d0e4';ctx.lineWidth=ready?3:2;ctx.setLineDash(ready?[]:[7,5]);
  ctx.beginPath();corners.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();ctx.restore();
 }
