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
  let library,position=0,changed=false;
  const key='ebee.circuit.radio';
  const status=text=>get('save-info').textContent=text;
  // One transaction replaces the whole playlist; playback never rewrites the audio.
  function libraryStore(value){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(key,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('radio');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        const tx=db.transaction('radio',value===undefined?'readonly':'readwrite');
        const store=tx.objectStore('radio');
        const op=value===undefined?store.get('list'):value===null?store.delete('list'):store.put(value,'list');
        tx.oncomplete=()=>resolve(op.result);
        tx.onabort=()=>reject(tx.error);
        db.close();
      };
    });
  }
  function remember(){
    if(!library)return;
    if(list!==tracks){
      library.index=index;
      library.time=url&&audio.readyState?audio.currentTime:position;
    }
    try{
      localStorage.setItem(key,JSON.stringify({id:library.id,index:library.index,time:library.time,
        builtin:list===tracks,volume:volume.value,order:library.order}));
    }catch{status('浏览器未允许保存播放进度。')}
  }
  window.addEventListener('pagehide',remember);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()});
  audio.ontimeupdate=()=>{
    if(url&&audio.readyState&&Math.abs(audio.currentTime-position)>=2){
      position=audio.currentTime;remember();
    }
  };
  function level(){
    audio.volume=volume.value/100;
    if(bus)bus.gain.setTargetAtTime(audio.volume,ctx.currentTime,.02);
  }
  volume.oninput=()=>{level();remember()};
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
    changed=true;playing=true;toggle.textContent='暂停';
    info(list[index].name);
    if(list===tracks){
      if(!ctx)ctx=new AudioContext();
      if(!bus){bus=ctx.createGain();bus.connect(ctx.destination);when=ctx.currentTime;level()}
      ctx.resume();sequence();timer=setInterval(sequence,65);
    }else{
      if(!url){
        url=URL.createObjectURL(list[index].file);
        audio.src=url;
        if(position>0)audio.currentTime=position;
      }
      level();
      audio.play().catch(e=>{
        if(e.name==='AbortError')return;
        pause();info('无法播放本首，请换歌或重新选择文件。');
      });
    }
  }
  function select(i,start,offset=0){
    pause();
    if(bus){bus.disconnect();bus=null}
    if(url){audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);url=null}
    position=offset;step=0;index=(i+list.length)%list.length;
    syncSelection();
    if(start)play();
    else info(list===tracks?'点击播放，收听内置原创电子乐。':'点击播放继续收听 · '+list[index].name);
  }
  function syncSelection(){
    songs.selectedIndex=index;
    get('order').hidden=list===tracks;
    get('up').disabled=index===0;
    get('down').disabled=index===list.length-1;
    get('track-count').textContent=(index+1)+' / '+list.length;
  }
  function move(delta){
    const dest=index+delta;
    if(list===tracks||!list[dest])return;
    const order=library.order??=list.map((_,i)=>i);
    for(const a of [order,list])[a[index],a[dest]]=[a[dest],a[index]];
    index=dest;
    songs.replaceChildren(...list.map((s,i)=>new Option(s.name,i)));
    syncSelection();remember();
  }
  get('up').onclick=()=>move(-1);
  get('down').onclick=()=>move(1);
  function change(delta){select(index+delta,true);remember()}
  function load(items,start=false){
    list=items;
    songs.replaceChildren(...items.map((s,i)=>new Option(s.name,i)));
    get('station').hidden=get('forget').hidden=!library;
    get('station').textContent=list===tracks?'返回本机歌单':'回到内置电台';
    if(list===tracks)select(0,start);
    else select(library.index,start,library.time);
  }
  audio.onended=()=>change(1);
  songs.onchange=()=>{select(songs.selectedIndex,true);remember()};
  toggle.onclick=()=>{playing?pause():play();remember()};
  get('next').onclick=()=>change(1);
  get('prev').onclick=()=>change(-1);
  get('pick').onclick=()=>get('files').click();
  get('station').onclick=()=>{
    remember();
    load(list===tracks?library.items:tracks,true);
    remember();
  };
  get('forget').onclick=async()=>{
    if(!confirm('清除此浏览器保存的歌单和播放记录？电脑上的原文件会保留。'))return;
    try{
      await libraryStore(null);
      library=null;load(tracks);
      localStorage.removeItem(key);status('已清除本机歌单。');
    }catch{status('清除失败，请检查浏览器存储权限。')}
  };
  get('files').onchange=async e=>{
    const items=Array.from(e.target.files,file=>({file:file.slice(0,file.size,file.type),
      name:file.name.replace(/(_(?:EM|H) \(V0\))?\.[^.]+$/,'')}));
    e.target.value='';
    if(!items.length)return;
    library={id:Date.now(),items,index:0,time:0};
    load(items,true);
    get('pick').disabled=get('forget').disabled=true;
    status('正在保存歌曲，请稍候再关闭页面。');
    try{
      await libraryStore({id:library.id,items});
      status('已在此浏览器保存 '+items.length+' 首。');
      remember();
    }catch{
      status('未保存新歌单，本次仍可播放。请检查可用空间和存储权限。');
    }finally{get('pick').disabled=get('forget').disabled=false}
  };
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='BracketLeft')change(-1);
    if(e.code==='BracketRight')change(1);
  });
  load(tracks);
  libraryStore().then(saved=>{
    if(!saved||changed)return;
    let state;
    try{state=JSON.parse(localStorage.getItem(key))}catch{}
    if(state?.id!==saved.id)state={index:0,time:0};
    library={...saved,index:state.index,time:state.time};
    const order=state.order;
    if(Array.isArray(order)&&order.length===saved.items.length&&new Set(order).size===order.length&&order.every(i=>Number.isInteger(i)&&saved.items[i])){
      library.order=order;
      library.items=order.map(i=>saved.items[i]);
    }
    if(state.volume!=null)volume.value=state.volume;
    load(state.builtin?tracks:library.items);
    status('已恢复本机歌单 · '+saved.items.length+' 首');
  }).catch(()=>status('无法读取本机歌单，请检查浏览器存储权限。'));
})();
