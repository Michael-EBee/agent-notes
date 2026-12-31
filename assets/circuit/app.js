'use strict';
const $=id=>document.getElementById(id);
const R=Circuit, colors=['#fc6289','#ffac69','#ffe581','#899aff','#64f5bd'];
const lab=new URLSearchParams(location.search).get('lab')==='1';
const modes=lab?['train','cup','versus','transfer','exam','edit']:['garage','versus','super','test'];
const orbit={a:.75,r:4.15,spin:false};
function read(key){try{return localStorage.getItem('neon-'+key)}catch{return null}}
function save(key,value){try{localStorage.setItem('neon-'+key,value)}catch{}}
let model=R.specs[+read('car')]?+read('car'):0;
const paint=()=>read('paint'+model)||R.specs[model].color;
for(const id of ['car','compare'])R.specs.forEach((s,i)=>$(id).add(new Option(s.name,i)));
$('car').value=model;
$('compare').value=model===1?2:1;
$('car').onchange=()=>{
  model=+$('car').value;save('car',model);
  if(+$('compare').value===model)$('compare').value=model===1?2:1;
  if(lab)t=pop.t;
  reset();
};
$('paint').oninput=()=>{save('paint'+model,$('paint').value);draw()};
$('factory').onclick=()=>{$('paint').value=R.specs[model].color;$('paint').oninput()};
$('compare').onchange=garageStats;
function garageStats(){
  $('paint').value=paint();
  const other=+$('compare').value;
  const rows=[['动力','engine'],['重量 kg','mass'],['限速 km/h','top',v=>Math.round(v*3.6)],['起步 m/s²','launch'],['制动 m/s²','brake'],['转向响应','response']];
  $('stats').innerHTML=rows.map(([title,k,fmt=v=>v])=>{
    const val=i=>i===0?({launch:11,brake:23,response:.32}[k]??fmt(R.specs[i][k])):fmt(R.specs[i][k]);
    return '<div>'+title+'<b>'+val(model)+'</b><span>'+val(other)+'</span></div>';
  }).join('');
}
function zoom(delta){orbit.r=R.clamp(orbit.r+delta,3.35,6);draw()}
Array.from($('angles').children).slice(0,6).forEach((b,i)=>b.onclick=()=>{
  if(i>=4)return zoom(i===4?-.35:.35);
  orbit.spin=i===3&&!orbit.spin;
  if(i<3)orbit.a=[Math.PI,Math.PI/2,0][i];
  draw();
});
const canvas=$('world');
let startX;
canvas.onpointerdown=e=>{if(mode==='garage'){orbit.spin=false;startX=e.clientX;canvas.setPointerCapture(e.pointerId)}};
canvas.onpointermove=e=>{
  if(mode==='garage'&&canvas.hasPointerCapture(e.pointerId)){orbit.a+=(startX-e.clientX)*.013;startX=e.clientX;draw()}
};
canvas.onwheel=e=>{if(mode==='garage'){e.preventDefault();zoom(Math.sign(e.deltaY)*.25)}};
const tracks=R.layouts.map(R.track);
const seed=()=>[3,5].includes(model)?2027:2026;
let t=tracks[2],pop=lab?new AI.Population(t,48,seed(),model):null,mode,running=false,target=0,action=null;
let comparison=null,comparing=false,points,draft,drag=-1;
let cars=[],player=null,paused=false,done=false,keys=new Set(),acc=0;
const say=s=>$('message').textContent=s;
const laps=()=>+$('laps').value;
const rank=(a,b)=>AI.score(t,b,laps())-AI.score(t,a,laps());
const show=(id,on)=>$(id).hidden=!on;
const gen=()=>pop.history.length;
const presetRace=()=>!lab||t===tracks[2]&&!gen()&&!pop.cars[0].ticks&&pop.cars.length===48&&+$('mutation').value===14;
const trained=id=>drivers[id]||champions;
const archive=()=>presetRace()?trained(model):pop.archive;
function raceGenes(id){
  // These two tight circuits use fixed cross-car champions validated in a six-car field.
  if(t===tracks[3]||t===tracks[4]){
    if(id===1)return trained(3).at(-1).genes;
    if(id===5)return trained(0).at(-1).genes;
  }
  return trained(id).at(-1).genes;
}
function maps(){
  $('map').replaceChildren(...tracks.map((v,i)=>new Option(v.name,i)));
  $('map').value=tracks.indexOf(t);
}
maps();
function stop(){
  keys.clear();running=false;target=0;action=null;paused=false;done=false;cars=[];player=null;acc=0;
  document.body.classList.remove('driving');show('touch',false);
  $('standings').textContent='';$('report').textContent='';
}
function reset(){
  comparison=null;
  if(lab)pop=new AI.Population(t,+$('count').value,seed(),model);
  select(mode);
}
$('map').onchange=()=>{t=tracks[+$('map').value];reset()};
$('count').onchange=reset;
$('reset').onclick=reset;
$('mutation').oninput=()=>{comparison=null;$('rate').value=$('mutation').value+'%'};
$('mutation').oninput();
$('quality').onchange=()=>{World.hide();draw()};
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
function select(next){
  World.hide();stop();mode=next;
  comparing=false;
  if(lab)t=pop.t;
  $('map').disabled=false;
  for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('active',b.dataset.mode===mode);
  const garage=mode==='garage';
  orbit.spin=false;
  canvas.classList.toggle('orbit',garage);
  show('garage',garage);show('angles',garage);
  const training=mode==='train',edit=mode==='edit';
  show('training',training);show('races',!training&&!edit&&!garage);show('joinRow',mode==='cup'||mode==='exam'||mode==='super');
  show('rival',lab&&mode==='versus');show('go',!edit);show('skip',training);show('reset',training);
  show('speed',training);show('units',training);
  $('extra').replaceChildren();
  $('view').style.touchAction=edit?'none':'auto';
  if(lab)$('opponent').replaceChildren(new Option('历史最佳','best'),...archive().map(({gen},i)=>new Option('第 '+gen+' 代',i)));
  $('tip').textContent=training?'换赛道或车数会重置车队。每圈依次通过 24 道计时门，连续三圈完成后按用时排名。':'W 加速 · S 制动 / 停车后倒车 · A 左转 · D 右转。松开方向键回正，入弯前先减速。玩家参赛时车身可碰撞，擦墙可滑行，正撞后按 S 倒车脱困。'+(lab?'纯 AI 训练保留撞墙淘汰。':'');
  $('go').textContent=training?'开始训练':'发车';
  say(training?'种子 '+seed()+' · 先快进几代，再看领先车如何过弯。':mode==='cup'?'第 1、10、30、50、100 代冠军同场出发。':mode==='versus'?'选一位对手，按 W 发车。':'');
  if(mode==='test'){
    show('races',false);
    $('go').textContent='开始实测';
    say('统一驾驶程序 · 静止发车 · '+Math.round(t.length)+' m');
    $('tip').textContent='直线项目独立测试。侧向加速度取 108 km/h 定速转向。单圈使用相同的前视转向与制动程序，成绩为游戏模拟值。';
  }else if(mode==='super'||mode==='transfer'){
    const cup=mode==='super';
    show('races',cup);
    $('go').textContent=cup?'发车':'运行跨车考试';
    say(cup?'六车同场 · 勾选玩家参赛可替换所选座驾的 AI。':'冻结所选车型的第 100 代网络，逐车测试一圈。');
    if(!cup)$('tip').textContent='各车型使用雾岭独立训练的第 100 代冠军。其他赛道考验迁移能力。';
  }else if(garage){
    garageStats();
    $('tip').textContent='绿色为当前座驾，右列为对比车型。数据为游戏调校值，车漆和选择自动保存在本机。';
    $('go').textContent='进入人机竞速';
  }else if(mode==='exam'||edit)extras();
  else if(!lab)say('对手为冠军车手 · 按 W 发车，A / D 转向，S 制动。');
  else if(!training&&presetRace())say('默认雾岭车队 · 已载入实训冠军。'+(mode==='cup'&&!$('join').checked?'点击发车。':'按 W 直接发车，A / D 转向，S 制动。'));
  else if(!training&&gen()<(mode==='cup'?100:60))$('go').textContent='训练至 '+(mode==='cup'?100:60)+' 代并备赛';
  draw();
}
show('play',lab);
for(const b of document.querySelectorAll('[data-mode]')){
  b.hidden=!modes.includes(b.dataset.mode);
  if(b.hidden)continue;
  if(lab&&b.dataset.mode==='versus')b.textContent='单代对照';
  b.onclick=()=>{history.replaceState(null,'','#'+b.dataset.mode);select(b.dataset.mode)};
}
for(const id of ['join','laps','opponent'])$(id).onchange=()=>{
  const v=$('opponent').value;select(mode);$('opponent').value=v;
};
function trainTo(n,then){
  World.hide();running=true;target=n;action=then;$('go').textContent='暂停训练';
  say('本机加速训练中，可随时暂停。');
}
$('skip').onclick=()=>trainTo(gen()+10);
$('go').onclick=()=>{
  if(mode==='garage')return document.querySelector('[data-mode=versus]').click();
  if(comparing){comparing=false;select('exam');return}
  if(running){running=false;target=0;action=null;$('go').textContent='继续';say('已暂停');return}
  if(mode==='train'){running=true;say('九束雷达感知边界，绿色标记当前领先车辆。');$('go').textContent='暂停训练';return}
  if(cars.length&&!done){paused=!paused;$('go').textContent=paused?'继续':'暂停';if(paused)keys.clear();return}
  if(mode==='exam')return exam();
  if(mode==='test'){
    $('report').innerHTML='<h3>'+t.name+' · 0–100 s / 0–200 s / 百公里刹停 m / 400 m s / 侧向 G / 单圈 s</h3>'+
      R.specs.map((s,i)=>'<div>'+s.name+'　'+R.measure(t,i).map((v,j)=>v?.toFixed(2)??(j===5?'未完赛':'—')).join('　/　')+'</div>').join('');
    say('实测完成 · 结果见下方，— 表示 30 秒内未达到目标速度。');
    return;
  }
  if(mode==='transfer')return transfer();
  if(mode==='super')return superCup();
  const n=mode==='cup'?100:60;
  if(!presetRace()&&gen()<n)trainTo(n,start);else start();
};
function start(){
  if(!lab)return race([{genes:raceGenes(model),name:'冠军车手'}]);
  const index=$('opponent').value;
  const pool=archive();
  const list=mode==='cup'?pool:[pool[index]||{genes:presetRace()?pool.at(-1).genes:pop.best.genes}];
  $('opponent').replaceChildren(new Option('历史最佳','best'),...archive().map(({gen},i)=>new Option('第 '+gen+' 代',i)));
  $('opponent').value=index;
  race(list);
}
function transfer(){
  const test=(id,source)=>{
    const c=R.spawn(t,trained(source).at(-1).genes,id);
    while(!c.status)AI.tick(t,c,1);
    return c.lap?(c.ticks/30).toFixed(2)+' s':c.status+' '+Math.floor(100*c.peak/t.size)+'%';
  };
  $('report').innerHTML='<h3>'+t.name+' · 目标车 / '+R.specs[model].name+' 网络 / 本车网络</h3>'+
    R.specs.map((s,i)=>'<div>'+s.name+'　'+test(i,model)+'　/　'+test(i,i)+'</div>').join('');
  say('考试结束，成绩见下方。');
}
function superCup(){
  race(R.specs.map((s,id)=>({id,genes:raceGenes(id),name:s.name,color:s.color})).filter(o=>!$('join').checked||o.id!==model));
}
function race(list){
  stop();
  cars=list.map(({genes,gen,id=model,name,color},i)=>Object.assign(R.spawn(t,genes,id),{name:name||(gen?'G'+gen:'AI'),color:color||colors[i]}));
  if(mode==='versus'||$('join').checked){
    player=Object.assign(R.spawn(t,null,model),{paint:paint(),name:'你',color:'#47f9ff'});
    cars.push(player);R.grid(t,cars);paused=true;show('touch',true);
    document.body.classList.add('driving');
  }else if(!lab)R.grid(t,cars);
  $('go').textContent=paused?'发车':'暂停';
  say(player?'按 W 发车 · A / D 转向 · S 刹车 · 建议先保持 55–75 km/h':'AI 竞速中');
  $('screen').scrollIntoView({block:'nearest'});
  draw();
}
function press(key){
  if(!player&&!cars.length&&mode==='super'&&$('join').checked&&key==='KeyW')superCup();
  if(!player&&!cars.length&&key==='KeyW'&&presetRace()&&(mode==='versus'||(mode==='cup'&&$('join').checked)))start();
  if(!player||done||(paused&&key!=='KeyW'))return;
  if(key==='KeyW'&&paused){paused=false;$('go').textContent='暂停';say('W 加速　S 制动　A / D 转向')}
  keys.add(key);
}
window.onkeydown=e=>{if(['KeyW','KeyS','KeyA','KeyD'].includes(e.code)&&(player||e.code==='KeyW')){e.preventDefault();press(e.code)}};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=()=>{keys.clear();if(player&&!done){paused=true;$('go').textContent='继续'}};
for(const b of $('touch').children){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)};
  b.onlostpointercapture=()=>keys.delete(b.dataset.key);
}
function step(){
  if(running){
    pop.step(+$('mutation').value/100);
    if(target&&gen()>=target){
      running=false;target=0;$('go').textContent='开始训练';
      say('已完成 '+gen()+' 代');const next=action;action=null;if(next)next();
    }
  }else if(!paused&&!done&&cars.length){
    for(const c of cars){
      if(c!==player)AI.tick(t,c,laps());
      else{
        c.gas=keys.has('KeyS')?-1:keys.has('KeyW')?1:0;
        R.drive(t,c,(keys.has('KeyD')-keys.has('KeyA'))*Math.min(1,11/Math.max(1,c.v)),c.gas,laps());
      }
    }
    if(player||!lab)for(let i=0;i<cars.length;i++)for(let j=0;j<i;j++)R.contact(cars[i],cars[j]);
    if(player&&player.impact===player.ticks)say('碰撞减速 · 松开油门，必要时按住 S 倒车转向。');
    if(player&&!player.status&&cars.every(c=>c===player||c.status==='撞墙'||c.status==='超时'))say('对手已退赛，继续挑战个人圈速。');
    if(cars.every(c=>c.status)||player?.status){
      done=true;$('go').textContent='重新发车';
      say(player?'你已'+player.status+'，本次计时停止。'+(player.times.length?'最快圈 '+Math.min(...player.times).toFixed(2)+' s':''):'比赛结束 · '+[...cars].sort(rank)[0].name+' 领先');
    }
  }
}
function telemetry(c){
  const net=$('net').getContext('2d'),chart=$('chart').getContext('2d');
  net.clearRect(0,0,520,250);
  let prev=[],k=0;
  [c.input,c.h,c.z,[c.steer||0,c.gas||0]].forEach((layer,i)=>{
    prev=Array.from(layer,(v,j)=>{
      const xy=[18+i*160,125+(j-(layer.length-1)/2)*20];
      if(i)k++;
      for(const p of prev)Art.stroke(net,[p,xy],c.genes[k++]>0?'#57eeff33':'#ef62ff44',1);
      net.beginPath();net.arc(...xy,4+4*Math.abs(v),0,7);net.fillStyle=v<0?'#f178bd':'#79faff';net.fill();
      return xy;
    });
  });
  $('decision').textContent='转向 '+(c.steer||0).toFixed(2)+'　动力 '+(c.gas||0).toFixed(2);
  chart.clearRect(0,0,520,130);
  const h=pop.history.slice(-100);
  ['#61f7db','#999cff'].forEach((col,j)=>Art.stroke(chart,h.map((r,i)=>[i*516/Math.max(1,h.length-1),125-r[j]*30]),col,4));
}
const pct=c=>Math.floor(100*(c.peak/t.size-c.lap));
function chase(track,car,others){
  if(!World.render(track,car,others))Art.chase(track,car,others);
}
function draw(){
  if(mode==='garage'){
    const c=Object.assign(R.spawn(t,null,model),{x:0,y:0,angle:-Math.PI/2,paint:paint()});
    $('hud').textContent='GARAGE  /  0'+(model+1)+'　'+R.specs[model].name;
    if(!World.render(t,c,[],orbit)){Art.overhead(t,[],null);say('正在加载车库 · 3D 预览需要 WebGL')}
    else say('拖动车身旋转 · 滚轮缩放');
    return;
  }
  if(mode==='edit'){World.hide();return drawEditor()}
  if(!cars.length&&!running&&(mode==='versus'||((mode==='cup'||mode==='super')&&$('join').checked))){
    const preview=mode==='super'?R.specs.flatMap((s,i)=>i===model?[]:[Object.assign(R.spawn(t,null,i),{color:s.color})]):[Object.assign(R.spawn(t,null,model),{color:colors[0]})];
    const selected=Object.assign(R.spawn(t,null,model),{paint:paint()});
    R.grid(t,[...preview,selected]);
    chase(t,selected,preview);
    $('hud').textContent=t.name+'　'+laps()+' 圈　追尾视角 · W / A / S / D';
    return;
  }
  if(!lab&&!cars.length){
    World.hide();
    Art.overhead(t,[],null);
    $('hud').textContent=t.name+'　'+Math.round(t.length)+' m';
    return;
  }
  const group=cars.length?cars:pop.cars;
  const live=group.filter(c=>!c.status);
  const lead=(live.length?live:group).reduce((a,b)=>a.peak>b.peak?a:b);
  const c=player||lead;
  if(player)chase(t,c,cars.filter(v=>v!==player&&!v.status));
  else {World.hide();Art.overhead(t,group,lab?lead:null)}
  $('hud').textContent=t.name+'　'+(cars.length?'圈 '+Math.min(laps(),c.lap+1)+' / '+laps()+'　'+(c.ticks/30).toFixed(2)+' s':'第 '+(gen()+1)+' 代　存活 '+live.length+'　最佳 '+(pop.best?.lap||0)+' 圈　'+(target?'目标 '+target+' 代':''));
  if(mode==='train'){
    if(!c.ticks)AI.think(t,c);
    telemetry(c);
  }
  if(cars.length){
    const order=[...cars].sort(rank);
    $('standings').textContent=order.map((v,i)=>{
      const gate=Math.min(v.gates,order[0].gates);
      const gap=(v.splits[gate]-order[0].splits[gate])/30;
      const delta=i&&gate&&gap>0?'  +'+gap.toFixed(2)+'s':'';
      const fastest=v.times.length?' · 最快 '+Math.min(...v.times).toFixed(2)+'s':'';
      return (i+1)+' '+v.name+' '+(v.status||'')+' '+v.lap+'圈 '+(v.status==='完赛'?(v.ticks/30).toFixed(2)+'s':pct(v)+'%')+delta+fastest;
    }).join('\n');
    if(player){
      $('hud').textContent+='　'+(player.v<0?'R ':'')+Math.round(Math.hypot(player.v,player.slip)*3.6)+' km/h';
      $('hud').textContent+='　排名 '+(order.indexOf(player)+1)+'/'+order.length+'　门 '+(player.gates%24)+'/24';
      if(player.times.length)$('hud').textContent+='　上圈 '+player.times.at(-1).toFixed(2)+' s';
    }
  }
}
let last=0,revUntil=0;
$('rev').onclick=()=>{revUntil=performance.now()+2300};
function frame(now){
  const dt=Math.min(100,now-last);last=now;
  if(mode==='garage'&&orbit.spin){orbit.a+=dt*.00048;draw()}
  if(comparing){
    World.hide();
    const end=performance.now()+28;
    while(performance.now()<end&&comparison.rows.length<3)comparison.step();
    const n=comparison.rows.length;
    $('hud').textContent='独立训练 · '+Math.min(180,n*60+comparison.pop.history.length)+' / 180 代';
    const p=comparison.pop;
    if(now%120<40)Art.overhead(p.t,p.cars,p.cars.find(c=>!c.status));
    if(n===3){comparing=false;select('exam')}
  }else if(running||(cars.length&&!done&&!paused)){
    const until=performance.now()+14;
    acc+=dt*.03*(running?+$('speed').value:1);
    const changed=target||acc>=1;
    while(target||acc>=1){
      if(target&&performance.now()>until)break;
      acc=target?0:acc-1;step();
      if(!running&&(!cars.length||done||paused))break;
    }
    if(changed)draw();
  }
  if(mode==='garage'&&now<revUntil){
    const pulse=Math.sin((revUntil-now)*Math.PI/2300);
    Sound.update({model,gas:pulse,v:35*pulse,turn:0,yaw:0,slip:0});
  }else Sound.update(!paused&&!done?player:null);
  requestAnimationFrame(frame);
}



