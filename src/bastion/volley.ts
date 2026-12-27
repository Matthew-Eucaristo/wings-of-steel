import { Vector3 } from 'three';
import { GUN, type Flight } from '../combat/ballistics.ts';

export const SIEGE_GRAVITY = 18;
const pivot = new Vector3(),
  u = new Vector3(),
  rel = new Vector3();
export const MAX_ELEVATION = 0.89;
type Target = {
  pos: Vector3;
  vel: Vector3;
  r: number;
  age: number;
  returned: boolean;
  siege?: { time: number };
};

// A hurler aims for the turntable, not a homing point on the player.
// Time, rather than a fixed angle, keeps even throws from behind the town
// legible. Motion afterwards uses the ordinary world/cover collision grid.
export function cast(velocity: Vector3, from: Vector3, end: Vector3) {
  velocity.subVectors(end, from);
  const span = Math.hypot(velocity.x, velocity.z);
  const time = Math.max(2.45, Math.min(4.15, 1.31 + span * 0.024));
  velocity.divideScalar(time);
  velocity.y += SIEGE_GRAVITY * time * 0.5;
  return time;
}

// Solve both dropping trajectories (the incoming slag and the cannonball)
// for a single firing direction. One correction per iteration converges at
// |v_in| / muzzle velocity. The rail can neither traverse backwards through
// the shield nor catch a round that has already struck the gun.
export function solution(axis: Vector3, base: Vector3, rock: Target) {
  if (!rock?.siege || rock.returned) return 0;
  pivot.copy(base);
  pivot.y += GUN.elevation;
  let t = 0;
  for (let i = 0; i < 9; i++) {
    axis.subVectors(rock.pos, pivot).addScaledVector(rock.vel, t);
    axis.y += 0.5 * (GUN.gravity - SIEGE_GRAVITY) * t * t;
    t = (axis.length() - GUN.barrel) / GUN.speed;
  }
  if (t < 0.038 || t >= GUN.lifetime || t + rock.age >= rock.siege.time - 0.018) return 0;
  axis.normalize();
  if (axis.y < Math.sin(GUN.minPitch) || axis.y > Math.sin(MAX_ELEVATION)) return 0;
  return t;
}

// A manual shot has already travelled to the first wall (or the end of
// this tick). Test only that part of the chord against the rock during
// exactly the same interval. At a 30 Hz step the relative drop differs
// from this chord by less than 2 mm.
export function fuse(start: Vector3, shot: Flight, dt: number, rock: Target) {
  if (!rock?.siege || rock.returned || dt <= 0) return false;
  rel.subVectors(start, rock.pos);
  u.subVectors(shot.pos, start).addScaledVector(rock.vel, -dt);
  u.y += SIEGE_GRAVITY * 0.5 * dt * dt;
  const lambda = Math.max(0, Math.min(1, -rel.dot(u) / Math.max(1e-12, u.lengthSq())));
  const radius = rock.r + 0.32;
  if (rel.addScaledVector(u, lambda).lengthSq() > radius * radius) return false;
  shot.pos.lerp(start, 1 - lambda);
  return true;
}
