'use strict';
const Circuit = (() => {
  const {sin,cos,hypot,atan2,PI,abs,min,max,round,floor} = Math;
  const clamp=(v,a,b)=>max(a,min(b,v));
  const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const layouts=[
    ['霓虹椭圆',13,[[125,100],[340,100],[412,170],[370,270],[135,280],[65,205]]],
    ['海岸快线',12,[[85,98],[235,70],[410,110],[395,245],[260,217],[125,295],[60,216]]],
    ['雾岭回环',9,[[85,90],[264,70],[421,116],[369,203],[433,292],[259,312],[183,210],[80,271],[45,169]]],
    ['中央街区',9,[[70,65],[240,65],[250,158],[408,150],[408,293],[287,302],[248,235],[140,300],[67,276]]],
    ['极夜大奖赛',9,[[90,55],[394,52],[430,120],[318,163],[425,260],[352,320],[242,274],[195,161],[91,268],[43,167]]],
    ['霓虹高速环线',14,[[91,67],[195,67],[371,67],[451,111],[445,234],[384,300],[271,275],[124,322],[49,260],[46,121]],4],
    ['天际国际赛车场',12,[[98,60],[244,60],[412,60],[446,119],[325,155],[393,224],[431,302],[272,316],[216,222],[121,292],[55,243],[98,164],[49,101]],3]
  ];
  const dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
  function track([name,w,points,scale=1]) {
    const raw=[], n=points.length;
    for(let i=0;i<n;i++){
      const [a,b,c,d]=[-1,0,1,2].map(k=>points[(i+k+n)%n]);
      for(let j=0;j<80;j++){
        const t=j/80;
        const xy=[0,1].map(k=>b[k]+.5*t*((c[k]-a[k])+t*((2*a[k]-5*b[k]+4*c[k]-d[k])+t*(3*(b[k]-c[k])+d[k]-a[k]))));
        raw.push({x:xy[0]*scale,y:xy[1]*scale});
      }
    }
    raw.push(raw[0]);
    const lengths=[0];
    for(let i=1;i<raw.length;i++) lengths.push(lengths[i-1]+dist(raw[i],raw[i-1]));
    const length=lengths.at(-1), size=round(length/3), step=length/size;
    if(size<60) throw Error('赛道太短');
    let k=1;
    const path=Array.from({length:size},(_,i)=>{
      while(lengths[k]<i*step) k++;
      const a=raw[k-1],b=raw[k],f=(i*step-lengths[k-1])/(lengths[k]-lengths[k-1]);
      return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
    });
    const at=i=>path[(i%size+size)%size];
    const stride=520*scale, mask=new Uint8Array(stride*390*scale);
    path.forEach((p,i)=>{
      if(p.x<w+2||p.y<w+2||p.x>510*scale-w||p.y>385*scale-w) throw Error('弯道越界，请往里移');
      for(let j=0;j<i;j++) if(min(i-j,size-i+j)*step>3*w && (p.x-path[j].x)**2+(p.y-path[j].y)**2<(2*w+2)**2) throw Error('道路交叉或过近');
      const a=at(i-1),b=at(i+1);
      p.angle=atan2(b.y-a.y,b.x-a.x);
      p.nx=-sin(p.angle); p.ny=cos(p.angle);
      for(let y=round(p.y-w);y<=p.y+w;y++){
        const r=Math.sqrt(max(0,w*w-(y-p.y)**2));
        mask.fill(1,y*stride+Math.ceil(p.x-r),y*stride+floor(p.x+r)+1);
      }
    });
    return {name,w,scale,points,path,size,step,length,at,mask,stride};
  }
  // Arcade tuning in SI units. Power is effective wheel power in kW.
  const specs=[
    {name:'DMC-12',color:'#b8d4e7',mass:1230,length:4.4,width:2,top:48,engine:'V6'},
    {name:'AMG ONE',color:'#afbfcf',mass:1695,length:4.76,width:2.04,top:97,engine:'V6 Hybrid',power:710,launch:10.8,drag:.47,brake:13,grip:14,aero:.0026,response:.33,base:2.72,traction:.95},
    {name:'Zonda R',color:'#303444',mass:1070,length:4.89,width:2.06,top:94,engine:'V12',power:490,launch:9.6,drag:.51,brake:14.5,grip:14.6,aero:.003,response:.44,base:2.73,traction:.68},
    {name:'Ferrari F80',color:'#f3212c',mass:1525,length:4.84,width:2.06,top:97,engine:'V6 Hybrid',power:790,launch:11.8,drag:.5,brake:13.7,grip:13.7,aero:.0032,response:.36,base:2.67,traction:.92},
    {name:'McLaren W1',color:'#ff7909',mass:1400,length:4.64,width:2.08,top:97,engine:'V8 Hybrid',power:830,launch:10,drag:.44,brake:13.4,grip:14.3,aero:.0031,response:.41,base:2.68,traction:.61},
    {name:'Bugatti Divo',color:'#274375',mass:1960,length:4.64,width:2.02,top:105,engine:'W16',power:990,launch:10.4,drag:.58,brake:12.7,grip:13.9,aero:.0022,response:.28,base:2.71,traction:.9},
  ];
  function dynamics(c,steer,gas){
    const s=specs[c.model],v=Math.abs(c.v);
    c.turn+=s.response*(clamp(steer,-1,1)-c.turn);
    const load=s.aero*v*v;
    const thrust=gas<0?gas*(s.brake+load):gas*min(s.launch,1000*s.power/(s.mass*max(v,1)));
    const accel=thrust-.18-s.drag*v*v/s.mass;
    c.v=c.racing&&c.v<=0?clamp(c.v+(gas<0&&!c.genes?-5:gas>0?thrust:3)/30,-9,gas>0?s.top:0):clamp(c.v+accel/30,0,s.top);
    const loss=(1-s.traction)*max(0,gas)*abs(c.turn);
    const limit=(s.grip+load)*(1-loss)/max(1,abs(c.v));
    const desired=c.v*Math.tan(c.turn*.23)/s.base;
    c.yaw+=(clamp(desired,-limit,limit)-c.yaw)*min(.86,680/s.mass);
    if(c.racing)c.slip-=clamp(desired-c.yaw,-1,1)*loss*1.5;
  }
  function spawn(t,genes=null,model=0) {
    const {x,y,angle}=t.at(0);
    return {model,x,y,angle,genes,v:0,turn:0,yaw:0,slip:0,spin:0,index:0,peak:0,gates:0,lap:0,ticks:0,last:0,splits:[0],stall:0,
      times:[],trail:[],status:'',rays:new Float32Array(9),input:new Float32Array(12),h:new Float32Array(12),z:new Float32Array(8)};
  }
  function wall(c,p,delta,side,depth){
    // Resolve only the overlap. Project velocity onto the wall and its normal.
    c.x-=side*depth*p.nx;
    c.y-=side*depth*p.ny;
    const s=sin(delta),d=cos(delta);
    const normal=c.v*s+c.slip*d;
    if(normal*side<=0)return;
    const tangent=c.v*d-c.slip*s;
    const friction=min(abs(tangent),.16*abs(normal)+.05);
    const slide=tangent-Math.sign(tangent)*friction;
    const bounce=-normal*(abs(normal)>3?.22:0);
    c.v=slide*d+bounce*s;
    c.slip=bounce*d-slide*s;
    c.spin=clamp(c.spin-.16*normal*d,-1.5,1.5);
    if(abs(normal)>2&&(!c.impact||c.ticks-c.impact>6))c.impact=c.ticks;
  }
  function drive(t,c,steer,gas,laps=3){
    if(c.status) return;
    c.ticks++;
    powertrain(c,steer,gas);
    integrate(t,c,laps);
  }
  function powertrain(c,steer,gas){
    if(c.model)return dynamics(c,steer,gas);
    c.turn+=.32*(clamp(steer,-1,1)-c.turn);
    if(c.racing&&c.v<=0){
      const accel=gas<0&&!c.genes?-5:gas>0?15:3;
      c.v=clamp(c.v+accel/30,-9,gas>0?48:0);
    }else c.v=clamp(c.v+(gas*(gas<0?23:11)-.55-.0038*c.v*c.v)/30,0,48);
    const limit=16/max(1,abs(c.v));
    c.yaw=clamp(c.v*Math.tan(c.turn*.26)/3,-limit,limit);
  }
  function integrate(t,c,laps){
    c.angle+=(c.yaw+c.spin)/30;
    if(c.racing){
      c.x-=sin(c.angle)*c.slip/30;c.y+=cos(c.angle)*c.slip/30;
      c.slip*=.86;c.spin*=.86;
    }
    c.x+=cos(c.angle)*c.v/30; c.y+=sin(c.angle)*c.v/30;
    let closest=c.index, d=Infinity;
    for(let j=c.index-2;j<=c.index+2;j++){
      const p=t.at(j),r=(p.x-c.x)**2+(p.y-c.y)**2;
      if(r<d){closest=j;d=r;}
    }
    c.index=closest;
    const p=t.at(closest),delta=c.angle-p.angle;
    const along=(c.x-p.x)*p.ny-(c.y-p.y)*p.nx;
    const position=closest+along/t.step;
    const lateral=(c.x-p.x)*p.nx+(c.y-p.y)*p.ny;
    const over=abs(lateral)+specs[c.model].length/2*abs(sin(delta))+specs[c.model].width/2*abs(cos(delta))-t.w;
    if(over>0){
      if(!c.racing)c.status='撞墙';
      else wall(c,p,delta,Math.sign(lateral),over);
    }
    if(c.ticks%5===0)c.trail.push([c.x,c.y]);
    if(c.status)return;
    if(position>c.peak+.01){c.peak=position;c.stall=0;}else c.stall++;
    if(!c.racing&&(c.stall>150 || c.ticks-c.last>3600*t.scale))c.status='超时';
    if(c.racing&&c.genes&&c.stall>90){
      c.spin=clamp(-atan2(sin(delta),cos(delta))*2,-1.6,1.6);
      c.v=min(6,c.v+.4);
    }
    // Unwrapped nearest segment + sequential gates prevent finish-line farming.
    if(position>=(c.gates+1)*t.size/24 && cos(delta)>0 && (!c.racing||c.v>0)){
      c.gates++;c.splits.push(c.ticks);
      if(c.gates%24===0){
        c.times.push((c.ticks-c.last)/30); c.last=c.ticks;
        if(++c.lap===laps)c.status='完赛';
      }
    }
  }
  function grid(t,cars){
    cars.forEach((c,i)=>{
      const row=cars.length===2?i:floor(i/2);
      const p=t.at(-2*row),side=cars.length===2?0:(i%2?2:-2);
      Object.assign(c,{racing:true,x:p.x+p.nx*side,y:p.y+p.ny*side,angle:p.angle,index:-2*row});
    });
  }
  // Separating axes of both oriented car bodies.
  function contact(a,b){
    const dx=b.x-a.x,dy=b.y-a.y;
    if(a.status||b.status||dx*dx+dy*dy>32)return false;
    let depth=Infinity,nx,ny;
    for(const axis of [a.angle,b.angle,a.angle+PI/2,b.angle+PI/2]){
      const extent=c=>specs[c.model].length/2*abs(cos(c.angle-axis))+specs[c.model].width/2*abs(sin(c.angle-axis));
      const d=dx*cos(axis)+dy*sin(axis), overlap=extent(a)+extent(b)-abs(d);
      if(overlap<=0)return false;
      if(overlap<depth){depth=overlap;nx=cos(axis)*(d<0?-1:1);ny=sin(axis)*(d<0?-1:1)}
    }
    const va=cos(a.angle)*nx+sin(a.angle)*ny,vb=cos(b.angle)*nx+sin(b.angle)*ny;
    const impulse=max(0,(a.v*va-b.v*vb)*.58);
    a.x-=nx*depth/2;a.y-=ny*depth/2;b.x+=nx*depth/2;b.y+=ny*depth/2;
    const sa=specs[a.model],sb=specs[b.model],sum=sa.mass+sb.mass;
    a.v=clamp(a.v-impulse*va*2*sb.mass/sum,0,sa.top);b.v=clamp(b.v+impulse*vb*2*sa.mass/sum,0,sb.top);
    if(impulse>1){a.impact=a.ticks;b.impact=b.ticks}
    return true;
  }
  function measure(t,id){
    const c=spawn(t,null,id);
    let distance=0,hundred,twoHundred,quarter,braking=0;
    for(let n=1;n<=900;n++){
      powertrain(c,0,1);distance+=c.v/30;
      if(c.v*3.6>=100&&!hundred){
        hundred=n/30;
        const b={...c,v:100/3.6};
        while(b.v>0){powertrain(b,0,-1);braking+=b.v/30}
      }
      if(c.v*3.6>=200&&!twoHundred)twoHundred=n/30;
      if(distance>=400&&!quarter)quarter=n/30;
    }
    c.v=30;
    for(let i=0;i<30;i++){c.v=30;powertrain(c,1,0)}
    const lap=spawn(t,null,id);
    while(!lap.status){
      const p=t.at(lap.index+6);
      let speed=specs[id].top;
      for(let i=0;i<100;i+=4){
        const turn=abs(sin(t.at(lap.index+i+6).angle-t.at(lap.index+i).angle));
        speed=min(speed,Math.sqrt(7*6*t.step/max(.001,turn)+15*i*t.step));
      }
      drive(t,lap,1.48*sin(atan2(p.y-lap.y,p.x-lap.x)-lap.angle),clamp((speed-lap.v)*.5,-1,1),1);
    }
    return [hundred,twoHundred,braking,quarter,abs(c.yaw*c.v)/9.81,lap.times[0]];
  }
  return {specs,measure,track,layouts,spawn,drive,rng,clamp,grid,contact};
})();
if(typeof module!=='undefined')module.exports=Circuit;
