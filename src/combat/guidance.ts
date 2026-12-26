import type { Vector3 } from 'three';

export const SPEAR = Object.freeze({
  muzzleSpeed: 68,
  topSpeed: 82,
  gravity: 3.5,
  inheritance: 0.3,
  armTime: 0.14,
  fuse: 0.58,
  lifetime: 5,
});

type Target = { nape: { c: Vector3 }; heading: number; speed: number };

/** Predict in the shooter's moving frame, including the ballistic drop.
 * Four iterations converge for the in-game speed range. No allocations per shot.
 */
export function intercept(
  out: Vector3,
  from: Vector3,
  point: Vector3,
  speed: number,
  target?: Target,
  shooterVelocity?: Vector3,
) {
  const vx =
    (target ? Math.sin(target.heading) * target.speed : 0) - (shooterVelocity?.x ?? 0) * SPEAR.inheritance;
  const vy = -(shooterVelocity?.y ?? 0) * SPEAR.inheritance;
  const vz =
    (target ? Math.cos(target.heading) * target.speed : 0) - (shooterVelocity?.z ?? 0) * SPEAR.inheritance;
  let time = 0;
  for (let i = 0; i < 4; i++) {
    out.subVectors(point, from);
    out.x += vx * time;
    out.y += vy * time + 0.5 * SPEAR.gravity * time * time;
    out.z += vz * time;
    time = Math.min(SPEAR.lifetime, out.length() / speed);
  }
  return out.normalize();
}

/** A launched round follows its designated target. Free-aim shots stay free. */
export function guide(vel: Vector3, from: Vector3, target: Target | null, dt: number, scratch: Vector3) {
  if (target) {
    const speed = Math.min(SPEAR.topSpeed, vel.length() + 28 * dt);
    intercept(scratch, from, target.nape.c, speed, target);
    vel
      .normalize()
      .lerp(scratch, -Math.expm1(-10 * dt))
      .normalize()
      .multiplyScalar(speed);
  }
  vel.y -= SPEAR.gravity * dt;
}
