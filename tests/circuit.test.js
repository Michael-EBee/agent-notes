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
