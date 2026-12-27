import { MathUtils, Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';
import { clearPassage, moveAircrew } from '../physics/wingman.ts';

export const LINE = Object.freeze({
  reach: 55,
  limit: 76,
  aim: 0.945,
  launch: 160,
  dock: 2.55,
  pull: 46,
  reset: 0.35,
});
export type Hitch = 'idle' | 'fire' | 'lift' | 'catch' | 'drop';
export type Pilot = { pos: Vector3; vel: Vector3; dead: boolean; grabbedBy?: unknown };
type View = { camera: { position: Vector3 }; forward: Vector3 };
const heading = new Vector3(),
  target = new Vector3(),
  from = new Vector3(),
  aim = new Vector3();
const hand = new Vector3();
const normal = new Vector3();
const up = new Vector3(0, 1, 0);
const hit = createRayHit();
const solids = { dynamics: false };
const halfHeight = 0.91;
const grip = 0.43;
const step = 1 / 120;
const { clamp } = MathUtils;
const anchor = (p: Pilot) => from.copy(p.pos).addScaledVector(up, 0.13);

export function canShoot(col: CollisionWorld, p: Pilot, cam: View, point: Vector3) {
  if (p.dead || p.grabbedBy || p.pos.distanceToSquared(point) > LINE.reach * LINE.reach) return false;
  aim.subVectors(point, cam.camera.position);
  if (aim.dot(cam.forward) < LINE.aim * aim.length()) return false;
  return clearPassage(col, anchor(p), point);
}

// Before the latch, the runner still belongs to their roof. Once the line
// goes taut we keep the real capsule alive, including after a snag. Never
// teleport a dropped runner back across a street or onto a collapsed roof.
export class RescueCable {
  state: Hitch = 'idle';
  elapsed = 0;
  paid = 0;
  cooldown = 0;
  lift = 0;
  body = new Vector3();
  vel = new Vector3();
  direction = new Vector3();
  get pulling() {
    return this.state === 'lift' || this.state === 'fire';
  }
  get displaced() {
    return this.state === 'lift' || this.state === 'drop' || this.state === 'catch';
  }
  reset() {
    this.state = 'idle';
    this.cooldown = this.paid = this.elapsed = this.lift = 0;
    this.vel.set(0, 0, 0);
  }
  shoot(p: Pilot, point: Vector3) {
    if (this.engaged || this.cooldown > 0) return false;
    this.direction.subVectors(point, anchor(p)).normalize();
    const falling = this.displaced;
    this.elapsed = this.paid = 0;
    if (falling) {
      // Fire straight back at the same harness. Keep integrating its fall.
      this.state = 'catch';
    } else this.state = 'fire';
    return true;
  }
  release() {
    this.state = this.displaced ? 'drop' : 'idle';
    this.cooldown = LINE.reset;
    this.elapsed = this.paid = 0;
  }
  get engaged() {
    return this.pulling || this.state === 'catch';
  }
  // Record the position for the fallback ring, marker and subsequent shots.
  mark(point: Vector3) {
    point.copy(this.body).y += grip;
  }
  tick(col: CollisionWorld, p: Pilot, point: Vector3, dt: number, cut = false) {
    let event: '' | 'snap' | 'meet' | 'latch' = '';
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.state === 'idle' || dt <= 0) return event;
    const n = Math.max(1, Math.ceil(dt / step)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = anchor(p);
      this.elapsed += h;
      if (this.engaged) {
        const distance = a.distanceTo(point);
        if (
          cut ||
          p.grabbedBy ||
          p.dead ||
          distance > LINE.limit ||
          this.elapsed > 3.65 ||
          !clearPassage(col, a, point)
        ) {
          this.release();
          event = 'snap';
          if (!this.displaced) return event;
        } else if (distance <= LINE.dock && this.state === 'lift') {
          this.reset();
          return 'meet';
        } else if (this.state === 'fire' || this.state === 'catch') {
          this.paid += LINE.launch * h;
          if (this.paid >= distance) {
            if (this.state === 'fire') {
              this.body.copy(point).y -= 0.74;
              this.vel.set(0, 0, 0);
            }
            this.lift = 0.255;
            this.state = 'lift';
            event = 'latch';
          }
        }
      }
      if (this.state === 'lift') {
        const d = heading.subVectors(a, this.body).length();
        heading.multiplyScalar(1 / Math.max(0.001, d));
        const speed = clamp((d - 1.35) * 6, 9, LINE.pull);
        target.copy(heading).multiplyScalar(speed);
        // The pilot may already be passing the roof at full speed. Match
        // travel before closing the distance, then ease into the short sling.
        target.addScaledVector(p.vel, 0.95);
        if (this.lift > 0) {
          target.y = Math.max(target.y, (13 * this.lift) / 0.255 + 5);
          this.lift = Math.max(0, this.lift - h);
        }
        this.vel.lerp(target, 1 - Math.exp(-18 * h)).clampLength(0, 103);
      } else if (this.displaced) {
        this.vel.multiplyScalar(Math.exp(-2.15 * h));
        this.vel.y = Math.max(-26, this.vel.y - 32 * h);
      }
      if (this.displaced) {
        const grounded = moveAircrew(col, this.body, this.vel, h, halfHeight);
        if (grounded && this.state !== 'lift') {
          this.vel.x *= Math.exp(-12 * h);
          this.vel.z *= Math.exp(-12 * h);
        }
        this.mark(point);
      }
    }
    return event;
  }
}

