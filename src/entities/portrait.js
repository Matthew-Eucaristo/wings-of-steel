import * as T from 'three';

// Elliptical sections following a taper and a swept centre line. The narrow
// end is closed, so the highlights follow the hair around to the back.
export function lockOfHair(width, length, depth, curve = 1) {
  const g = new T.BufferGeometry(),
    positions = [],
    uv = [],
    indices = [];
  const sections = 7,
    sides = 8;
  for (let i = 0; i <= sections; i++) {
    const t = i / sections;
    const radius = Math.max(0.011, Math.pow(Math.sin((0.22 + 0.78 * t) * Math.PI), 0.85) * (1 - 0.29 * t));
    const z = 0.016 * Math.sin(Math.PI * t) + 0.004 * t;
    const x = curve * width * (0.55 * t * t - 0.22 * t);
    for (let j = 0; j < sides; j++) {
      const angle = (Math.PI * 2 * j) / sides;
      positions.push(
        x + Math.cos(angle) * width * radius * 0.58,
        (0.11 - t) * length,
        z + Math.sin(angle) * depth * radius * 0.65,
      );
      uv.push(j / sides, t);
      if (i) {
        const a = (i - 1) * sides + j,
          b = (i - 1) * sides + ((j + 1) % sides);
        indices.push(a, b, b + sides, a, b + sides, a + sides);
      }
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function seam(path, radius) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p))),
    Math.max(6, (path.length - 1) * 3),
    radius,
    5,
  );
}
export function portrait(model, head, mk, group, palette) {
  const M = palette;
  const nose = mk(new T.SphereGeometry(0.01, 12, 8), model.skinMat, head, 0, 0.076, 0.09);
  nose.scale.set(1, 2.18, 1.45);
  nose.rotation.x = -0.34;
  mk(new T.SphereGeometry(0.009, 12, 8), model.skinMat, head, 0, 0.062, 0.101).scale.set(1.2, 0.74, 0.91);
  model.mouthMesh = mk(
    seam(
      [
        [-0.023, 0.0006, -0.0032],
        [-0.004, -0.001, 0],
        [0.004, -0.001, 0],
        [0.023, 0.0006, -0.0032],
      ],
      0.00154,
    ),
    M.lips,
    head,
    0,
    0.036,
    0.078,
  );
  model.brows = [];
  model.lids = [];
  for (const sx of [-1, 1]) {
    const ear = mk(new T.SphereGeometry(0.02, 10, 8), model.skinMat, head, sx * 0.09, 0.088, 0.002);
    ear.scale.set(0.49, 1.13, 0.64);
    ear.rotation.z = -sx * 0.25;
    mk(new T.SphereGeometry(0.012, 8, 6), M.lips, head, sx * 0.095, 0.089, 0.01).scale.set(0.32, 0.86, 0.33);
    mk(new T.SphereGeometry(0.0043, 8, 6), model.trimMat, head, sx * 0.095, 0.073, 0.012);
    // Use the tangent of the cheek rather than a forward-facing card. A
    // single animated parent closes the entire eye, including its catchlight.
    const eye = group(head, sx * 0.036, 0.094, 0.088);
    eye.rotation.y = sx * 0.39;
    eye.rotation.z = sx * 0.09;
    model.lids.push(eye);
    const white = mk(new T.SphereGeometry(0.021, 16, 12), M.eyeWhite, eye);
    white.scale.set(1.16, 0.59, 0.32);
    const iris = mk(new T.SphereGeometry(0.0125, 14, 10), model.irisMat, eye, -sx * 0.002, 0, 0.004);
    iris.scale.set(0.98, 1, 0.38);
    mk(new T.SphereGeometry(0.0067, 10, 8), M.pupil, eye, -sx * 0.002, 0.001, 0.0077).scale.set(0.95, 1, 0.37);
    mk(new T.SphereGeometry(0.0028, 8, 6), M.sparkle, eye, -sx * 0.002 + 0.003, 0.005, 0.0108).castShadow =
      false;
    const lash = mk(
      seam(
        [
          [-sx * 0.022, 0, -0.002],
          [-sx * 0.009, 0.009, 0.003],
          [sx * 0.007, 0.01, 0.0035],
          [sx * 0.025, 0.002, -0.002],
        ],
        0.0024,
      ),
      M.pupil,
      eye,
    );
    lash.rotation.x = 0.13;
    const brow = mk(
      seam(
        [
          [-sx * 0.021, -0.002, -0.002],
          [-sx * 0.008, 0, 0],
          [sx * 0.009, 0.001, 0],
          [sx * 0.025, -0.003, -0.003],
        ],
        0.00312,
      ),
      model.browMat,
      head,
      sx * 0.037,
      0.118,
      0.09,
    );
    brow.rotation.order = 'YXZ';
    brow.rotation.y = sx * 0.405;
    brow.rotation.z = sx * 0.14;
    model.brows.push(brow);
  }
}

