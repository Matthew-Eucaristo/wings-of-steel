// A distant fighter uses a single indexed draw. Vertices are already in their
// joint's local space, so the inverse bind matrices are identities. The visible
// model, shadow pass and collision capsules all use the same animated joints.
import * as THREE from 'three';
import { armorPalette } from './armor.js';

const center = new THREE.Vector3();
const c = new THREE.Color();

export class RigidMesh {
  positions = [];
  indices = [];
  colors = [];
  joints = [];
  slots = [];
  weights = [];

  // Each row is height, x radius, z radius, color and optional z offset.
  // Winding is outward with rows ordered from bottom to top.
  rings(joint, rows, n = 8) {
    let slot = this.joints.indexOf(joint);
    if (slot < 0) slot = this.joints.push(joint) - 1;
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, color, z = 0] = rows[j];
      c.set(color);
      const start = this.positions.length / 3;
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        this.positions.push(w * Math.sin(a), y, z + d * Math.cos(a));
        this.colors.push(c.r, c.g, c.b);
        this.slots.push(slot, 0, 0, 0);
        this.weights.push(1, 0, 0, 0);
        if (j > 0) {
          const l = start + i,
            r = start + ((i + 1) % n);
          this.indices.push(l - n, r - n, l, l, r - n, r);
        }
      }
    }
  }

  // Five vertices, including the tip. The facets are large enough to carry
  // a distinct profile several streets away without another material pass.
  fin(joint, root, tip, width, depth, metal) {
    let slot = this.joints.indexOf(joint);
    if (slot < 0) slot = this.joints.push(joint) - 1;
    const start = this.positions.length / 3;
    const [x, y, z] = root;
    for (const [u, v] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [0, 0],
    ]) {
      const end = !u && !v;
      if (end) this.positions.push(...tip);
      else this.positions.push(x + u * width, y, z + v * depth);
      c.set(metal).multiplyScalar(end ? 1 : 0.64);
      this.colors.push(c.r, c.g, c.b);
      this.slots.push(slot, 0, 0, 0);
      this.weights.push(1, 0, 0, 0);
    }
    for (let i = 0; i < 4; i++) this.indices.push(start + i, start + 4, start + ((i + 1) % 4));
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  limb(joint, length, top, end, color) {
    this.rings(
      joint,
      [
        [-length - end * 0.4, end * 0.45, end * 0.47, color],
        [-length, end, end, color],
        [-length * 0.34, top * 0.98, top * 1.06, color],
        [0, top, top, color],
        [top * 0.68, top * 0.55, top * 0.55, color],
      ],
      7,
    );
  }

  build(root, radius, offset, shadows) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.slots, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weights, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.SkinnedMesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.69,
        metalness: 0.09,
      }),
    );
    mesh.name = 'Articulated LOD';
    mesh.bind(
      new THREE.Skeleton(
        this.joints,
        this.joints.map(() => new THREE.Matrix4()),
      ),
      new THREE.Matrix4(),
    );
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, offset, 0), radius);
    mesh.receiveShadow = true;
    mesh.castShadow = shadows;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  }
}

