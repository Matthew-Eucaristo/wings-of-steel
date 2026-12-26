import * as THREE from 'three';
import { Capsule } from '../collision.js';

const v = (...a) => new THREE.Vector3(...a);
const { clamp, damp } = THREE.MathUtils;
const brass = '#dda655',
  ivory = '#ffe3a6',
  iron = '#33313a',
  dark = '#31232a',
  silk = '#e5bc80';
const palette = ['#993c2d', '#23556b', '#871938'];

// Hinge-space profiles, triangulated and batched with their spar. The
// cloth is a double-sided skin with rigid leading edges and slotted tips.
function panel(b, points, tone, thickness = 0.061) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const sheet = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  b.add(sheet.rotateX(-Math.PI / 2), tone);
}
function pinion(yard, elbow, paint, scale) {
  const b = yard.batch(elbow);
  const n = scale > 1.65 ? 9 : 7;
  // Offset the trailing plumes. A single closing rotation folds all of them.
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const x = 0.26 + 2.24 * (1 - f),
      z = 0.27 - f * 1.63;
    const endX = 5.23 - 2.63 * f * f,
      endZ = -0.95 - 3.72 * f;
    const wing = [
      [x - 0.23, z],
      [x + 0.34, z + 0.32],
      [endX, endZ],
      [endX - 0.37, endZ - 0.2],
      [x + 0.23, z - 0.41],
    ];
    const y = -0.056 * i;
    const shape = new THREE.Shape(wing.map(([a, d]) => new THREE.Vector2(a, -d)));
    b.add(
      new THREE.ExtrudeGeometry(shape, { depth: 0.052, bevelEnabled: false })
        .rotateX(-Math.PI / 2)
        .translate(0, y, 0),
      i % 3 === 1 ? ivory : i % 3 === 2 ? paint : silk,
    );
    b.bar([x, y + 0.03, z], [endX - 0.1, y + 0.03, endZ], 0.041, i % 2 === 0 ? iron : brass, 'metal');
    const stripe = [
      [0.58, 0.53],
      [0.74, 0.68],
    ];
    for (const [u, q] of stripe)
      b.bar(
        [x + (endX - x) * u, y + 0.054, z + (endZ - z) * u],
        [x + (endX - x) * q - 0.16, y + 0.054, z + (endZ - z) * q - 0.24],
        0.035,
        brass,
        'metal',
      );
  }
  panel(
    b,
    [
      [-0.22, 0.3],
      [1.2, 0.72],
      [2.86, 0.4],
      [4.88, -0.41],
      [5.23, -0.95],
      [2.45, -0.52],
      [0.12, -1.66],
    ],
    paint,
  );
  b.bar([0, 0.04, 0.26], [2.8, 0.04, 0.41], 0.13, iron, 'metal');
  b.bar([2.8, 0.04, 0.41], [5.25, 0.02, -0.93], 0.078, brass, 'metal');
  for (let i = 0; i < 5; i++)
    b.bar([0.2, 0.05, -i * 0.27], [2.52, 0.05, 0.35 - i * 0.19], 0.032, i === 4 ? brass : iron);
  b.add(new THREE.TorusGeometry(0.36, 0.058, 6, 20).rotateX(Math.PI / 2).translate(1.37, 0.115, -0.29), ivory);
  b.flush();
}

