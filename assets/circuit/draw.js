'use strict';
const Art=(()=>{
  const {sin,cos,PI,max,min,atan2}=Math;
  const canvas=document.getElementById('view'),ctx=canvas.getContext('2d');
  const cyan='#59ffdf',pink='#ff457e',blue='#64bcff';
  function stroke(c,pts,color,w){
    c.beginPath();for(const p of pts)c.lineTo(...p);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function poly(c,pts,color){
    c.beginPath();for(const p of pts)c.lineTo(...p);
    c.fillStyle=color;c.fill();
  }
  function grad(c,y,end,...colors){
    const g=c.createLinearGradient(0,y,0,end);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  const skyline=document.createElement('canvas');
  skyline.width=4800;skyline.height=320;
  const sky=skyline.getContext('2d'),rand=Circuit.rng(88);
  sky.fillStyle=grad(sky,0,280,'#090f30','#3a286b','#df508d','#ffae80');sky.fillRect(0,0,4800,320);
  for(let i=0;i<1500;i++){sky.fillStyle='#cccfff77';sky.fillRect(rand()*4800,rand()*170,2,1)}
  {
    const x=725;
    sky.fillStyle=grad(sky,25,155,'#fff6c9','#ff6387');
    sky.beginPath();sky.arc(x,102,58,0,2*PI);sky.fill();
    for(let j=0;j<9;j++){sky.fillStyle='#963575';sky.fillRect(x-60,102+j*7,120,1+j/2)}
  }
  for(let layer=0;layer<3;layer++)for(let x=0;x<4800;){
    const w=20+rand()*65,h=40+rand()*(220-layer*40),y=300-h;
    sky.fillStyle=['#523364','#241c49','#0a112a'][layer];sky.fillRect(x,y,w,h+20);
    sky.fillRect(x+w*.3,y-12,w*.4,16);sky.fillRect(x+w*.45,y-37,2,40);
    const col=rand()<.5?'#ff609e':'#44eafb';
    sky.fillStyle=col;sky.fillRect(x+w*.45,y-38,3,3);
    if(rand()<.6)sky.fillRect(x+3,y+2,2,h*.7);
    for(let a=8;a<w-4;a+=7)for(let b=6;b<h;b+=7)if(rand()<.36){
      sky.fillStyle=rand()<.7?col+'95':'#ffdb9baf';sky.fillRect(x+a,y+b,4,3);
    }
    x+=w+rand()*12;
  }
  function car(c,x,y,s,color,brake){
    c.save();c.translate(x,y);c.scale(s,s);
    c.fillStyle='#030513bb';c.beginPath();c.ellipse(0,0,136,15,0,0,PI*2);c.fill();
    c.fillStyle='#030611';for(const i of [-1,1])c.fillRect(i*88-17,-47,34,48);
    c.shadowColor=color;c.shadowBlur=17;
    stroke(c,[[-92,-9],[92,-9]],color,4);c.shadowBlur=0;
    poly(c,[[-110,-28],[-116,-66],[-85,-76],[-59,-108],[56,-108],[87,-76],[116,-66],[110,-28],[81,-12],[-81,-12]],grad(c,-108,-10,'#ccffff',color,'#2e3663','#101426'));
    poly(c,[[-74,-75],[-54,-103],[54,-103],[74,-75]],grad(c,-104,-75,'#394574','#090d20'));
    for(let i=0;i<4;i++)stroke(c,[[-58-i*3,-98+i*6],[58+i*3,-98+i*6]],'#6571a5',1.5);
    poly(c,[[-110,-61],[110,-61],[96,-31],[-96,-31]],'#090d1b');
    stroke(c,[[-111,-66],[0,-63],[111,-66]],'#a6efff',2);
    for(const d of [-1,1]){
      c.save();c.scale(d,1);
      poly(c,[[61,-72],[91,-73],[113,-68],[45,-68]],'#c7ffff');
      c.shadowColor='#ff003c';c.shadowBlur=brake?28:13;
      stroke(c,[[104,-55],[47,-55],[31,-47]],brake?'#fff3b6':'#ff184f',brake?9:5);
      stroke(c,[[100,-46],[55,-46]],'#ff3354',3);c.shadowBlur=0;
      stroke(c,[[79,-19],[95,-26]],'#8c9eb7',6);c.restore();
    }
    c.fillStyle='#dddfff';c.fillRect(-20,-39,40,13);c.fillStyle='#070f21';c.textAlign='center';c.font='bold 10px monospace';c.fillText('EB·07',0,-29);
    c.restore();
  }
  function chase(t,c,others){
    const a=c.angle-c.turn*.1,dx=cos(a),dy=sin(a);
    const off=((a/(PI*2)*4800)%4800+4800)%4800;
    ctx.drawImage(skyline,-off,0);ctx.drawImage(skyline,4800-off,0);
    ctx.fillStyle=grad(ctx,246,720,'#642956','#171530','#070e20');ctx.fillRect(0,246,1200,500);
    function local(x,y){return [(x-c.x)*dy*-1+(y-c.y)*dx,(x-c.x)*dx+(y-c.y)*dy+10]}
    function screen([x,z],h=0){return [600+x*790/z,234+(4.8-h)*790/z]}
    // Reflected window lights below the elevated roadway.
    for(let i=0;i<220;i++){
      const x=((i*199-off)%1200+1200)%1200,y=250+(i%21)*3;
      ctx.fillStyle=i%3?'#46ddfc38':'#ff6aaa55';
      ctx.fillRect(x,y,2+i%6,1+i%4);
    }
    const objects=[];
    for(let j=-12;j<min(105,t.size-12);j++){
      const i=c.index+j,p=t.at(i),next=t.at(i+1);
      const z=local(p.x,p.y)[1];
      if(z< -t.w||z>260)continue;
      objects.push([z,()=>{
        function side(point,l){return local(point.x+l*point.nx,point.y+l*point.ny)}
        function band(l,r,color,h=0,h2=h){
          const points=[side(p,l),side(next,l),side(next,r),side(p,r)];
          const clipped=[];
          for(let k=0;k<4;k++){
            const [x,d]=points[k],[x2,d2]=points[(k+1)%4],v=k<2?h:h2,v2=(k+1)%4<2?h:h2;
            if(d>=2)clipped.push(screen([x,d],v));
            if((d>=2)!==(d2>=2)){
              const f=(2-d)/(d2-d);
              clipped.push(screen([x+(x2-x)*f,2],v+(v2-v)*f));
            }
          }
          if(clipped.length){poly(ctx,clipped,color);ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.stroke()}
        }
        const w=t.w,idx=(i+t.size)%t.size;
        band(-w,w,idx%2?'#22243a':'#24263e');
        if(idx%4===0)band(-.09,.09,'#9299bf');
        if(idx===0)for(let k=0;k<20;k++)band(-w+k*w/10,-w+(k+1)*w/10,k%2?'#080e22':'#fff');
        for(const d of [-1,1]){
          const col=d>0?pink:cyan;
          band(d*(w-.85),d*w,idx%4<2?col:'#ced2e9');
          band(d*w,d*w,'#101327',0,1.55);
          band(d*w,d*w,col,1.36,1.58);
          band(d*(w-1),d*(w-2.6),col+'26');
          band(d*(w-2.6),d*(w-4),col+'10');
          if(idx%9===0){
            const b=side(p,d*(w+1));
            if(b[1]>5&&b[1]<100){
              const [x,y]=screen(b,3.4),scale=790/b[1];
              const bend=sin(t.at(i+7).angle-p.angle);
              if(Math.abs(bend)>.18){
                ctx.save();ctx.translate(x,y);ctx.scale(scale*Math.sign(bend),scale);
                ctx.fillStyle='#111728';ctx.fillRect(-1.15,-1,2.3,2);
                stroke(ctx,[[-.48,-.78],[.48,0],[-.48,.78]],'#ffd878',.32);
                ctx.restore();
              }
            }
          }
          if(idx%6===0){
            const b=side(p,d*w);
            if(b[1]>3){
              const top=screen(b,6),end=screen(side(p,d*(w-2)),6);
              stroke(ctx,[screen(b,1),top],'#263754',max(1,115/b[1]));
              ctx.shadowBlur=16;ctx.shadowColor=col;stroke(ctx,[top,end],col,max(2,125/b[1]));ctx.shadowBlur=0;
            }
          }
        }
      }]);
    }
    for(const o of others){
      const b=local(o.x,o.y);
      if(b[1]>12&&b[1]<150&&absAngle(o.angle-a)<1.4){
        const [x,y]=screen(b);
        objects.push([b[1]-.8,()=>car(ctx,x,y,7.5/b[1],o.color,o.gas<0)]);
      }
    }
    objects.sort((a,b)=>b[0]-a[0]);for(const [,fn] of objects)fn();
    ctx.save();ctx.globalAlpha=.24;
    for(let i=0;i<90;i++){
      const y=300+(i*43+c.ticks*c.v*.05)%420,x=(i*137)%1200;
      stroke(ctx,[[x,y],[x+(x-600)*.026,y+6]],'#9dabc4',1);
    }
    ctx.restore();
    const glow=grad(ctx,596,720,'#ff235c88','#ff235c00');
    for(const d of [-1,1]){
      poly(ctx,[[600+d*50,594],[600+d*105,594],[600+d*150,720],[600+d*65,720]],glow);
    }
    car(ctx,600,614,1.05,'#38e2fb',c.gas<0);
    ctx.textAlign='right';ctx.font='italic bold 56px monospace';ctx.fillStyle='white';ctx.fillText(Math.round(c.v*3.6)+' km/h',1160,675);
    ctx.save();ctx.translate(20,510);ctx.scale(.44/t.scale,.44/t.scale);
    stroke(ctx,t.path.map(p=>[p.x,p.y]),'#bdd1fe',8);
    for(const o of [...others,c]){ctx.fillStyle=o===c?cyan:o.color;ctx.beginPath();ctx.arc(o.x,o.y,13*t.scale,0,7);ctx.fill()}
    ctx.restore();
  }
  function absAngle(a){return Math.abs(atan2(sin(a),cos(a)))}
  function overhead(t,cars,lead,points){
    ctx.fillStyle='#071022';ctx.fillRect(0,0,1200,720);
    ctx.save();ctx.translate(128,7);ctx.scale(1.85,1.85);
    for(let i=-70;i<600;i+=20)stroke(ctx,[[i,0],[i,390]],'#142440',.6);
    for(let i=0;i<400;i+=20)stroke(ctx,[[-70,i],[600,i]],'#142440',.6);
    ctx.scale(1/t.scale,1/t.scale);
    const path=[...t.path,t.path[0]].map(p=>[p.x,p.y]);
    ctx.lineJoin='round';ctx.shadowBlur=18;ctx.shadowColor='#007dbb';
    stroke(ctx,path,'#56dce9',2*t.w+2);ctx.shadowBlur=0;
    stroke(ctx,path,'#26374e',2*t.w);
    ctx.setLineDash([4,6]);stroke(ctx,path,'#7295ad',.7);ctx.setLineDash([]);
    for(let j=0;j<24;j++){
      const p=t.at(Math.round(t.size*j/24));
      stroke(ctx,[-1,1].map(d=>[p.x+p.nx*d*t.w,p.y+p.ny*d*t.w]),j?'#56b5ce77':'white',j?1:3);
    }
    if(points)for(const [x,y] of points){ctx.fillStyle=pink;ctx.beginPath();ctx.arc(x*t.scale,y*t.scale,5*t.scale,0,7);ctx.fill()}
    for(const c of cars){
      if(c===lead||c.color)stroke(ctx,c.trail,c.color||cyan,1.4);
      ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.angle);ctx.scale(t.scale,t.scale);
      ctx.fillStyle=c.status==='撞墙'?pink:c.color||blue;
      ctx.fillRect(-3,-1.7,6,3.4);ctx.restore();
    }
    if(lead){
      AI.angles.forEach((v,i)=>stroke(ctx,[[lead.x,lead.y],[lead.x+cos(lead.angle+v)*lead.rays[i],lead.y+sin(lead.angle+v)*lead.rays[i]]],'#63ffdb99',.8));
      ctx.fillStyle=cyan;ctx.beginPath();ctx.arc(lead.x,lead.y,4*t.scale,0,7);ctx.fill();
    }
    ctx.restore();
  }
  return {overhead,chase,stroke};
})();
