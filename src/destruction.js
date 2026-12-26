import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

// Keep vertex attributes resident across collapses. Compact only the indices
// of the surviving homes in this block. The original spans also restore it.
export function compileSection(section, materials, scene) {
  for (const key of ['walls', 'roofs', 'stones', 'trim']) {
    const pieces = [];
    const spans = [];
    let index = 0;
    for (const house of section.houses) {
      const start = index;
      for (const piece of house.lists[key]) {
        pieces.push(piece);
        index += piece.index.count;
      }
      spans.push({ house, start, end: index });
    }
    if (!pieces.length) continue;
    const geometry = mergeGeometries(pieces);
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.castShadow = key !== 'trim';
    mesh.receiveShadow = true;
    const original = geometry.index.array.slice();
    geometry.index.setUsage(THREE.DynamicDrawUsage);
    mesh.userData.rebuild = () => {
      let count = 0;
      for (const range of spans) {
        if (range.house.dead) continue;
        geometry.index.array.set(original.subarray(range.start, range.end), count);
        count += range.end - range.start;
      }
      geometry.setDrawRange(0, count);
      geometry.index.clearUpdateRanges();
      if (count) geometry.index.addUpdateRange(0, count);
      geometry.index.needsUpdate = true;
    };
    if (key === 'trim') section.detail = mesh;
    section.meshes.push(mesh);
    scene.add(mesh);
  }
  for (const house of section.houses) delete house.lists;
}

export function distanceToHouse(p, h) {
  const dx = p.x - h.x,
    dz = p.z - h.z;
  const c = Math.cos(h.yaw),
    s = Math.sin(h.yaw);
  const lx = Math.abs(dx * c - dz * s),
    lz = Math.abs(dx * s + dz * c);
  const top = h.h + (h.top - h.h) * Math.max(0, 1 - (lz * 2) / h.d);
  return Math.hypot(Math.max(lx - h.w / 2, 0), Math.max(p.y - top, 0, -p.y), Math.max(lz - h.d / 2, 0));
}

