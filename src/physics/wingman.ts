import { MathUtils, Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';
import { blockAt } from '../ramparts.js';

type Surface = {
  c?: Vector3;
  kind: string;
  x?: number;
  z?: number;
  y1?: number;
  r?: number;
  surface: string;
  radius?: number;
  planes?: number[][];
  rampart?: { standing: number; top: number };
  house?: { dead: boolean; top: number };
  hookable: boolean;
  platform?: unknown;
  sphere: (p: Vector3, r: number, out: Vector3) => number;
};
type Target = { alive: boolean; nape: { c: Vector3 } };
export type Pilot = {
  idx: number;
  pos: Vector3;
  vel: Vector3;
  hasAnchor: boolean;
  anchor: Vector3;
  anchorT: number;
  anchorHouse: { dead: boolean } | null;
  flight: Wingman;
};
const { clamp, damp } = MathUtils;
const nearby: Surface[] = [];
const statics = { dynamics: false };
const dir = new Vector3(),
  normal = new Vector3(),
  tow = new Vector3(),
  candidate = new Vector3();
const speed = new Vector3(),
  point = new Vector3(),
  aim = new Vector3(),
  across = new Vector3();
const ray = createRayHit();
const radius = 0.54;
// Keep contact separation below the gravitational step on fast displays.
const skin = 1e-6;
const reach = 101;
const minLength = 4;
const samples = [-0.37, 0.31];

function trace(world: CollisionWorld, a: Vector3, b: Vector3, padding = 0) {
  const len = dir.subVectors(b, a).length();
  if (len <= Math.max(0.0001, padding)) return null;
  return world.raycast(a, dir.multiplyScalar(1 / len), len - padding, statics, ray);
}
export const clearPassage = (world: CollisionWorld, a: Vector3, b: Vector3, padding = 0.06) =>
  !trace(world, a, b, padding);

// Estimate a clearance waypoint only. The face, height and lifetime of
// every actual latch come from a fresh trace against the live collision world.
function summit(c: Surface) {
  if (c.rampart) return c.rampart.top + 2.45;
  if (c.house) return c.house.top ?? c.c?.y ?? 0;
  if (c.kind === 'cyl') return c.y1;
  if (c.planes?.[2]?.[1] === 1) return c.c.y + c.planes[2][3];
  return (c.c?.y ?? 0) + (c.radius ?? 6);
}

export class Wingman {
  target: Target | null = null;
  surface: Surface | null = null;
  bank = 0;
  // Lift over a roof or roll past a trunk. Hold the choice for a short
  // arc to avoid switching sides every time the target takes a stride.
  steer = new Vector3();
  turn = 0;
  think = 0;
  drawn = 0;
  elapsed = 0;
  constructor(index: number) {
    this.reset(index);
  }
  reset(i: number) {
    this.clear();
    this.elapsed = i * 1.839;
    this.think = 0;
    this.turn = this.bank = 0;
    this.steer.set(0, 0, 0);
  }
  clear() {
    this.surface = null;
    this.target = null;
    this.drawn = 0;
  }
  release(m: Pilot, delay = 0) {
    this.clear();
    m.anchorHouse = null;
    m.hasAnchor = false;
    m.anchorT = delay;
  }
  // In flight an exposed latch will release immediately if another
  // face passes across the line. A fallen anchor must never dangle.
  live(col: CollisionWorld, m: Pilot) {
    if (!m.hasAnchor || m.anchorHouse?.dead || m.anchorT <= 0) return false;
    if (this.target) {
      if (!this.target.alive) return false;
      m.anchor.copy(this.target.nape.c);
    } else if (!this.surface || this.surface.sphere(m.anchor, 0.18, normal) <= 0) return false;
    const d = m.pos.distanceToSquared(m.anchor);
    return d < reach * reach && d > minLength * minLength && clearPassage(col, m.pos, m.anchor);
  }
  pick(col: CollisionWorld, m: Pilot, goal: Vector3, t: Target | null) {
    this.release(m, 0.17);
    const pos = m.pos;
    if (t?.alive) {
      const len = pos.distanceToSquared(t.nape.c);
      if (len > 5 * 5 && len < 68 * 68 && clearPassage(col, pos, t.nape.c)) {
        m.anchor.copy(t.nape.c);
        this.target = t;
        m.hasAnchor = true;
        m.anchorT = 0.59 + 0.15 * Math.sin(this.elapsed * 6);
        return;
      }
    }
    // Query all local roofs in the collision hash. Rank the visible
    // intersection, which can be a nearer house than the nominated one.
    col.nearby(pos, nearby);
    aim.subVectors(goal, pos).normalize();
    let best = -Infinity;
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (!c.hookable || c.platform || c.house?.dead) continue;
      const x = c.c?.x ?? c.x,
        z = c.c?.z ?? c.z;
      if (x === undefined || z === undefined) continue;
      const d2 = (x - pos.x) ** 2 + (z - pos.z) ** 2;
      if (d2 > reach * reach || d2 < 49) continue;
      const y = summit(c);
      if (y < 7 || y < pos.y - 17) continue;
      candidate.set(x, Math.min(pos.y + 31, y - 0.42), z);
      const hit = trace(col, pos, candidate, -1);
      if (
        !hit?.hookable ||
        hit.t < 8 ||
        hit.t > reach ||
        hit.point.y < pos.y - 18 ||
        !hit.collider ||
        hit.collider.platform
      )
        continue;
      const rise = hit.point.y - pos.y;
      const score =
        dir.dot(aim) * 39 + clamp(rise, -18, 20) * 1.27 - Math.abs(hit.t - 38) * 0.32 + hit.normal.y * 2;
      if (score <= best) continue;
      best = score;
      this.surface = hit.collider;
      m.anchor.copy(hit.point).addScaledVector(hit.normal, 0.045);
      m.anchorHouse = hit.collider.house ?? blockAt(hit.collider, hit.point);
    }
    nearby.length = 0;
    if (this.surface) {
      m.hasAnchor = true;
      m.anchorT = 0.84 + 0.22 * Math.cos(this.elapsed * 3.7);
    }
  }
  route(col: CollisionWorld, m: Pilot, goal: Vector3) {
    const pos = m.pos;
    const d = aim.subVectors(goal, pos).length();
    if (d < 1) {
      this.turn = 0;
      return;
    }
    aim.multiplyScalar(1 / d);
    const horizon = Math.min(d, 32);
    const hit = col.raycast(pos, aim, horizon, statics, ray);
    if (!hit?.collider) {
      this.turn = 0;
      return;
    }
    const near = hit.t;
    const c = hit.collider as Surface;
    const height = summit(c);
    const top = clamp(height + 2.65, pos.y + 2, pos.y + 36);
    const front = clamp(near - 2.6, 0, 25);
    // A trunk is often much taller than a house. Aim outside its
    // silhouette instead of climbing to the canopy on every encounter.
    if (c.kind === 'cyl' && height > pos.y + 5) {
      across.set(aim.z, 0, -aim.x).normalize();
      const rx = c.x - pos.x,
        rz = c.z - pos.z;
      const side = across.x * rx + across.z * rz;
      const sign = Math.abs(side) > 0.18 ? -Math.sign(side) : m.idx % 2 ? -1 : 1;
      this.steer
        .set(c.x, Math.max(pos.y + 1.3, Math.min(goal.y + 2, pos.y + 7)), c.z)
        .addScaledVector(across, (c.r + 3.3) * sign);
      this.steer.addScaledVector(aim, -Math.min(7, c.r + 2.9));
      this.turn = 0.24;
      return;
    }
    this.steer.copy(pos).addScaledVector(aim, front);
    this.steer.y = top;
    if (near < 3 && hit.normal.y < 0.5) this.steer.addScaledVector(hit.normal, 1.55);
    this.turn = 0.15;
  }
  advance(col: CollisionWorld, m: Pilot, goal: Vector3, target: Target | null, limit: number, dt: number) {
    this.elapsed += dt;
    this.think -= dt;
    this.turn -= dt;
    m.anchorT -= dt;
    if (this.think <= 0) {
      this.route(col, m, goal);
      this.think = 0.075;
    }
    const p = m.pos,
      v = m.vel;
    const distance = speed.subVectors(this.turn > 0 ? this.steer : goal, p).length();
    if (distance > 0.01)
      speed.multiplyScalar(
        Math.min(limit / distance, this.turn > 0 ? 4.5 : target && distance < 10 ? 6.7 : 2.74),
      );
    if (m.hasAnchor) {
      if (this.target?.alive) m.anchor.copy(this.target.nape.c);
      tow.subVectors(m.anchor, p);
      const l = tow.length();
      if (l > minLength) {
        tow.divideScalar(l);
        // Slack on the way out, fast reel on the way in.
        const draw = clamp((tow.dot(speed) + 7) / 22, 0, 1);
        speed.addScaledVector(tow, draw * Math.min(4.15, l * 0.21));
      }
    }
    speed.y += Math.sin(this.elapsed * 2.5) * 0.89;
    const force = distance < 8 && target ? 10.7 : this.turn > 0 ? 8.8 : 5.5;
    speed.clampLength(0, limit);
    const w = (v.z * speed.x - v.x * speed.z) / Math.max(49, v.length() * speed.length());
    this.bank = damp(this.bank, clamp(w * 1.87, -1, 1), 7, dt);
    v.lerp(speed, 1 - Math.exp(-force * dt));
    this.move(col, p, v, dt, 2.13);
    if (m.hasAnchor && !this.live(col, m)) this.release(m, 0.052);
    if (!m.hasAnchor && m.anchorT <= 0) this.pick(col, m, goal, target);
    this.drawn = m.hasAnchor
      ? Math.min(1, this.drawn + (dt * 165) / Math.max(minLength, p.distanceTo(m.anchor)))
      : 0;
  }
  move(col: CollisionWorld, p: Vector3, v: Vector3, dt: number, floor: number) {
    return moveAircrew(col, p, v, dt, floor);
  }
}

// Flight and the emergency sling share the same upright capsule and
// contact response. The endpoints travel less than their radius per step.
export function moveAircrew(col: CollisionWorld, p: Vector3, v: Vector3, dt: number, floor: number) {
  const sub = Math.max(1, Math.ceil((v.length() * dt) / 0.42));
  col.nearby(p, nearby);
  let grounded = false;
  for (let i = 0; i < sub; i++) {
    p.addScaledVector(v, dt / sub);
    if (p.y < floor) {
      p.y = floor;
      v.y = Math.max(0, v.y);
      grounded = true;
    }
    for (let pass = 0; pass < 3; pass++) {
      let touched = false;
      for (const s of samples) {
        point.copy(p);
        point.y += s;
        for (let j = 0; j < nearby.length; j++) {
          const c = nearby[j];
          const penetration = c.sphere(point, radius, normal);
          if (!(penetration > 0)) continue;
          touched = true;
          point.addScaledVector(normal, penetration + skin);
          p.addScaledVector(normal, penetration + skin);
          const into = v.dot(normal);
          if (into < 0) v.addScaledVector(normal, -into);
          if (normal.y > 0.5) grounded = true;
        }
      }
      if (!touched) break;
    }
  }
  nearby.length = 0;
  return grounded;
}
