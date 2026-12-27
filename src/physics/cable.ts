import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

type Plane = number[];
type Solid = {
  kind: string;
  c?: Vector3;
  x?: number;
  z?: number;
  r?: number;
  taper?: number;
  y0?: number;
  y1?: number;
  planes?: Plane[];
  cos?: number;
  sin?: number;
  rampart?: unknown;
  movingTop?: boolean;
};
type Edge = { a: Vector3; u: Vector3; length: number };
type Frame = { x: number; y: number; z: number; cos: number; sin: number; planes: Plane[] };
const axes = [new Vector3(), new Vector3()];
const testDirection = new Vector3();
const ray = createRayHit();
const statics = { dynamics: false };
const gap = 0.14,
  epsilon = 0.055;
const cache = new WeakMap<Solid, Edge[]>();

function obstruction(col: CollisionWorld, a: Vector3, b: Vector3): Solid | null {
  const d = testDirection.subVectors(b, a).length();
  if (d <= epsilon) return null;
  const hit = col.raycast(a, testDirection.multiplyScalar(1 / d), d - epsilon, statics, ray);
  return hit?.collider ?? null;
}

function frameOf(c: Solid): Frame | null {
  if (c.kind === 'convex' && c.planes?.length <= 12) {
    return { x: c.c.x, y: c.c.y, z: c.c.z, cos: c.cos, sin: c.sin, planes: c.planes };
  }
  if (c.kind !== 'cyl' || c.r < 0.24) return null;
  // A circumscribed shell keeps every chord outside a round trunk.
  const planes: Plane[] = [
    [0, 1, 0, c.y1],
    [0, -1, 0, -c.y0],
  ];
  const slope = c.taper ?? 0;
  const scale = 1 / Math.hypot(1, slope);
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI * 0.2;
    planes.push([Math.cos(angle) * scale, slope * scale, Math.sin(angle) * scale, c.r * scale]);
  }
  return { x: c.x, y: 0, z: c.z, cos: 1, sin: 0, planes };
}

function worldPoint(p: Vector3, frame: Frame) {
  return p.set(
    frame.x + p.x * frame.cos + p.z * frame.sin,
    frame.y + p.y,
    frame.z + p.z * frame.cos - p.x * frame.sin,
  );
}

// Intersect two outward-offset face planes and clip the resulting line against
// every other half-space. These are the same hulls used by the pilot capsule.
// Static edges are baked only when a rope first touches that collider.
function edgesOf(solid: Solid): Edge[] {
  const known = cache.get(solid);
  if (known) return known;
  const frame = frameOf(solid);
  const result: Edge[] = [];
  if (!frame) return result;
  const { planes: P } = frame;
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++) {
      const n = axes[0].fromArray(P[i]),
        m = axes[1].fromArray(P[j]);
      const dot = n.dot(m),
        det = 1 - dot * dot;
      if (det < 1e-5) continue;
      const f = P[i][3] + gap,
        g = P[j][3] + gap;
      const origin = new Vector3()
        .copy(n)
        .multiplyScalar((f - dot * g) / det)
        .addScaledVector(m, (g - dot * f) / det);
      const dir = new Vector3().crossVectors(n, m).normalize();
      let lo = -Infinity,
        hi = Infinity;
      for (let k = 0; k < P.length; k++) {
        if (k === i || k === j) continue;
        const [x, y, z, d] = P[k];
        const v = x * dir.x + y * dir.y + z * dir.z;
        const residual = d + gap - x * origin.x - y * origin.y - z * origin.z;
        if (Math.abs(v) < 1e-7) {
          if (residual < 0) {
            hi = -Infinity;
            break;
          }
        } else if (v > 0) hi = Math.min(hi, residual / v);
        else lo = Math.max(lo, residual / v);
      }
      if (!Number.isFinite(hi - lo) || hi - lo < 0.02) continue;
      const a = worldPoint(origin.clone().addScaledVector(dir, lo), frame);
      const b = worldPoint(origin.addScaledVector(dir, hi), frame);
      if (Math.max(a.y, b.y) < 0.16) continue;
      result.push({ a, u: b.sub(a).normalize(), length: hi - lo });
    }
  // A destroyed rampart drops its top plane. The shutter also changes height.
  if (!solid.rampart && !solid.movingTop) cache.set(solid, result);
  return result;
}

