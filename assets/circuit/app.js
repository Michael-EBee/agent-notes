'use strict';
const $=id=>document.getElementById(id);
const R=Circuit, colors=['#fc6289','#ffac69','#ffe581','#899aff','#64f5bd'];
const tracks=R.layouts.map(R.track);
let t=tracks[2],pop=new AI.Population(t),mode='train',running=false,target=0,action=null;
let comparison=null,comparing=false,points,draft,drag=-1;
let cars=[],player=null,paused=false,done=false,keys=new Set(),acc=0;
const say=s=>$('message').textContent=s;
const laps=()=>+$('laps').value;
const rank=(a,b)=>AI.score(t,b,laps())-AI.score(t,a,laps());
const show=(id,on)=>$(id).hidden=!on;
const gen=()=>pop.history.length;
const presetRace=()=>t===tracks[2]&&!gen()&&!pop.cars[0].ticks&&pop.cars.length===48&&+$('mutation').value===14;
const archive=()=>presetRace()?champions:pop.archive;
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
  pop=new AI.Population(t,+$('count').value);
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
  t=pop.t;
  $('map').disabled=false;
  for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('active',b.dataset.mode===mode);
  const training=mode==='train',edit=mode==='edit';
  show('training',training);show('races',!training&&!edit);show('joinRow',mode==='cup'||mode==='exam');
  show('rival',mode==='versus');show('go',!edit);show('skip',training);show('reset',training);
  show('speed',training);show('units',training);
  $('extra').replaceChildren();
  $('view').style.touchAction=edit?'none':'auto';
  $('opponent').replaceChildren(new Option('历史最佳','best'),...archive().map(({gen},i)=>new Option('第 '+gen+' 代',i)));
  $('tip').textContent=training?'换赛道或车数会重置车队。每圈依次通过 24 道计时门，连续三圈完成后按用时排名。':'W 加速 · S 制动 / 停车后倒车 · A 左转 · D 右转。松开方向键回正，入弯前先减速。玩家参赛时车身可碰撞，擦墙可滑行，正撞后按 S 倒车脱困。纯 AI 训练保留撞墙淘汰。';
  $('go').textContent=training?'开始训练':'发车';
  say(training?'种子 2026 · 先快进几代，再看领先车如何过弯。':mode==='cup'?'第 1、10、30、50、100 代冠军同场出发。':mode==='versus'?'选一位对手，按 W 发车。':'');
  if(mode==='exam'||edit)extras();
  else if(!training&&presetRace())say('默认雾岭车队 · 已载入实训冠军。'+(mode==='cup'&&!$('join').checked?'点击发车。':'按 W 直接发车，A / D 转向，S 制动。'));
  else if(!training&&gen()<(mode==='cup'?100:60))$('go').textContent='训练至 '+(mode==='cup'?100:60)+' 代并备赛';
  draw();
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{history.replaceState(null,'','#'+b.dataset.mode);select(b.dataset.mode)};
for(const id of ['join','laps','opponent'])$(id).onchange=()=>{
  const v=$('opponent').value;select(mode);$('opponent').value=v;
};
function trainTo(n,then){
  World.hide();running=true;target=n;action=then;$('go').textContent='暂停训练';
  say('本机加速训练中，可随时暂停。');
}
$('skip').onclick=()=>trainTo(gen()+10);
$('go').onclick=()=>{
  if(comparing){comparing=false;select('exam');return}
  if(running){running=false;target=0;action=null;$('go').textContent='继续';say('已暂停');return}
  if(mode==='train'){running=true;say('九束雷达感知边界，绿色标记当前领先车辆。');$('go').textContent='暂停训练';return}
  if(cars.length&&!done){paused=!paused;$('go').textContent=paused?'继续':'暂停';if(paused)keys.clear();return}
  if(mode==='exam')return exam();
  const n=mode==='cup'?100:60;
  if(!presetRace()&&gen()<n)trainTo(n,start);else start();
};
function start(){
  const index=$('opponent').value;
  const pool=archive();
  const list=mode==='cup'?pool:[pool[index]||{genes:presetRace()?pool.at(-1).genes:pop.best.genes}];
  $('opponent').replaceChildren(new Option('历史最佳','best'),...archive().map(({gen},i)=>new Option('第 '+gen+' 代',i)));
  $('opponent').value=index;
  race(list);
}
function race(list){
  stop();
  cars=list.map(({genes,gen},i)=>Object.assign(R.spawn(t,genes),{name:gen?'G'+gen:'AI',color:colors[i]}));
  if(mode==='versus'||$('join').checked){
    player=Object.assign(R.spawn(t),{name:'你',color:'#47f9ff'});
    cars.push(player);R.grid(t,cars);paused=true;show('touch',true);
    document.body.classList.add('driving');
  }
  $('go').textContent=paused?'发车':'暂停';
  say(player?'按 W 发车 · A / D 转向 · S 刹车 · 建议先保持 55–75 km/h':'AI 竞速中');
  $('screen').scrollIntoView({block:'nearest'});
  draw();
}
function press(key){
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
    if(player)for(let i=0;i<cars.length;i++)for(let j=0;j<i;j++)R.contact(cars[i],cars[j]);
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
  if(mode==='edit'){World.hide();return drawEditor()}
  if(!cars.length&&!running&&(mode==='versus'||(mode==='cup'&&$('join').checked))){
    const preview=[R.spawn(t),R.spawn(t)];
    R.grid(t,preview);preview[0].color=colors[0];
    chase(t,preview[1],[preview[0]]);
    $('hud').textContent=t.name+'　'+laps()+' 圈　追尾视角 · W / A / S / D';
    return;
  }
  const group=cars.length?cars:pop.cars;
  const live=group.filter(c=>!c.status);
  const lead=(live.length?live:group).reduce((a,b)=>a.peak>b.peak?a:b);
  const c=player||lead;
  if(player)chase(t,c,cars.filter(v=>v!==player&&!v.status));
  else {World.hide();Art.overhead(t,group,lead)}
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
let last=0;
function frame(now){
  const dt=Math.min(100,now-last);last=now;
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
  Sound.update(!paused&&!done?player:null);
  requestAnimationFrame(frame);
}



const bench=circuitBench(R,AI),methods=['单赛道','多赛道轮换','随机变体'];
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
    comparison=new bench.Comparison(pop.t,+$('count').value,+$('mutation').value/100);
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
    tracks[5]=draft;t=draft;maps();reset();select('train');say('自定义赛道已加载，本页刷新后恢复默认。');
  };
  validate();
}
function validate(){
  try{
    draft=R.track(['自定义',+$('width').value,points.map(p=>p.slice())]);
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
  select(['versus','cup','train','exam','edit'].includes(modeName)?modeName:'train');
}
window.onhashchange=route;
route();requestAnimationFrame(frame);
