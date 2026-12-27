import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

type Prey = {
  nape: { c: Vector3; r: number };
  root: { position: Vector3 };
  s: number;
  heading: number;
  speed: number;
  flight?: { velocity: Vector3 };
  runner?: {
    velocity: Vector3;
    lift(p: Vector3): number;
    vault(p: Vector3, v: Vector3, speed: number): boolean;
  };
  alive: boolean;
  state: string;
  legCut?: number;
};

const delta = new Vector3(),
  ahead = new Vector3(),
  waypoint = new Vector3();
const hit = createRayHit();
const fixed = { dynamics: false };
const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const ORBIT = Object.freeze({
  reach: 100,
  launch: 3,
  cost: 7.5,
  linkWindow: 3.45,
  returnWindow: 1.62,
  linkRange: 100,
  rear: 0.43,
  sweet: 0.84,
  strike: 16.5,
});

// All assisted routes and all melee hits respect the same scenery.
export function clearLine(col: CollisionWorld, from: Vector3, to: Vector3, padding = 0.07) {
  const d = delta.subVectors(to, from).length();
  return d <= padding || !col.raycast(from, delta.multiplyScalar(1 / d), d - padding, fixed, hit);
}

export function rearAngle(target: Prey, p: Vector3) {
  const x = p.x - target.nape.c.x,
    z = p.z - target.nape.c.z;
  const d = Math.hypot(x, z);
  if (d < 0.05) return 0;
  return -(Math.sin(target.heading) * x + Math.cos(target.heading) * z) / d;
}

export function bladeAccess(target: Prey, p: Vector3) {
  return rearAngle(target, p) >= -0.12 || p.y - target.nape.c.y > target.s * 1.6;
}

export function flankRadius(t: Prey) {
  return limit(7.25 + t.s * 1.9, 8.8, 14);
}

// The signed tangent is screen-right looking into the tether. A/D input wins
// over both the current velocity and the shorter route around the shoulders.
export function chooseFlank(col: CollisionWorld, t: Prey, p: Vector3, v: Vector3, axis: number) {
  if (axis) return Math.sign(axis);
  const center = t.root.position;
  const dx = p.x - center.x,
    dz = p.z - center.z;
  const r = Math.max(0.01, Math.hypot(dx, dz));
  const x = dx / r,
    z = dz / r;
  const drift = v.x * z - v.z * x;
  const facing = x * Math.cos(t.heading) - z * Math.sin(t.heading);
  const first = (Math.abs(drift) > 6 ? drift : facing) < -0.01 ? -1 : 1;
  const radius = flankRadius(t);
  for (const side of [first, -first]) {
    waypoint.set(center.x + z * side * radius, t.nape.c.y + 0.97, center.z - x * side * radius);
    if (clearLine(col, t.nape.c, waypoint) && clearLine(col, p, waypoint)) return side;
  }
  return first;
}

