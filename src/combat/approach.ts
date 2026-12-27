// An execution marker is a promise that the flight time covers the gap.
// The harness supplies travel. Damage still depends on momentum on entry.
import type { Vector3 } from 'three';
import { CLOSE, edgeRange } from './contact.ts';

type Target = {
  s: number;
  nape: { c: Vector3; r: number };
  runner?: { velocity: Vector3 };
  heading: number;
  speed: number;
};

export const LUNGE = Object.freeze({
  duration: 0.34,
  minDuration: 0.14,
  minSpeed: 36,
  impulse: 8,
  assist: 10,
  bladeLength: 1.32,
  effectiveTime: 0.302,
});

export function lungeSpeed(speed: number, bonus: number) {
  return Math.max(LUNGE.minSpeed, speed + LUNGE.impulse) + bonus / LUNGE.effectiveTime;
}

export function lungeReach(
  target: Target,
  from: Vector3,
  velocity: Vector3,
  blade: number,
  bonus: number,
  limit: number,
) {
  // A trackside runner can outrun a ground-relative strike. The two
  // bodies share the carrier velocity during the lunge. This is the same
  // closing-speed budget used for launch and damage in the moving frame.
  if (target.runner) {
    const relative = target.runner.velocity.distanceTo(velocity);
    return Math.min(
      limit,
      edgeRange(target.s) + (lungeSpeed(relative, bonus) + CLOSE.impulse) * LUNGE.effectiveTime,
    );
  }
  const { x, y, z } = target.nape.c;
  const dx = x - from.x,
    dy = y - from.y,
    dz = z - from.z;
  const distance = Math.max(0.001, Math.hypot(dx, dy, dz));
  const projected = (velocity.x * dx + velocity.y * dy + velocity.z * dz) / distance;
  const speed = velocity.length();
  const loss = Math.max(0, speed - projected) * 0.056;
  const receding =
    Math.max(0, (Math.sin(target.heading) * dx + Math.cos(target.heading) * dz) / distance) * target.speed;
  const travel = (lungeSpeed(speed, bonus) - receding) * LUNGE.effectiveTime - loss;
  return Math.min(limit, blade * LUNGE.bladeLength + target.nape.r + Math.max(0, travel - 0.41));
}

// A sprint can turn sharply at range. Close to an airborne pilot, its feet
// have to plant and the shoulders lag. A committed swipe or reach slows the turn further.
// The AI never reads an assist or camera preference.
export function trackingRate(
  rate: number,
  distance: number,
  scale: number,
  heightAbove: number,
  phase: string,
  error: number,
) {
  const high = Math.min(1, Math.max(0, (heightAbove - 3 * scale) / (3.2 * scale)));
  const near = Math.min(1, Math.max(0, (23 * scale + 3 - distance) / (8 * scale)));
  const turning = phase === 'swipe' || phase === 'reach';
  const back = Math.max(0, -Math.cos(error));
  const limit = Math.min(rate, turning ? 1.02 : 1.39);
  return (rate + (limit - rate) * high * near) * (1 - 0.32 * back * near);
}