function fracture() {
  const rng = mulberry32(1222);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 109);
  glow.addColorStop(0, 'rgba(28,17,11,.96)');
  glow.addColorStop(0.43, 'rgba(50,31,18,.47)');
  glow.addColorStop(1, 'rgba(33,23,21,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1b1713';
  function branch(x, y, len, a, size) {
    if (len < 8 || size < 0.8) return;
    const step = 5 + rng() * 12;
    const u = x + Math.sin(a) * step,
      v = y + Math.cos(a) * step;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
    branch(u, v, len - step, a + (rng() - 0.5) * 1.1, size * 0.87);
    if (rng() < 0.32) branch(u, v, len * 0.57, a + 1.23, size * 0.55);
  }
  for (let i = 0; i < 9; i++) branch(128, 128, 81 + rng() * 46, i * 0.698, 6);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class DamageMarks {
  constructor(scene, limit = 72) {
    const material = new THREE.MeshBasicMaterial({
      map: fracture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, limit);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.slots = [];
    this.limit = limit;
    this.next = 0;
    this.transform = new THREE.Object3D();
    scene.add(this.mesh);
  }
  place(h, x, y, z) {
    const c = Math.cos(h.yaw),
      s = Math.sin(h.yaw);
    let lx = (x - h.x) * c - (z - h.z) * s,
      lz = (x - h.x) * s + (z - h.z) * c;
    const face = !h.pier && Math.abs(lx) / h.w > Math.abs(lz) / h.d;
    const side = (face ? lx : lz) < 0 ? -1 : 1;
    const size = Math.min(h.w * 0.58, h.d * 0.58, 2.35 + (1 - h.hp / h.maxHp) * 5);
    const half = size * 0.5;
    if (face) {
      lx = side * (h.w * 0.5 + 0.015);
      lz = THREE.MathUtils.clamp(lz, -h.d * 0.5 + half, h.d * 0.5 - half);
    } else {
      lz = side * (h.d * 0.5 + 0.015);
      lx = THREE.MathUtils.clamp(lx, -h.w * 0.5 + half, h.w * 0.5 - half);
    }
    const o = this.transform;
    o.position.set(
      h.x + lx * c + lz * s,
      THREE.MathUtils.clamp(y, (h.bottom || 0) + 1.2 + half, h.h - half),
      h.z - lx * s + lz * c,
    );
    o.rotation.set(
      0,
      h.yaw + (face ? side * Math.PI * 0.5 : side < 0 ? Math.PI : 0),
      Math.random() * 6.28,
      'YXZ',
    );
    o.scale.setScalar(size);
    o.updateMatrix();
    let i = this.slots.indexOf(h);
    if (i < 0) {
      i = this.next;
      this.slots[i] = h;
      this.mesh.count = this.slots.length;
      this.next = (i + 1) % this.limit;
    }
    this.mesh.setMatrixAt(i, o.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide(h) {
    const i = this.slots.indexOf(h);
    if (i < 0) return;
    this.mesh.setMatrixAt(i, this.transform.matrix.makeScale(0, 0, 0));
    this.slots[i] = null;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  reset() {
    this.next = this.mesh.count = this.slots.length = 0;
  }
}

// Physics bodies own transforms. The renderer sees at most four debris draws.
export class DebrisBatch {
  constructor(scene, geo, materials, limit) {
    this.meshes = {};
    for (const [kind, mat] of Object.entries(materials)) {
      const mesh = new THREE.InstancedMesh(geo[kind] || geo, mat, limit);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.count = 0;
      this.meshes[kind] = mesh;
      scene.add(mesh);
    }
    this.all = Object.values(this.meshes);
  }
  sync(chunks) {
    for (const mesh of this.all) mesh.count = 0;
    for (const body of chunks) {
      const mesh = this.meshes[body.kind] || this.meshes.wall;
      body.m.updateMatrix();
      mesh.setMatrixAt(mesh.count++, body.m.matrix);
    }
    for (const mesh of this.all) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

// Extrude an irregular chip with a broken rim. Solid end caps and edge normals
// keep debris legible in motion. Only four geometries are shared by the pool.
export function debrisShapes() {
  function shard(outline, angle, uvScale, seed) {
    const rnd = mulberry32(seed),
      ring = outline.map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(ring), {
      depth: 0.78,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.032,
      bevelThickness: 0.08,
      steps: 1,
    });
    g.translate(0, 0, -0.39);
    const p = g.attributes.position,
      uv = g.attributes.uv;
    const noise = Array.from({ length: 8 }, () => rnd() - 0.5);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const fold = noise[Math.abs(Math.round(15 * x + 37 * y)) % 8];
      p.setXYZ(i, x + z * 0.073, y + Math.abs(x) * z * 0.21, z * (0.87 + 0.14 * fold) + 0.075 * x);
      uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    }
    g.rotateX(angle);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.center();
    return g;
  }
  const wall = shard(
    [
      [-0.46, -0.28],
      [-0.2, -0.46],
      [0.19, -0.41],
      [0.39, -0.24],
      [0.47, -0.04],
      [0.29, 0.09],
      [0.34, 0.29],
      [0.08, 0.47],
      [-0.21, 0.41],
      [-0.45, 0.22],
      [-0.32, 0.08],
      [-0.43, -0.05],
    ],
    0,
    0.46,
    330,
  );
  const roof = shard(
    [
      [-0.46, -0.46],
      [0.03, -0.39],
      [0.19, -0.27],
      [0.39, -0.35],
      [0.41, -0.07],
      [0.25, 0.08],
      [0.42, 0.31],
      [-0.05, 0.45],
      [-0.22, 0.3],
      [-0.44, 0.24],
    ],
    -Math.PI / 2,
    0.47,
    605,
  );
  const stone = shard(
    [
      [-0.49, -0.23],
      [-0.18, -0.45],
      [0.19, -0.41],
      [0.44, -0.23],
      [0.41, 0.3],
      [0.13, 0.42],
      [-0.32, 0.37],
      [-0.45, 0.18],
    ],
    0.11,
    0.28,
    717,
  );
  const wood = shard(
    [
      [-0.46, -0.41],
      [-0.15, -0.39],
      [0.05, -0.49],
      [0.19, -0.36],
      [0.46, -0.4],
      [0.46, 0.4],
      [0.24, 0.29],
      [0.11, 0.46],
      [-0.47, 0.38],
    ],
    0,
    1,
    468,
  );
  return { wall, roof, stone, wood };
}

const near = [],
  normal = new THREE.Vector3(),
  support = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);
const tip = new THREE.Vector3(),
  axis = new THREE.Vector3(),
  rotation = new THREE.Quaternion();

// Keep collisions one-way and bounded. Fragments collide with the surviving
// walls and ground but can never trap a pilot, a reinforcement or the convoy.
export function stepDebris(body, dt, collision) {
  const { m, v, rv } = body,
    { position: p, scale: size } = m;
  body.age += dt;
  if (body.sleep) return 0;
  body.dustCd = Math.max(0, body.dustCd - dt);
  const radius = body.halfH;
  v.y -= 24 * dt;
  p.addScaledVector(v, dt);
  m.rotation.x += rv.x * dt;
  m.rotation.y += rv.y * dt;
  m.rotation.z += rv.z * dt;
  let impact = 0;
  if (collision) {
    collision.nearby(p, near);
    for (const c of near) {
      const depth = c.sphere(p, radius, normal);
      if (depth <= 0) continue;
      p.addScaledVector(normal, depth + 0.002);
      const speed = -v.dot(normal);
      if (speed > 0) {
        v.addScaledVector(normal, 1.22 * speed);
        rv.multiplyScalar(0.78);
        impact = Math.max(impact, speed);
      }
    }
  }
  // Contact is at the lowest corner of an oriented fragment. Integrating at
  // the centre would leave long beams standing up or buried in the street.
  rotation.copy(m.quaternion).invert();
  support.copy(down).applyQuaternion(rotation);
  const x = Math.abs(support.x),
    y = Math.abs(support.y),
    z = Math.abs(support.z);
  const floor = Math.max(0.09, 0.435 * (x * size.x + y * size.y + z * size.z));
  if (p.y <= floor) {
    p.y = floor;
    const speed = -v.y;
    impact = Math.max(impact, speed);
    v.y = speed > 2.2 ? speed * 0.22 : Math.max(0, v.y);
    const friction = Math.exp(-dt * 21);
    v.x *= friction;
    v.z *= friction;
    rv.multiplyScalar(Math.exp(-dt * 17));
    // Align the broadest face toward the ground while settling.
    const side = size.x <= size.y && size.x <= size.z ? 0 : size.y <= size.z ? 1 : 2;
    tip
      .set(0, 0, 0)
      .setComponent(side, support.getComponent(side) < 0 ? -1 : 1)
      .applyQuaternion(m.quaternion);
    axis.crossVectors(tip, down);
    const sin = axis.length();
    if (sin > 0.002) {
      rotation.setFromAxisAngle(axis.divideScalar(sin), Math.asin(Math.min(1, sin)) * Math.min(1, dt * 8));
      m.quaternion.premultiply(rotation);
    }
    if (sin < 0.024 && v.lengthSq() < 0.22 && rv.lengthSq() < 0.15 && body.age > 0.4) {
      v.setScalar(0);
      rv.setScalar(0);
      body.sleep = true;
    }
  }
  // Avoid a fragment jittering indefinitely on a ridge of two colliders.
  if (body.age > 7 && v.lengthSq() < 1 && p.y >= radius) body.sleep = true;
  return impact;
}
