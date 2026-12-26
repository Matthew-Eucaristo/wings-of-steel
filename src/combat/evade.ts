import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

type Attacker = {
  root: { position: Vector3 };
  s: number;
  prop: { arm: number };
  height: number;
  heading: number;
  state: string;
  stateT: number;
  alive: boolean;
  evaded?: boolean;
  didStrike: boolean;
  armCut: number[];
  grabSide: number;
  leapAir: boolean;
  leapVel: Vector3;
};
type Pilot = {
  pos: Vector3;
  vel: Vector3;
  invuln: number;
  dashCD: number;
  gas: number;
  gasReload: number;
  dead: boolean;
  grabbedBy: unknown;
  execLungeT: number;
};
export const EVADE = Object.freeze({ timing: 0.225, warn: 0.48, cost: 4, cooldown: 0.5, lateral: 22 });
export const WINDUP = Object.freeze({ swipe: 0.95 * 0.48, slam: 1.15 * 0.82, reach: 1.45 * 0.42, leap: 0.45 });
const origin = new Vector3();
const delta = new Vector3();
const ray = createRayHit();
const statics = { dynamics: false };

// Test from the attacker's torso or the epicentre, never from a hand which
// can already have animated through the wall. A collapsed wall no longer blocks.
export function clearStrike(col: CollisionWorld, t: Attacker, p: Pilot, epicentre?: Vector3) {
  if (epicentre) origin.copy(epicentre);
  else {
    origin.copy(t.root.position);
    origin.y += Math.min(t.height * 0.7, Math.max(1, p.pos.y - origin.y));
  }
  delta.subVectors(p.pos, origin);
  const d = delta.length();
  return d < 0.12 || !col.raycast(origin, delta.multiplyScalar(1 / d), d - 0.06, statics, ray);
}

export function readyToEvade(p: Pilot) {
  return (
    !p.dead &&
    !p.grabbedBy &&
    p.dashCD <= 0 &&
    p.gas >= EVADE.cost &&
    !(p.gasReload > 0) &&
    p.invuln <= 0 &&
    !(p.execLungeT > 0)
  );
}

/** Time to contact with the next dangerous attack. Leap timing follows the
 * actual ballistic trajectory, not the end of the jump preparation. */
export function secondsToStrike(t: Attacker, p: Pilot) {
  if (!t.alive || t.evaded || t.didStrike) return Infinity;
  const pos = t.root.position;
  const x = p.pos.x - pos.x,
    z = p.pos.z - pos.z,
    y = p.pos.y - pos.y;
  const scale = t.s;
  if (t.state === 'leap' && t.leapAir) {
    const vx = t.leapVel.x - p.vel.x,
      vz = t.leapVel.z - p.vel.z;
    const time = (vx * x + vz * z) / Math.max(1, vx * vx + vz * vz);
    if (time <= 0 || time > EVADE.warn) return Infinity;
    const dy = y - (t.leapVel.y - p.vel.y) * time + 14 * time * time;
    const miss = (x - vx * time) ** 2 + (z - vz * time) ** 2 + dy * dy;
    return miss < (2.2 * scale + 1.8) ** 2 ? time : Infinity;
  }
  if (t.state === 'slam') {
    const ox = x - 3.4 * scale * Math.sin(t.heading),
      oz = z - 3.4 * scale * Math.cos(t.heading);
    if (ox * ox + oz * oz > (8.5 * scale) ** 2 || p.pos.y >= 6.5 * scale) return Infinity;
    return WINDUP.slam - t.stateT;
  }
  if (t.state !== 'swipe' && t.state !== 'reach') return Infinity;
  if (
    t.armCut[t.grabSide] > 1.2 ||
    y < -1 ||
    y > t.height ||
    x * x + z * z > (5.2 * scale * t.prop.arm + 1) ** 2
  )
    return Infinity;
  if (x * Math.sin(t.heading) + z * Math.cos(t.heading) < -1.2 * scale) return Infinity;
  return WINDUP[t.state] - t.stateT;
}

export function nearestStrike(col: CollisionWorld, titans: Attacker[], p: Pilot) {
  if (!readyToEvade(p)) return null;
  let attacker: Attacker | null = null;
  let seconds = Infinity;
  for (const t of titans) {
    const left = secondsToStrike(t, p);
    if (left < -0.025 || left > EVADE.warn || left >= seconds || !clearStrike(col, t, p)) continue;
    attacker = t;
    seconds = left;
  }
  return attacker ? { attacker, seconds } : null;
}

/** Evade exactly one committed attack. Unrelated strikes, boulders, walls and
 * falls still hurt. Keep forward momentum and add a lateral burst. */
export function sidestep(col: CollisionWorld, titans: Attacker[], p: Pilot, right: Vector3, side: number) {
  if (!side) return false;
  const danger = nearestStrike(col, titans, p);
  if (!danger || danger.seconds > EVADE.timing) return false;
  danger.attacker.evaded = true;
  const speed = p.vel.dot(right) * side;
  p.vel.addScaledVector(right, side * Math.max(0, EVADE.lateral - speed));
  p.vel.y = Math.max(p.vel.y, 4.8);
  p.dashCD = EVADE.cooldown;
  p.gas -= EVADE.cost;
  return true;
}
