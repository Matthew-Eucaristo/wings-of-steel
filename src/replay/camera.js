import { Vector3, MathUtils } from 'three';
import { protectCamera } from '../physics/cameraClearance.js';
import { SAMPLE_HZ } from './film.js';

const { clamp, smoothstep, lerp } = MathUtils;
export const SHOTS = ['Director', 'Chase', 'Orbit'];
const tau = Math.PI * 2;
const unwrap = (angle, reference) => angle + Math.round((reference - angle) / tau) * tau;

function around(film, time, v) {
  const { left, right, t } = film.seek(time);
  v.x = lerp(left[0], right[0], t);
  v.y = lerp(left[1], right[1], t);
  v.z = lerp(left[2], right[2], t);
  return v;
}

// Plan the move once, in unwrapped angles. Directly blending camera offsets
// through a 180-degree reversal can drive the lens right through the pilot.
// Smoothing both ways means a scrub or a single step always lands on the
// same view. None of this runs while the trial is being recorded.
function blur(values, rounds) {
  let src = values,
    dst = new Float64Array(values.length);
  const last = src.length - 1;
  for (let n = 0; n < rounds; n++) {
    for (let i = 0; i <= last; i++) {
      dst[i] =
        (src[Math.max(0, i - 2)] +
          src[Math.max(0, i - 1)] +
          src[i] +
          src[Math.min(last, i + 1)] +
          src[Math.min(last, i + 2)]) *
        0.2;
    }
    [src, dst] = [dst, src];
  }
  values.set(src);
}

export function layout(film, col) {
  const end = Math.ceil(film.duration * SAMPLE_HZ);
  const yaw = new Float64Array(end + 1);
  const cut = new Float64Array(end + 1);
  const v = new Vector3(),
    w = new Vector3();
  for (let i = 0; i <= end; i++) {
    const time = film.start + i / SAMPLE_HZ;
    around(film, time - 0.238, v).sub(around(film, time + 0.238, w));
    const last = i ? yaw[i - 1] : Math.PI;
    yaw[i] = v.x * v.x + v.z * v.z > 0.02 ? unwrap(Math.atan2(v.x, v.z), last) : last;
  }
  blur(yaw, 7);
  cut.set(yaw);
  const marks = film.marks.map((m, i) => {
    const radial = around(film, m.time, v).sub(m.point);
    const a = Math.atan2(radial.x, radial.z);
    const index = Math.round((m.time - film.start) * SAMPLE_HZ);
    const base = yaw[index];
    const arc = unwrap(a, base);
    const sign = arc > base ? -1 : 1;
    const ideal = arc + sign * 0.94;
    let angle = ideal;
    // Prefer a clear sight line on the same cheek. Test candidates over
    // the whole impact rather than flipping sides on a single blocked ray.
    if (col) {
      let best = -Infinity;
      for (const turn of [0.94, 0.67, 0.41, 1.19, 0.17, 1.42, -0.35, -0.85]) {
        const test = arc + sign * turn;
        let score = -Math.abs(test - ideal) * 0.07;
        for (const dt of [-0.145, -0.08, 0, 0.12, 0.23]) {
          around(film, m.time + dt, v);
          const distance = Math.max(5.9, 3.84 + v.distanceTo(m.point) * 0.55);
          w.copy(v).lerp(m.point, 0.39);
          w.x += distance * Math.sin(test);
          w.z += distance * Math.cos(test);
          w.y += 0.75;
          protectCamera(col, v, w, false);
          score += Math.min(4.6, w.distanceTo(v)) - 0.5 * Math.max(0, 4 - w.distanceTo(m.point));
        }
        if (score > best) {
          best = score;
          angle = test;
        }
        if (best >= 22.99) break;
      }
    }
    const prev = film.marks[i - 1]?.time ?? -Infinity;
    const next = film.marks[i + 1]?.time ?? Infinity;
    const left = Math.min(0.65, (m.time - prev) * 0.5);
    const right = Math.min(0.69, (next - m.time) * 0.5);
    const mark = { ...m, left, right };
    for (
      let j = Math.max(0, index - Math.ceil(left * SAMPLE_HZ));
      j <= Math.min(end, index + Math.ceil(right * SAMPLE_HZ));
      j++
    ) {
      const dt = film.start + j / SAMPLE_HZ - m.time;
      const weight = accent(mark, dt);
      if (weight > 0) cut[j] = lerp(yaw[j], angle, weight);
    }
    return mark;
  });
  blur(cut, 5);
  return { yaw, cut, marks };
}
function accent(m, dt) {
  const limit = dt < 0 ? m.left : m.right;
  if (limit <= 0) return dt === 0 ? 1 : 0;
  return 1 - smoothstep(Math.abs(dt), Math.min(0.195, 0.51 * limit), limit);
}

export class Chase {
  target = new Vector3();
  direction = new Vector3();
  distance = 7;
  yaw = 0;
  elevation = 0.24;
  mode = 0;

  reset(comfort, film, col) {
    this.mode = comfort ? 1 : 0;
    this.distance = 7;
    this.elevation = 0.24;
    this.plan = layout(film, col);
  }

  orbit(camera, anchor) {
    if (this.mode === 2) return;
    this.mode = 2;
    const d = this.direction.subVectors(camera.position, anchor);
    this.yaw = Math.atan2(d.x, d.z);
    this.elevation = Math.asin(clamp(d.y / Math.max(0.001, d.length()), -0.99, 0.99));
    this.distance = clamp(d.length(), 2.3, 24);
  }

  turn(x, y) {
    this.yaw -= x * 0.006;
    this.elevation = clamp(this.elevation + y * 0.005, -1.23, 1.4);
  }

  track(film, pose, time, world) {
    const pilot = pose.pilot.root.position;
    const camera = pose.camera;
    const { target, direction } = this;
    target.copy(pilot);
    target.y += 0.24;
    camera.near = 0.09;
    if (this.mode === 2) {
      camera.fov = 48;
      direction.setFromSphericalCoords(this.distance, Math.PI / 2 - this.elevation, this.yaw);
      camera.position.copy(target).add(direction);
    } else {
      const cinema = this.mode === 0;
      const path = cinema ? this.plan.cut : this.plan.yaw;
      const n = (time - film.start) * SAMPLE_HZ;
      const i = Math.min(Math.floor(n), path.length - 2);
      const yaw = lerp(path[i], path[i + 1], n - i);
      direction.set(Math.sin(yaw), 0, Math.cos(yaw));
      let weight = 0,
        separation = 0;
      for (const m of this.plan.marks) {
        const a = accent(m, time - m.time);
        if (a <= 0) continue;
        const d = pilot.distanceTo(m.point);
        weight = a * (1 - smoothstep(d, 10, 23));
        separation = d;
        target.lerp(m.point, (cinema ? 0.39 : 0.32) * weight);
        break;
      }
      const base = cinema ? 7.3 : 5.62;
      const distance = lerp(
        base,
        cinema ? Math.max(5.9, 3.84 + separation * 0.55) : Math.max(8.6, 3.5 + separation * 0.85),
        weight,
      );
      target.addScaledVector(direction, -(1 - weight) * 1.27);
      camera.fov = lerp(cinema ? 57 : 64, cinema ? 49 : 67, weight);
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.position.y += lerp(1.69, 0.58, weight);
    }
    protectCamera(world.col, pilot, camera.position, false);
    if (camera.position.y < 0.27) camera.position.y = 0.27;
    if (target.distanceToSquared(camera.position) < 0.02) target.sub(direction);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
}
