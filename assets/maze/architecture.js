// Metres, with the front of each facade facing +Z. All repeated bays share their buffers.
export function createArchitecture(T, add, materials) {
  const { stone, trim, dark, metal, gold, wood } = materials;
  const shadow = new T.MeshBasicMaterial({ color: 0x101516 });
  const glass = materials.glass;
  const { PI, sin, cos, sqrt } = Math;
  const sides = [-1, 1];

  // Batch the many small parts of each model once, maintaining metre-scaled masonry UVs.
  function model(build) {
    const batches = new Map();
    function place(geometry, material, x = 0, y = 0, z = 0, yaw = 0) {
      if (!batches.has(material)) batches.set(material, { p: [], n: [], uv: [] });
      const { p, n, uv } = batches.get(material);
      geometry.rotateY(yaw).translate(x, y, z);
      const { position, normal } = geometry.attributes;
      for (let i = 0; i < (geometry.index?.count ?? position.count); i++) {
        const k = geometry.index ? geometry.index.getX(i) : i;
        const px = position.getX(k), py = position.getY(k), pz = position.getZ(k);
        const nx = normal.getX(k), ny = normal.getY(k), nz = normal.getZ(k);
        p.push(px, py, pz);
        n.push(nx, ny, nz);
        const u = Math.abs(ny) < .75 && Math.abs(nx) > Math.abs(nz) ? pz : px;
        const v = Math.abs(ny) > .75 ? pz : py;
        uv.push(u / (material === stone ? 6 : 2), v / (material === stone ? 5.5 : 2));
      }
    }
    function box(m, x, y, z, w, h, depth, yaw) {
      place(new T.BoxGeometry(w, h, depth), m, x, y, z, yaw);
    }
    function column(m, x, y, z, top, base, h, count = 8) {
      place(new T.CylinderGeometry(top, base, h, count), m, x, y, z);
    }
    function ring(m, x, y, z, radius, width, segments = 20) {
      place(new T.TorusGeometry(radius, width, 5, segments), m, x, y, z);
    }
    function slab(m, points, z, depth, bevel = 0, yaw = 0) {
      const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
      const solid = !depth ? new T.ShapeGeometry(outline) : new T.ExtrudeGeometry(outline, {
        depth, bevelEnabled: bevel > 0, bevelSegments: 1, bevelThickness: bevel, bevelSize: bevel,
      });
      place(solid.translate(0, 0, z - depth / 2), m, 0, 0, 0, yaw);
    }
    // A two-centred pointed arch. Each voussoir follows the same pair of circular arcs.
    function vault(x, y, half, rise) {
      const offset = (rise * rise - half * half) / (2 * half);
      const radius = half + offset;
      const point = (s, t, lip) => {
        const angle = t * Math.acos(offset / (radius + lip));
        return [x + s * ((radius + lip) * cos(angle) - offset), y + (radius + lip) * sin(angle)];
      };
      function edge(s, lip, from = 0, to = 1, count = 9) {
        return Array.from({ length: count + 1 }, (_, i) => point(s, from + (to - from) * i / count, lip));
      }
      function rim(m, inner, outer, z, d, blocks = 1, yaw = 0) {
        for (const s of sides) for (let i = 0; i < blocks; i++) {
          const gap = blocks === 1 ? 0 : .002;
          const a = i / blocks + gap, b = (i + 1) / blocks - gap;
          const steps = blocks === 1 ? 10 : 2;
          const profile = [...edge(s, inner, a, b, steps), ...edge(s, outer, b, a, steps)];
          slab(m, profile, z, d, gap ? .003 : 0, yaw);
        }
      }
      function panel(m, sill, z, d, yaw = 0) {
        slab(m, [[x - half, sill], ...edge(-1, 0), ...edge(1, 0, 1, 0).slice(1), [x + half, sill]], z, d, 0, yaw);
      }
      return { edge, rim, panel, top: dx => y + sqrt(radius * radius - (Math.abs(dx) + offset) ** 2) };
    }
    build({ place, box, column, ring, slab, vault });
    const meshes = [];
    for (const [material, { p, n, uv }] of batches) {
      const mesh = new T.BufferGeometry();
      mesh.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      mesh.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
      mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      meshes.push([mesh, material]);
    }
    return (x, z, yaw = 0, parent) => {
      for (const [g, m] of meshes) {
        if (!parent) add(g, m, x, 0, z, yaw);
        else {
          const part = new T.Mesh(g, m);
          part.position.set(x, 0, z);
          parent.add(part);
        }
      }
    };
  }

  const arch = model(({ box, column, slab, vault }) => {
    const spring = 2.28;
    const arc = vault(0, spring, 2.55, 3.16);
    // Solid shoulders with an open crown. The stepped capitals support both archivolts.
    for (const s of sides) {
      const x = 2.77 * s;
      box(dark, x, .13, 0, .46, .26, .86);
      box(trim, x, .305, 0, .44, .09, .8);
      box(stone, x, 1.25, 0, .33, 1.86, .6);
      for (const face of sides) {
        column(trim, x, 1.25, face * .29, .124, .13, 1.74, 10);
        column(dark, x, .4, face * .29, .135, .19, .14);
        column(trim, x, 2.016, face * .29, .164, .125, .14);
      }
      column(trim, x - s * .115, 1.23, 0, .104, .106, 1.76);
      box(dark, x, 2.092, 0, .405, .075, .824);
      box(trim, x, 2.182, 0, .44, .105, .88);
      box(trim, x, 2.256, 0, .476, .057, .958);
      slab(stone, [...arc.edge(s, .24), [s * 3.01, 5.36], [s * 3.01, spring]], 0, .492);
    }
    arc.rim(dark, .03, .303, 0, .576);
    arc.rim(trim, .067, .3, 0, .629, 10);
    arc.rim(trim, 0, .055, 0, .747);
    arc.rim(trim, .32, .38, 0, .562);
    for (const face of sides) {
      slab(trim, [[-.114, 5.8], [.114, 5.8], [.088, 5.36], [0, 5.245], [-.088, 5.36]], face * .32, .15, .012);
      slab(gold, [[0, 5.37], [.053, 5.52], [0, 5.68], [-.053, 5.52]], face * .409, .018);
    }
  });

  const window = model(({ box, ring, slab, vault }) => {
    const surround = vault(0, 2.8, 1.17, 1.91);
    surround.panel(shadow, .79, .024, .035);
    surround.rim(dark, -.02, .21, .084, .142);
    surround.rim(trim, .06, .215, .11, .159, 6);
    surround.rim(trim, .235, .282, .11, .182);
    box(dark, 0, .744, .107, 3.062, .145, .214);
    box(trim, 0, .842, .149, 3.184, .092, .301);
    for (const s of sides) {
      const x = .551 * s;
      box(dark, s * 1.265, 1.813, .074, .228, 1.98, .14);
      box(trim, s * 1.281, 1.83, .145, .152, 1.946, .15);
      box(trim, s * 1.284, 2.78, .151, .272, .109, .208);
      const light = vault(x, 2.61, .49, .794);
      light.rim(trim, 0, .078, .105, .104);
      // Small coloured panes interrupted by lead and missing glass.
      for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
        const left = (i - 1.5) * .32 + .01, right = left + .296;
        const bottom = .912 + .344 * j;
        const tint = (j === 4 || j === 0) && i === 1 ? 1 : (j + i) % 2 * 2;
        if (j === 5 && (s < 0 || i === 0)) continue;
        const limits = [left, right].map(dx => Math.min(bottom + .318, light.top(dx) - .043));
        slab(glass[tint], [[x + left, bottom], [x + right, bottom],
          [x + right, limits[1]], [x + left, limits[0]]], .063, 0);
      }
      const broken = s === 1 ? [[-.3, 2.997], [0, 3.284], [.235, 3.03], [.084, 3.069], [-.133, 2.986]]
        : [[-.37, 2.664], [-.248, 2.69], [-.296, 2.948]];
      slab(glass[2], broken.map(([dx, y]) => [x + dx, y]), .059, .016);
    }
    box(trim, 0, 1.74, .113, .123, 1.76, .146);
    box(trim, 0, 2.598, .112, .185, .102, .19);
    ring(trim, 0, 3.657, .105, .391, .052);
    for (const s of sides) for (const f of sides) {
      ring(trim, .119 * s, 3.657 + .119 * f, .103, .141, .024, 12);
    }
    slab(glass[1], [[-.11, 3.657], [0, 3.462], [.11, 3.657], [0, 3.852]], .064, .019);
  });

  const portal = model(({ box, slab, vault }) => {
    const arch = vault(0, 2.416, 1.265, 1.69);
    box(trim, 0, 5.49, -.23, 6, .166, .84);
    box(trim, 0, .053, .184, 2.62, .106, .376);
    arch.rim(dark, -.014, .57, .151, .28);
    arch.rim(trim, .04, .113, .199, .262);
    arch.rim(trim, .176, .458, .175, .277, 9);
    arch.rim(trim, .508, .594, .217, .327);
    for (const s of sides) {
      box(stone, s * 2.1325, 1.208, -.26, 1.735, 2.416, .52);
      box(dark, s * 2.42, .155, .017, 1.16, .31, .19);
      box(trim, s * 2.42, .303, .05, 1.16, .073, .22);
      slab(stone, [...arch.edge(s, 0), [0, 5.5], [s * 3, 5.5], [s * 3, 2.416]], -.03, .06);
      box(dark, s * 1.54, 1.2, .116, .587, 2.42, .26);
      for (const offset of [1.34, 1.558, 1.804]) {
        const x = s * offset;
        box(trim, x, 1.26, .245, .094, 2.07, .159);
        box(trim, x, .174, .224, .177, .33, .32);
        box(trim, x, 2.257, .233, .179, .095, .293);
      }
      box(trim, s * 1.55, 2.367, .196, .715, .129, .414);
    }
  });

  function gate(x, z, yaw, scene) {
    portal(x, z, yaw);
    const entry = new T.Group();
    entry.position.set(x, 0, z);
    entry.rotation.y = yaw;
    scene.add(entry);
    const pivots = sides.map(s => {
      const hinge = new T.Group();
      hinge.position.set(s * 1.245, 0, .085);
      entry.add(hinge);
      const leaf = model(({ place, box, ring, slab, vault }) => {
        const arch = vault(0, 2.416, 1.265, 1.69);
        slab(shadow, [[0, 0], [s * 1.245, 0], ...arch.edge(s, -.02)], .059, .008);
        for (let i = 0; i < 7; i++) {
          const a = .017 + i * .175, b = a + .166;
          slab(wood, [[s * a, .02], [s * b, .02], [s * b, arch.top(b) - .028],
            [s * a, arch.top(a) - .028]], .085, .039, .002);
        }
        for (const y of [.372, 2.228]) {
          box(metal, .784 * s, y, .123, .969, .107, .043);
          for (const x of [.416, .739, 1.06]) box(gold, x * s, y, .151, .043, .043, .016);
          for (const f of sides) {
            slab(metal, [[.361 * s, y], [.73 * s, y + .199 * f], [.832 * s, y + .15 * f],
              [.726 * s, y + .144 * f]], .125, .021);
          }
        }
        box(metal, .062 * s, 1.994, .122, .055, 3.859, .035);
        box(metal, .217 * s, 1.418, .136, .146, .207, .087);
        ring(gold, .217 * s, 1.352, .209, .106, .022);
        box(gold, .217 * s, 1.454, .188, .069, .062, .086);
        // The two halves of the compass rose travel with their respective leaves.
        for (const radius of [.272, .461, .524]) {
          place(new T.TorusGeometry(radius, .019, 5, 16, PI).rotateZ(-s * PI / 2), gold, 0, 2.886, .148);
        }
        for (let i = -3; i <= 3; i++) {
          const a = i * PI / 6;
          const point = (angle, r) => [s * cos(angle) * r, 2.886 + sin(angle) * r];
          slab(gold, [point(a, .062), point(Math.max(-PI/2, a - .196), .178), point(a, i % 3 ? .334 : .578),
            point(Math.min(PI/2, a + .196), .178)], .156, .038);
        }
      });
      leaf(-hinge.position.x, -.085, 0, hinge);
      return hinge;
    });
    // Enclose the recess so even an oblique view through the arch sees the bright mist.
    const mist = new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: { light: { value: 0 } },
      vertexShader: `varying vec3 pt;
        void main() { pt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(pt,1.); }`,
      fragmentShader: `varying vec3 pt; uniform float light;
        void main() {
          float ray = pt.x - pt.y * .36;
          float veil = .09 * sin(7. * ray) + .05 * sin(20. * ray + .32 * sin(5. * pt.y));
          float edge = smoothstep(.05, 3.3, length(pt.xy + vec2(0., .55)) + veil);
          vec3 color = mix(vec3(1., 1., .94), vec3(.98, .73, .44), edge);
          gl_FragColor = vec4(mix(vec3(.064,.08,.085), color, light), 1.);
        }`,
    });
    const chamber = new T.Mesh(new T.BoxGeometry(3.8, 4.5, 2.2), mist);
    chamber.position.set(0, 2.26, -1.14);
    entry.add(chamber);
    return progress => {
      pivots.forEach((hinge, i) => { hinge.rotation.y = -sides[i] * progress * 1.48; });
      mist.uniforms.light.value = Math.min(1, progress * 3);
    };
  }

  const tower = model(({ place, box, column, vault }) => {
    box(stone, 0, 5.44, 0, 4.58, 10.88, 4.58);
    for (const y of [6.87, 10.56, 14.7]) {
      box(dark, 0, y, 0, 5.026, .284, 5.026);
      box(trim, 0, y + .174, 0, 5.281, .123, 5.281);
    }
    for (const s of sides) for (const f of sides) {
      const x = s * 2.203, z = f * 2.203;
      box(stone, x, 5.26, z, .96, 10.52, .96);
      box(trim, x, 12.731, z, .622, 3.768, .622);
      box(trim, x, 15.38, z, .727, 1.162, .727);
      box(dark, x, 15.942, z, .896, .183, .896);
      column(dark, x, 17.339, z, .025, .577, 2.716, 5);
      column(trim, x, 18.704, z, .032, .083, .691, 5);
    }
    // Three recessed lancets under each face of the open belfry.
    for (let i = 0; i < 4; i++) {
      const yaw = i * PI / 2;
      for (const center of [-1.194, 0, 1.194]) {
        const opening = vault(center, 8.91, .436, center ? .923 : 1.244);
        opening.panel(shadow, 7.31, 2.312, 0, yaw);
        opening.rim(trim, .019, .122, 2.364, .16, 1, yaw);
        box(dark, center * cos(yaw) + 2.36 * sin(yaw), 8.108,
          2.36 * cos(yaw) - center * sin(yaw), .084, 1.601, .126, yaw);
      }
      vault(0, 12.37, 1.88, 2.003).rim(trim, 0, .24, 2.209, .4, 1, yaw);
    }
    for (const s of sides) {
      box(wood, 0, 14.118, s * 1.883, 4.227, .246, .258);
      box(wood, s * 1.883, 14.118, 0, .258, .246, 4.227);
      for (const f of sides) {
        box(trim, s * 2.208, 12.357, f * 2.208, .752, .162, .752);
      }
    }
    box(wood, 0, 13.866, 0, 4.147, .379, .412);
    const bell = [[.124, 1.937], [.473, 1.854], [.592, 1.691], [.713, 1.012], [.86, .655],
      [1.171, .276], [1.224, .237], [1.218, .104], [1.059, .137], [.893, .316]];
    place(new T.LatheGeometry(bell.map(p => new T.Vector2(...p)), 16), gold, 0, 11.732, 0);
    column(metal, 0, 11.876, 0, .095, .127, .935);
    column(gold, 0, 11.481, 0, .21, .264, .287);
    place(new T.CylinderGeometry(.051, 3.668, 6.414, 4), dark, 0, 17.99, 0, PI / 4);
    column(gold, 0, 21.301, 0, .07, .135, 1.746, 6);
    box(gold, 0, 21.714, 0, .675, .083, .087);
  });

  return { arch, window, gate, tower };
}