// No transform is written by the controller. Only velocity changes here.
// The regular collision substeps handle every metre, including the final cut.
export function steerOrbit(
  t: Prey,
  p: Vector3,
  v: Vector3,
  dt: number,
  side: number,
  thrust: number,
  tight: boolean,
  comfort: boolean,
  clearance = Infinity,
) {
  const center = t.root.position;
  const dx = p.x - center.x,
    dz = p.z - center.z;
  const dist = Math.hypot(dx, dz);
  const x = dist > 0.05 ? dx / dist : Math.sin(t.heading);
  const z = dist > 0.05 ? dz / dist : Math.cos(t.heading);
  const tx = z * side,
    tz = -x * side;
  const radius = Math.min(flankRadius(t) * (tight ? 0.81 : 1), clearance);
  // Feed forward the body's travel. A sprinting target would otherwise
  // constantly slip out of reach on the far side of the orbit.
  const speed = t.speed || 0;
  const drift = t.flight?.velocity ?? t.runner?.velocity;
  const bodyX = drift?.x ?? Math.sin(t.heading) * speed,
    bodyZ = drift?.z ?? Math.cos(t.heading) * speed;
  const vx = v.x - bodyX,
    vz = v.z - bodyZ;
  const vr = vx * x + vz * z,
    vt = vx * tx + vz * tz;
  const close = limit((dist - radius) * 4.8, -21, 45 * thrust);
  // Launching from the tail car can put the pilot directly behind
  // a fast runner. Let the wire close before committing to the turn.
  const span = t.runner ? 11 : 24;
  const bank = limit((radius + span - dist) / (span - 4), 0, 1);
  const cruise = Math.min(comfort ? radius * 2.08 : radius * 3.4, (tight ? 33 : 28) * thrust);
  const desired = cruise * (t.runner ? 0.12 + 0.88 * bank : 0.26 + 0.74 * bank);
  // Polar acceleration includes centripetal force and conservation of angular
  // momentum. Damping in metres per second keeps the outward drift bounded.
  const radial = (-close - vr) * (1 - Math.exp(-12 * dt)) - ((vt * vt) / Math.max(dist, 4)) * dt;
  const tangent = (desired - vt) * (1 - Math.exp(-8.7 * dt)) + ((vr * vt) / Math.max(dist, 4)) * dt;
  const y = t.nape.c.y + Math.min(1.8, t.s * 0.7) + (t.runner?.lift(p) ?? 0) - p.y;
  const lift = (limit(y * 6.1 + (drift?.y ?? 0), -28, 35 * thrust) - v.y) * (1 - Math.exp(-13 * dt));
  const scale = Math.min(
    1,
    ((tight ? 220 : 184) * thrust * dt) / Math.max(1e-6, Math.hypot(radial, tangent, lift)),
  );
  v.x += (x * radial + tx * tangent) * scale;
  v.z += (z * radial + tz * tangent) * scale;
  v.y += lift * scale;
}

// A chain leaves a short, steerable coast between the finishing stroke
// and the next cable attachment. Test the capsule and the cable separately.
// The pilot still chooses whether, when and how to fire the second line.
const from = new Vector3(),
  to = new Vector3(),
  exitVelocity = new Vector3();
const headFrom = new Vector3(),
  headTo = new Vector3();
function openExit(col: CollisionWorld, p: Vector3, velocity: Vector3, next?: Prey) {
  // Cover the first half-second including the hook's travel and braking.
  // Probe from the pilot's feet so a low roof can actually block an arc.
  from.copy(p);
  from.y -= 0.95;
  headFrom.copy(p);
  headFrom.y += 0.74;
  for (let i = 1; i <= 3; i++) {
    const dt = i * 0.2;
    to.copy(p).addScaledVector(velocity, dt);
    to.y -= 10.25 * dt * dt + 0.95;
    if (!clearLine(col, from, to)) return false;
    from.copy(to);
    to.y += 0.95;
    headTo.copy(to);
    headTo.y += 0.74;
    if (!clearLine(col, headFrom, headTo)) return false;
    headFrom.copy(headTo);
    if (next && !clearLine(col, to, next.nape.c)) return false;
  }
  return true;
}

function chainExit(
  col: CollisionWorld,
  next: Prey,
  p: Vector3,
  v: Vector3,
  x: number,
  z: number,
  side: number,
  speed: number,
) {
  const lead = ahead.subVectors(next.nape.c, p).setY(0);
  const range = lead.length();
  if (range < 11) return 0;
  const dx = lead.x / range,
    dz = lead.z / range;
  // Preserve the cut direction when possible. The wider exit is preferred
  // unless it would carry the pilot around a corner or across a ridge.
  for (const width of [0.58, 0.27, 0]) {
    for (const sign of [side, -side]) {
      const vx = z * sign + x * 0.24,
        vz = -x * sign + z * 0.24;
      const drift = Math.sign(vx * dz - vz * dx || sign);
      const bank = drift * width;
      const travel = Math.min(speed, Math.max(21, range * 1.05)) / Math.hypot(1, bank);
      const rise = limit(12 + (next.nape.c.y - p.y) * 0.22, 10, 18);
      exitVelocity.set((dx + dz * bank) * travel, rise, (dz - dx * bank) * travel);
      if (!openExit(col, p, exitVelocity, next)) continue;
      v.copy(exitVelocity);
      return sign;
    }
  }
  return 0;
}

