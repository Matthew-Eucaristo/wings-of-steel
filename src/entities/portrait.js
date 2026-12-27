import { face } from './face.js';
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
function browStrip(side) {
  const p = [],
    idx = [],
    uv = [];
  const n = 17;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      v = side === 1 ? t : 1 - t;
    const x = t * 45 - 22.5;
    const h = 4.38 * (1 - (v - 0.56) ** 2 * 4.9) - 1.72 * v;
    const half = 2.46 * (0.18 + 0.88 * (1 - v ** 3.5)) * Math.min(0.47 + 7 * v, 1);
    for (let j = 0; j < 2; j++) {
      p.push(x * 0.001, (h + (2 * j - 1) * half) * 0.001, -0.004 * (x / 22.5) ** 2);
      uv.push(t, j);
    }
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function portrait(model, head, mk, palette) {
  const M = palette;
  face(model, head, mk);
  model.brows = [];
  for (const sx of [-1, 1]) {
    const ear = mk(new T.SphereGeometry(0.02, 10, 8), model.skinMat, head, sx * 0.09, 0.088, 0.002);
    ear.scale.set(0.49, 1.13, 0.64);
    ear.rotation.z = -sx * 0.25;
    mk(new T.SphereGeometry(0.012, 8, 6), M.lips, head, sx * 0.095, 0.089, 0.01).scale.set(0.32, 0.86, 0.33);
    mk(new T.SphereGeometry(0.0043, 8, 6), model.trimMat, head, sx * 0.095, 0.073, 0.012);
    const brow = mk(browStrip(sx), model.browMat, head, sx * 0.0365, 0.117, 0.0896);
    brow.rotation.order = 'YXZ';
    brow.rotation.y = sx * 0.392;
    brow.rotation.z = sx * 0.14;
    model.brows.push(brow);
  }
}

// A narrow warm band follows the strand curvature. The longitudinal
// variation uses strand UVs and stays attached as the character turns.
function comb(material) {
  material.defines = { ...material.defines, USE_UV: '' };
  material.customProgramCacheKey = () => 'combed-1';
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `
       #include <color_fragment>
       vec2 lockUv=vUv;
       float t=lockUv.y;
       float wave=sin(t*5.2+lockUv.x*3.9);
       float span=t+.05*wave;
       float phase=lockUv.x*6.28318531+.046*wave;
       float stroke=.72*sin(phase*37.7)+.28*sin(phase*22.);
       stroke*=1.-smoothstep(.024,.109,fwidth(lockUv.x));
       float band=smoothstep(.32,.46,span)*(1.-smoothstep(.46,.57,span));
       float colour=.72+.18*sin(3.14*t)+.055*stroke+.16*band;
       diffuseColor.rgb=diffuseColor.rgb*colour+vec3(.032,.026,.023)*band*(.56+.44*stroke);
    `,
    );
  };
}

