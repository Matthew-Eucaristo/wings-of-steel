import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { stepDebris } from '../destruction.js';
import { mulberry32 } from '../random.js';

// The gate and its collapsed state share the same two batches. Each inner
// course has an outer backing. A staggered pattern breaks long vertical seams.
// Debris takes no part in the pilot's collision map or the engineers' new seal.
const STEP = 1 / 120;
const axis = new Euler(0, Math.PI, 0, 'YXZ');
const tint = new Color();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function piece(x, y, z, w, h, d, shade, pitch = 0, roll = 0, facade = false) {
  const m = new Object3D();
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.quaternion.setFromEuler(axis.set(pitch, facade ? Math.PI : 0, roll, 'YXZ'));
  m.updateMatrix();
  return {
    m,
    shade,
    home: m.position.clone(),
    rest: m.quaternion.clone(),
    contactScale: 0.5,
    halfH: 0.44 * Math.min(w, h, d),
    v: new Vector3(),
    rv: new Vector3(),
    light: facade && Math.min(w, h, d) < 1.14,
  };
}

function stones(width, height, depth, z) {
  const pieces = [];
  const rows = 13,
    cols = 10,
    w = width / cols,
    h = height / rows;
  for (let side = 0; side < 2; side++)
    for (let j = 0; j < rows; j++) {
      const shift = ((j + side) % 2) * 0.5;
      for (let i = 0; i < cols + shift; i++) {
        const left = Math.max(0, i - shift),
          right = Math.min(cols, i + 1 - shift);
        pieces.push(
          piece(
            ((left + right) * 0.5 - cols * 0.5) * w,
            (j + 0.5) * h,
            z + (side + 0.5) * depth * 0.5,
            (right - left) * w,
            h,
            depth * 0.5,
            0xffffff,
          ),
        );
      }
    }
  return pieces;
}

