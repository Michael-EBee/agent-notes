const test=require('node:test'), assert=require('node:assert/strict');
const R=require('../assets/circuit/core');
test('three complete laps on each circuit with human steering and throttle inputs',()=>{
  for(const layout of R.layouts){
    const t=R.track(layout), c=R.spawn(t);
    while(!c.status){
      const p=t.at(c.index+4), a=Math.atan2(p.y-c.y,p.x-c.x)-c.angle;
      R.drive(t,c,2*Math.sin(a),c.v<15?1:0);
    }
    assert.equal(c.lap,3,t.name+' '+c.status);
    assert.equal(c.gates,72);
  }
});
test('wall, idle and driving backwards across the start never score a lap',()=>{
  const t=R.track(R.layouts[2]);
  for(const [dir,gas] of [[0,1],[0,0],[Math.PI,1]]){
    const c=R.spawn(t);c.angle+=dir;
    while(!c.status)R.drive(t,c,0,gas);
    assert.equal(c.lap,0);
    assert.equal(c.status,gas?'撞墙':'超时');
  }
});
const A=require('../assets/circuit/ai');
test('model archives reproduce from their training seeds and complete three laps',()=>{
  const archive=require('../assets/circuit/drivers'),t=R.track(R.layouts[2]);
  for(let id=1;id<R.specs.length;id++){
    const pop=new A.Population(t,48,[3,5].includes(id)?2027:2026,id);
    while(pop.history.length<100)pop.step();
    assert.deepEqual(pop.archive.map(({gen,genes})=>({gen,genes:Array.from(genes)})),archive[id]);
    assert.equal(pop.best.lap,3);
    const c=R.spawn(t,archive[id].at(-1).genes,id);
    R.grid(t,[c,R.spawn(t,null,id)]);
    while(!c.status&&c.ticks<12000)A.tick(t,c,3);
    assert.equal(c.lap,3);
  }
});
test('six models have distinct launches, finish the reference lap and fit the grid',()=>{
  for(const layout of R.layouts){
    const t=R.track(layout),cars=R.specs.map((_,i)=>R.spawn(t,null,i));
    R.grid(t,cars);
    const times=new Set();
    cars.forEach((car,i)=>{
      for(const other of cars.slice(0,i))assert.equal(R.contact(car,other),false);
      const [launch,high,brake,quarter,g,lap]=R.measure(t,i);
      assert.ok(brake>0&&quarter>launch&&g>0&&lap>0);
      assert.equal(!!high,i!==0);times.add(launch);
    });
    assert.equal(times.size,6);
  }
});

test('sensor-only evolution improves and champions reproduce their races',()=>{
  const t=R.track(R.layouts[2]),pop=new A.Population(t);
  while(pop.history.length<100)pop.step();
  assert.deepEqual(pop.archive.map(({gen,genes})=>({gen,genes:Array.from(genes)})),require('../assets/circuit/champions'));
  assert.ok(pop.history.at(-1)[0]>3);
  for(const {gen,genes} of pop.archive){
    const c=R.spawn(t,genes);
    while(!c.status)A.tick(t,c,3);
    assert.equal(A.score(t,c,3),pop.history[gen-1][0]);
  }
});
test('rejects self intersections and evaluates without changing trained networks',()=>{
  assert.throws(()=>R.track(['cross',10,[[75,90],[340,300],[340,90],[75,300]]]));
  const b=new A.bench.Comparison(R.track(R.layouts[2]),24,.14);
  while(b.rows.length<3)b.step();
  for(const row of b.rows){
    assert.equal(row.results.length,4);
    row.results.forEach((car,i)=>{
      const replay=R.spawn(A.bench.exams[i],row.genes);
      while(!replay.status)A.tick(A.bench.exams[i],replay,1);
      assert.equal(replay.status,car.status);
      assert.equal(replay.ticks,car.ticks);
    });
  }
});

test('race walls slow cars without retiring them; training still eliminates',()=>{
  for(const racing of [false,true]){
    const t=R.track(R.layouts[2]),car=R.spawn(t);
    car.racing=racing;
    car.v=26;car.angle+=Math.PI/2;
    for(let i=0;i<18&&!car.impact&&!car.status;i++) R.drive(t,car,0,1);
    if(!racing)assert.equal(car.status,'撞墙');
    else{
      assert.ok(car.impact&&car.v<15);
      const before=car.v;
      for(let i=0;i<5;i++)R.drive(t,car,0,1);
      assert.ok(!car.status&&car.v>before);
    }
  }
});
test('oriented car bodies separate and transfer speed on rear contact',()=>{
  const t=R.track(R.layouts[2]),cars=Array.from({length:6},()=>R.spawn(t));
  R.grid(t,cars);
  for(const [i,a] of cars.entries())for(const b of cars.slice(0,i))assert.equal(R.contact(a,b),false);
  const [a,b]=cars;
  a.angle=b.angle=.73;
  b.x=a.x+3*Math.cos(a.angle);b.y=a.y+3*Math.sin(a.angle);a.v=20;
  assert.ok(R.contact(a,b));
  assert.ok(b.v>0&&a.v<20&&Math.hypot(a.x-b.x,a.y-b.y)>4.39);
});

test('glancing impacts retain forward momentum; head-on impacts rebound without snapping heading',()=>{
  const t=R.track(R.layouts[2]);
  function hit(angle){
    const c=R.spawn(t),p=t.at(0);
    c.racing=true;c.v=24;c.angle+=angle;
    const offset=t.w-2.2*Math.sin(angle)-Math.cos(angle)-.02;
    c.x+=offset*p.nx;c.y+=offset*p.ny;
    const before=c.angle;
    R.drive(t,c,0,0);
    assert.ok(c.impact);
    assert.ok(Math.abs(c.angle-before)<.08);
    assert.ok(!c.status);
    return c;
  }
  assert.ok(hit(.15).v>20);
  const direct=hit(Math.PI/2);
  assert.ok(direct.v<0);
  for(let i=0;i<12;i++)R.drive(t,direct,1,-1);
  assert.ok(direct.v<0&&direct.yaw<0);
});
