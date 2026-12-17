'use strict';
(()=>{
  const get=id=>document.getElementById(id);
  const songs=get('song'),volume=get('music-volume'),toggle=get('music-toggle');
  const info=text=>get('music-info').textContent=text;
  const tracks=[
    {name:'夜航 · 城市脉冲',bpm:118,roots:[45,41,48,43],melody:[0,7,12,15,14,7,10,3],wave:'triangle'},
    {name:'潮汐 · 海岸公路',bpm:96,roots:[50,46,41,48],melody:[12,10,7,5,3,0,7,10],wave:'sine'},
    {name:'流星 · 极夜追逐',bpm:136,roots:[40,43,38,36],melody:[7,0,3,7,12,15,19,14],wave:'triangle'}
  ];
  const audio=new Audio();
  let list=tracks,index=0,playing=false,url,ctx,bus,timer,step=0,when=0;
  function level(){
    audio.volume=volume.value/100;
    if(bus)bus.gain.setTargetAtTime(audio.volume,ctx.currentTime,.02);
  }
  volume.oninput=level;
  function tone(freq,time,duration,amp,wave='sine',end){
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type=wave;osc.frequency.setValueAtTime(freq,time);
    if(end)osc.frequency.exponentialRampToValueAtTime(end,time+duration*.7);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(amp,time+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    osc.connect(gain).connect(bus);osc.start(time);osc.stop(time+duration);
  }
  // Schedule a short lookahead on the audio clock, independent of the race frame rate.
  function sequence(){
    const song=tracks[index],beat=60/song.bpm;
    when=Math.max(when,ctx.currentTime);
    while(when<ctx.currentTime+.18){
      if(step===512){if(ctx.currentTime>=when)change(1);return}
      const bar=Math.floor(step/16),i=step%16,root=song.roots[bar%4];
      const hz=n=>440*2**((n-69)/12);
      if(i%4===0)tone(145,when,.29,.44,'sine',43);
      if(i%4===2)tone(6200,when,.054,.032,'triangle',3900);
      if(i%8===4)tone(254,when,.15,.12,'triangle',120);
      if(i%4===2||i===0)tone(hz(root-12),when,beat*.96,.31,'triangle');
      if(i===0)for(const n of [0,7,14])tone(hz(root+n),when,beat*4,.075);
      if(bar%8!==7&&i%2===0){
        const note=song.roots[0]+12+song.melody[(i/2+(bar%4)*2)%8];
        tone(hz(note),when,beat*.95,.105,song.wave);
        tone(hz(note),when+beat*.75,beat*.75,.035);
      }
      step++;when+=beat/4;
    }
  }
  function pause(){
    playing=false;clearInterval(timer);audio.pause();
    if(ctx&&bus)ctx.suspend();
    toggle.textContent='播放';
  }
  function play(){
    playing=true;toggle.textContent='暂停';
    info(list[index].name);
    if(list===tracks){
      if(!ctx)ctx=new AudioContext();
      if(!bus){bus=ctx.createGain();bus.connect(ctx.destination);when=ctx.currentTime;level()}
      ctx.resume();sequence();timer=setInterval(sequence,65);
    }else{
      if(!url){url=URL.createObjectURL(list[index].file);audio.src=url}
      level();
      audio.play().catch(e=>{
        if(e.name==='AbortError')return;
        pause();info('无法播放本首，请换歌或重新选择文件。');
      });
    }
  }
  function select(i,start){
    pause();
    if(bus){bus.disconnect();bus=null}
    if(url){audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);url=null}
    step=0;index=(i+list.length)%list.length;
    songs.selectedIndex=index;
    get('track-count').textContent=(index+1)+' / '+list.length;
    if(start)play();else info('点击播放，收听内置原创电子乐。');
  }
  function change(delta){select(index+delta,true)}
  function load(items){
    list=items;
    songs.replaceChildren(...items.map((s,i)=>new Option(s.name,i)));
    get('station').hidden=list===tracks;
    select(0,list!==tracks);
  }
  audio.onended=()=>change(1);
  songs.onchange=()=>select(songs.selectedIndex,true);
  toggle.onclick=()=>playing?pause():play();
  get('next').onclick=()=>change(1);
  get('prev').onclick=()=>change(-1);
  get('pick').onclick=()=>get('files').click();
  get('station').onclick=()=>{load(tracks);play()};
  get('files').onchange=e=>{
    const items=Array.from(e.target.files,file=>({file,name:file.name.replace(/(_(?:EM|H) \(V0\))?\.[^.]+$/,'')}));
    if(items.length)load(items);
    e.target.value='';
  };
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='BracketLeft')change(-1);
    if(e.code==='BracketRight')change(1);
  });
  load(tracks);
})();
