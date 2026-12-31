import { createArchitecture } from './architecture.js';

export const EPILOGUE_SECONDS = 16;
const { PI, sin, cos, exp } = Math;
function ease(x) {
  x = Math.min(1,Math.max(0,x));
  return x*x*(3-2*x);
}

export function buildSanctum({ T, scene, camera, level, add, cylinder, m, pool, candles, glowMap }) {
  const { x, z, yaw } = level.items[0];
  const brass = new T.MeshPhongMaterial({ color:0xb67833, emissive:0x532107, specular:0xffd18f, shininess:28 });
  const sun = new T.MeshBasicMaterial({ color:0xffebad });
  const amber = new T.MeshBasicMaterial({ color:0xffab40 });
  const lamp = new T.Group(), cage = new T.Group();
  scene.add(lamp);
  lamp.add(cage);
  pool(x,z,4.8,true);
  pool(x,z,2.05);
  for (const [radius,h,y,mat] of [[.97,.13,.065,m.dark],[.82,.09,.17,m.trim],[.64,.13,.26,m.dark],
    [.43,.64,.58,m.stone],[.51,.07,.92,m.gold],[.67,.11,1.01,m.trim],[.61,.055,1.091,m.dark]]) {
    add(cylinder,mat,x,y,z,0,radius,h,radius);
  }
  for (const s of [-1,1]) candles(x+s*1.22*cos(yaw),z-s*1.22*sin(yaw));

  // The brass meridians and the sun inside them form a hand-held armillary lamp.
  function part(geometry,material,y=0,parent=lamp) {
    const object = new T.Mesh(geometry,material);
    object.position.y = y;
    parent.add(object);
    return object;
  }
  const hoop = (r,w) => new T.TorusGeometry(r,w,8,48);
  part(hoop(.375,.025),brass);
  part(hoop(.343,.006),sun);
  part(hoop(.293,.018),brass,0,cage);
  part(hoop(.275,.008),amber,0,cage).rotation.y = PI/2;
  const crystal = part(new T.OctahedronGeometry(.136),sun);
  crystal.scale.y = 1.67;
  const ray = new T.ConeGeometry(.029,.105,5);
  for (let i = 0; i < 16; i++) {
    const a = i*PI/8;
    const detail = part(ray,i%4 ? brass : sun,.401*cos(a));
    detail.position.x = .401*sin(a);
    detail.rotation.z = -a;
    if (i%4) detail.scale.y = .56;
  }
  const jewel = new T.OctahedronGeometry(.049);
  const seals = [-PI/6,0,PI/6].map(a => {
    const gem = part(jewel,brass,.374*cos(a));
    gem.position.set(.374*sin(a),gem.position.y,.036);
    return gem;
  });
  const handle = [[.037,-2.2],[.037,-1.08],[.05,-1.08],[.083,-1.025],[.042,-.96],[.044,-.59],[.087,-.565],
    [.076,-.48],[.164,-.409],[.163,-.378],[.122,-.355],[.055,-.358]];
  part(new T.LatheGeometry(handle.map(p=>new T.Vector2(...p)),16),brass);
  for (const y of [-.92,-.86,-.8,-.74,-.68,-.62,-.535]) {
    part(new T.CylinderGeometry(.053,.053,.016,12),amber,y);
  }
  function glow(parent,color) {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      color, map:glowMap, blending:T.AdditiveBlending, transparent:true, depthWrite:false,
    }));
    parent.add(sprite);
    return sprite;
  }
  const flame = glow(lamp,0xffad42), burst = glow(scene,0xffce73);
  const wave = new T.Mesh(hoop(1,.018),new T.MeshBasicMaterial({
    color:0xffd474, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  }));
  scene.add(wave);
  const hand = new T.Vector3();
  return (game,t) => {
    const held = game.found.has('relic');
    seals.forEach((gem,i) => { gem.material = i < game.hits ? sun : brass; });
    const repelled = game.banishedAt == null && game.hunter?.mode === 'shadow' && game.hunter.repelled;
    // The first two pulses end at the old position before the warden can reappear.
    const age = repelled ? game.hunter.shadowTime*2/.65 :
      game.banishedAt == null ? Infinity : Math.max(0,t-game.banishedAt);
    const cast = age < 2 ? sin(PI*ease(age/2)) : 0;
    wave.visible = burst.visible = age < 2 && !!game.hunter;
    if (wave.visible) {
      burst.position.set(game.hunter.x,1.44,game.hunter.z);
      burst.scale.setScalar((repelled ? .54 : 1)*(9+age*6));
      burst.material.opacity = (1-ease((age-.23)/1.77))*1.72;
      wave.position.copy(burst.position);
      wave.quaternion.copy(camera.quaternion);
      wave.scale.setScalar(.12+(repelled ? 2.4 : 4.3)*ease(age/1.75));
      wave.material.opacity = 1-ease((age-.25)/1.5);
    }
    flame.scale.setScalar(2.6+.11*sin(t*4)+7*cast);
    flame.material.opacity = .66+.14*sin(t*2)+cast;
    cage.rotation.y = t*1.2+4*cast;
    crystal.rotation.y = -t*1.22;
    if (!held) {
      lamp.scale.setScalar(.9);
      lamp.position.set(x,2.15+.045*sin(t*1.9),z);
      lamp.rotation.set(0,yaw+.27*sin(t),0);
    } else {
      // Keep the held light in world space, so the floor reflection has the right parallax.
      const half = Math.tan(camera.fov*PI/360)*.33;
      const stride = game.distance*3.77;
      hand.set((.69-.54*cast)*camera.aspect+.012*cos(stride),-.59+.31*cast+.017*sin(stride),0);
      hand.multiplyScalar(half);
      hand.z = -.33;
      lamp.position.copy(hand.applyQuaternion(camera.quaternion)).add(camera.position);
      lamp.scale.setScalar(half*.43*Math.min(1,camera.aspect*1.33));
      lamp.quaternion.copy(camera.quaternion);
      lamp.rotateZ(-.11+.04*sin(t*2));
      lamp.rotateY(-.24);
    }
  };
}