function armature(yard, bone, paint) {
  const b = yard.batch(bone);
  panel(
    b,
    [
      [-0.41, 0.33],
      [1.22, 0.88],
      [3.83, 0.45],
      [4.02, -1.4],
      [3.82, -2.82],
      [2.1, -2.01],
      [0.3, -1.85],
    ],
    paint,
    0.092,
  );
  for (let j = 0; j < 3; j++) {
    const x = 0.14 + j * 1.19;
    panel(
      b,
      [
        [x, 0.14],
        [x + 0.87, 0.24],
        [x + 1.25, -2.58 - j * 0.23],
        [x + 0.04, -1.83],
      ],
      j === 2 ? ivory : silk,
      0.107,
    );
    b.bar([x, 0.11, 0.12], [x + 1.2, 0.13, -2.57 - j * 0.23], 0.043, iron, 'metal');
    b.bar([x, 0.13, -0.1], [x + 0.83, 0.13, -1.92 - j * 0.21], 0.036, brass, 'metal');
  }
  for (const h of [-1, 1]) {
    b.bar([0, h * 0.15, 0.29], [3.96, h * 0.15, 0.45], 0.118, brass, 'metal');
    b.bar([0, h * 0.13, -0.25], [3.98, h * 0.12, -1.47], 0.092, dark, 'metal');
    b.bar([0.26, h * 0.17, -0.54], [3.89, h * 0.17, 0.33], 0.05, iron, 'metal');
  }
  for (const x of [0.14, 3.98]) {
    b.add(new THREE.CylinderGeometry(0.48, 0.48, 0.58, 16).translate(x, 0, 0), iron, 'metal');
    for (const k of [-1, 1]) {
      b.add(
        new THREE.TorusGeometry(0.38, 0.063, 6, 16).rotateX(Math.PI / 2).translate(x, k * 0.31, 0),
        brass,
        'metal',
      );
      b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 9).translate(x, k * 0.3, 0), '#ff8842', 'light');
    }
  }
  // Paired vector nozzles are red hot on the rims.
  const z = -1.48;
  b.add(
    new THREE.CylinderGeometry(0.42, 0.59, 2.51, 12).rotateX(Math.PI / 2).translate(0.95, -0.34, z + 0.46),
    iron,
    'metal',
  );
  for (let j = 0; j < 4; j++)
    b.add(
      new THREE.TorusGeometry(0.59 - j * 0.046, 0.065, 6, 16).translate(0.95, -0.34, z - 0.76 + j * 0.63),
      j === 0 ? '#ff5a12' : brass,
      j === 0 ? 'light' : 'metal',
    );
  b.add(
    new THREE.CircleGeometry(0.49, 14).rotateY(Math.PI).translate(0.95, -0.34, z - 0.82),
    '#ffbc56',
    'light',
  );
  b.flush();
}
function joint(parent, x, y, z) {
  const obj = new THREE.Group();
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function spar(t, node, side, from, to, radius, index) {
  const hit = new Capsule(v(), v(), radius * t.s, { part: 'wing', owner: t, surface: 'metal' });
  Object.assign(hit, { ja: node, jb: node, la: v(...from), lb: v(...to), side, wingIndex: index });
  t.parts.push(hit);
  return hit;
}

export class Wings {
  constructor(t, yard, side) {
    this.sides = [];
    this.target = t;
    const paint = palette[t.isBoss ? 2 : side < 0 ? 1 : 0];
    // Mirror the wing meshes under a fixed pivot. The animated joints
    // remain rotations only, even when the shoulders bank in the dive.
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      const mount = joint(t.chest, k * 0.81, -0.82, -0.51);
      mount.scale.x = k;
      const upper = joint(mount, 0, 0, 0),
        lower = joint(upper, 3.95, 0, 0);
      armature(yard, upper, paint);
      pinion(yard, lower, paint, t.s);
      spar(t, upper, k, [0.02, -0.05, -0.71], [3.88, 0.03, -0.69], 0.85, i);
      spar(t, lower, k, [0.09, -0.06, -0.58], [4.22, -0.11, -1.16], 0.83, i);
      spar(t, lower, k, [0.38, -0.13, -1.37], [3.28, -0.22, -3.39], 0.71, i);
      this.sides.push({ mount, upper, lower, broken: 0, fold: 0 });
    }
  }
  disable(i) {
    const side = this.sides[i];
    if (!side || side.broken > 0) return false;
    side.broken = 5.3;
    return true;
  }
  pose(t, dt, clock, bank, dive) {
    const ph = clock * 3.65;
    const loss = !t.alive;
    for (let i = 0; i < 2; i++) {
      const side = this.sides[i],
        k = i ? 1 : -1;
      side.broken = Math.max(0, side.broken - dt);
      side.fold = damp(side.fold, loss || side.broken > 0 ? 1 : 0, loss ? 3.2 : 6.3, dt);
      const b = side.fold;
      const draw = clamp(bank * k, -0.3, 0.3);
      const raised = (0.26 + 0.29 * Math.cos(ph)) * (1 - b);
      side.upper.rotation.set(
        0.02 + Math.sin(ph) * 0.14 + 0.23 * dive,
        0.13 + 0.42 * dive + 0.25 * b,
        raised - 0.3 + draw - 0.98 * b,
        'YZX',
      );
      side.lower.rotation.set(
        0.09 - 0.17 * Math.cos(ph - 0.5),
        0.21 + 0.29 * dive + 0.42 * b,
        0.38 * Math.cos(ph - 0.85) - 0.19 + 1.26 * b,
        'ZXY',
      );
      side.lower.visible = !loss || t.deadT < 2.2;
      // Fold before touching down. No unattached caps remain on the ground.
      if (loss) side.mount.scale.set(k, 1, 1).multiplyScalar(clamp(1 - (t.deadT - 1.28) * 0.71, 0.001, 1));
    }
  }
  dispose() {
    for (const s of this.sides) {
      s.mount.removeFromParent();
      s.mount.traverse((o) => o.geometry?.dispose());
    }
  }
}