// Body position is the upright capsule centre. Suspended knees tuck just
// above the bottom cap. The yaw is derived from flight, never camera input.
export class ShortSling {
  body = new Vector3();
  vel = new Vector3();
  last = new Vector3();
  lastVelocity = new Vector3();
  direction = new Vector3(0, 0, 1);
  lean = 0;
  bank = 0;
  active = false;
  grounded = false;
  reset() {
    this.active = false;
    this.lean = this.bank = 0;
    this.grounded = false;
  }
  attach(p: Pilot, start: Vector3) {
    this.active = true;
    this.body.copy(start);
    this.vel.copy(p.vel);
    this.last.copy(p.pos);
    this.lastVelocity.copy(p.vel);
    this.direction.set(p.vel.x, 0, p.vel.z);
    if (this.direction.lengthSq() < 0.02) this.direction.subVectors(p.pos, start).setY(0);
    if (this.direction.lengthSq() < 0.02) this.direction.set(0, 0, 1);
    this.direction.normalize();
  }
  step(col: CollisionWorld, p: Pilot, dt: number) {
    if (!this.active || dt <= 0) return;
    const jump = this.last.distanceToSquared(p.pos) > Math.pow(6 + dt * 180, 2);
    if (jump) this.attach(p, p.pos);
    const n = Math.max(1, Math.ceil(dt / step)),
      h = dt / n;
    let grounded = false;
    for (let i = 0; i < n; i++) {
      const pilot = hand.lerpVectors(this.last, p.pos, (i + 1) / n);
      const speed = Math.hypot(p.vel.x, p.vel.z);
      if (speed > 2.2) {
        heading.set(p.vel.x / speed, 0, p.vel.z / speed);
        const delta = Math.atan2(
          heading.x * this.direction.z - heading.z * this.direction.x,
          heading.dot(this.direction),
        );
        this.direction.applyAxisAngle(up, delta * (1 - Math.exp(-9 * h)));
      }
      // A compact, damped pendulum. At speed drag draws the feet aft,
      // centrifugal acceleration pulls them outside a turn. Ground contacts
      // shorten the sling instead of pushing the passenger below the deck.
      const length = clamp(0.67 + speed * 0.045, 0.67, 2.22);
      target.copy(pilot).addScaledVector(this.direction, -length);
      target.y -= 1.64 - length * 0.24;
      heading.subVectors(target, this.body).multiplyScalar(94);
      heading.addScaledVector(this.vel, -15).addScaledVector(p.vel, 15);
      this.vel.addScaledVector(heading, h).clampLength(0, 148);
      grounded = moveAircrew(col, this.body, this.vel, h, halfHeight);
      // If a parapet splits the pair, reel to the near side of the
      // obstruction before it can sweep the sling through a solid wall.
      const d = heading.subVectors(this.body, pilot).length();
      if (d > 0.01) {
        heading.multiplyScalar(1 / d);
        const block = col.raycast(pilot, heading, d, solids, hit);
        const maxSpan = block ? Math.max(0.05, block.t - 0.56) : 3.12;
        if (d > maxSpan) {
          this.body.copy(pilot).addScaledVector(heading, maxSpan);
          normal.subVectors(this.vel, p.vel);
          this.vel.addScaledVector(heading, -Math.max(0, normal.dot(heading)));
          grounded = moveAircrew(col, this.body, this.vel, 0, halfHeight) || grounded;
        }
      }
    }
    const side =
      (p.vel.x - this.lastVelocity.x) * this.direction.z - (p.vel.z - this.lastVelocity.z) * this.direction.x;
    this.bank = MathUtils.damp(this.bank, clamp(-side / (dt * 125), -0.36, 0.36), 8, dt);
    this.lean = MathUtils.damp(
      this.lean,
      clamp((this.vel.y - p.vel.y) * 0.02 - 0.006 * p.vel.length(), -0.32, 0.22),
      6,
      dt,
    );
    this.grounded = grounded;
    this.last.copy(p.pos);
    this.lastVelocity.copy(p.vel);
  }
}
