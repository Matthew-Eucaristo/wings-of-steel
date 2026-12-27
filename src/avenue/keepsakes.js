import * as T from 'three';
import { Rivets, steel, iron, brass, brassDark, gild, ivory, night } from '../bell/ironwork.js';

const tau = 2 * Math.PI;
const oak = 0x693c25,
  grain = 0xa86e39;
export function spool(mats) {
  const m = new Rivets();
  // A portable spool seen in macro. Draw the windings individually and
  // leave the nicks off the cylinder so they always face the reader.
  m.drum(0, 0, 0, 0.072, 0.093, iron);
  for (let j = 0; j < 14; j++)
    m.ring(0, (j - 6.5) * 0.0057, 0, 0.0735, j % 3 === 1 ? steel : 0x88979c, Math.PI / 2);
  for (const sign of [-1, 1]) {
    m.drum(0, sign * 0.048, 0, 0.098, 0.014, brass);
    m.drum(0, sign * 0.058, 0, 0.09, 0.008, gild);
    m.drum(0, sign * 0.062, 0, 0.062, 0.004, brassDark);
    m.drum(0, sign * 0.069, 0, 0.032, 0.019, iron);
    m.drum(0, sign * 0.079, 0, 0.026, 0.007, gild);
    m.drum(0, sign * 0.083, 0, 0.012, 0.002, night);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      m.box(0.046 * Math.cos(a), sign * 0.062, 0.046 * Math.sin(a), 0.006, 0.005, 0.006, brass);
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = 0.68 + (i - 4.5) * 0.142 + (i > 4 ? 0.092 : 0);
    const x = 0.075 * Math.sin(a),
      z = 0.075 * Math.cos(a);
    m.basis(x, z, a);
    for (const s of [1, -1]) {
      m.box(0, s * 0.062, 0, 0.0025, 0.002, 0.022, 0x492010, 0.0, 0.0);
      m.box(0.0018, s * 0.0629, 0, 0.001, 0.001, 0.021, ivory);
    }
  }
  m.basis(0, 0, 0);
  const reel = m.finish(mats.metal);
  reel.name = 'Dax • Ten lost races';
  return reel;
}

// The seam is a vertical cut down the stalk. Each cheek has its own
// continuous lathed skin, closed section, seeds and cream ring.
function cheek(side) {
  const group = new T.Group(),
    skin = new T.BufferGeometry(),
    verts = [],
    colors = [],
    tris = [];
  const ripe = new T.Color('#a31123'),
    sun = new T.Color('#ff6139'),
    gold = new T.Color('#ffbb42');
  const bands = 24,
    around = 36;
  const radius = 0.067;
  const point = (i, j) => {
    const angle = (j / around) * Math.PI;
    const t = i / bands,
      latitude = (t - 0.5) * Math.PI;
    const h = Math.sin(latitude),
      w = Math.cos(latitude);
    const x = Math.sin(angle) * side,
      z = Math.cos(angle);
    const d = w * radius * (0.97 + 0.18 * h + 0.036 * Math.cos(5 * angle));
    const y = radius * (0.97 * h - 0.24 * Math.max(0, h) ** 17 + 0.13 * Math.max(0, -h) ** 13);
    return [d * x, y, d * z];
  };
  const blush = new T.Color();
  for (let i = 0; i <= bands; i++) {
    for (let j = 0; j <= around; j++) {
      const n = i * (around + 1) + j;
      const [x, y, z] = point(i, j);
      verts.push(x, y, z);
      const exposure =
        0.3 + 0.54 * (y / 0.06) + 0.21 * Math.cos(3.7 * j + 0.35 * i) + 0.06 * Math.cos(j * 2.53);
      blush.copy(ripe).lerp(sun, T.MathUtils.clamp(exposure, 0, 1));
      if ((j * 89 + i * 11 + i * j) % 29 === 0) blush.lerp(gold, 0.29);
      colors.push(blush.r, blush.g, blush.b);
      if (i && j) {
        const a = n - around - 2,
          b = a + 1,
          c = n - 1;
        if (side > 0) tris.push(a, b, c, c, b, n);
        else tris.push(a, c, b, c, n, b);
      }
    }
  }
  skin.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  skin.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  skin.setIndex(tris);
  skin.computeVertexNormals();
  const enamel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.315 });
  const pulp = new T.Shape();
  const contour = [];
  for (let i = 0; i <= bands; i++) contour.push(point(i, 0));
  for (let i = bands; i >= 0; i--) contour.push(point(i, around));
  contour.forEach(([, y, z], i) => pulp[i ? 'lineTo' : 'moveTo'](z, y));
  pulp.closePath();
  // The peel curls over the edge. Shade that rim and the fibrous
  // centre separately so the pale flesh keeps detail in direct sunlight.
  const meat = new T.ShapeGeometry(pulp);
  const cut = new T.Mesh(
    meat,
    new T.MeshStandardMaterial({ color: 0xe3bf84, side: T.DoubleSide, roughness: 0.89 }),
  );
  cut.receiveShadow = true;
  cut.rotation.y = -Math.PI / 2;
  cut.position.x = side * 0.00025;
  const p = new Rivets();
  const el = new T.SphereGeometry(1, 14, 10);
  p.piece(el, 0, 0.002, 0, 0.0015, 0.024, 0.017, 0xa9713f);
  p.piece(el, 0, 0.018, 0, 0.001, 0.031, 0.003, 0x9b6e3d, 0);
  for (const s of [-1, 1])
    p.piece(el, -side * 0.001, 0.003, s * 0.007, 0.002, 0.008, 0.0032, 0x341a16, s * 0.47);
  if (side > 0) {
    p.drum(0.008, 0.064, 0, 0.0036, 0.044, 0x4e301c, 0, -0.29);
    p.piece(el, 0.032, 0.072, 0, 0.032, 0.005, 0.012, 0x587430, 0.1, -0.32);
  }
  el.dispose();
  group.add(
    new T.Mesh(skin, enamel),
    cut,
    p.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })),
  );
  group.name = side < 0 ? 'Dax’s half' : 'Your half';
  return group;
}

