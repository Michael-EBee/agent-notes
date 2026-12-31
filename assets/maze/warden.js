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
  function part(geometry, material, x, y, z) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    body.add(mesh);
    return mesh;
  }

  // Rings of cloth with vertical pleats and an uneven hem, cut wider at the shoulders.
  function cloth(material, profile) {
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
    part(geometry,material,0,0,0);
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
  ]);
  const sphere = new T.SphereGeometry(1,16,12);
  const face = part(sphere,new T.MeshBasicMaterial({color:0x080508}),0,1.989,-.28);
  face.scale.set(.235,.266,.19);
  for (const side of [-1,1]) {
    const eye = part(sphere,spark,.094*side,2.016,-.46);
    eye.scale.set(.063,.021,.02);
    eye.rotation.z = side*.26;
    part(new T.CylinderGeometry(.013,.013,.53,6),brass,.202*side,1.598,-.352).rotation.z = -side*.91;
  }
  const dial = part(new T.TorusGeometry(.51,.024,6,48,PI*1.56),brass,0,2.02,.17);
  dial.rotation.z = -.28*PI;
  part(new T.TorusGeometry(.463,.013,5,48),ember,0,2.02,.17);
  for (let i = -4; i <= 4; i++) {
    const a = i*PI/6;
    part(new T.ConeGeometry(.043,i%3 ? .1 : .23,5),brass,.55*sin(a),2.02+.55*cos(a),.17).rotation.z = -a;
  }
  const bell = [[.02,.15],[.08,.11],[.108,-.026],[.155,-.088],[.155,-.111],[.12,-.111]];
  part(new T.LatheGeometry(bell.map(p => new T.Vector2(...p)),16),brass,0,1.316,-.45);
  part(sphere,ember,0,1.202,-.452).scale.setScalar(.087);

  // Retain depth testing for the glow so that it cannot reveal the hunter through a wall.
  const light = { map:glowMap, color:0xff3111, transparent:true, blending:T.AdditiveBlending, depthWrite:false };
  const glare = new T.Sprite(new T.SpriteMaterial(light));
  glare.position.set(0,2.02,-.512);
  glare.scale.set(1.6,.86,1);
  body.add(glare);
  const pool = new T.Mesh(new T.PlaneGeometry(3.2,3.2),new T.MeshBasicMaterial(light));
  pool.rotation.x = -PI/2;
  pool.position.y = .018;
  root.add(pool);
  root.visible = false;
  let last;
  return ({hunter},t) => {
    if (!hunter) { root.visible = false; return; }
    const delta = -hunter.yaw-root.rotation.y;
    const turn = root.visible ? Math.min(1,Math.abs(t-last)*12) : 1;
    root.rotation.y += Math.atan2(sin(delta),cos(delta))*turn;
    root.visible = true;
    root.position.set(hunter.x,0,hunter.z);
    body.position.y = .075*sin(t*2.8);
    body.rotation.z = .033*sin(t*1.7);
    glare.material.opacity = .87+.13*sin(t*6.1);
    pool.material.opacity = .54+.12*sin(t*2.8);
    last = t;
  };
}
