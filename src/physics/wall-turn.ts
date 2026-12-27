import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

const up = new Vector3(0, 1, 0);
const start = new Vector3(),
  direction = new Vector3(),
  lateral = new Vector3();
const hit = createRayHit();
const staticOnly = { dynamics: false };
const sides = [1, -1] as const;
const projections = [3, 6.7, 11.4, 15] as const;
const heights = [-0.49, 0.28] as const;
const span = 5.4;
const epsilon = 0.001;

function room(col: CollisionWorld, at: Vector3, v: Vector3, length: number) {
  const h = col.raycast(at, v, length, staticOnly, hit);
  return h ? Math.max(0, h.t - 0.48) : length;
}

// Only requested by dual automatic winching when the scout has been
// pulling into the same facade with almost no horizontal progress.
// Sample the upper and lower capsule, then look along the wall in both
// directions for a corner. A kick adds velocity, never changes position.
export class WallTurn {
  wall = new Vector3();
  start = new Vector3();
  kick = new Vector3();
  deck = false;
  wait = 0;
  cooldown = 0;
  step(
    dt: number,
    col: CollisionWorld,
    p: Vector3,
    v: Vector3,
    n: Vector3,
    forward: Vector3,
    held: boolean,
    deck = false,
  ) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!held || this.cooldown > 0 || (!deck && (Math.abs(n.y) > 0.22 || n.dot(forward) > -0.62))) {
      this.wait = 0;
      return false;
    }
    // Opposed taut lines can cancel the integrator's velocity during
    // constraint projection. Use actual travel, including across a slope.
    if (
      this.wait <= 0 ||
      deck !== this.deck ||
      (!deck && n.dot(this.wall) < 0.94) ||
      Math.hypot(p.x - this.start.x, p.z - this.start.z) > 0.86 ||
      Math.abs(p.y - this.start.y) > 1.42
    ) {
      this.wait = 0;
      this.start.copy(p);
      this.deck = deck;
      if (deck) this.wall.set(0, 1, 0);
      else this.wall.copy(n).setY(0).normalize();
    }
    this.wait += dt;
    if (this.wait + epsilon < 0.44) return false;
    this.wait = 0;
    this.cooldown = 0.28;
    if (deck) {
      // Two short lines can pin the boots against the pitch of a roof.
      // Check head clearance and the first metre of the leap before unhooking.
      if (room(col, p, up, 3.2) < 2.65) return false;
      start.copy(p).y += 1.2;
      if (room(col, start, forward, 1.7) < 1.16) return false;
      this.kick.copy(forward).multiplyScalar(12.8);
      this.kick.y = 13.6;
      this.cooldown = 1.29;
      return true;
    }
    // A previous contact can linger after debris breaks or the scout
    // moves off the wall. Verify a real solid is still blocking the pilot.
    const face = col.raycast(p, direction.copy(this.wall).negate(), 1.09, staticOnly, hit);
    if (!face || face.normal.dot(this.wall) < 0.87) return false;
    lateral.crossVectors(up, this.wall);
    const baseline = room(col, p, up, 5);
    let best = -Infinity;
    for (const side of sides) {
      const sideSpeed = side * lateral.dot(v);
      const preferred = side * lateral.dot(forward);
      // A small outward component frees the boot from projecting trim.
      direction.copy(lateral).multiplyScalar(side).addScaledVector(this.wall, 0.35).normalize();
      let distance = span;
      for (const y of heights) {
        start.copy(p).y += y;
        distance = Math.min(distance, room(col, start, direction, span + 0.48));
      }
      if (distance < 4.72) continue;
      let score = preferred * 2.4 + sideSpeed * 0.26;
      // See how soon the scout can resume travel. Test the space above
      // an open end so low balconies lose to the clear side of a tower.
      for (const x of projections) {
        start.copy(p).addScaledVector(direction, x);
        const path = room(col, start, forward, 6.8);
        const sky = room(col, start, up, 5);
        score += ((path / 6.8) * 2.5 + sky * 0.074) * (1.23 - 0.045 * x);
      }
      if (score <= best) continue;
      best = score;
      this.kick.copy(direction).multiplyScalar(23);
      this.kick.y = Math.min(12.6, Math.sqrt(2 * 20.5 * Math.max(0, baseline - 0.35)));
    }
    if (best === -Infinity) return false;
    this.cooldown = 1.29;
    return true;
  }
}
