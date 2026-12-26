import * as T from 'three';

const delta = new T.Vector3();
const local = new T.Vector3();
const origin = new T.Vector3();
const previous = new T.Vector3();
const push = new T.Vector3();
const inverse = new T.Matrix4();
const align = new T.Matrix4();
const stepMax = 1 / 100;
const falloff = 1.75;
const widthAt = (v) => 0.417 + 0.188 * v;
const length = 1.19;
const fold = (v, u) => 0.028 * Math.cos((u - 0.5) * Math.PI * 6) * (0.48 + 0.52 * v);
// A torso-space limit over the jacket and two cylinders. The lower hem can
// lift and swing free. The start pose uses the same surface as the solver.
export function envelope(y) {
  return 0.161 + T.MathUtils.clamp((0.5 - y) * 0.764, 0, 0.389);
}
function authored(target, u, v) {
  const y = 0.5 - v * 0.955;
  return target.set((u - 0.5) * widthAt(v), y, -envelope(y) - 0.033 + fold(v, u));
}

export class Cape {
  constructor(coarse) {
    this.columns = coarse ? 5 : 11;
    this.rows = coarse ? 6 : 12;
    this.coarse = coarse;
    this.points = [];
    this.prior = [];
    this.matrix = new T.Matrix4();
    this.rest = [];
    this.geometry = new T.PlaneGeometry(0.62, length, this.columns - 1, this.rows - 1);
    this.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.columns * this.rows; i++) {
      this.points.push(new T.Vector3());
      this.prior.push(new T.Vector3());
      this.rest.push(
        authored(
          new T.Vector3(),
          (i % this.columns) / (this.columns - 1),
          Math.floor(i / this.columns) / (this.rows - 1),
        ),
      );
    }
    this.visibleLast = false;
  }
  link(i, j, rest, weight = 1) {
    const a = this.points[i],
      b = this.points[j];
    delta.subVectors(b, a);
    const d = delta.length();
    if (d < 1e-7) return;
    delta.multiplyScalar((weight * (d - rest)) / d);
    if (i < this.columns) b.sub(delta);
    else {
      a.addScaledVector(delta, 0.5);
      b.addScaledVector(delta, -0.5);
    }
  }
  update(world, dt, time, velocity, reset = false, showcase = false) {
    const C = this.columns,
      R = this.rows,
      n = C * R;
    origin.setFromMatrixPosition(world);
    previous.setFromMatrixPosition(this.matrix);
    const teleport = origin.distanceToSquared(previous) > 16;
    inverse.copy(world).invert();
    if (reset || teleport || !this.visibleLast) {
      for (let i = 0; i < n; i++) {
        this.points[i].copy(this.rest[i]).applyMatrix4(world);
        this.prior[i].copy(this.points[i]);
      }
      this.lastStep = 0;
    } else if (showcase) {
      // Rotate the simulation with the turntable, without injecting a gust.
      align.copy(world).multiply(this.matrix.invert());
      for (let i = 0; i < n; i++) {
        this.points[i].applyMatrix4(align);
        this.prior[i].applyMatrix4(align);
      }
    }
    this.matrix.copy(world);
    this.visibleLast = true;
    const elapsed = Math.min(0.05, Math.max(0, dt));
    const steps = Math.ceil(elapsed / stepMax);
    const h = steps ? elapsed / steps : 0;
    const dy = length / (R - 1);
    const drag = Math.exp(-h * falloff);
    const speed = velocity?.length?.() || 0;
    const wind = (showcase ? 1.5 : 4.5) + speed * 0.11;
    push.set(0, 0, -1).transformDirection(world).multiplyScalar(wind);
    if (velocity) push.addScaledVector(velocity, -1.48);
    push.y -= 11.8;
    for (let sub = 0; sub < steps; sub++) {
      const decay = this.lastStep > 0 ? drag * Math.min(3, h / this.lastStep) : 0;
      this.lastStep = h;
      for (let i = 0; i < C; i++) {
        this.points[i].copy(this.rest[i]).applyMatrix4(world);
        this.prior[i].copy(this.points[i]);
      }
      for (let i = C; i < n; i++) {
        const p = this.points[i];
        delta.subVectors(p, this.prior[i]).multiplyScalar(decay);
        this.prior[i].copy(p);
        const phase = time * 7.1 - (i / C) * 1.25 + (i % C) * 0.55;
        p.add(delta).addScaledVector(push, h * h);
        p.x += Math.sin(phase) * h * h * wind;
        p.z += Math.cos(phase * 1.36) * h * h * wind;
      }
      for (let pass = 0; pass < (this.coarse ? 2 : 4); pass++) {
        for (let row = 0; row < R; row++) {
          const v = row / (R - 1),
            dx = (widthAt(v) * 1.065) / (C - 1);
          const diag = Math.hypot(dx, dy);
          for (let col = 0; col < C; col++) {
            const i = row * C + col;
            if (row > 0 && col < C - 1) this.link(i, i + 1, dx);
            if (row < R - 1) {
              this.link(i, i + C, dy);
              if (col < C - 1) this.link(i, i + C + 1, diag, 0.46);
              if (col > 0) this.link(i, i + C - 1, diag, 0.46);
            }
            if (row && col + 2 < C) this.link(i, i + 2, 2 * dx, 0.32);
          }
        }
        for (let i = C; i < n; i++) {
          const p = this.points[i],
            v = Math.floor(i / C) / (R - 1);
          local.copy(p).applyMatrix4(inverse);
          const edge = Math.abs(local.x);
          if (edge < 0.37 && local.y > -0.43) {
            local.z = Math.min(local.z, -envelope(local.y));
          }
          // Mild shape retention prevents folds inverting on a spin or when
          // the player abruptly reverses a high-speed line.
          const stiff = (showcase ? 0.0018 : 0.00052) * (1 - 0.86 * v) * Math.min(1, h * 120);
          local.x += (this.rest[i].x - local.x) * stiff;
          local.z += (this.rest[i].z - local.z) * stiff;
          p.copy(local).applyMatrix4(world);
        }
      }
    }
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < n; i++) {
      const p = this.points[i];
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