// Unfold the segments about the edge. The minimizing pin splits the two
// projections in proportion to their perpendicular distances to the edge.
const offset = new Vector3();
function slide(edge: Edge, from: Vector3, to: Vector3, out: Vector3) {
  const { a, u, length } = edge;
  const x = offset.subVectors(from, a).dot(u);
  const dx = Math.sqrt(Math.max(0, offset.lengthSq() - x * x));
  const y = offset.subVectors(to, a).dot(u);
  const dy = Math.sqrt(Math.max(0, offset.lengthSq() - y * y));
  const d = (x * dy + y * dx) / Math.max(1e-6, dx + dy);
  out.copy(a).addScaledVector(u, Math.max(0, Math.min(length, d)));
  return out.y > 0.14;
}

const nearPoint = new Vector3(),
  farPoint = new Vector3();
const startEdges: Edge[] = [],
  endEdges: Edge[] = [];
export class CablePath {
  count = 0;
  tail = 0;
  near = new Vector3();
  far = new Vector3();
  private edgeA: Edge | null = null;
  private edgeB: Edge | null = null;
  private solid: Solid | null = null;
  private nextSolid: Solid | null = null;
  clear() {
    this.tail = this.count = 0;
    this.edgeA = this.edgeB = null;
    this.solid = this.nextSolid = null;
  }
  // Gives the first pull direction while the true end stays pinned.
  first(tip: Vector3) {
    return this.count ? this.near : tip;
  }
  private choose(a: Edge, b: Edge | null, tip: Vector3) {
    this.edgeA = a;
    this.edgeB = b;
    this.count = b ? 2 : 1;
    this.near.copy(nearPoint);
    if (b) {
      this.far.copy(farPoint);
      this.tail = this.near.distanceTo(this.far) + this.far.distanceTo(tip);
    } else this.tail = this.near.distanceTo(tip);
  }
  private span(col: CollisionWorld, a: Edge, b: Edge, origin: Vector3, tip: Vector3) {
    if (!slide(a, origin, tip, nearPoint) || !slide(b, nearPoint, tip, farPoint)) return Infinity;
    // Alternate twice for the contact heights of two adjacent corners.
    for (let i = 0; i < 2; i++) {
      if (!slide(a, origin, farPoint, nearPoint) || !slide(b, nearPoint, tip, farPoint)) return Infinity;
    }
    const d = nearPoint.distanceTo(farPoint);
    if (
      d < 0.12 ||
      obstruction(col, origin, nearPoint) ||
      obstruction(col, nearPoint, farPoint) ||
      obstruction(col, farPoint, tip)
    )
      return Infinity;
    return origin.distanceTo(nearPoint) + d + farPoint.distanceTo(tip);
  }
  // Called once per simulation tick. The pilot still collides at 180+ Hz.
  // No hidden corner can create metres of free rope or teleport the pilot.
  update(col: CollisionWorld, origin: Vector3, tip: Vector3, paid: number) {
    const solid = obstruction(col, origin, tip);
    if (!solid) {
      this.clear();
      return true;
    }
    const budget = Math.max(paid, origin.distanceTo(tip)) + 2.15;
    // Trace back from just beyond the latch to skip the face the hook
    // is embedded in. The far obstruction can be a separate building.
    const backward = farPoint
      .copy(tip)
      .lerp(origin, Math.min(0.45, 0.08 / Math.max(0.01, tip.distanceTo(origin))));
    const other = obstruction(col, backward, origin);
    const second = other || solid;
    if (
      this.count &&
      this.solid === solid &&
      this.nextSolid === second &&
      !solid.rampart &&
      !second.rampart &&
      !solid.movingTop &&
      !second.movingTop
    ) {
      // Keep the same side until a section straightens. This prevents a
      // high-speed orbit from alternating around opposite sides of a column.
      if (this.edgeB && !obstruction(col, origin, this.far)) {
        this.edgeA = this.edgeB;
        this.edgeB = null;
      }
      if (this.edgeB && !obstruction(col, this.near, tip)) this.edgeB = null;
      if (
        !this.edgeB &&
        slide(this.edgeA, origin, tip, nearPoint) &&
        !obstruction(col, origin, nearPoint) &&
        !obstruction(col, nearPoint, tip) &&
        origin.distanceTo(nearPoint) + nearPoint.distanceTo(tip) <= budget
      ) {
        this.choose(this.edgeA, null, tip);
        return true;
      }
      if (this.edgeB && this.span(col, this.edgeA, this.edgeB, origin, tip) <= budget) {
        this.choose(this.edgeA, this.edgeB, tip);
        return true;
      }
    }
    this.clear();
    this.solid = solid;
    this.nextSolid = second;
    let best = budget;
    startEdges.length = endEdges.length = 0;
    const primary = edgesOf(solid);
    for (const e of primary) {
      if (!slide(e, origin, tip, nearPoint)) continue;
      const span = origin.distanceTo(nearPoint) + tip.distanceTo(nearPoint);
      if (span > best) continue;
      const left = !obstruction(col, origin, nearPoint);
      const right = !obstruction(col, nearPoint, tip);
      if (left && right) {
        best = span;
        this.choose(e, null, tip);
      } else if (left) startEdges.push(e);
      else if (right && solid === second) endEdges.push(e);
    }
    if (this.count) return true;
    if (solid !== second) {
      for (const e of edgesOf(second)) {
        if (!slide(e, origin, tip, farPoint) || obstruction(col, farPoint, tip)) continue;
        if (origin.distanceTo(farPoint) + tip.distanceTo(farPoint) <= best) endEdges.push(e);
      }
    }
    for (const a of startEdges)
      for (const b of endEdges) {
        const span = this.span(col, a, b, origin, tip);
        if (span < best) {
          this.choose(a, b, tip);
          best = span;
        }
      }
    if (this.count) return true;
    this.clear();
    return false;
  }