export function buildSentinel(t) {
  const b = new RigidMesh();
  const { girth: g, head: h, arm: a, belly } = t.prop;
  const [steel, cloth, trim] = armorPalette(t);
  const skin = t.mat.color;
  const heavy = t.isBoss || t.type === 'tank' || t.height > 50;
  const chest = steel;
  const edge = heavy ? trim : cloth;
  b.rings(
    t.hips,
    [
      [-0.99, 0.94 * g, 0.78 * g, cloth],
      [-0.82, 1.22 * g, 1.01 * g, steel],
      [0.05, 1.28 * g, 1.05 * g, steel],
      [0.18, 1.12 * g, 0.94 * g, trim],
      [0.46, 0.97 * g, 0.83 * g, 0x292529],
    ],
    12,
  );
  b.rings(
    t.spine,
    [
      [0, 0.9 * g, 0.67 * g, skin],
      [0.71, 0.92 * g, 0.7 * g + 0.34 * belly, skin, 0.16 * belly],
      [1.08, 0.99 * g, 0.75 * g, skin],
      [1.22, 1.08 * g, 0.81 * g, edge],
      [1.41, 1.09 * g, 0.86 * g, chest],
      [2.18, 1.23 * g, 0.94 * g, chest],
      [2.39, 1.22 * g, 0.9 * g, edge],
      [2.5, 1.08 * g, 0.78 * g, cloth],
      [2.78, 0.41, 0.48, cloth],
    ],
    12,
  );
  b.rings(t.neck, [
    [0, 0.44, 0.42, skin],
    [0.92, 0.45, 0.51, skin],
  ]);
  b.rings(
    t.head,
    [
      [-0.29 * h, 0.07, 0.16, skin],
      [0.04 * h, 0.59 * h, 0.58 * h, skin, 0.1 * h],
      [0.27 * h, 0.65 * h, 0.7 * h, 0x563129],
      [0.4 * h, 0.7 * h, 0.78 * h, skin],
      [0.59 * h, 0.72 * h, 0.82 * h, 0x38211a],
      [0.73 * h, 0.81 * h, 0.88 * h, trim],
      [0.87 * h, 0.83 * h, 0.91 * h, steel],
      [1.28 * h, 0.79 * h, 0.9 * h, steel],
      [1.56 * h, 0.58 * h, 0.62 * h, steel],
      [1.69 * h, 0.001, 0.001, steel],
    ],
    10,
  );
  const king = t.type === 'founder' || t.height > 50,
    forge = t.type === 'warhammer';
  if (king || forge) {
    const count = king ? 5 : 4;
    for (let i = -count; i <= count; i++) {
      const az = i * (forge ? 0.363 : 0.33);
      const x = Math.sin(az) * h,
        z = Math.cos(az) * h;
      const height = 1.82 + (i % 2 === 0 ? 0.318 : 0) + 0.21 * Math.cos(az) + (i === 0 ? 0.115 : 0);
      b.fin(
        t.head,
        [x * 0.69, 1.297 * h, z * 0.775],
        [x * 0.888, h * height, z * 0.958],
        0.158 * h,
        0.157 * h,
        forge ? 0xcde8ef : trim,
      );
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        b.fin(
          t.spine,
          [s * (0.65 + i * 0.19), 2.36, -0.35],
          [s * (1.14 + 0.585 * i), 3.99 - 0.43 * i, -1.08],
          0.226,
          0.25,
          forge ? 0x8ec4d7 : i % 2 ? cloth : trim,
        );
      }
  } else if (t.type === 'sprinter' || t.type === 'abnormal') {
    for (let j = 0; j < 5; j++) {
      b.fin(
        t.head,
        [0, 1.35 * h, (0.42 - 0.216 * j) * h],
        [0, (1.952 - 0.03 * j) * h, (0.24 - 0.277 * j) * h],
        0.128 * h,
        0.312 * h,
        cloth,
      );
    }
  }
  if (heavy)
    for (const s of [-1, 1]) {
      b.fin(
        t.head,
        [s * 0.616 * h, 0.821 * h, 0],
        [s * 1.155 * h, 1.738 * h, -0.1 * h],
        0.252 * h,
        0.233 * h,
        trim,
      );
      b.fin(t.shoulders[s > 0 ? 1 : 0], [s * 0.39, 0.26, 0.03], [s * 0.84, 1.08, 0.16], 0.21, 0.264, trim);
    }
  for (let i = 0; i < 2; i++) {
    const size = heavy ? 0.79 : 0.57;
    b.limb(t.shoulders[i], 2 * a, 0.46, 0.32, skin);
    if (heavy || i === 1)
      b.rings(t.shoulders[i], [
        [-0.62, size * 0.84, size * 0.81, trim],
        [-0.4, size, size, steel],
        [0.18, size, size, steel],
        [size * 0.81, 0.02, 0.02, steel],
      ]);
    b.limb(t.elbows[i], 1.85 * a, 0.39, 0.235, heavy || t.type === 'crawler' ? steel : skin);
    b.rings(
      t.wrists[i],
      [
        [-1.18, 0.05, 0.06, skin, 0.21],
        [-0.67, 0.28, 0.17, skin, 0.11],
        [-0.27, 0.34, 0.2, skin],
        [0, 0.18, 0.13, skin],
      ],
      6,
    );
    b.limb(t.thighs[i], 2.45, 0.68 * g, 0.42, skin);
    b.rings(t.knees[i], [
      [-2.35, 0.27, 0.28, steel],
      [-1.78, 0.347, 0.358, steel],
      [-1.62, 0.42, 0.42, trim],
      [-1.51, 0.43, 0.42, cloth],
      [-0.62, 0.48, 0.45, heavy ? steel : skin],
      [-0.44, 0.46, 0.49, trim],
      [0.1, 0.468, 0.495, steel],
    ]);
    b.rings(t.ankles[i], [
      [-0.348, 0.31, 0.63, 0x271d1b, 0.29],
      [-0.23, 0.36, 0.69, trim, 0.31],
      [-0.12, 0.36, 0.68, steel, 0.31],
      [0.15, 0.28, 0.29, steel],
    ]);
  }
  return b.build(t.root, t.height * 1.18, t.height * 0.44, true);
}

