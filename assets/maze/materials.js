// One small lighting atlas stores static occlusion, lantern light and flooded areas.
// The floor alone samples a second, low-resolution mirrored view of the courtyard.
export async function loadTextures(T) {
  const loader = new T.TextureLoader();
  const textures = {};
  await Promise.all(['masonry', 'paving', 'ivy', 'bracken', 'thorn', 'glass', 'woodland'].map(async name => {
    const map = await loader.loadAsync(new URL(name + '.webp', import.meta.url).href);
    if (name === 'masonry' || name === 'paving' || name === 'glass') map.wrapS = map.wrapT = T.RepeatWrapping;
    if (name === 'woodland') map.wrapS = T.MirroredRepeatWrapping;
    map.anisotropy = 4;
    textures[name] = map;
  }));

  return textures;
}

export function createMaterials(T, level, reflection, textures) {
  const { grid } = level;
  const canvas = document.createElement('canvas');
  const width = grid[0].length*6+6, depth = grid.length*6+6;
  canvas.width = width*12; canvas.height = depth*12;
  const ctx = canvas.getContext('2d');
  ctx.scale(12, 12); ctx.translate(6, 6);
  ctx.fillStyle = '#f00000'; ctx.fillRect(-6, -6, width, depth);
  for (let r = -1; r <= grid.length; r++) for (let c = -1; c <= grid[0].length; c++) {
    const tile = grid[r]?.[c] ?? 1;
    if (tile !== 1 && tile !== 4) continue;
    ctx.shadowColor = tile === 1 ? '#140000' : '#ed00ff';
    ctx.shadowBlur = tile === 1 ? 20 : 9;
    ctx.fillStyle = tile === 1 ? '#300000' : '#ed00ff';
    ctx.fillRect(c * 6 - 3, r * 6 - 3, 6, 6);
  }
  ctx.shadowBlur = 0;
  function pool(x, z, radius, light = false) {
    ctx.globalCompositeOperation = light ? 'lighter' : 'multiply';
    const glow = ctx.createRadialGradient(x, z, 0, x, z, radius);
    glow.addColorStop(0, light ? '#00ff00' : '#202020');
    glow.addColorStop(.38, light ? '#006800' : '#838383');
    glow.addColorStop(1, light ? '#000000' : '#ffffff');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  const atlas = new T.CanvasTexture(canvas);
  atlas.flipY = false;
  const clock = { value: 0 }, size = { value: new T.Vector2() };

  const vertexShader = `
    varying vec3 pos, norm;
    varying vec2 coord;
    void main() {
      mat4 world = modelMatrix;
      #ifdef USE_INSTANCING
        world *= instanceMatrix;
      #endif
      pos = (world * vec4(position,1.)).xyz;
      norm = normalize(mat3(world) * normal);
      coord = uv;
      gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
    }`;

  function surface(name, color, kind = 'STONE') {
    return new T.ShaderMaterial({
      defines: { [kind]: 1, [level.id.toUpperCase()]: 1 },
      side: kind === 'PLANT' ? T.DoubleSide : T.FrontSide,
      uniforms: {
        albedo: { value: textures[name] }, atlas: { value: atlas }, time: clock,
        mirror: { value: reflection }, size, tint: { value: new T.Color(color).convertLinearToSRGB() },
      },
      vertexShader,
      fragmentShader: `
        uniform sampler2D albedo, atlas, mirror;
        uniform float time;
        uniform vec2 size;
        uniform vec3 tint;
        varying vec3 pos, norm;
        varying vec2 coord;
        void main() {
          vec2 st = coord;
          #ifdef WOOD
            st *= vec2(7.5,.34);
          #elif defined(PLANK)
            float board = floor((pos.z+.07)*3.);
            float shade = fract(sin(board*13.12)*6712.3);
            st = vec2(coord.x*.67 + shade,coord.y*.14+shade*.86);
          #endif
          vec4 tex = texture2D(albedo, st);
          vec3 ray = pos - cameraPosition;
          vec3 look = normalize(ray);
          vec3 lm = texture2D(atlas, (pos.xz + vec2(6.)) / vec2(${width}.,${depth}.)).rgb;
          float sky = smoothstep(0.,5.7,pos.y);
          float ao = mix(lm.r, 1., sky);
          vec3 col = tex.rgb * tint;
          float direct = max(0., dot(norm, vec3(.61,.75,-.25)));
          float height = max(0.,pos.y);
          float glow = lm.g * exp(-abs(height-1.5)*.82) * (1.+.038*sin(time*5.1+pos.x));
          #ifdef GLASS
            col *= .81 + .47 * sky;
            col += vec3(.02,.055,.07);
          #elif defined(PLANT)
            if (tex.a < .44) discard;
            col *= mix(.49,1.06,sky) * (.63 + .4*ao);
          #else
            float detail = texture2D(albedo,st * 3.2 + .12).r;
            col *= (.8 + detail * .47);
            #ifdef PLANK
              float grain = texture2D(albedo,vec2(st.x*.68,st.y*6.+tex.r*.07)).r;
              col = vec3(.485,.383,.29)*(.14+tex.r*.94+detail*.59+grain*.52)*(.74+.26*shade);
              col *= (.52+.48*ao) * (.46+.54*smoothstep(0.,.09,min(coord.y,1.-coord.y)));
              col *= .63+.37*smoothstep(.02,.25,min(coord.x,1.-coord.x));
              glow *= .26;
            #elif defined(PATH)
              col *= (.46+.46*ao);
            #elif defined(FLOOR)
              float wet = lm.b;
              float broken = texture2D(albedo, st*.41).g;
              float puddle = smoothstep(.25,.51,broken * .62 + detail*.38);
              float fresnel = pow(1.-abs(look.y),2.);
              vec2 uv = gl_FragCoord.xy / size;
              uv.y = 1. - uv.y;
              vec2 warp = vec2(tex.r - .36, detail - .38) * (.045 + puddle*.08);
              vec2 water = vec2(sin(pos.x*14.+pos.z*4.-time*2.), cos(pos.z*18.+pos.x*2.+time*1.6));
              vec3 refl = texture2D(mirror,uv+mix(warp, water*.006,wet)).rgb;
              col *= vec3(.57,.625,.66) * (.09+.86*ao);
              col = mix(col, refl, mix((.083+fresnel*.65)*(.16+.94*puddle),.5+.41*fresnel,wet));
            #else
              float patina = .21 + .79*smoothstep(0.,1.36,height + detail*.37);
              col *= mix(vec3(.245,.309,.357), vec3(.85,.91,.96), .52*sky+.38*ao+direct*.39);
              col *= patina * (.75+.55*max(0.,norm.y)+.22*direct);
              col *= .93 + .12*sin(pos.x*1.6+pos.z*2.2+sin(height*1.8)+detail);
              col *= .78 + .22*smoothstep(-.25,.45,norm.y);
              col += vec3(.048,.046,.039) * pow(max(0.,dot(reflect(look,norm),vec3(.61,.75,-.25))),9.);
            #endif
          #endif
          col += glow * (col * 2.29 + .205) * vec3(1.65,.76,.21);
          float d = length(ray);
          float veil = .5+.25*sin(pos.x*.94+time*.43)+.25*cos(pos.z*1.4+time*.36);
          float density = .046 + (.015+.028*veil) * exp(-height*1.35);
          float haze = 1.-exp(-pow(max(0.,d-1.) * density, 1.68));
          vec3 fog = mix(vec3(.39,.496,.543), vec3(.80,.786,.69), pow(max(0.,look.x),6.)*.70);
          #ifdef BRIDGE
            fog = mix(vec3(.49,.538,.565),vec3(1.,.741,.457),max(0.,-look.z)*.76);
            fog = mix(fog,vec3(.49,.53,.58),smoothstep(.15,6.5,-pos.y));
            haze = max(haze,smoothstep(-1.,9.,-pos.y));
            col *= vec3(1.19,1.04,.91);
          #elif defined(BELFRY)
            fog = vec3(.24,.294,.422);
            col *= vec3(.83,.89,1.06);
          #elif defined(SANCTUM)
            fog = mix(vec3(.245,.192,.30),vec3(.9,.50,.236),pow(max(0.,-look.z),5.)*.72);
            col *= vec3(.98,.80,.92);
          #endif
          fog += .12 * smoothstep(2., 15., height);
          #ifdef FLOOR
            haze = max(haze, smoothstep(1.,7.,max(max(-3.-pos.z,pos.z-${depth-9}.),max(-3.-pos.x,pos.x-${width-9}.))));
          #endif
          gl_FragColor = vec4(mix(col, fog, haze),1.);
        }`,
    });
  }
  const materials = {
    stone: surface('masonry', 0xc0c7c7), trim: surface('paving', 0xf5eee0),
    dark: surface('paving', 0x858a8a), gold: surface('masonry', 0xffac4a),
    metal: surface('paving', 0x4f4c49), wood: surface('masonry', 0x94603a, 'WOOD'),
    glass: [0xc1d9eb,0xffefbb,0xcedbe1].map(color => surface('glass',color,'GLASS')),
    floor: surface('paving', 0xd3d6d6, 'FLOOR'),
    path: surface('paving', 0xcacac0, 'PATH'), plank: surface('paving', 0xffffff, 'PLANK'),
    ivy: surface('ivy', 0xcbd4bb, 'PLANT'), bracken: surface('bracken', 0xd1d5bf, 'PLANT'),
    thorn: surface('thorn', 0x969588, 'PLANT'),
  };
  return { materials, pool, clock, size, woodland: textures.woodland };
}