function batch(parent, parts, material, name, cube = new BoxGeometry()) {
  const mesh = new InstancedMesh(cube, material, parts.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.name = name;
  const roll = mulberry32(79561);
  parts.forEach((brick, i) => {
    mesh.setMatrixAt(i, brick.m.matrix);
    mesh.setColorAt(i, tint.set(brick.shade).multiplyScalar(0.86 + roll() * 0.14));
    brick.i = i;
    brick.mesh = mesh;
  });
  parent.add(mesh);
  return mesh;
}

// Find the earliest overlap between the knuckles and the solid gate. Clip
// the sweep to an expanded box so low refresh rates cannot miss a strike.
export function firstContact(from, to, radius, box, result) {
  let near = 0,
    far = 1;
  for (const k of ['x', 'y', 'z']) {
    const d = to[k] - from[k],
      lo = box.min[k] - radius,
      hi = box.max[k] + radius;
    if (Math.abs(d) < 1e-8) {
      if (from[k] < lo || from[k] > hi) return false;
      continue;
    }
    const a = (lo - from[k]) / d,
      b = (hi - from[k]) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return false;
  }
  result.lerpVectors(from, to, near).clamp(box.min, box.max);
  return true;
}

export class SouthGate extends Group {
  constructor(width, height, depth, z, material) {
    super();
    this.name = 'South Gate';
    this.visible = false;
    this.front = z;
    this.outerCourse = z + depth / 2;
    this.bounds = { min: new Vector3(-width / 2, 0, z), max: new Vector3(width / 2, height, z + depth) };
    this.masonry = stones(width, height, depth, z);
    this.detail = [];
    this.ashlar = batch(
      this,
      this.masonry,
      material,
      'South Gate · stonework',
      new RoundedBoxGeometry(1, 1, 1, 1, 0.053),
    );
    this.active = false;
    this.origin = new Vector3();
    this.elapsed = 0;
  }
  // The artist's coordinate system faces the city (-Z). Long beams and
  // panels get real butt joints, including braces laid on the diagonal.
  box(x, y, z, w, h, d, color, pitch = 0, roll = 0) {
    const nx = Math.ceil(w / 6),
      ny = Math.ceil(h / 6.5);
    const c = Math.cos(roll),
      s = Math.sin(roll);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = w * ((i + 0.5) / nx - 0.5),
          b = h * ((j + 0.5) / ny - 0.5);
        this.detail.push(
          piece(
            -x - a * c + b * s,
            y + a * s + b * c,
            this.front - z,
            w / nx,
            h / ny,
            d,
            color,
            pitch,
            roll,
            true,
          ),
        );
      }
  }
  finish() {
    const mat = new MeshStandardMaterial({ roughness: 0.73, metalness: 0.14 });
    this.panels = batch(this, this.detail, mat, 'South Gate · oak, iron and trim');
    this.parts = this.masonry.concat(this.detail);
  }
  reset(visible = false) {
    this.visible = visible;
    if (!this.active) return;
    this.active = false;
    this.elapsed = this.ticks = 0;
    for (const b of this.parts) {
      b.m.position.copy(b.home);
      b.m.quaternion.copy(b.rest);
      b.m.updateMatrix();
      b.mesh.setMatrixAt(b.i, b.m.matrix);
      b.sleep = false;
    }
    this.flush();
  }
  flush() {
    this.panels.instanceMatrix.needsUpdate = true;
    this.ashlar.instanceMatrix.needsUpdate = true;
  }
  breakAt(point, velocity) {
    if (this.active || !this.visible) return false;
    this.active = true;
    this.elapsed = this.ticks = 0;
    this.origin.copy(point);
    const speed = clamp(velocity.length() * 0.007, 0.79, 1.23);
    const roll = mulberry32(4471);
    for (const b of this.parts) {
      const pos = b.home;
      const dx = pos.x - point.x,
        dy = pos.y - point.y,
        dz = pos.z - point.z;
      const distance = Math.hypot(dx, dy, dz);
      const energy = speed * Math.exp(-distance / 34);
      const side = pos.x < 0 ? -1 : 1;
      b.age = b.dustCd = 0;
      b.sleep = false;
      b.release = distance / 97 + roll() * 0.058;
      const burst = (b.light ? 1.19 : 1) * (0.76 + roll() * 0.48);
      // Front stones kick towards the camera. The outside course shears
      // away from it. Edges on the far side collapse towards the opening.
      const outer = pos.z > this.outerCourse;
      b.v.set(
        (dx * 0.21 * energy + side * (5.4 + roll() * 4.4)) * burst,
        (dy * 0.23 + roll() * 8 - 4) * energy + (b.light ? 3 : 0),
        (outer ? 6.6 + 9 * energy : -4.3 - 12 * energy) * burst,
      );
      const spin = (0.66 + 2.6 * energy) * (b.light ? 2.1 : 1);
      b.rv.set((roll() - 0.5) * spin, (roll() - 0.5) * spin, (roll() - 0.5) * spin);
    }
    return true;
  }
  advance(dt, collision, dust) {
    if (!this.active || dt <= 0) return;
    this.elapsed += dt;
    const ticks = Math.floor((this.elapsed + 1e-8) / STEP);
    if (ticks <= this.ticks) return;
    for (const b of this.parts) {
      if (b.sleep || b.release > this.elapsed) continue;
      let moved = false;
      const start = Math.max(this.ticks, Math.floor(b.release / STEP));
      for (let i = start; i < ticks && !b.sleep; i++) {
        moved = true;
        const impact = stepDebris(b, STEP, collision);
        if (impact > 15 && !b.light && b.dustCd <= 0) {
          b.dustCd = 0.33;
          dust?.(b.m.position, impact, b);
        }
      }
      if (moved) {
        b.m.updateMatrix();
        b.mesh.setMatrixAt(b.i, b.m.matrix);
      }
    }
    this.ticks = ticks;
    this.flush();
  }
}
