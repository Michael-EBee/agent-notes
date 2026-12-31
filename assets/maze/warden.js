// The warden faces local -Z. Its bell and broken clock halo echo the abbey's relics.
export function buildWarden(T, scene, glowMap) {
  const { PI, sin, cos } = Math;
  const root = new T.Group(), body = new T.Group();
  scene.add(root);
  root.add(body);
  const wool = new T.MeshPhongMaterial({ color:0x221c2a, shininess:4, side:T.DoubleSide });
  const mantle = new T.MeshPhongMaterial({ color:0x431c26, shininess:9, side:T.DoubleSide });
  const brass = new T.MeshPhongMaterial({ color:0xcc8642, emissive:0x612008, shininess:34 });
  const ember = new T.MeshBasicMaterial({ color:0xff592b });
  const spark = new T.MeshBasicMaterial({ color:0xffdab1 });
  const neck = new T.Group(), head = new T.Group();
  neck.position.y = 1.79;
  head.position.y = -1.79;
  neck.add(head);
  body.add(neck);
  function part(geometry, material, x, y, z, parent = body) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }

  // Rings of cloth with vertical pleats and an uneven hem, cut wider at the shoulders.
  function cloth(material, profile, parent) {
    const positions = [], indices = [], n = 48;
    profile.forEach(([y,width,depth,back,fold,hem = 0], row) => {
      for (let i = 0; i < n; i++) {
        const a = 2*PI*i/n, f = 1 + fold*(sin(9*a)+.48*cos(13*a));
        positions.push(width*sin(a)*f, y + hem*(sin(7*a)+.52*cos(11*a)), back + depth*cos(a)*f);
        if (!row) continue;
        const p = (row-1)*n+i, q = (row-1)*n+(i+1)%n;
        indices.push(p,q,p+n, q,q+n,p+n);
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    part(geometry,material,0,0,0,parent);
  }
  cloth(wool, [
    [.31,.59,.52,.13,.14,.13],[.63,.5,.44,.09,.1],[1.17,.34,.29,.02,.1],
    [1.55,.44,.31,0,.05],[1.72,.52,.29,0,.02],[1.83,.18,.18,0,0],
  ]);
  cloth(mantle, [
    [1.07,.71,.39,.04,.07,.09],[1.49,.6,.38,0,.065],[1.69,.56,.34,0,.04],
    [1.82,.31,.27,0,.05],[1.86,.23,.22,0,0],
  ]);
  cloth(wool, [
    [1.64,.42,.38,-.01,.05],[1.91,.33,.36,-.03,.035],[2.13,.29,.31,-.025,.03],
    [2.33,.19,.21,.02,.025],[2.46,0,0,.09,0],
  ],head);
  const sphere = new T.SphereGeometry(1,16,12);
  const face = part(sphere,new T.MeshBasicMaterial({color:0x080508}),0,1.989,-.28,head);
  face.scale.set(.235,.266,.19);
  for (const side of [-1,1]) {
    const eye = part(sphere,spark,.094*side,2.016,-.46,head);
    eye.scale.set(.063,.021,.02);
    eye.rotation.z = side*.26;
    part(new T.CylinderGeometry(.013,.013,.53,6),brass,.202*side,1.598,-.352).rotation.z = -side*.91;
  }
  const dial = part(new T.TorusGeometry(.51,.024,6,48,PI*1.56),brass,0,2.02,.17,head);
  dial.rotation.z = -.28*PI;
  part(new T.TorusGeometry(.463,.013,5,48),ember,0,2.02,.17,head);
  for (let i = -4; i <= 4; i++) {
    const a = i*PI/6;
    part(new T.ConeGeometry(.043,i%3 ? .1 : .23,5),brass,.55*sin(a),2.02+.55*cos(a),.17,head).rotation.z = -a;
  }
  const bell = [[.02,.15],[.08,.11],[.108,-.026],[.155,-.088],[.155,-.111],[.12,-.111]];
  part(new T.LatheGeometry(bell.map(p => new T.Vector2(...p)),16),brass,0,1.316,-.45);
  part(sphere,ember,0,1.202,-.452).scale.setScalar(.087);

  // Retain depth testing for the glow so that it cannot reveal the hunter through a wall.
  const light = { map:glowMap, color:0xff3111, transparent:true, blending:T.AdditiveBlending, depthWrite:false };
  const glare = new T.Sprite(new T.SpriteMaterial(light));
  glare.position.set(0,2.02,-.512);
  glare.scale.set(1.6,.86,1);
  head.add(glare);
  const pool = new T.Mesh(new T.PlaneGeometry(3.2,3.2),new T.MeshBasicMaterial(light));
  pool.rotation.x = -PI/2;
  pool.position.y = .018;
  root.add(pool);
  const streak = new T.Sprite(new T.SpriteMaterial({...light,color:0xff9a44}));
  streak.position.copy(glare.position);
  streak.scale.set(3.45,.21,1);
  head.add(streak);

  // Mark the landing point while the actual warden is still behind the wall.
  const warning = new T.Group();
  const scarlet = new T.MeshBasicMaterial({color:0xff5c32, transparent:true, depthWrite:false});
  const ring = new T.TorusGeometry(1,.022,6,56);
  const seal = part(ring,scarlet,0,.04,0,warning);
  seal.rotation.x = PI/2;
  const flare = new T.Sprite(new T.SpriteMaterial(light));
  flare.position.y = .42;
  flare.scale.set(3,3.8,1);
  warning.add(flare);
  scene.add(warning);
  const spike = new T.ConeGeometry(.048,1,4);
  for (let i = 0; i < 12; i++) {
    const a = i*PI/6;
    part(spike,scarlet,sin(a),.12,cos(a),warning).scale.y = i%3 ? .22 : .49;
  }

  const dust = new T.BufferGeometry(), motes = new Float32Array(150*3);
  dust.setAttribute('position',new T.BufferAttribute(motes,3));
  const ash = new T.Points(dust, new T.PointsMaterial({
    map:glowMap, color:0xffc677, size:.21, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  }));
  ash.frustumCulled = false;
  const shroud = new T.Sprite(new T.SpriteMaterial({
    map:glowMap, color:0x090615, transparent:true, depthWrite:false,
  }));
  shroud.position.y = 1.05;
  shroud.scale.set(5.8,7,1);
  const clothAndMetal = [wool,mantle,face.material,brass,ember,spark];
  root.add(shroud,ash);
  root.visible = false;
  let last;
  const wrap = a => Math.atan2(sin(a),cos(a));
  return ({hunter, x, z, height, banishedAt},t) => {
    const age = banishedAt == null ? 0 : Math.max(0,t-banishedAt);
    warning.visible = !!hunter?.intercept && banishedAt == null &&
      (hunter.mode === 'warn' || hunter.mode === 'phase');
    if (warning.visible) {
      warning.position.set(hunter.intercept.x,0,hunter.intercept.z);
      warning.rotation.y = -t*1.87;
      warning.scale.setScalar(1.21+.13*sin(t*9));
      scarlet.opacity = .74+.25*sin(t*14);
      flare.material.opacity = .55+.36*sin(t*9);
    }
    const shadow = hunter?.mode === 'shadow' && banishedAt == null;
    if (!hunter || age >= 2.65 || (shadow && hunter.shadowTime >= .65)) {
      root.visible = false;
      return;
    }
    const dt = root.visible ? Math.abs(t-last) : 1;
    const fading = shadow ? hunter.shadowTime/.65 : (hunter.reappear || 0)/1.2;
    const veil = sin(PI*fading);
    const locked = hunter.visible && banishedAt == null && !shadow && !fading;
    const phased = hunter.mode === 'phase';
    const aim = hunter.headYaw ?? hunter.yaw;
    const shoulders = locked ? aim+Math.max(-1.1,Math.min(1.1,wrap(hunter.yaw-aim))) : hunter.yaw;
    root.rotation.y += wrap(-shoulders-root.rotation.y)*Math.min(1,dt*9);
    root.visible = true;
    root.position.set(hunter.x,0,hunter.z);
    // Neck swivels ahead of the shoulders when the player cuts across a junction.
    const bearing = wrap(-aim-root.rotation.y);
    neck.rotation.y += wrap(Math.max(-1.43,Math.min(1.43,bearing))-neck.rotation.y)*Math.min(1,dt*25);
    const range = Math.hypot(x-hunter.x,z-hunter.z);
    neck.rotation.x = locked ? Math.atan2((height||0)-.4,range) : -.09+.06*sin(t*2);
    neck.rotation.z = locked ? 0 : .095*cos(t*1.3);
    const vanish = Math.min(1,age/1.32);
    body.visible = vanish < 1;
    // Darkness folds the cloak into the ground. The final banishment rises in gold instead.
    for (const material of clothAndMetal) {
      material.transparent = fading > 0;
      material.opacity = 1-fading;
    }
    shroud.visible = fading > 0;
    shroud.material.opacity = .94*veil;
    body.scale.set(1-vanish-.55*fading,1-vanish**3-.35*fading,1-vanish-.55*fading);
    body.position.y = .075*sin(t*2.8) + 2*vanish - 1.35*fading + (phased ? .28 : 0);
    body.rotation.z = .033*sin(t*1.7);
    body.rotation.x = locked ? -.09 : 0;
    brass.emissive.set(age ? 0xffd889 : locked ? 0xbe340c : 0x58200e);
    mantle.emissive.set(age ? 0xc46e26 : phased ? 0x9d1e12 : locked ? 0x391110 : 0);
    spark.color.set(locked ? 0xfff7db : 0xff9e53);
    glare.material.opacity = locked ? .94+.06*sin(t*9) : .3*(1-fading);
    streak.visible = locked;
    pool.material.opacity = (phased || locked ? .84 : .39) * (1-vanish)*(1-fading);
    ash.visible = age > 0 || fading > 0;
    if (ash.visible) {
      ash.material.color.set(age || (shadow && hunter.repelled) ? 0xffc677 : 0xb2a1ec);
      ash.material.opacity = age ? Math.min(1,2.65-age) : veil*.9;
      for (let i = 0; i < motes.length/3; i++) {
        const a = i*2.4+age*(.6+sin(i*2))+fading*4;
        const r = .25+age*(.63+.45*cos(i*5))+fading*(.68+.45*sin(i));
        motes[i*3] = r*cos(a);
        motes[i*3+1] = (1.33+sin(i*31))*(1-.77*fading)+age*(.87+.83*cos(i*3));
        motes[i*3+2] = r*sin(a);
      }
      dust.attributes.position.needsUpdate = true;
    }
    last = t;
  };
}