const bench=lab?circuitBench(R,AI):null,methods=['单赛道','多赛道轮换','随机变体'];
function report(){
  if(!comparison||comparison.rows.length!==3)return;
  const root=$('report');
  root.replaceChildren();
  root.append('固定测试集 · 每条一圈 · 60 代 × '+comparison.count+' 辆 · 变异率 '+Math.round(comparison.rate*100)+'%');
  comparison.rows.forEach(({results},i)=>{
    const row=document.createElement('div');
    const passed=results.filter(c=>c.lap);
    const avg=results.reduce((sum,c,j)=>sum+Math.min(1,c.peak/bench.exams[j].size),0)/4;
    const time=passed.length?(passed.reduce((sum,c)=>sum+c.ticks,0)/30/passed.length).toFixed(2)+' s':'—';
    row.innerHTML='<h3>'+methods[i]+'　通过 '+passed.length+'/4　平均进度 '+Math.round(avg*100)+'%　完赛均时 '+time+'</h3>';
    row.append(results.map((c,j)=>bench.exams[j].name.split(' ·')[0]+' '+(c.lap?(c.ticks/30).toFixed(2)+' s':c.status+' '+Math.floor(100*c.peak/bench.exams[j].size)+'%')).join('　/　'));
    root.append(row);
  });
}
function exam(){
  if(!comparison||comparison.rows.length!==3){
    comparison=new bench.Comparison(pop.t,+$('count').value,+$('mutation').value/100,model);
    comparing=true;$('go').textContent='取消考试';say('正在独立训练三组车队，原车队保留。完成后可选择考试路线参赛。');
    return;
  }
  t=bench.exams[+$('testMap').value];
  race([{genes:comparison.rows[+$('strategy').value].genes}]);
  report();
}
function extras(){
  if(mode==='exam'){
    $('map').disabled=true;
    $('tip').textContent='三组从相同参数出发，每组训练 60 代。单赛道用所选图，多赛道轮换所选图、椭圆、海岸，随机组用雾岭变体。第 60 代冠军冻结参数后各测四条未参与训练的路线。玩家比赛不计入考试。';
    const ready=comparison?.rows.length===3;
    $('go').textContent=ready?'进入考试赛道':'运行三组考试';
    say(ready?'成绩见下方。选择对手和路线，W 发车、A/D 转向、S 制动。':'从相同初始车队出发，比较三种训练策略。');
    if(ready){
      $('extra').innerHTML='<label>训练策略<select id="strategy"></select></label><label>考试路线<select id="testMap"></select></label>';
      methods.forEach((name,i)=>$('strategy').add(new Option(name,i)));
      bench.exams.forEach((v,i)=>$('testMap').add(new Option(v.name,i)));
      report();
    }
    return;
  }
  points=t.points.map(p=>p.slice());draft=t;
  $('tip').textContent='拖动节点调弯，点空白处在最近路段插入节点。点选节点后可移除或设为起点。';
  $('extra').innerHTML='<label>半路宽<input type="range" id="width" min="7" max="14" value="'+t.w+'"></label><button id="remove">移除节点</button><button id="origin">设为起点</button><button id="save">使用此赛道</button>';
  $('width').oninput=validate;
  drag=-1;
  $('remove').onclick=()=>{if(drag>=0&&points.length>4){points.splice(drag,1);drag=-1;validate()}};
  $('origin').onclick=()=>{if(drag>=0){points.push(...points.splice(0,drag));drag=0;validate()}};
  $('save').onclick=()=>{
    if(!draft)return;
    tracks[R.layouts.length]=draft;t=draft;maps();reset();select('train');say('自定义赛道已加载，本页刷新后恢复默认。');
  };
  validate();
}
function validate(){
  try{
    draft=R.track(['自定义',+$('width').value,points.map(p=>p.slice()),t.scale]);
    say('闭环有效 · '+Math.round(draft.length)+' m，应用后将重置车队。');
  }catch(e){draft=null;say(e.message)}
  $('save').disabled=!draft;drawEditor();
}
function drawEditor(){
  Art.overhead(draft||t,[],null,points);
  const ctx=$('view').getContext('2d');
  points.forEach(([x,y],i)=>{
    ctx.fillStyle=i===drag?'#ffe56a':'#fff';ctx.font='bold 22px monospace';
    ctx.fillText(i===0?'START':String(i+1),128+x*1.85,1.85*y-7);
  });
}
function coord(e){
  const b=$('view').getBoundingClientRect();
  return [((e.clientX-b.left)*1200/b.width-128)/1.85,((e.clientY-b.top)*720/b.height-7)/1.85];
}
$('view').onpointerdown=e=>{
  if(mode!=='edit')return;
  const [x,y]=coord(e);
  drag=points.findIndex(([a,b])=>Math.hypot(a-x,b-y)<13);
  if(drag<0){
    let best=Infinity;
    points.forEach(([a,b],i)=>{
      const [u,v]=points[(i+1)%points.length];
      const f=R.clamp(((x-a)*(u-a)+(y-b)*(v-b))/((u-a)**2+(v-b)**2||1),0,1);
      const d=Math.hypot(a+(u-a)*f-x,b+(v-b)*f-y);
      if(d<best){best=d;drag=i+1}
    });
    points.splice(drag,0,[x,y]);
  }
  $('view').setPointerCapture(e.pointerId);validate();
};
$('view').onpointermove=e=>{
  if(mode==='edit'&&drag>=0&&$('view').hasPointerCapture(e.pointerId)){
    points[drag]=coord(e);validate();
  }
};
function route(){
  const modeName=location.hash.slice(1);
  select(modes.includes(modeName)?modeName:lab?'train':'versus');
}
window.onhashchange=route;
route();requestAnimationFrame(frame);