// Push past the shoulder on a confirmed aerial kill. A held key never earns
// another strike. A clear second line is marked for a fresh grappling input.
export function flyThrough(
  col: CollisionWorld,
  t: Prey,
  p: Vector3,
  v: Vector3,
  side: number,
  entry: number,
  perfect: boolean,
  targets?: Prey[],
) {
  const basis = delta.subVectors(p, t.nape.c).setY(0);
  if (basis.lengthSq() < 0.25) basis.set(-Math.sin(t.heading), 0, -Math.cos(t.heading));
  basis.normalize();
  const x = basis.x,
    z = basis.z;
  const choice = side || Math.sign(v.x * z - v.z * x || 1);
  const speed = limit(Math.max(entry, v.length()) * (perfect ? 1.12 : 0.91), 21, 51);
  if (perfect && targets) {
    if (t.runner?.vault(p, v, speed)) return choice;
    // The closest visible neck wins over a distant one straight ahead.
    ahead.set(z * choice + x * 0.24, 0.25, -x * choice + z * 0.24);
    const link = nextLine(col, targets, p, ahead, 0.14);
    if (link) {
      const sign = chainExit(col, link, p, v, x, z, choice, speed);
      if (sign) return sign;
    }
  }
  // Diamond cut: keep the outward component small enough to keep the
  // next body in sight while clearing the collision rig of the fallen one.
  // After the final strike a fast pilot still travels over 25 m before
  // the execution camera settles. Test that full coast at both eye and boot
  // height. If both shoulders face a facade, bank along the street.
  let canBank = false;
  for (const bank of [0.24, 1.45, 4.2]) {
    if (bank !== 0.24 && !canBank) break;
    for (const sign of [choice, -choice]) {
      exitVelocity.set(z * sign + x * bank, 0, -x * sign + z * bank).setLength(speed * 0.973);
      exitVelocity.y = perfect ? 12 : 9;
      if (bank === 0.24 && !canBank) {
        waypoint.copy(p).addScaledVector(exitVelocity, 0.22);
        canBank = clearLine(col, p, waypoint);
      }
      if (!openExit(col, p, exitVelocity)) continue;
      v.copy(exitVelocity);
      return sign;
    }
  }
  v.set(x * 3, 12, z * 3);
  return choice;
}

export function nextLine(col: CollisionWorld, ts: Prey[], p: Vector3, v: Vector3, aimWeight = 0.59) {
  let best = null,
    weight = -Infinity;
  ahead.copy(v).normalize();
  for (const t of ts) {
    if (!t.alive || t.state === 'emerge') continue;
    const d = delta.subVectors(t.nape.c, p).length();
    if (d < 3 || d > ORBIT.linkRange) continue;
    const forward = delta.dot(ahead) / d;
    // Prefer the opening created when a falling body knocks over a nearby foe.
    const prone = t.state === 'kneel' && t.legCut > 1 ? 0.18 : 0;
    const priority = forward * aimWeight - d / ORBIT.linkRange + prone;
    if (priority <= weight || !clearLine(col, p, t.nape.c)) continue;
    weight = priority;
    best = t;
  }
  return best;
}

// Probe from the moving nape toward the outside of the *next* arc. In a
// narrow street, take in line before the harness catches a roof corner.
// The capsule solver remains authoritative when no arc fits.
export function clearance(col: CollisionWorld, t: Prey, p: Vector3, v: Vector3, side: number) {
  const x = p.x - t.root.position.x,
    z = p.z - t.root.position.z;
  const d = Math.hypot(x, z);
  const radius = flankRadius(t);
  if (d > radius + 16 || d < 0.1) return radius;
  const speed = Math.abs(v.x * z - v.z * x) / d;
  const lead = limit((speed / Math.max(d, 2)) * 0.31, 0.36, 0.98);
  const start = Math.atan2(x, z);
  const root = t.root.position;
  waypoint.set(root.x, t.nape.c.y + Math.min(1.8, t.s * 0.7), root.z);
  let safe = radius;
  for (let i = 1; i <= 3; i++) {
    const a = start + side * lead * (i / 3);
    ahead.set(Math.sin(a), 0, Math.cos(a));
    const b = col.raycast(waypoint, ahead, radius + 2, fixed, hit);
    if (b) safe = Math.min(safe, b.t - 1.7);
  }
  return Math.max(limit(3.65 + t.s * 1.36, 5, 8.25), safe);
}

