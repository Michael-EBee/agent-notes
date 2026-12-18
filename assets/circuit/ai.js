'use strict';
const AI = ((R)=>{
  const angles=[-1.65,-1,-.52,-.22,0,.22,.52,1,1.65];
  const cs=angles.map(Math.cos),sn=angles.map(Math.sin);
  function think(t,c){
    const dx=Math.cos(c.angle),dy=Math.sin(c.angle);
    for(let i=0;i<9;i++){
      const u=dx*cs[i]-dy*sn[i],v=dy*cs[i]+dx*sn[i];
      let d=2;
      for(;d<108;d+=2)if(!t.mask[Math.round(c.y+v*d)*t.stride+Math.round(c.x+u*d)])break;
      c.rays[i]=d;c.input[i]=d/55;
    }
    c.input[9]=c.v/48;c.input[10]=c.turn;c.input[11]=c.yaw/2;
    let k=0;
    const g=c.genes;
    function unit(input){
      let s=g[k++];
      for(let i=0;i<input.length;i++)s+=input[i]*g[k++];
      return Math.tanh(s);
    }
    for(let j=0;j<12;j++)c.h[j]=unit(c.input);
    for(let j=0;j<8;j++)c.z[j]=unit(c.h);
    c.steer=unit(c.z); c.gas=unit(c.z);
  }
  function tick(t,c,laps){
    if(c.status)return;
    if(c.ticks%3===0)think(t,c);
    R.drive(t,c,c.steer,c.gas,laps);
  }
  function score(t,c,laps){
    return c.status==='完赛'?laps+1-c.ticks/(3601*t.scale*laps):Math.min(laps-.001,c.peak/t.size);
  }
  const marks=[1,10,30,50,100];
  class Population{
    constructor(t,size=48,seed=2026,model=0){
      this.model=model;
      this.rand=R.rng(seed);this.history=[];this.archive=[];this.t=t;
      this.cars=Array.from({length:size},()=>R.spawn(t,Float32Array.from({length:278},()=>this.rand()*1.2-.6),model));
    }
    step(rate=.14){
      const t=this.t;
      for(const c of this.cars)tick(t,c,3);
      if(this.cars.some(c=>!c.status))return;
      const ranked=this.cars.sort((a,b)=>score(t,b,3)-score(t,a,3));
      const top=ranked[0],gen=this.history.length+1;
      this.history.push([score(t,top,3),ranked.reduce((s,c)=>s+score(t,c,3),0)/ranked.length]);
      if(marks.includes(gen))this.archive.push({gen,genes:top.genes});
      this.best=top;
      const parent=()=>ranked[Math.floor(this.rand()*5)].genes;
      this.cars=ranked.map((c,i)=>{
        if(i<3)return R.spawn(t,c.genes,this.model);
        const a=parent(),b=parent(),g=a.slice(),scale=.06+.48*this.rand();
        for(let j=0;j<g.length;j++){
          if(i%3===0&&this.rand()<.1)g[j]=b[j];
          if(this.rand()<rate)g[j]+=(this.rand()*2-1)*scale;
        }
        return R.spawn(t,g,this.model);
      });
    }
  }
  return {think,tick,score,Population,angles,marks};
})(typeof module!=='undefined'?require('./core'):Circuit);
if(typeof module!=='undefined')module.exports=AI;

function circuitBench(R,engine){
  function variation(template,seed){
    const random=R.rng(Math.imul(seed,2654435761));
    const [name,w,points]=template;
    for(let i=0;i<12;i++){
      const controls=points.map(([x,y])=>[x+random()*30-15,y+random()*30-15]);
      try{return R.track([name+' · '+seed,w,controls])}catch{}
    }
    throw Error('变体不可用');
  }
  const exams=[0,1,2,4].map((i,j)=>variation(R.layouts[i],900+j));
  // All training strategies get the same initial genomes and generation budget.
  class Comparison{
    constructor(base,count,rate,model=0){
      this.model=model;
      this.rate=rate;this.base=base;this.rows=[];this.count=count;this.next();
    }
    next(){
      this.pop=new engine.Population(this.base,this.count,2026,this.model);
      this.pool=[this.base,R.track(R.layouts[0]),R.track(R.layouts[1])];
    }
    step(){
      const p=this.pop,n=p.history.length,i=this.rows.length;
      p.step(this.rate);
      if(p.history.length===n)return;
      if(n===59){
        const genes=p.best.genes;
        const results=exams.map(t=>{
          const c=R.spawn(t,genes,this.model);
          while(!c.status)engine.tick(t,c,1);
          return c;
        });
        this.rows.push({genes,results});
        if(i<2)this.next();
        return;
      }
      if(i){
        p.t=i===1?this.pool[(n+1)%3]:variation(R.layouts[2],100+n);
        p.cars=p.cars.map(c=>R.spawn(p.t,c.genes,this.model));
        p.best=null;
      }
    }
  }
  return {exams,Comparison};
}
if(typeof module!=='undefined')module.exports.bench=circuitBench(require('./core'),module.exports);