  // When a pin changes, don't instantly project a moving player through
  // masonry. Any small length error gets taken up by the winch over time.
  reconcile(origin: Vector3, tip: Vector3, paid: number) {
    const length = origin.distanceTo(this.first(tip)) + this.tail;
    return Math.max(paid, length - 0.22);
  }
  // Return along the loaded path. The hook never cuts through the corner
  // as soon as the pilot releases a button.
  retract(tip: Vector3, base: Vector3, step: number) {
    while (step > 0) {
      const goal = this.count === 2 ? this.far : this.count === 1 ? this.near : base;
      const length = goal.distanceTo(tip);
      if (length > step) {
        tip.lerp(goal, step / length);
        return false;
      }
      tip.copy(goal);
      step -= length;
      if (!this.count) return true;
      this.count--;
    }
    return !this.count && tip.distanceToSquared(base) < 1e-8;
  }
}

// Keep hard corners exactly on sampled points in the existing ribbon.
// Segment-specific sag goes to zero at both pins, avoiding a diagonal
// shortcut or a loose wire drifting through the corner.
export function traceCable(points: Vector3[], base: Vector3, tip: Vector3, path: CablePath, slack: number) {
  let first = base,
    remaining = points.length - 1,
    offset = 0;
  const total = !path.count
    ? base.distanceTo(tip)
    : base.distanceTo(path.near) +
      (path.count === 2
        ? path.near.distanceTo(path.far) + path.far.distanceTo(tip)
        : path.near.distanceTo(tip));
  let distance = total;
  for (let i = 0; i <= path.count; i++) {
    const end = i === path.count ? tip : i === 0 ? path.near : path.far;
    const length = first.distanceTo(end);
    const count =
      i === path.count
        ? remaining
        : Math.max(
            1,
            Math.min(remaining - path.count + i, Math.round((remaining * length) / Math.max(0.01, distance))),
          );
    for (let j = 0; j <= count; j++) {
      const t = j / count;
      points[offset + j].lerpVectors(first, end, t);
      points[offset + j].y -= Math.sin(t * Math.PI) * Math.min(0.055, length * slack * 0.035);
    }
    first = end;
    offset += count;
    remaining -= count;
    distance -= length;
  }
  return total;
}
