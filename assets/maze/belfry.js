// A raised crossing over the centre aisle, with a matching rose in each bell chapel.
export function buildBelfry({ T, scene, add, m, halo, candles, pool, cube, cylinder, level }) {
  const { PI, sin, cos, exp } = Math;
  scene.fog.color.set(0x3d4b6c);
  const bronze = new T.MeshPhongMaterial({
    map: m.stone.uniforms.albedo.value, color: 0xa77b49, specular: 0xeac590, shininess: 34,
  });
  const gilt = new T.MeshPhongMaterial({ color: 0xbf8941, specular: 0xfce4a2, shininess: 45 });
  const iron = new T.MeshPhongMaterial({ color: 0x201e19, specular: 0x846950, shininess: 25 });
  const rose = new T.CircleGeometry(1, 96);
  const surround = new T.CylinderGeometry(1,1,1,64).rotateX(PI/2);
  const tracery = new T.TorusGeometry(1, .057, 8, 64);
  const glass = new T.ShaderMaterial({
    uniforms: { mosaic: m.glass[0].uniforms.albedo },
    vertexShader: `
      varying vec2 p;
      varying vec3 hue;
      void main() {
        p = uv*2.-1.;
        float x = instanceMatrix[3].x;
        hue = x > 60. ? vec3(1.35,.73,1.19) : x > 46. ? vec3(1.84,.95,.45) : vec3(.83,1.07,1.19);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 hue;
      uniform sampler2D mosaic;
      void main() {
        // Fold the stained glass into twelve pointed lights and twelve border roundels.
        float r = length(p);
        float a = mod(atan(p.y,p.x)+.261799,.523599)-.261799;
        vec2 q = vec2(abs(sin(a)),cos(a))*r;
        float leaf = length(q + vec2(.285,-.555))-.425;
        float roundel = length(q-vec2(.204,.767))-.079;
        vec3 sampleColor = texture2D(mosaic,p*.48+.5).rgb;
        vec3 tint = (leaf<0. || r<.194) ? vec3(.42,1.09,1.36) : vec3(.55,.53,.87);
        if (roundel<0. || abs(r-.932)<.036 || abs(r-.152)<.026) tint=vec3(1.65,.91,.37);
        float lead = min(min(abs(leaf),abs(roundel)),min(abs(r-.89),abs(r-.21)));
        vec3 lit = (sampleColor*1.36+.19)*tint*hue;
        #ifdef PROJECTION
          gl_FragColor = vec4(lit,.19*smoothstep(.003,.034,lead)*(1.-smoothstep(.76,1.,r)));
        #else
          gl_FragColor = vec4(mix(vec3(.075,.085,.095),lit,smoothstep(.009,.019,lead)),1.);
        #endif
      }`,
  });
  const footprint = new T.CircleGeometry(1,48).rotateX(-PI/2);
  const projection = new T.ShaderMaterial({
    uniforms: glass.uniforms, vertexShader: glass.vertexShader, fragmentShader: glass.fragmentShader,
    defines: { PROJECTION: 1 }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  function window(x, y, z, radius, light = 0x6ebbea) {
    add(surround,m.dark,x,y,z-.206,0,radius,radius,.4);
    add(rose,glass,x,y,z,0,radius,radius,1);
    add(tracery,m.trim,x,y,z,0,radius,radius,radius);
    add(tracery,bronze,x,y,z+.024,0,radius*.231,radius*.231,radius*.45);
    add(footprint,projection,x,.008,z+1.3*y,0,radius,1,radius*1.64);
    halo(x,y,z+.18,4.2*radius,light);
  }
  // A high rose above the entrance arcade, and a smaller one behind each casting.
  const startX = level.grid.at(-1).indexOf(2)*6;
  const startZ = (level.grid.length-1)*6-9;
  add(cube,m.stone,startX,7.77,startZ,0,6.2,4.92,.53);
  add(cube,m.trim,startX,10.26,startZ,0,6.9,.24,.87);
  window(startX,7.86,startZ+.31,2.04);
  const cloth = new T.ShapeGeometry(new T.Shape([
    [-.49,0],[.49,0],[.49,-2.86],[0,-3.46],[-.49,-2.86],
  ].map(p => new T.Vector2(...p))));
  const thread = new T.MeshBasicMaterial({ color:0xe6b95e });
  for (const { id,x,z,r } of level.items) {
    const [color,light] = { moon:[0x124e74,0x72dbff], star:[0x5c255e,0xd392ff], sun:[0x902d1a,0xff943d] }[id];
    const fabric = new T.MeshPhongMaterial({ color, emissive:color, emissiveIntensity:.26 });
    const wall = r*6-2.53;
    const crest = emblem(id);
    window(x,3.92,wall-.16,1.29,light);
    for (const side of [-1,1]) {
      const rail = x+side*1.97;
      add(cube,bronze,rail,4.98,wall,0,1.3,.09,.11);
      add(cloth,fabric,rail,4.96,wall,0,1,1,1);
      for (const edge of [-1,1]) add(cube,thread,rail+edge*.416,3.52,wall+.01,0,.023,2.87,.012);
      add(crest,thread,rail,3.22,wall+.03,0,1.48,1.48,1);
      candles(x+side*2.18,z+.35);
    }
  }

  // One grating at each end of a shortcut, aligned with its collision boundary.
  const gates = level.shortcuts.map(({ r,c,key }) => {
    const bars = new T.Group();
    const rod = new T.BoxGeometry(.085,5.62,.085);
    const beam = new T.BoxGeometry(.14,.13,6);
    const crest = new T.MeshBasicMaterial({ color: key === 'moon' ? 0xb6ddff : 0xffd592, side:T.DoubleSide });
    for (const s of [-1,1]) {
      const x = c*6+s*3, z = r*6;
      for (let i = -8; i <= 8; i++) {
        const bar = new T.Mesh(rod,iron);
        bar.position.set(x,2.8,z+i*.35);
        bars.add(bar);
      }
      for (const y of [.31,1.35,2.45,4.1]) {
        const bar = new T.Mesh(beam,gilt);
        bar.position.set(x,y,z);
        bars.add(bar);
      }
      const seal = new T.Mesh(emblem(key),crest);
      seal.scale.setScalar(2.3);
      seal.position.set(x+s*.13,1.9,z);
      seal.rotation.y = s*PI/2;
      bars.add(seal);
      pool(x,z,2.4,true);
    }
    scene.add(bars);
    return { bars,key };
  });

  // Pivot the entire casting on its axle. The clapper has its own hanging pivot.
  const profile = [[.057,.02],[.2,.02],[.209,.07],[.2,.12],[.278,.16],[.293,.204],
    [.318,.216],[.316,.25],[.28,.27],[.367,.31],[.426,.423],[.439,.479],[.47,.49],
    [.469,.534],[.442,.55],[.448,.602],[.467,.612],[.469,.635],[.45,.644],
    [.481,.99],[.535,1.263],[.571,1.365],[.601,1.38],[.609,1.416],[.592,1.43],
    [.64,1.546],[.74,1.687],[.79,1.711],[.805,1.748],[.798,1.779],[.735,1.797],
    [.66,1.736],[.515,1.525],[.415,1.16],[.349,.55],[.23,.397],[.057,.365]];
  const casting = new T.LatheGeometry(profile.reverse().map(([r,h]) => new T.Vector2(r,-h-.16)),48);
  const clapper = new T.LatheGeometry([[.046,-1.89],[.083,-1.876],[.124,-1.787],
    [.111,-1.726],[.04,-1.657],[.034,-.32]].map(p => new T.Vector2(...p)),16);
  const rim = new T.TorusGeometry(.264,.018,6,40);
  const face = new T.CircleGeometry(.264,40);
  const crown = new T.TorusGeometry(.155,.04,6,20);
  const brace = new T.BoxGeometry(.135,.69,.2).rotateZ(PI/4);

  function emblem(id) {
    const shape = new T.Shape();
    if (id === 'moon') {
      shape.moveTo(.094,.179);
      shape.bezierCurveTo(-.245,.257,-.255,-.226,.037,-.19);
      shape.quadraticCurveTo(.124,-.179,.176,-.08);
      shape.bezierCurveTo(-.064,-.164,-.106,.121,.094,.179);
    } else if (id === 'sun') {
      shape.absarc(0,0,.109,0,2*PI);
      const sun = [shape];
      for (let i = 0; i < 12; i++) {
        const a = i*PI/6, ray = new T.Shape();
        ray.moveTo(sin(a-.16)*.14,cos(a-.16)*.14);
        ray.lineTo(sin(a)*.221,cos(a)*.221);
        ray.lineTo(sin(a+.16)*.14,cos(a+.16)*.14);
        sun.push(ray);
      }
      return new T.ShapeGeometry(sun);
    } else {
      for (let i = 0; i < 16; i++) {
        const r = i%2 ? .059 : i%4 ? .161 : .218;
        shape[i ? 'lineTo' : 'moveTo'](sin(i*PI/8)*r,cos(i*PI/8)*r);
      }
    }
    return new T.ShapeGeometry(shape);
  }

  const bells = level.items.map(({ x,z,id }) => {
    pool(x,z,2.8,true);
    pool(x,z,1.51);
    add(cylinder,m.dark,x,.07,z,0,1.035,.14,1.035);
    add(cylinder,m.trim,x,.161,z,0,.968,.06,.968);
    add(cube,m.wood,x,3.203,z,0,2.39,.29,.31);
    add(cube,bronze,x,3.059,z,0,1.35,.113,.391);
    add(cylinder,iron,x,2.92,z,0,.086,.35,.086);
    const axle = new T.Group();
    axle.position.set(x,3.02,z);
    const hammer = new T.Mesh(clapper,iron);
    hammer.position.set(x,2.74,z);
    axle.add(new T.Mesh(casting,bronze));
    scene.add(axle,hammer);

    const rune = new T.MeshBasicMaterial({ color: 0xffdea0 });
    const relief = emblem(id);
    const flares = [];
    for (const s of [-1,1]) {
      const post = x+s*.92;
      add(cube,m.wood,post,1.63,z,0,.218,3.26,.24);
      add(brace,m.wood,x+s*.645,2.826,z,s===1 ? 0 : PI);
      for (const [height,width,h] of [[.187,.37,.374],[.425,.326,.108],[2.91,.319,.185],[3.208,.36,.384]]) {
        add(cube,bronze,post,height,z,0,width,h,width+.03);
      }
      add(crown,gilt,post,3.4,z);
      for (const h of [.19,2.91,3.209]) add(surround,iron,post,h,z+.18,0,.045,.045,.095);
      candles(x+s*.55,z+.54,.19);
      for (const [g,mat,offset] of [[face,iron,.542],[rim,gilt,.547],[relief,rune,.549]]) {
        const badge = new T.Mesh(g,mat);
        badge.position.set(0,-1.197,s*offset);
        badge.rotation.y = s < 0 ? PI : 0;
        axle.add(badge);
      }
      flares.push({ glow:halo(x,1.82,z+s*.61,1.97,0xffb64c), offset:s*.61 });
    }
    return { id, z, axle, hammer, rune, flares };
  });

  return (game,t) => {
    for (const { bars,key } of gates) {
      const age = game.strike?.id === key ? t-game.strike.time : 1;
      bars.visible = !game.found.has(key) || age < .72;
      bars.position.y = game.found.has(key) ? -5.8*Math.min(1,age*1.4) : 0;
    }
    for (const { id, z, axle, hammer, rune, flares } of bells) {
      const dt = game.strike?.id === id ? Math.max(0,t-game.strike.time) : Infinity;
      const age = dt < 4 ? dt : 0;
      axle.rotation.x = .23*sin(age*6.5)*exp(-age*1.45);
      hammer.rotation.x = -.29*sin(age*8.1)*exp(-age*1.34);
      const active = game.found.has(id), wrong = dt < .68 && !game.strike.correct;
      rune.color.set(wrong ? 0xff5826 : active ? 0x93ffec : 0xffdea0);
      for (const {glow,offset} of flares) {
        glow.position.z = z + offset*cos(axle.rotation.x) - 1.2*sin(axle.rotation.x);
        glow.position.y = 3.02 - 1.2*cos(axle.rotation.x) - offset*sin(axle.rotation.x);
        glow.material.color.set(wrong ? 0xff391c : active ? 0x38ffcd : 0xffa83e);
        glow.material.opacity *= (active ? .85 : .34) + exp(-dt*2);
      }
    }
  };
}