export function buildScout(m) {
  const b = new RigidMesh();
  const jacket = m.jacketMat.color,
    hair = m.hairMat.color,
    skin = m.skinMat.color,
    boot = m.bootsMat.color;
  const metal = m.sheathMat.color,
    scarf = m.scarfMat.color;
  b.rings(m.pelvis, [
    [-0.32, 0.27, 0.19, metal],
    [-0.2, 0.32, 0.28, metal],
    [0.03, 0.29, 0.22, metal],
    [0.13, 0.14, 0.14, boot],
  ]);
  b.rings(m.spine, [
    [0.02, 0.16, 0.15, boot],
    [0.12, 0.17, 0.12, jacket],
    [0.4, 0.216, 0.164, jacket],
    [0.48, 0.207, 0.16, jacket],
    [0.53, 0.06, 0.08, scarf],
  ]);
  b.rings(m.neck, [
    [-0.04, 0.11, 0.105, scarf],
    [0.07, 0.11, 0.12, scarf],
    [0.1, 0.05, 0.04, skin],
  ]);
  b.rings(m.head, [
    [-0.02, 0.03, 0.08, skin],
    [0.07, 0.09, 0.11, skin],
    [0.12, 0.101, 0.112, skin],
    [0.14, 0.107, 0.122, hair],
    [0.2, 0.094, 0.102, hair],
    [0.23, 0.001, 0.001, hair],
  ]);
  for (let i = 0; i < 2; i++) {
    b.limb(m.sh[i], 0.275, 0.071, 0.046, jacket);
    b.limb(m.el[i], 0.26, 0.055, 0.038, jacket);
    b.limb(m.hand[i], 0.09, 0.04, 0.032, boot);
    if (!m.sheathed) b.rings(
      m.blades[i],
      [
        [0, 0.015, 0.027, boot],
        [0.11, 0.022, 0.043, metal],
        [0.93, 0.012, 0.023, 0xbcc8cc],
        [1.01, 0.001, 0.001, 0xd9e5ee],
      ],
      4,
    );
    b.limb(m.th[i], 0.435, 0.089, 0.059, m.pantsMat.color);
    b.limb(m.kn[i], 0.46, 0.067, 0.043, boot);
  }
  return b.build(m.root, 2, 0, false);
}

// A 14% band prevents repeated changes when tracking a moving target.
// Use apparent height so zooming in brings back fine detail.
export function adjustDetail(owner, high, camera, quality, height, threshold, pin = false) {
  const mesh = owner.distanceMesh;
  if (!mesh) return;
  center.copy(mesh.boundingSphere.center).applyMatrix4(owner.root.matrixWorld);
  const focal = camera.projectionMatrix.elements[5];
  const range = height * threshold * focal * (0.62 + 0.19 * quality) * (mesh.visible ? 0.93 : 1.07);
  const far = !pin && center.distanceToSquared(camera.position) > range * range;
  high.visible = !far;
  mesh.visible = far;
}

export function disposeDetail(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.skeleton.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
}