export function crown(model, head, mk) {
  // The fringe is cut higher than the nape. Separate locks give the hair a
  // broken silhouette around the temples, the crown, and the neckline.
  comb(model.hairMat);
  comb(model.sheenMat);
  const cap = new T.SphereGeometry(0.1045, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      y = p.getY(i);
    const rise =
      T.MathUtils.smoothstep(z, -0.05, 0.086) * 0.046 * (1 - T.MathUtils.smoothstep(y, -0.03, 0.08));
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
  if (!model.lightweight) {
    for (let i = -8; i <= 8; i++) {
      const side = i < 0 ? -1 : 1;
      const a = i * 0.175;
      const radius = 0.085;
      const x = radius * Math.sin(a),
        z = radius * Math.cos(a);
      const lock = mk(
        lockOfHair(0.026 + 0.011 * Math.cos(i * 4.41), 0.064 + Math.abs(i) * 0.004, 0.016, side * 0.81),
        i % 4 === 2 ? model.sheenMat : model.hairMat,
        head,
        x,
        0.186 - 0.015 * Math.abs(Math.sin(a)),
        z - 0.013,
      );
      lock.rotation.set(-0.21, a, side * 0.55, 'YXZ');
    }
  }
}

export function collarAndMantle(m, spine, neck, mk, M) {
  // A single draped strip from the chest over the collar. Gathering the
  // low end on the left puts the crease directly under the clasp.
  const rows = [
    [-0.072, 0.093, 0.121, 0.54],
    [-0.063, 0.131, 0.14, 0.72],
    [-0.055, 0.151, 0.153, 0.91],
    [-0.043, 0.156, 0.155, 1],
    [-0.034, 0.147, 0.149, 0.79],
    [-0.031, 0.138, 0.143, 0.47],
    [-0.028, 0.149, 0.146, 0.87],
    [-0.022, 0.15, 0.148, 0.97],
    [-0.013, 0.152, 0.141, 1],
    [-0.002, 0.144, 0.134, 0.89],
    [0.003, 0.133, 0.13, 0.46],
    [0.008, 0.138, 0.133, 0.84],
    [0.017, 0.14, 0.136, 1],
    [0.028, 0.139, 0.131, 0.92],
    [0.037, 0.125, 0.115, 0.77],
    [0.041, 0.119, 0.105, 0.45],
    [0.044, 0.125, 0.117, 0.88],
    [0.054, 0.121, 0.116, 1],
    [0.063, 0.115, 0.112, 0.95],
    [0.071, 0.094, 0.097, 0.88],
    [0.067, 0.067, 0.069, 0.68],
    [0.039, 0.042, 0.044, 0.44],
  ];
  const pos = [],
    idx = [],
    uv = [],
    shade = [],
    rim = [],
    low = [];
  const n = m.lightweight ? 22 : 44;
  for (let j = 0; j < rows.length; j++) {
    const [height, width, depth, tone] = rows[j];
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        t = j / (rows.length - 1),
        a = u * Math.PI * 2;
      const front = Math.cos(a);
      const gather = Math.max(0, Math.cos(a + 0.78)) ** 9;
      const fold =
        0.026 * Math.sin(a + (1.43 * j) / rows.length) * Math.cos(7 * t) + 0.011 * Math.sin(2 * a - 1.36 * t);
      const wr = 0.0029 * Math.sin(8 * a + 8 * t) * gather + 0.0017 * Math.cos(a * 6 + t * 5);
      const x = width * Math.sin(a) + wr;
      const y = height + 0.014 - gather * 0.013 * Math.sin(4 * t) + fold * (0.75 + 0.25 * front);
      const z = (depth + wr - 0.007 * gather) * front + 0.008;
      pos.push(x, y, z);
      uv.push(u * 4, t);
      shade.push(tone * (1 - 0.15 * gather));
      if (i && j) {
        const k = j * (n + 1) + i,
          r = k - n - 2;
        idx.push(r, r + 1, k, k, k - 1, r);
      }
      if (j === 18) rim.push([x, y, z]);
      if (j === 7) low.push([x, y, z]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  mk(g, m.scarfMat, neck);
  const tie = mk(new T.SphereGeometry(0.034, 14, 8), m.scarfMat, neck, -0.096, 0.022, 0.106);
  tie.scale.set(1.09, 0.91, 0.84);
  const pin = mk(new T.CylinderGeometry(0.025, 0.025, 0.008, 18), m.trimMat, neck, -0.105, 0.023, 0.136);
  pin.rotation.set(Math.PI / 2 - 0.07, -0.42, 0, 'YXZ');
  mk(new T.CylinderGeometry(0.021, 0.021, 0.005, 14), M.darkMetal, pin, 0, 0.005, 0);
  mk(new T.BoxGeometry(0.017, 0.004, 0.017), m.crestMat, pin, 0, 0.008).rotation.y = 0.7854;
  mk(new T.BoxGeometry(0.003, 0.003, 0.031), m.trimMat, pin, 0, 0.01);
  if (!m.lightweight) {
    mk(seam(rim, 0.00121), m.trimMat, neck);
    mk(seam(low, 0.00115), m.scarfMat, neck);
  }
  // The two ends fall from the knot and turn over the raised chest plate.
  const tails = [
    [-0.094, 0.021, 0.116],
    [-0.086, -0.029, 0.179],
    [-0.053, -0.081, 0.208],
    [-0.035, -0.136, 0.203],
    [-0.014, -0.192, 0.196],
  ];
  for (let k = 0; k < 2; k++) {
    const p = [],
      faces = [],
      tex = [],
      shade = [];
    for (let j = 0; j < tails.length; j++) {
      const [x, y, z] = tails[j];
      for (let i = 0; i <= 8; i++) {
        const f = i / 8,
          u = f * 2 - 1,
          r = j / 4;
        const wave = Math.sin(1.45 * r + u * 5);
        const w = [0.012, 0.026, 0.037, 0.036, 0.033][j];
        const arc = 0.0069 * Math.sin(r * 4.3 + u * 3.7);
        p.push(
          x + u * w - 0.053 * r * k,
          y - 0.011 * (r + 0.22) * u + 0.036 * k * r + (j === 4 ? 0.023 * Math.abs(u - 0.32) : 0),
          z + wave * 0.004 + arc - 0.015 * k,
        );
        tex.push(f, r);
        shade.push((0.78 + 0.17 * wave) * (1 - 0.23 * k));
        const t = j * 9 + i;
        if (i && j) faces.push(t - 10, t, t - 9, t - 10, t - 1, t);
      }
    }
    const section = new T.BufferGeometry();
    section.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    section.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    section.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
    section.setIndex(faces);
    section.computeVertexNormals();
    mk(section, m.scarfMat, neck);
    const hem = [];
    for (let i = 0; i <= 8; i++) {
      const end = new T.Vector3().fromArray(p, 3 * (i + 36));
      end.lerp(new T.Vector3().fromArray(p, 3 * (i + 27)), 0.15);
      hem.push(end.toArray());
    }
    if (!m.lightweight) mk(seam(hem, 0.0013), m.trimMat, neck);
  }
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
    return;
  }
  for (let i = 0; i < 3; i++) {
    const r = 0.092 - 0.006 * i,
      y = -0.014 - 0.039 * i;
    const plate = mk(
      new T.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
      m.sheathMat,
      sh,
      side * 0.012,
      y,
      0,
    );
    plate.scale.set(1, 0.88, 1.12);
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
    rim.scale.z = 1.12;
    for (let j = 0; j < 3; j++) {
      const a = j * 0.49 + 0.06;
      mk(
        new T.SphereGeometry(0.0059, 6, 4),
        m.trimMat,
        sh,
        side * (0.012 + r * Math.sin(a)),
        y + 0.018 - r * 0.17 * Math.sin(a),
        r * 1.104 * Math.cos(a),
      );
    }
  }
  mk(new T.CylinderGeometry(0.057, 0.052, 0.145, 12), m.sheathMat, el, 0, -0.142, 0);
  for (const y of [-0.203, -0.181, -0.079])
    mk(new T.CylinderGeometry(0.058, 0.058, 0.008, 12), m.trimMat, el, 0, y, 0);
}
