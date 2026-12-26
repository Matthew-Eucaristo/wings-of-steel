import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

export const GUN = Object.freeze({
  speed: 132,
  gravity: 32,
  lifetime: 2.43,
  barrel: 2.75,
  elevation: 1.26,
  reload: 1.65,
  minPitch: -0.18,
  maxPitch: 0.58,
});
const direction = new Vector3(),
  end = new Vector3(),
  start = new Vector3();
const coverOnly = { dynamics: false },
  all = { dynamics: true, inflate: 1.11 };
export type Flight = {
  pos: Vector3;
  velocity: Vector3;
  age: number;
  distance: number;
  impact: ReturnType<typeof createRayHit>;
};
export function round(): Flight {
  return { pos: new Vector3(), velocity: new Vector3(), age: 0, distance: 0, impact: createRayHit() };
}
export function launch(r: Flight, mount: Vector3, axis: Vector3) {
  r.pos.copy(mount);
  r.pos.y += GUN.elevation;
  r.velocity.copy(axis).normalize();
  r.pos.addScaledVector(r.velocity, GUN.barrel);
  r.velocity.multiplyScalar(GUN.speed);
  r.distance = r.age = 0;
  r.impact.collider = null;
  r.impact.surface = null;
  return r;
}

// The sight, projectile and battery targeting use exactly the same integration.
// Chords are at most 4.4 m long. At this step the arc departs from the chord by
// less than 5 mm even when the tab resumes after a dropped frame.
export function travel(col: CollisionWorld, r: Flight, dt: number, moving = true) {
  const until = Math.min(GUN.lifetime, r.age + dt);
  while (r.age + 1e-9 < until) {
    const h = Math.min(until - r.age, 1 / 30);
    end.copy(r.pos).addScaledVector(r.velocity, h);
    end.y -= 0.5 * GUN.gravity * h * h;
    direction.subVectors(end, r.pos);
    const d = direction.length();
    if (!d) break;
    direction.divideScalar(d);
    const hit = col.raycast(r.pos, direction, d, moving ? all : coverOnly, r.impact);
    const slice = h * (hit ? hit.t / d : 1);
    r.velocity.y -= GUN.gravity * slice;
    r.age += slice;
    if (hit) {
      r.pos.copy(hit.point);
      r.distance += hit.t;
      return true;
    }
    r.pos.copy(end);
    r.distance += d;
  }
  return false;
}

export function predict(axis: Vector3, mount: Vector3, target: Vector3, heading = 0, speed = 0) {
  const vx = Math.sin(heading) * speed,
    vz = Math.cos(heading) * speed;
  let t = 0;
  for (let i = 0; i < 6; i++) {
    axis.subVectors(target, mount);
    axis.x += vx * t;
    axis.y += 0.5 * GUN.gravity * t * t - GUN.elevation;
    axis.z += vz * t;
    t = Math.max(0, (axis.length() - GUN.barrel) / GUN.speed);
  }
  axis.normalize();
  return t;
}

// A surface impact is exactly on the plane. Bias toward the arrival side so
// a ray starting in plaster cannot escape through the back of the building.
const hit = createRayHit();
export function exposed(col: CollisionWorld, origin: Vector3, to: Vector3, normal?: Vector3) {
  start.copy(origin);
  if (normal) start.addScaledVector(normal, 0.08);
  direction.subVectors(to, start);
  const d = direction.length();
  return d < 0.08 || !col.raycast(start, direction.multiplyScalar(1 / d), d - 0.04, coverOnly, hit);
}
