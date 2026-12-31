import { CELL } from './core.js?v=5';
import { createArchitecture } from './architecture.js';
import { loadTextures, createMaterials } from './materials.js?v=4';
import { buildBridges } from './bridges.js?v=4';
import { buildBelfry } from './belfry.js?v=4';
import { buildWarden } from './warden.js?v=5';
import { buildSanctum, buildEpilogue } from './finale.js?v=5';

const { PI, sin, cos } = Math;
const half = CELL / 2;

export async function createWorld(canvas, firstLevel) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const reflection = new T.WebGLRenderTarget(512, 288);
  const textures = await loadTextures(T);
  // Keep one WebGL context and one copy of the textures, even after replaying.
  const scenes = new Map();
  let active, epilogue;
  function film(t) {
    epilogue ??= buildEpilogue(T,renderer,textures);
    epilogue(t);
  }
  function load(level) {
    if (!scenes.has(level)) scenes.set(level, buildScene(T, renderer, reflection, textures, level));
    active = scenes.get(level);
    active.resize();
  }
  load(firstLevel);
  return { load, film, draw: (...args) => active.draw(...args), resize: () => active.resize() };
}

function buildScene(T, renderer, reflection, textures, level) {
  // Build the passage behind each portcullis once. The animated ironwork seals it until the bell rings.
  const { exit } = level;
  const grid = level.grid.map(row => row.slice());
  for (const { r,c } of level.shortcuts ?? []) grid[r][c] = 0;
  const width = grid[0].length*CELL, depth = grid.length*CELL;
  const canvas = renderer.domElement;
  const abbey = level.id === 'abbey', bridge = level.id === 'bridge';
  const sanctum = level.id === 'sanctum';
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(68, 1, .055, 110);
  scene.background = new T.Color(0xa2b1b4);
  scene.fog = new T.FogExp2(0x849699, .044);
  const { materials: m, pool, clock, size, woodland } = createMaterials(T, { ...level,grid }, reflection.texture, textures);
  let seed = 21643;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const batches = new Map();
  const cube = new T.BoxGeometry(), plane = new T.PlaneGeometry();
  const stone = new T.DodecahedronGeometry(1);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 8), point = new T.ConeGeometry(1, 1, 6);
  const bronze = m.gold;
  const flame = new T.MeshBasicMaterial({ color: 0xffebad });
  const wax = new T.MeshBasicMaterial({ color: 0xaf8955 });
  function add(g, mat, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1) {
    const key = g.id + '/' + mat.id;
    if (!batches.has(key)) batches.set(key, { g, mat, matrices: [] });
    const matrix = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(sx, sy, sz));
    batches.get(key).matrices.push(matrix.setPosition(x, y, z));
  }
  const architecture = createArchitecture(T, add, m);
  const floorGeo = new T.PlaneGeometry(width+24, depth+24).rotateX(-PI / 2);
  const uv = floorGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (width+24)/6, uv.getY(i) * (depth+24)/6);
  const floor = new T.Mesh(floorGeo, m.floor);
  floor.position.set((width-CELL)/2, 0, (depth-CELL)/2);
  if (!bridge) scene.add(floor);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const pen = glowCanvas.getContext('2d'), grad = pen.createRadialGradient(64,64,0,64,64,64);
  for (const [at, alpha] of [[0,1],[.08,.63],[.24,.24],[.59,.055],[1,0]]) {
    grad.addColorStop(at, 'rgba(255,255,255,' + alpha + ')');
  }
  pen.fillStyle = grad; pen.fillRect(0,0,128,128);
  const glowMap = new T.CanvasTexture(glowCanvas), lights = [];
  function halo(x,y,z,width,color = 0xff9536) {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: glowMap, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sprite.position.set(x,y,z);
    sprite.scale.setScalar(width);
    scene.add(sprite);
    lights.push(sprite);
    return sprite;
  }

  function candles(x, z, y = 0) {
    for (let i = 0; i < 5; i++) {
      const h = .12 + rand() * .26, a = i * 2.4, r = i * .055;
      const px = x + sin(a)*r, pz = z + cos(a)*r;
      add(cylinder, wax, px,y+h/2,pz, 0,.042,h,.042);
      add(point, flame, px,y+h+.043,pz, 0,.023,.106,.023);
    }
    pool(x,z,.52); halo(x,y+.29,z,1.51); pool(x,z,2.36,true);
  }

  function lantern(x, z, yaw) {
    const dx = sin(yaw), dz = cos(yaw);
    add(cube,m.metal,x-.19*dx,2.165,z-.19*dz,yaw,.045,.054,.48);
    add(cylinder,m.metal,x,2.06,z,0,.026,.24,.026);
    add(point,m.metal,x,1.925,z,0,.205,.19,.205);
    add(cylinder,bronze,x,1.829,z,0,.182,.033,.182);
    add(cylinder,flame,x,1.607,z,0,.126,.42,.126);
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3;
      add(cylinder,m.metal,x+.136*cos(a),1.61,z+.136*sin(a),0,.013,.43,.013);
    }
    add(cylinder,m.metal,x,1.375,z,0,.181,.069,.181);
    add(cylinder,bronze,x,1.324,z,0,.123,.048,.123);
    pool(x,z,3.94,true); halo(x+.12*dx,1.62,z+.12*dz,3.6);
  }

  function bay(x, z, yaw, fence, window, light) {
    const dx = sin(yaw), dz = cos(yaw);
    const local = (g, mat, u, h, v, w, height, depth, turn = 0) =>
      add(g, mat, x + u*dz + v*dx, h, z - u*dx + v*dz, yaw+turn, w, height, depth);
    if (fence) {
      local(cube,m.dark,0,.27,0,6,.54,.46);
      local(cube,m.trim,0,.55,0,6,.093,.55);
      for (let i = -12; i <= 12; i++) {
        const h = 2.08 + .29*cos(i*PI/6);
        local(cube,m.metal,i*.225,h/2+.55,0,.033,h,.033);
        local(point,m.metal,i*.225,h+.634,0,.068,.23,.068);
      }
      for (const h of [.81,2.186]) local(cube,m.metal,0,h,0,5.7,.062,.083);
      for (const side of [-2.78,2.78]) {
        local(cube,m.stone,side,1.64,0,.42,3.28,.56);
        local(cube,m.trim,side,3.26,0,.61,.21,.71);
        local(point,m.dark,side,3.64,0,.34,.63,.34);
      }
    } else {
      local(cube,m.stone,0,2.75,-.26,6,5.5,.52);
      local(cube,m.trim,0,5.49,-.23,6,.166,.84);
      local(cube,m.dark,0,.155,.017,6,.31,.19);
      local(cube,m.trim,0,.303,.05,6,.073,.22);
      if (window) architecture.window(x,z,yaw);
      if (rand() < .84) {
        const h = 1.3+rand()*3.16;
        local(plane,m.ivy,rand()*2-1,5.6-h/2,.22,3.5+rand()*3.6,h,1);
      }
    }
    if (light) {
      const u = window ? -2.02 : .12;
      lantern(x+u*dz+.383*dx, z-u*dx+.383*dz, yaw);
    }
    for (let i = 0; i < 8; i++) {
      const u = rand()*5.76-2.88, v = .22+rand()*.57;
      const h = .22+rand()**2*.72;
      local(plane,m.bracken,u,h*.46,v,h*1.86,h,1,rand()*1.5-.75);
      if (i%2 === 0) local(plane,m.bracken,u,h*.41,v,h*1.59,h*.88,1,1.32);
      pool(x+u*dz+v*dx,z-u*dx+v*dz,.83*h);
      const r = .028 + rand()**3*.26;
      const depth = .36+rand()*1.03;
      local(stone,i%2 ? m.dark : m.trim,u,r*.22,depth,r*1.8,r*.8,r,rand()*4);
      pool(x+u*dz+depth*dx,z-u*dx+depth*dz,r*2.24);
    }
  }

  const open = (r,c) => grid[r]?.[c] != null && grid[r][c] !== 1;
  const narrow = (r,c,dr,dc) => !open(r+dc,c+dr) && !open(r-dc,c-dr);
  const arches = [];
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
    if (!open(r,c) || bridge) {
      if (!bridge && (3*c+2*r)%11 === 0) architecture.tower(c*CELL,r*CELL);
      continue;
    }
    for (const [dr,dc,yaw] of [[-1,0,0],[0,1,-PI/2],[1,0,PI],[0,-1,PI/2]]) {
      if (open(r+dr,c+dc)) {
        // Put each arch on a passage, with its pillars against the walls of a narrow bay.
        if (dc+dr > 0 && (narrow(r,c,dr,dc) || narrow(r+dr,c+dc,dr,dc)) &&
            ((r+c)%3 !== 1 || grid[r][c] === 2 || grid[r+dr][c+dc] === 2)) {
          arches.push([c*CELL+half*dc,r*CELL+half*dr,dc]);
        }
        continue;
      }
      const gate = r === exit.r && c === exit.c && dr === -1;
      const entrance = abbey && r >= grid.length-4 && c === grid.at(-1).indexOf(2);
      const chapel = level.items.some(item => r === item.r && c === item.c);
      const outside = grid[r+dr]?.[c+dc] == null;
      const fence = !gate && !chapel && outside && (entrance ? dc === 1 : rand() < .32);
      const window = !gate && !chapel && (entrance ? (r+c)%2 === 0 : rand() < .3);
      const lamp = !gate && !fence && !chapel && (entrance ? (r+c)%2 !== 0 : rand() < .24);
      if (!gate) bay(c*CELL+half*dc, r*CELL+half*dr, yaw, fence, window, lamp);
      if (!gate && !lamp && !chapel && (entrance || (r+2*c+dr+dc*3)%7 === 0)) {
        candles(c*CELL+2.35*dc,r*CELL+2.35*dr);
      }
    }
  }
  for (const [x,z,across] of arches) {
    const yaw = across ? PI/2 : 0;
    architecture.arch(x,z,yaw);
    for (const side of [-1,1]) pool(x+side*2.65*cos(yaw),z-side*2.65*sin(yaw),1.5);
  }
  const openGate = architecture.gate(exit.x,-3,0,scene);
  const daylight = halo(exit.x,1.72,-2.58,9,0xffe7ac);
  for (const s of [-1,1]) lantern(exit.x+s*2.25,-2.62,0);
  if (!bridge) {
    architecture.tower(exit.x-6,-9);
    architecture.tower(exit.x+6,-9);
    for (const s of [-1,1]) {
      for (let x = 0; x < width; x += 16) add(plane,m.thorn,x,5,s<0 ? -8 : depth+2,0,18,14,1);
      for (let z = 0; z < depth; z += 16) add(plane,m.thorn,s<0 ? -8 : width+2,5,z,PI/2,18,14,1);
    }
  }

  const glint = new T.DirectionalLight(0xffecd5,3.7);
  glint.position.set(4,7,5);
  scene.add(glint,new T.HemisphereLight(0xffeac6,0x895925,1.7));
  const brass = new T.MeshPhongMaterial({ color:0xe3a347, emissive:0x653612, specular:0xfff2bf, shininess:24 });
  const inlay = new T.MeshBasicMaterial({ color:0xffe29a });
  const detail = { T,scene,add,m,architecture,halo,candles,lantern,pool,cube,cylinder,plane,level,camera,glowMap };
  let animate;
  if (bridge) animate = buildBridges(detail);
  if (level.id === 'belfry') animate = buildBelfry(detail);
  if (sanctum) {
    scene.fog.color.set(0x453247);
    animate = buildSanctum(detail);
  }
  let warden;
  const relics = (abbey ? level.items : []).map(({ x,z,yaw,id }) => {
    pool(x,z,1.6);
    for (const [radius,h,y,mat] of [[.66,.14,.07,m.dark],[.56,.11,.19,m.trim],[.45,.18,.3,m.dark],
      [.36,.56,.62,m.trim],[.42,.074,.9,m.dark],[.52,.145,1.01,m.trim],[.48,.045,1.1,bronze]]) {
      add(cylinder,mat,x,y,z,yaw,radius,h,radius);
    }
    for (const side of [-1,1]) candles(x+.77*side*cos(yaw),z-.77*side*sin(yaw));
    const group = new T.Group(), glow = halo(x,1.62,z,2.75,0xffbd48);
    group.position.set(x,1.62,z);
    const ring = (r,w,mat) => new T.Mesh(new T.TorusGeometry(r,w,8,56),mat);
    const rim = ring(.326,.018,brass);
    group.add(rim,ring(.286,.005,inlay));
    const shape = new T.Shape();
    if (id === 'moon') {
      shape.moveTo(.121,.183);
      shape.bezierCurveTo(-.254,.352,-.303,-.26,.066,-.202);
      shape.quadraticCurveTo(.15,-.19,.205,-.101);
      shape.bezierCurveTo(-.059,-.169,-.094,.121,.121,.183);
    } else {
      const n = id === 'sun' ? 16 : 8;
      for (let i = 0; i < 2*n; i++) {
        const r = i%2 ? (id === 'sun' ? .133 : .058) : i%4 ? .173 : .244;
        const angle = i*PI/n;
        shape[i ? 'lineTo' : 'moveTo'](sin(angle)*r,cos(angle)*r);
      }
      const inset = ring(id === 'sun' ? .109 : .04,.009,inlay);
      inset.position.z = .038;
      group.add(inset);
    }
    const relief = new T.ExtrudeGeometry(shape,{ depth:.034, bevelSize:.008, bevelThickness:.008, bevelSegments:2 });
    group.add(new T.Mesh(relief,brass));
    scene.add(group);
    return { id, group, rim, glow, yaw };
  });

  for (const {g,mat,matrices} of batches.values()) {
    const mesh = new T.InstancedMesh(g,mat,matrices.length);
    matrices.forEach((matrix,i) => mesh.setMatrixAt(i,matrix));
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }
  batches.clear();
  const sky = new T.Mesh(new T.SphereGeometry(82,32,16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { panorama: { value: woodland } },
    defines: { [level.id.toUpperCase()]: 1 },
    vertexShader: `varying vec3 direction;
      void main(){ direction = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 direction; uniform sampler2D panorama;
      void main(){
        vec3 v = normalize(direction);
        float sun = max(0.,dot(v,normalize(vec3(1.,.44,-.12))));
        vec2 uv = vec2(atan(v.z,v.x)*.63662+.42, .285+v.y*1.28);
        vec3 trees = texture2D(panorama,uv).rgb;
        vec3 color = mix(trees*vec3(.82,.87,.89),vec3(.26,.36,.43),smoothstep(.35,.56,v.y));
        color = mix(vec3(.42,.515,.56),color,smoothstep(-.03,.14,v.y)*.85+.15);
        #ifdef BRIDGE
          sun = max(0.,dot(v,normalize(vec3(-.33,.19,-1.))));
          color = mix(color*vec3(.91,.80,.72),vec3(.965,.66,.38),pow(sun,4.)*.68);
          color = mix(color,vec3(.49,.53,.58),smoothstep(.03,.35,-v.y));
          color += vec3(1.,.82,.53)*smoothstep(.99924,.99934,sun);
        #elif defined(BELFRY)
          color *= vec3(.42,.50,.68);
        #elif defined(SANCTUM)
          sun = max(0.,dot(v,normalize(vec3(.12,.18,-1.))));
          color = mix(color*vec3(.53,.4,.65),vec3(1.,.58,.31),pow(sun,4.));
          color += vec3(1.,.82,.56)*smoothstep(.998,.9982,sun);
        #endif
        gl_FragColor = vec4(color+vec3(.54,.39,.215)*pow(sun,9.)+pow(sun,220.)*.44,1.);
      }`,
  }));
  scene.add(sky);
  const specks = new T.BufferGeometry(), dots = [];
  for (let i = 0; i < 2900; i++) dots.push(rand()*width-3,rand()*7,rand()*depth-3);
  specks.setAttribute('position',new T.Float32BufferAttribute(dots,3));
  const dust = new T.Points(specks,new T.PointsMaterial({
    map:glowMap, color:0xffeacc, size:.076, transparent:true, opacity:.68, depthWrite:false, blending:T.AdditiveBlending,
  }));
  scene.add(dust);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    camera.aspect = w/h;
    camera.fov = camera.aspect < 1 ? 79 : 67;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1800/Math.max(w,h), 1.6));
    renderer.setSize(w,h,false);
    renderer.getDrawingBufferSize(size.value);
    reflection.setSize(Math.min(600, Math.round(w*.48)),Math.min(420, Math.round(h*.48)));
  }
  function draw(game, yaw, pitch, t, bob, opening = 0) {
    clock.value = t;
    camera.position.set(game.x,1.61+(game.height || 0)+bob,game.z);
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    sky.position.copy(camera.position);
    dust.position.set(sin(t*.18)*.61,sin(t*.32)*.33,cos(t*.21)*.43);
    for (const [i,light] of lights.entries()) {
      const d = light.position.distanceTo(camera.position);
      light.visible = d < 26;
      light.material.opacity = (.8+.06*sin(t*4+i)+.036*sin(t*9+i)) * Math.min(1,(26-d)/15);
    }
    if (game.hunter && !warden) warden = buildWarden(T,scene,glowMap);
    warden?.(game,t);
    animate?.(game,t);
    openGate(opening);
    daylight.visible = opening > 0;
    daylight.material.opacity = opening;
    for (const {id,group,rim,glow,yaw: angle} of relics) {
      group.visible = !game.found.has(id);
      glow.visible &&= group.visible;
      group.rotation.y = angle+.34*sin(t*.83);
      rim.rotation.y = .46*sin(t*1.33);
      group.position.y = 1.63+.062*sin(t*1.8);
    }
    // Reflect across the waterline. The floor must never sample its own render target.
    if (!bridge) {
      floor.visible = false;
      camera.position.y *= -1; camera.rotation.x *= -1;
      renderer.setRenderTarget(reflection);
      renderer.render(scene,camera);
      camera.position.y *= -1; camera.rotation.x *= -1;
      floor.visible = true;
      renderer.setRenderTarget(null);
    }
    renderer.render(scene,camera);
  }
  return { draw, resize };
}
