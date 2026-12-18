'use strict';
const Sound=(()=>{
  const vol=document.getElementById('volume');
  let ctx,out,engine,road,brake,bump,filter,tones,last,hit;
  function unlock(){
    if(!window.AudioContext||!+vol.value)return;
    if(ctx){if(ctx.state==='suspended')ctx.resume();return}
    ctx=new AudioContext();
    function gain(dest){
      const g=ctx.createGain();g.gain.value=0;g.connect(dest);return g;
    }
    out=gain(ctx.destination);engine=gain(out);
    filter=ctx.createBiquadFilter();filter.connect(engine);
    tones=[1,2.012,3,4.04].map((ratio,i)=>{
      const o=ctx.createOscillator();o.type=i?'triangle':'sawtooth';
      const g=gain(filter);g.gain.value=.27/(i+1);o.connect(g);o.start();return {o,ratio};
    });
    const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;source.start();
    function band(freq,q){
      const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;
      const g=gain(out);source.connect(f);f.connect(g);return g;
    }
    road=band(540,.6);brake=band(1750,5);bump=band(115,.8);
  }
  for(const event of ['keydown','pointerdown'])window.addEventListener(event,unlock,{passive:true});
  vol.oninput=unlock;
  function update(c){
    if(!ctx||(!c&&!last))return;
    const time=ctx.currentTime;
    const set=(param,v)=>param.setTargetAtTime(v,time,.055);
    set(out.gain,c?+vol.value/100:0);
    if(c){
      const throttle=Math.max(0,c.gas||0),v=Math.hypot(c.v,c.slip);
      const [pitch,step,harmonic]=[[42,9,12],[62,13,15],[77,14,21],[68,12,17],[49,14,13],[34,16,10]][c.model];
      const gear=Math.min(c.model?6:5,Math.floor(v/step));
      const hz=pitch+v*harmonic/(1+gear*.52)+throttle*18;
      if(c.model)tones[1].ratio=[2,2.01,2.99,2.5,1.51,1.49][c.model];
      else tones[1].ratio=2.012;
      for(const {o,ratio} of tones)set(o.frequency,hz*ratio);
      set(filter.frequency,300+hz*(2+throttle*5));
      set(engine.gain,.24+.55*throttle+v*.007);
      set(road.gain,v*.009);
      set(brake.gain,Math.min(1,v/14)*((c.gas<0?.65:0)+Math.abs(c.turn*c.yaw)*.28+Math.min(.65,Math.abs(c.slip)*.09)));
      if(c.impact&&(last!==c||hit!==c.impact)){
        hit=c.impact;bump.gain.cancelScheduledValues(time);bump.gain.setValueAtTime(2.5,time);
        bump.gain.exponentialRampToValueAtTime(.001,time+.27);
      }
    }
    last=c;
  }
  return {update};
})();
