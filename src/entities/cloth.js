import * as T from 'three';

const delta = new T.Vector3();
const origin = new T.Vector3();
const previous = new T.Vector3();
const push = new T.Vector3();
const inverse = new T.Matrix4();
const angular = new T.Quaternion(),
  pose = new T.Quaternion(),
  last = new T.Quaternion();
const velocityDelta = new T.Vector3();
const still = new T.Vector3();
const down = new T.Vector3(0, -1, 0);
const windLocal = new T.Vector3();
const stepMax = 1 / 100;
const falloff = 5.65;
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
    // Integrate in shoulder space. Large translations and an uncapped
    // camera turn should never be injected as displacement at one seam.
    this.nodes = [];
    this.points = [];
    this.lastVelocity = new T.Vector3();
    this.links = [];
    this.fraction = [];
    this.dy = length / (this.rows - 1);
    this.prior = [];
    this.matrix = new T.Matrix4();
    this.rest = [];
    this.geometry = new T.PlaneGeometry(0.62, length, this.columns - 1, this.rows - 1);
    this.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.columns * this.rows; i++) {
      this.nodes.push(new T.Vector3());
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
    for (let j = 0; j < this.rows; j++) {
      const f = j / (this.rows - 1);
      const dx = (widthAt(f) * 1.065) / (this.columns - 1);
      this.fraction.push(f);
      this.links.push({ dx, diag: Math.hypot(dx, this.dy) });
    }
    this.visibleLast = false;
  }
  link(i, j, rest, weight = 1) {
    const a = this.nodes[i],
      b = this.nodes[j];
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
    const restart = reset || teleport || !this.visibleLast;
    const elapsed = Math.min(0.05, Math.max(0, dt));
    const steps = Math.ceil(elapsed / stepMax);
    const h = steps ? elapsed / steps : 0;
    if (restart) {
      for (let i = 0; i < n; i++) {
        this.nodes[i].copy(this.rest[i]);
        this.prior[i].copy(this.rest[i]);
      }
      this.lastStep = 0;
    }
    const speed = velocity?.length?.() || 0;
    const wind = (showcase ? 1.5 : 3.2) + speed * 0.17;
    pose.setFromRotationMatrix(inverse);
    push.copy(down).applyQuaternion(pose).multiplyScalar(11.8);
    push.z -= wind;
    const travel = velocity || still;
    if (!showcase) {
      windLocal.copy(travel).applyQuaternion(pose).multiplyScalar(-1.55);
      // Avoid pushing the upper seam forward through the harness on a dive.
      windLocal.z = Math.min(0, windLocal.z);
      push.add(windLocal);
    }
    let turn = 0,
      roll = 0;
    if (!showcase && !restart && elapsed > 0) {
      last.setFromRotationMatrix(this.matrix);
      angular.multiplyQuaternions(pose, last).normalize();
      const rate = (angular.w < 0 ? -2 : 2) / elapsed;
      turn = T.MathUtils.clamp(angular.y * rate, -9, 9);
      roll = T.MathUtils.clamp(angular.z * rate, -9, 9);
      velocityDelta.subVectors(this.lastVelocity, travel).applyQuaternion(pose);
      velocityDelta.multiplyScalar(0.18 / Math.max(1 / 90, elapsed)).clampLength(0, 44);
      push.add(velocityDelta);
    }
    this.lastVelocity.copy(travel);
    this.matrix.copy(world);
    this.visibleLast = true;
    const dy = this.dy;
    const drag = Math.exp(-h * (falloff + Math.min(4, speed * 0.08)));
    const passes = this.coarse ? 2 : 3;
    for (let sub = 0; sub < steps; sub++) {
      const decay = this.lastStep > 0 ? drag * Math.min(3, h / this.lastStep) : 0;
      this.lastStep = h;
      for (let i = C; i < n; i++) {
        const p = this.nodes[i];
        delta.subVectors(p, this.prior[i]).multiplyScalar(decay);
        this.prior[i].copy(p);
        const phase = time * 7.1 - (i / C) * 1.25 + (i % C) * 0.55;
        const edge = (i % C) / (C - 1) - 0.5;
        p.add(delta).addScaledVector(push, h * h);
        p.x += (Math.sin(phase) * wind - 0.97 * turn + 0.67 * roll) * h * h;
        p.z += Math.cos(phase * 1.36) * h * h * wind;
        p.y += (roll * edge * 2.5 + Math.sin(phase * 0.7) * wind * 0.44) * h * h;
      }
      for (let pass = 0; pass < passes; pass++) {
        for (let row = 0; row < R; row++) {
          const { dx, diag } = this.links[row];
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
        for (let row = 1; row < R; row++) {
          const v = this.fraction[row];
          const stiff = (showcase ? 0.0018 : 0.00078) * (1 - 0.78 * v) * Math.min(1, h * 120);
          const maxSwing = v * 0.6;
          for (let col = 0; col < C; col++) {
            const i = row * C + col;
            const p = this.nodes[i],
              rest = this.rest[i];
            p.x = rest.x + T.MathUtils.clamp((p.x - rest.x) * (1 - stiff), -maxSwing, maxSwing);
            p.y = Math.min(p.y, 0.5 + v * 0.26);
            p.z += (rest.z - p.z) * stiff;
            // Pressure at the waist is continuous, including near the
            // corners of the gas tanks. The tail can lift on a fast dive.
            p.z = Math.min(p.z, -envelope(p.y));
            // Tether each row directly to its corresponding shoulder knot.
            // This bounds stretch after a large impulse even at low rates.
            const anchor = this.nodes[col],
              limit = length * v * 1.028;
            delta.subVectors(p, anchor);
            if (delta.lengthSq() > limit * limit) {
              p.copy(anchor).addScaledVector(delta, limit / delta.length());
              p.z = Math.min(p.z, -envelope(p.y));
            }
          }
        }
      }
    }
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < n; i++) {
      const p = this.points[i].copy(this.nodes[i]).applyMatrix4(world);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