export function crown(model, head, mk) {
  // The fringe is cut higher than the nape. Separate locks give the hair a
  // broken silhouette around the temples, the crown, and the neckline.
  const cap = new T.SphereGeometry(0.1045, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      y = p.getY(i);
    const rise = T.MathUtils.smoothstep(z, -0.05, 0.086) * 0.046 * (1 - T.MathUtils.smoothstep(y, -0.03, 0.08));
    p.setY(i, y + rise);
  }
  cap.computeVertexNormals();
  mk(cap, model.hairMat, head, 0, 0.118, -0.008).scale.set(0.976, 1.048, 1.075);
  mk(new T.SphereGeometry(0.093, 16, 12), model.hairMat, head, 0, 0.082, -0.049).scale.set(0.97, 0.89, 0.75);
  for (let i = 0; i < 18; i++) {
    const a = (i / 17 - 0.5) * Math.PI * 1.39 + Math.PI;
    const c = Math.cos(a),
      s = Math.sin(a);
    const h = 0.094 + (0.5 + 0.5 * Math.sin(i * 4.35)) * 0.029;
    const l = mk(
      lockOfHair(0.039, h, 0.021, Math.sin(i * 9)),
      i % 4 ? model.hairMat : model.sheenMat,
      head,
      0.087 * s,
      0.158 + 0.018 * c,
      0.091 * c - 0.012,
    );
    l.rotation.order = 'YXZ';
    l.rotation.set(-0.02, a, 0.12 * Math.sin(1.72 * i), 'YXZ');
  }
}

