// The viaduct has no ground plane. Its two timber spans end at the actual jump edges.
export function buildBridges({ T,scene,add,m,architecture,halo,lantern,candles,pool,cube,cylinder,plane,level }) {
  const { PI, sin } = Math;
  const sides = [-1,1];
  scene.fog.color.set(0xb99978);
  scene.fog.density = .028;
  const brass = new T.MeshPhongMaterial({ color:0xb68039,emissive:0x4f2e0a,shininess:26 });
  const paint = new T.MeshBasicMaterial({ color:0xffdf8d });
  const brace = new T.BoxGeometry(.18,.21,5.2).rotateX(.57);
  const post = (x,z) => {
    add(cube,m.wood,x,.55,z,0,.21,1.45,.21);
    for (const y of [.18,.91,1.22]) add(cube,brass,x,y,z,0,.235,.054,.235);
  };
  const wind = { value:0 };
  const flag = new T.PlaneGeometry(1.22,3.4,10,24);
  const cloth = new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ wind },
    vertexShader:`
      varying vec2 v; varying float fold; uniform float wind;
      void main(){
        v = uv;
        vec4 p = instanceMatrix*vec4(position,1.);
        float a = (1.-v.y);
        fold = sin(12.*v.y+wind*3.3+p.x*2.)+.38*sin(6.*v.x+wind*2.);
        p.z += a*(.54+.27*fold);
        p.x += a*(.37+.17*sin(wind*2.8+v.y*8.));
        gl_Position = projectionMatrix*viewMatrix*modelMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 v; varying float fold;
      void main(){
        float x = abs(v.x-.5), y = v.y;
        if (y < x*.38+.016*sin(v.x*64.)) discard;
        float emblem = abs(x + abs(y-.63)*2.4 - .278);
        float gold = min(min(abs(x-.413),abs(y-x*.38-.07)*2.4),emblem);
        vec3 color = gold < .018 || (x < .019 && y>.28 && y<.83) ? vec3(1.,.73,.37) : vec3(.56,.105,.051);
        gl_FragColor=vec4(color*(.84+.17*fold),1.);
      }`,
  });
  function standard(x,z,side) {
    add(cylinder,m.metal,x,2.7,z,0,.066,5.4,.066);
    add(cube,brass,x+side*.65,5.07,z,0,1.52,.074,.074);
    add(flag,cloth,x+side*.67,3.35,z);
    add(cylinder,brass,x,5.42,z,0,.104,.24,.104);
    lantern(x,z+.29,0);
  }

  // Stone landings and an arcaded crossing between the two suspended spans.
  for (const [x,z] of [[18,36],[18,18],[24,18],[30,18],[36,18],[42,18],[42,0]]) {
    add(cube,m.path,x,-.25,z,0,6,.5,6);
    add(cube,m.stone,x,-5.5,z,0,5.72,10,5.72);
    for (const s of sides) {
      if (z === 18) {
        if ((x === 18 && s > 0) || (x === 42 && s < 0)) continue;
        add(cube,m.stone,x,.39,z+s*2.85,0,6,.78,.32);
        add(cube,m.trim,x,.82,z+s*2.85,0,6,.12,.46);
      } else {
        add(cube,m.stone,x+s*2.85,.5,z,0,.32,1,6);
        add(cube,m.trim,x+s*2.85,1.03,z,0,.44,.13,6);
      }
    }
  }
  for (const x of [15.18,44.82]) {
    add(cube,m.stone,x,.45,18,0,.36,.9,6);
    add(cube,m.trim,x,.94,18,0,.48,.12,6);
  }
  add(cube,m.stone,18,1.2,38.86,0,6,2.4,.35);
  for (const x of [21,27,33,39]) {
    architecture.arch(x,18,PI/2);
    for (const s of sides) {
      pool(x,18+s*2.6,1.4);
      if (s < 0) lantern(x-.54,18+s*2.53,-PI/2);
      else candles(x-.68,18+s*2.49);
    }
  }

  for (const { x,z,gap } of level.bridges) {
    const span = 6-gap/2;
    const count = Math.round(span/.33), pitch = span/count;
    for (const end of sides) {
      const edge = z+end*gap/2, mid = edge+end*span/2;
      for (let i = 0; i < count; i++) {
        const pz = edge+end*(i+.5)*pitch;
        add(cube,m.plank,x+.035*sin(i*19),-.091,pz,0,4.39+.11*sin(i*6.77),.18,pitch-.018);
        for (const side of sides) add(cylinder,m.metal,x+side*1.67,.002,pz,0,.033,.009,.033);
      }
      for (const s of sides) {
        const px = x+s*2.01;
        add(cube,m.wood,px,-.29,mid,0,.21,.34,span);
        add(brace,m.wood,px,-1.73,mid,end > 0 ? 0 : PI);
        add(cube,m.wood,px,.92,mid,0,.106,.14,span);
        add(cube,m.metal,px,.47,mid,0,.04,.047,span);
        for (const d of [.14,span/2,span-.12]) post(px,edge+end*d);
        if (end < 0) standard(px,edge-.18,s);
        else {
          add(cube,paint,px,1.32,edge+.14,0,.18,.086,.18);
          halo(px,1.36,edge+.14,1.6);
        }
      }
      // Inlaid chevrons, centred inside the walking-speed takeoff window.
      for (const s of sides) {
        add(cube,paint,x+s*.32,.009,edge+end*.51,-s*.47,.76,.012,.084);
        add(cube,paint,x+s*1.36,.008,edge+end*.51,0,.85,.012,.055);
      }
    }
  }
  for (const [x,z] of [[6,22],[32,7],[11,-8],[48,29],[54,3],[27,44],[50,-14],[33,-14]]) {
    architecture.tower(x,z,0);
    add(cube,m.stone,x,-5.52,z,0,5.1,11.1,5.1);
    add(plane,m.ivy,x,1.9,z+2.77,0,5.6,8,1);
  }
  for (const [x,z] of [[9,13],[51,13],[32,30],[21,6],[6,35],[41,45]]) {
    for (let i = 0; i < 3; i++) {
      const h = 6+4*sin(x+i*2.1);
      const px = x+i*2.2;
      add(cube,m.stone,px,h/2-7,z,0,2.19,h+6,3.9);
      add(cube,m.trim,px,h-4,z,0,2.46,.36,4.19);
      add(plane,m.ivy,px,h-6,z+2.12,0,3.26,4.42,1);
      if (i === 1) add(plane,m.thorn,px,h-.79,z,.39,9,7,1);
    }
  }
  return (_,t) => { wind.value = t; };
}