function fruitKnife(mats) {
  const m = new Rivets();
  // Grip lies behind the tip. Edge and tang are separate bevels.
  m.box(0, 0.014, 0, 0.019, 0.028, 0.145, oak);
  m.box(0, 0.033, 0, 0.005, 0.009, 0.153, gild);
  for (const z of [-0.052, 0.037]) m.disc(0, 0.013, z, 0.017, 0.007, brass);
  m.box(0, 0.004, 0.066, 0.019, 0.061, 0.011, brass);
  m.plate(0, 0, 0.183, 0.005, 0.041, 0.23, steel);
  m.box(0, -0.018, 0.182, 0.002, 0.009, 0.226, ivory);
  const knife = m.finish(mats.metal);
  knife.name = 'Utility knife';
  return knife;
}

export function layout(mats) {
  const group = new T.Group();
  const platform = new Rivets();
  for (let i = -5; i <= 5; i++) {
    platform.box(0.31 * i, -0.082, 0.1, 0.304, 0.164, 2.54, i % 2 ? oak : 0x795338);
    for (const z of [-0.98, 1.18]) platform.drum(0.31 * i, -0.001, z, 0.017, 0.006, iron);
  }
  for (const j of [-1, 1]) {
    platform.box(j * 1.32, -0.3, 0.14, 0.117, 0.29, 2.74, brassDark);
    platform.box(j * 0.354, 0.506, 0.41, 0.081, 0.992, 0.314, oak);
    platform.box(j * 0.354, 0.196, 0.41, 0.092, 0.135, 0.365, iron);
    platform.box(j * 0.357, 0.554, 0.41, 0.106, 0.08, 0.346, brass);
    if (j === 1) platform.box(0, 0.914, 0.41, 0.73, 0.088, 0.285, oak);
  }
  for (let i = -3; i <= 3; i++)
    platform.box(i * 0.143, 1.011, 0.41, 0.141, 0.098, 0.578, i % 2 ? oak : 0x87583b);
  platform.plate(0.023, 1.08, 0.39, 0.57, 0.044, 0.375, grain);
  platform.box(0, 0.788, 0.265, 0.771, 0.027, 0.023, gild);
  for (const sign of [1, -1]) {
    platform.box(sign * 0.366, 0.816, 0.26, 0.152, 0.15, 0.025, brass, 0, Math.PI * 0.25);
    platform.disc(sign * 0.366, 0.816, 0.244, 0.033, 0.013, night);
  }
  const reel = spool(mats),
    fruit = [cheek(-1), cheek(1)],
    knife = fruitKnife(mats);
  group.add(platform.finish(mats.metal), reel, ...fruit, knife);
  return { group, reel, fruit, knife };
}