export function collarAndMantle(m, spine, neck, mk, M) {
  // Overlapping folds, with two different inclinations so they cross over
  // the chest and turn behind the neck.
  for (let i = 0; i < 4; i++) {
    const fold = mk(
      new T.TorusGeometry(0.115 - 0.011 * i, 0.028 - i * 0.0015, 9, 24),
      m.scarfMat,
      neck,
      0,
      0.004 + i * 0.018,
      0.011,
    );
    fold.rotation.set(Math.PI / 2 + 0.14 - i * 0.083, (i % 2 ? 1 : -1) * 0.14, 0.03);
    fold.scale.set(1.1, 1, 0.84);
  }
  mk(new T.SphereGeometry(0.035, 10, 7), m.scarfMat, neck, -0.099, 0.035, 0.058).scale.set(0.86, 1.09, 1.28);
  const pin = mk(new T.CylinderGeometry(0.023, 0.023, 0.011, 10), m.trimMat, neck, -0.1, 0.03, 0.091);
  pin.rotation.x = Math.PI / 2;
  mk(new T.SphereGeometry(0.015, 10, 6), M.darkMetal, neck, -0.1, 0.03, 0.099).scale.set(1, 1, 0.42);
  const scarf = mk(lockOfHair(0.088, 0.185, 0.033, 1), m.scarfMat, neck, 0.015, -0.009, 0.144);
  scarf.rotation.set(-0.012, 0.24, 0.34);
  for (const side of [-1, 1]) {
    mk(
      seam(
        [
          [side * 0.07, 0.46, 0.152],
          [side * 0.04, 0.354, 0.159],
          [side * 0.021, 0.311, 0.161],
        ],
        0.0027,
      ),
      m.trimMat,
      spine,
    );
    for (let i = 0; i < 4; i++)
      mk(new T.SphereGeometry(0.0052, 8, 5), m.trimMat, spine, side * 0.122, 0.447 - i * 0.061, 0.152);
    for (const d of [-1, 1]) {
      mk(new T.BoxGeometry(0.038, 0.004, 0.017), m.trimMat, spine, side * 0.095, 0.24 + d * 0.017, 0.158);
    }
    mk(new T.BoxGeometry(0.021, 0.03, 0.01), M.strap, spine, side * 0.095, 0.24, 0.166);
    mk(new T.BoxGeometry(0.025, 0.004, 0.012), m.trimMat, spine, side * 0.095, 0.241, 0.167);
  }
  // A small enamel shield with the player's chosen metal, wing and centre star.
  mk(new T.BoxGeometry(0.06, 0.063, 0.006), M.darkMetal, spine, -0.115, 0.358, 0.153);
  mk(new T.BoxGeometry(0.056, 0.059, 0.007), m.crestMat, spine, -0.115, 0.358, 0.155);
  mk(new T.BoxGeometry(0.05, 0.053, 0.008), M.strap, spine, -0.115, 0.358, 0.157);
  for (let i = 0; i < 3; i++)
    for (let s of [-1, 1]) {
      mk(
        new T.BoxGeometry(0.021 - i * 0.003, 0.004, 0.004),
        m.crestMat,
        spine,
        -0.115 + s * (0.012 - i * 0.0015),
        0.369 - i * 0.007,
        0.161,
      ).rotation.z = s * 0.35;
    }
  mk(new T.BoxGeometry(0.004, 0.043, 0.004), m.trimMat, spine, -0.115, 0.358, 0.162);
}

export function pauldron(m, sh, el, kn, mk, M, side) {
  if (kn) {
    mk(new T.SphereGeometry(0.07, 10, 8), m.sheathMat, kn, 0, -0.059, 0.027).scale.set(0.98, 1.16, 0.72);
    mk(new T.BoxGeometry(0.072, 0.008, 0.012), m.trimMat, kn, 0, -0.057, 0.071);
    for (let i = 0; i < 3; i++) {
      mk(
        new T.CylinderGeometry(0.063 - i * 0.005, 0.063 - i * 0.005, 0.018, 10),
        M.strap,
        kn,
        0,
        -0.16 - i * 0.099,
        0,
      );
      mk(new T.BoxGeometry(0.026, 0.02, 0.009), m.trimMat, kn, 0, -0.16 - i * 0.099, 0.062 - i * 0.005);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const r = 0.097 - 0.006 * i,
      y = -0.014 - 0.039 * i;
    const plate = mk(
      new T.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
      m.sheathMat,
      sh,
      side * 0.012,
      y,
      0,
    );
    plate.scale.y = 0.91;
    plate.rotation.z = -side * 0.17;
    const rim = mk(
      new T.CylinderGeometry(r * 1.013, r * 1.016, 0.01, 14),
      m.trimMat,
      sh,
      side * 0.012,
      y - 0.002,
      0,
    );
    rim.rotation.z = -side * 0.17;
    for (let j = 0; j < 3; j++) {
      const a = j * 0.49 + 0.06;
      mk(
        new T.SphereGeometry(0.0059, 6, 4),
        m.trimMat,
        sh,
        side * (0.012 + r * Math.sin(a)),
        y + 0.018 - r * 0.17 * Math.sin(a),
        r * 0.98 * Math.cos(a),
      );
    }
  }
  mk(new T.CylinderGeometry(0.051, 0.048, 0.145, 12), m.sheathMat, el, 0, -0.142, 0);
  for (const y of [-0.203, -0.181, -0.079])
    mk(new T.CylinderGeometry(0.052, 0.052, 0.008, 12), m.trimMat, el, 0, y, 0);
}
