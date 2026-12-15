// M0.3: presentation only. Stylized 2.5D skin attached to the existing measured rig.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const mul=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k});
const mid=(a,b)=>mul(add(a,b),.5);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>{const n=norm(a);return n>.001?mul(a,1/n):null;};
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
export function headFrame(p){
 if(![11,12,23,24].every(j=>p?.[j]))return null;
 const s=mid(p[11],p[12]),h=mid(p[23],p[24]),up=unit(sub(s,h));
 const right=unit(sub(p[12],p[11]));if(!up||!right)return null;
 const forward=unit(cross(right,up));if(!forward)return null;
 // Nose is not a skull center. Attach a neck to the torso; allow bounded head lean.
 const axis=p[0]?unit(sub(p[0],s))??up:up;
 const lean=clamp(dot(axis,right),-.38,.38);
 const headUp=unit(add(up,mul(right,lean)));if(!headUp)return null;
 const neck=add(s,mul(up,.095)),center=add(neck,mul(headUp,.235));
 return {neck,center,up:headUp,right,forward,shoulders:s};
}
export function cameraView(p,view='front'){
 const a=view==='side'?Math.PI/2:view==='three-quarter'?Math.atan2(.57,.82):0;
 return {x:p.x*Math.cos(a)+p.z*Math.sin(a),y:p.y,d:p.z*Math.cos(a)-p.x*Math.sin(a)};
}
export function drawAthlete(ctx,pose,{view='front',cx=1000,cy=302,scale=74,hand='right',trail=[],debug=false,opacity={},depthOrder=null,frame=0}={}){
 if(!pose)return;
 const q={};for(const [id,p] of Object.entries(pose)){if(!p)continue;const a=cameraView(p,view);q[id]={x:cx+a.x*scale,y:cy-a.y*scale,d:a.d};}
 const proj=p=>{const a=cameraView(p,view);return {x:cx+a.x*scale,y:cy-a.y*scale,d:a.d};};
 const ellipse=(p,rx,ry,angle,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(.5,rx),Math.max(.5,ry),angle,0,Math.PI*2);ctx.fill();};
 const stroke=(a,b,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
 const poly=(ps,color)=>{ctx.fillStyle=color;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();};
 const skin='#c99168',light='#e1b18a',shadow='#a96e50',shirt='#187f8b',navy='#253b50';
 const limb=(a,b,w1,w2,color,highlight)=>{
  if(!a||!b)return;const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);
  if(n<.1){ellipse(a,w1,w1,0,color);return;}
  const nx=-dy/n,ny=dx/n;
  poly([{x:a.x+nx*w1,y:a.y+ny*w1},{x:b.x+nx*w2,y:b.y+ny*w2},{x:b.x-nx*w2,y:b.y-ny*w2},{x:a.x-nx*w1,y:a.y-ny*w1}],color);
  ellipse(a,w1,w1,0,color);ellipse(b,w2,w2,0,color);
  if(highlight)stroke({x:a.x+nx*w1*.32,y:a.y+ny*w1*.32},{x:b.x+nx*w2*.32,y:b.y+ny*w2*.32},highlight,Math.max(1,w2*.4));
 };
 const r=scale/74,parts=[];const op=ids=>Math.min(...ids.map(i=>opacity[i]??1));
 const addPart=(ids,fn)=>{const a=ids.map(i=>q[i]);if(a.every(Boolean))parts.push({id:ids.join('-'),alpha:op(ids),d:a.reduce((s,p)=>s+p.d,0)/a.length,fn:()=>fn(...a)});};
 for(let k=1;k<trail.length;k++)if(trail[k-1]&&trail[k])stroke(proj(trail[k-1]),proj(trail[k]),'rgba(233,194,111,'+(.06+.36*k/trail.length)+')',1.8*r);
 // Depth-sort continuous limbs and clothing panels instead of drawing disconnected sticks.
 for(const [a,b,c] of [[23,25,27],[24,26,28]]){
  addPart([a,b],(h,k)=>{limb(h,k,8*r,5.7*r,navy,'#49647b');});
  addPart([b,c],(k,f)=>{limb(k,f,5.2*r,3.8*r,skin,light);ellipse(f,8*r,4*r,0,'#e3e7e4');});
 }
 for(const [a,b,c] of [[11,13,15],[12,14,16]]){
  addPart([a,b],(s,e)=>{limb(s,e,6.6*r,4.7*r,skin,light);const sleeve={x:s.x+(e.x-s.x)*.36,y:s.y+(e.y-s.y)*.36};limb(s,sleeve,7.8*r,6.3*r,shirt,'#51a3a9');});
  addPart([b,c],(e,w)=>{limb(e,w,4.8*r,3.2*r,skin,light);ellipse(w,4.6*r,4.9*r,0,light);if(c===(hand==='right'?16:15))ellipse(w,4.8*r,2.7*r,0,'#e5e9e6');});
 }
 if([11,12,23,24].every(j=>q[j])){
  const a=q[11],b=q[12],c=q[24],d=q[23];
  const sx=(a.x+b.x)/2,sy=(a.y+b.y)/2,hx=(c.x+d.x)/2,hy=(c.y+d.y)/2;
  const dx=b.x-a.x,dy=b.y-a.y,n=Math.max(.1,Math.hypot(dx,dy));
  // Retain a visible body volume in profile even when the shoulders overlap.
  const ux=n<.2?1:dx/n,uy=n<.2?0:dy/n,sw=Math.max(9*r,n/2+5*r),hw=Math.max(8*r,Math.hypot(c.x-d.x,c.y-d.y)/2+4*r);
  const pts=[{x:sx-ux*sw,y:sy-uy*sw},{x:sx+ux*sw,y:sy+uy*sw},{x:hx+ux*hw,y:hy+uy*hw},{x:hx-ux*hw,y:hy-uy*hw}];
  parts.push({id:'torso',alpha:op([11,12,23,24]),d:(a.d+b.d+c.d+d.d)/4,fn:()=>{poly(pts,shirt);poly([pts[1],pts[2],{x:hx,y:hy},{x:sx,y:sy}],'#126773');stroke(pts[2],pts[3],navy,5*r);ellipse({x:sx,y:sy},6*r,3*r,Math.atan2(uy,ux),'#d0e4dc');}});
 }
 const head=headFrame(pose);
 if(head){
  const n=proj(head.neck),s=proj(head.shoulders),c=proj(head.center),u=proj(add(head.center,mul(head.up,.25)));
  const angle=Math.atan2(u.x-c.x,-(u.y-c.y));
  parts.push({id:'head',alpha:op([11,12,23,24]),d:c.d,fn:()=>{
   stroke(s,n,shadow,8*r);stroke(n,c,skin,9*r);
   ellipse(c,12.3*r,15.8*r,angle,skin);
   const hair={x:c.x+Math.sin(angle)*7*r,y:c.y-Math.cos(angle)*7*r};
   ellipse(hair,12.1*r,10.1*r,angle,'#26343e');
   const face={x:c.x-Math.sin(angle)*3*r,y:c.y+Math.cos(angle)*3*r};
   ellipse(face,10*r,9.5*r,angle,light);
   // Minimal neutral face, not a reconstruction of facial identity.
   const shift=view==='front'?0:view==='side'?-5*r:-2.2*r;
   ellipse({x:c.x-4*r+shift,y:c.y+1*r},1.15*r,1.3*r,0,'#26343e');
   if(view!=='side')ellipse({x:c.x+4*r+shift,y:c.y+1*r},1.15*r,1.3*r,0,'#26343e');
   stroke({x:c.x-2*r+shift,y:c.y+7*r},{x:c.x+2*r+shift,y:c.y+7*r},'#925d49',1*r);
  }});
 }
 const ordered=depthOrder?depthOrder.sort(parts,frame):parts.sort((a,b)=>a.d-b.d);for(const p of ordered){ctx.save();ctx.globalAlpha=p.alpha;p.fn();ctx.restore();}
 if(debug)for(const [id,p] of Object.entries(q)){ctx.save();ctx.globalAlpha=opacity[id]??1;ellipse(p,2.8*r,2.8*r,0,'#f1cb73');ctx.restore();}
}