// Follow the last bell out of the belfry in one continuous crane shot.
export function buildEpilogue(T, renderer, textures) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42,1,.05,440);
  const dawn = { value:0 }, sunX = { value:.22 };
  let seed = 31722;
  const rand = () => (seed = seed*16807 % 2147483647)/2147483647;
  const sky = new T.Mesh(new T.SphereGeometry(365,40,24),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{dawn,sunX},
    vertexShader:`varying vec3 dir;
      void main(){ dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 dir;
      uniform float dawn, sunX;
      float hash(vec2 p){
        vec3 u=fract(p.xyx*.1031); u+=dot(u,u.yzx+33.33); return fract((u.x+u.y)*u.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        vec3 v=normalize(dir);
        vec3 source=normalize(vec3(sunX,-.026+.089*dawn,-1.));
        float r=length(v-source);
        vec3 zenith=mix(vec3(.18,.24,.39),vec3(.26,.47,.66),dawn);
        vec3 horizon=mix(vec3(.84,.53,.52),vec3(1.,.77,.52),dawn);
        vec3 color=mix(horizon,zenith,smoothstep(-.06,.45,v.y));
        vec2 p=(v.xz/(max(v.y,0.)+.1))*vec2(1.9,3.5)+vec2(0.,.39*dawn);
        float cloud=noise(p)*.52+noise(p*2.1)*.24+noise(p*4.6)*.15+noise(p*9.8)*.09;
        float edge=smoothstep(.41,.62,cloud)*smoothstep(-.02,.12,v.y);
        color=mix(color,mix(vec3(.99,.71,.57),vec3(.39,.38,.51),smoothstep(.47,.81,cloud)),.68*edge);
        color+=vec3(.75,.43,.16)*exp(-r*4.)+vec3(.38,.37,.23)*exp(-r*14.);
        color=mix(color,vec3(1.,1.,.94),1.-smoothstep(.028,.0295,r));
        gl_FragColor=vec4(color,1.);
      }`,
  }));
  scene.add(sky);
  const key = new T.DirectionalLight(0xffbc73,3);
  key.position.set(8,5,-3);
  const fill = new T.HemisphereLight(0xffd9bd,0x685471,1.2);
  scene.add(key,fill);
  scene.fog = new T.FogExp2(0xedb79e,.009);
  const paint = (color,map) => new T.MeshPhongMaterial({color,map:map || null,shininess:4});
  const stone = paint(0x9d8983,textures.masonry), trim = paint(0xd8ba93,textures.paving);
  const dark = paint(0x47536a,textures.paving), wood = paint(0x533636,textures.masonry);
  const metal = paint(0x342933), gold = new T.MeshPhongMaterial({
    color:0xd48d3f, map:textures.masonry, emissive:0x301705, specular:0xffda85, shininess:28,
  });
  const trimGold = new T.MeshPhongMaterial({color:0xffc775, emissive:0x5b2907, shininess:34});
  const tower = new T.Group();
  scene.add(tower);
  function mesh(parent,g,mat,x=0,y=0,z=0) {
    const item = new T.Mesh(g,mat);
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  // Keep the same stonework as the playable abbey. Its fixed bell is replaced by a swinging casting.
  const { tower:steeple, arch, window:lancet } = createArchitecture(T,(g,mat,x,y,z,yaw) => {
    if (mat !== gold && mat !== metal) mesh(tower,g,mat,x,y,z).rotation.y = yaw;
  },{stone,trim,dark,metal,gold,wood,glass:[trim,trim,trim]});
  steeple(0,0);
  mesh(tower,new T.ConeGeometry(.15,2.2,8),trimGold,0,21.66);
  mesh(tower,new T.TorusGeometry(.364,.056,8,32),trimGold,0,21.53);
  const yoke = new T.Group(), clapper = new T.Group();
  yoke.position.y = 13.65;
  clapper.position.y = 13.19;
  scene.add(yoke,clapper);
  const profile = [[.66,-1.31],[.87,-1.85],[1.15,-2.17],[1.23,-2.14],[1.24,-2.04],
    [1.12,-1.97],[.91,-1.73],[.85,-1.6],[.73,-1.1],[.68,-.61],[.61,-.36],[.48,-.24],[.18,-.13],[.12,0]];
  mesh(yoke,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64),gold);
  for (const [r,h] of [[1.24,-2.09],[1.135,-1.98],[.863,-1.6],[.82,-1.46],[.688,-.61],[.674,-.54]]) {
    mesh(yoke,new T.TorusGeometry(r,.029,6,48),trimGold,0,h).rotation.x = PI/2;
  }
  for (let i = 0; i < 16; i++) {
    const a = i*PI/8;
    mesh(yoke,new T.OctahedronGeometry(.09),trimGold,.747*sin(a),-1.04,.747*cos(a)).scale.y = 2.4;
  }
  mesh(clapper,new T.CylinderGeometry(.065,.085,1.88,12),metal,0,-.94);
  mesh(clapper,new T.SphereGeometry(.21,16,12),gold,0,-1.89);
  for (const [x,z,scale] of [[-12,-12,.73],[-21,1,.62],[9,-27,.65],[-30,-24,.76]]) {
    const copy = tower.clone();
    copy.add(yoke.clone(),clapper.clone());
    copy.position.set(x,0,z);
    copy.scale.setScalar(scale);
    scene.add(copy);
  }
  for (let i = -4; i <= 1; i++) {
    arch(6*i,-2.75);
    lancet(6*i,-2.94);
  }
  lancet(-13,7.01);
  for (let i=0; i<4; i++) lancet(-10.24,4.5-i*5.5,PI/2);
  for (const [x,z,w,h,d] of [[-9,-6,36,5.5,6],[-13,0,5.5,5.8,14],[.1,-13,5.5,4.6,22]]) {
    mesh(scene,new T.BoxGeometry(w,h,d),stone,x,h/2,z);
    const half = Math.min(w,d)*.5+.45, length = Math.max(w,d)+.8;
    const gable = new T.Shape([[-half,0],[0,3.2],[half,0]].map(p=>new T.Vector2(...p)));
    const roof = new T.ExtrudeGeometry(gable,{depth:length,bevelEnabled:false});
    roof.translate(0,0,-length/2);
    mesh(scene,roof,dark,x,h,z).rotation.y = w>d ? PI/2 : 0;
  }

  // Layered ridges fall towards the sun. Serrated pine crowns break up the near silhouettes.
  for (let layer = 0; layer < 6; layer++) {
    const distance = [182,140,110,78,43,11][layer];
    const positions = [];
    const ridge = x => {
      const d = Math.abs(x-(distance+46)*.21-8);
      return 9-layer*2.3 + Math.min(d,75)*(.46-layer*.052)
        + (5*sin(x*.073+layer*6.96)+2.6*sin(x*.21+layer)+sin(x*.63)+.55*cos(x*1.49))*(1-layer*.105);
    };
    const far = new T.Color(0x9c7b88), near = new T.Color(0x262537);
    const tint = far.lerp(near,layer/5);
    for (let x = -245; x < 245; x+=.5) {
      const y = ridge(x)+rand()*.48, y2 = ridge(x+.5)+rand()*.48;
      positions.push(x,-35,-distance,x+.5,-35,-distance,x,y,-distance,
        x,y,-distance,x+.5,-35,-distance,x+.5,y2,-distance);
      if (layer >= 3) {
        const h = (.3+rand()**2*2.6)*(layer-2)*.41;
        positions.push(x-.28*h,y-.82,-distance,x+.28*h,y-.82,-distance,x,y+h,-distance);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh(scene,g,new T.ShaderMaterial({
      uniforms:{tint:{value:tint.convertLinearToSRGB()},dawn,base:{value:layer}},
      vertexShader:`varying vec3 pos;
        void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 pos; uniform vec3 tint; uniform float base, dawn;
        void main(){
          float haze=exp(-max(0.,pos.y+base*2.4-4.)*.053);
          float sun=exp(-abs(normalize(pos-cameraPosition).x-.22)*4.);
          float veil=clamp((.35+.56*haze+.2*sun-.1*base)*(1.-.1*dawn),.0,.96);
          vec3 mist=mix(vec3(.82,.56,.54),vec3(1.,.77,.56),sun*dawn);
          gl_FragColor=vec4(mix(tint,mist,veil),1.);
        }`,
    }));
  }
  // Crossed sprays of spruce branches replace thousands of individual needles.
  const boughs = [];
  for (let plane = 0; plane < 3; plane++) {
    const a = plane*PI/3;
    const point = (r,y) => [sin(a)*r,y,cos(a)*r];
    for (let j=0; j<13; j++) for (const side of [-1,1]) {
      const y = j/14, r = (.19-.155*y)*side*(.65+.52*rand());
      const tip = point(r,y-.038*rand());
      boughs.push(0,y,0,...tip,0,y+.145,0, ...tip,...point(.38*r,y+.1),0,y+.15,0);
    }
  }
  const pine = new T.BufferGeometry();
  pine.setAttribute('position',new T.Float32BufferAttribute(boughs,3));
  const needles = new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{dawn},
    vertexShader:`varying vec3 p;
      void main(){
        p=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 p; uniform float dawn;
      void main(){
        vec3 crest=mix(vec3(.085,.085,.14),vec3(.23,.2,.25),smoothstep(-3.,9.,p.y));
        float wisp=.5+.5*sin(.31*p.x+.24*p.z+dawn*4.+cos(p.x*.77));
        float veil=clamp((25.-p.z)*.017+.31*wisp*exp(-max(0.,p.y)*.41),.03,1.)*exp(-max(0.,p.y)*.089);
        gl_FragColor=vec4(mix(crest,mix(vec3(.51,.37,.42),vec3(.71,.51,.45),dawn),veil),1.);
      }`,
  });
  const trees = new T.InstancedMesh(pine,needles,1170);
  const pose = new T.Object3D();
  let count = 0;
  while (count < trees.count) {
    const x = rand()*76-31, z = rand()*57-21;
    if (x<11 && x>-28 && z<9 && z>-16) continue;
    const h = 4.5+rand()**2*6.8;
    pose.position.set(x,-2.6+1.1*cos(x*.38)+.83*sin(z*.45),z);
    pose.scale.set(h,h,h);
    pose.rotation.y = count;
    pose.updateMatrix();
    trees.setMatrixAt(count++,pose.matrix);
  }
  scene.add(trees);
  mesh(scene,new T.BoxGeometry(150,3,57),new T.MeshBasicMaterial({color:0x473242}),0,-2.8,8);
  const flock = [];
  const feathers = new T.MeshBasicMaterial({color:0x372b39,side:T.DoubleSide});
  const wing = new T.ShapeGeometry(new T.Shape([[0,-.04],[.14,.09],[.39,.12],[.62,.04],[.38,.02],[.15,-.07]]
    .map(p=>new T.Vector2(...p))));
  for (let i = 0; i < 17; i++) {
    const bird = new T.Group();
    const left = mesh(bird,wing,feathers), right = mesh(bird,wing,feathers);
    left.scale.x = -1;
    scene.add(bird);
    flock.push({bird,left,right,x:rand()*11,y:rand()*4.6,z:rand()*11,phase:rand()*PI});
  }
  return elapsed => {
    const t = Math.min(EPILOGUE_SECONDS,Math.max(0,elapsed));
    const pull = ease((t-1)/15), drift = ease(t/8);
    const { clientWidth, clientHeight } = renderer.domElement;
    camera.aspect = clientWidth/clientHeight;
    const portrait = Math.min(1,camera.aspect/1.36);
    sunX.value = .22-.18*(1-portrait);
    camera.fov = 41+6*pull+16*(1-portrait);
    camera.updateProjectionMatrix();
    camera.position.set(-.73+2.2*drift+(9*portrait)*pull,12.02+1.06*drift+3.7*pull,3.51+(1-portrait)*2.35+4*drift+42*pull);
    camera.lookAt(10*pull*(.55+.45*portrait)+.22*(1-pull)*(1-portrait),12.3+.71*drift-1.65*pull,0);
    sky.position.copy(camera.position);
    dawn.value = ease(t/14);
    key.intensity = 2.1+3*dawn.value;
    fill.intensity = .72+1.04*dawn.value;
    yoke.rotation.z = .47*sin(t*3.43+.55)*exp(-t*.39);
    clapper.rotation.z = -.63*sin(t*4.05-.12)*exp(-t*.54);
    for (const {bird,left,right,x,y,z,phase} of flock) {
      const u = t-6;
      bird.position.set(-10+x+u*3.79,12.3+y+u*.9+sin(u*.67+phase),-2-z);
      bird.rotation.y = .56+.19*cos(phase+u*.42);
      left.rotation.z = -.36*sin(6*t+phase)-.13;
      right.rotation.z = -left.rotation.z;
    }
    renderer.render(scene,camera);
  };
}