// The first cut kicks the pilot clear of a surviving neck. The next
// pilot input can reverse the line. Reject either kick through masonry.
export function kickAway(col: CollisionWorld, t: Prey, p: Vector3, v: Vector3, side: number) {
  const backX = -Math.sin(t.heading),
    backZ = -Math.cos(t.heading);
  const fallback = side || Math.sign(v.x * backZ - v.z * backX || 1);
  for (const sign of [fallback, -fallback]) {
    ahead.set(backX * 12 + backZ * sign * 15, 9, backZ * 12 - backX * sign * 15);
    waypoint.copy(p).addScaledVector(ahead, 0.36);
    if (!clearLine(col, p, waypoint, 0.14)) continue;
    v.copy(ahead);
    return sign;
  }
  v.set(0, 8.4, 0);
  return fallback;
}

export class AttackRun {
  target: Prey | null = null;
  side = 0;
  hook = -1;
  lockedOut = false;
  rear = 0;
  ready = false;
  sweet = false;
  // Input grace retains a cue visible immediately before a moving neck
  // turns or drops. The physical reach and line tests still run at contact.
  grace = 0;
  clearance = Infinity;
  cut = 0;
  timed = false;
  cutSide = 0;
  chosen: Prey | null = null;
  next: Prey | null = null;
  time = 0;
  chain = 0;
  best = 0;
  exit = 0;
  exitSide = 0;
  scan = 0;
  opening: Prey | null = null;
  returnT = 0;
  returning = false;
  returnSide = 0;
  crossed = false;
  sweep = false;
  perfect = false;
  perfects = 0;
  offer(t: Prey, side: number) {
    this.end();
    this.opening = t;
    this.returnT = ORBIT.returnWindow;
    this.returnSide = -side;
    this.exit = 0.49;
    this.exitSide = side;
    this.lockedOut = true;
  }
  forget() {
    this.opening = null;
    this.returnT = 0;
  }
  begin(t: Prey, hook: number, side: number) {
    this.end();
    this.returning = t === this.opening && this.returnT > 0;
    this.forget();
    this.next = null;
    this.target = t;
    this.side = side;
    this.hook = hook;
  }
  end() {
    this.returning = false;
    this.target = null;
    this.side = 0;
    this.hook = -1;
    this.rear = this.grace = 0;
    this.clearance = Infinity;
    this.ready = this.sweet = false;
  }
  land() {
    this.time = this.chain = this.scan = 0;
    this.next = null;
  }
  tick(dt: number, grounded: boolean) {
    if (this.opening) {
      this.returnT = Math.max(0, this.returnT - dt);
      if (!this.returnT || !this.opening.alive || grounded) this.forget();
    }
    this.grace = Math.max(0, this.grace - dt);
    this.exit = Math.max(0, this.exit - dt);
    this.time = Math.max(0, this.time - dt);
    this.scan -= dt;
    this.cut = Math.max(0, this.cut - dt);
    if (!this.cut) this.chosen = null;
    if (grounded || !this.time) this.land();
  }
  evaluate(p: Vector3, connected: boolean) {
    const t = this.target;
    if (!t) return;
    this.rear = rearAngle(t, p);
    const d = t.nape.c.distanceTo(p);
    const open =
      connected && this.rear > ORBIT.rear && d < ORBIT.strike && Math.abs(t.nape.c.y - p.y) < 4 + t.s;
    this.sweet = open && this.rear > ORBIT.sweet;
    if (this.sweet) this.grace = 0.094;
    this.ready = open;
  }
  attack(t: Prey) {
    this.crossed = this.returning && t === this.target && (this.ready || this.grace > 0);
    this.sweep = this.crossed;
    this.chosen = t;
    this.timed = t === this.target && (this.sweet || this.grace > 0);
    this.cutSide = t === this.target ? this.side : 0;
    this.cut = 0.39;
  }
  reward(side: number, perfect: boolean) {
    this.end();
    this.forget();
    this.chosen = this.next = null;
    this.exitSide = side;
    this.exit = 0.49;
    this.time = ORBIT.linkWindow;
    this.scan = 0;
    this.chain++;
    this.best = Math.max(this.best, this.chain);
    this.perfect = perfect;
    if (perfect) this.perfects++;
  }
}
