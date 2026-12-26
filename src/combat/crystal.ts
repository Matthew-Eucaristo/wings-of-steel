import { Vector3 } from 'three';
import { Convex, createRayHit, type CollisionWorld } from '../collision.js';

export const FORGE = Object.freeze({
  warn: 1.08,
  rise: 0.336,
  delay: 0.155,
  linger: 5.12,
  radius: 1.68,
  foot: 2.9,
  height: 14,
  tip: 0.68,
  facets: 7,
  burst: 8.5,
  recoil: 20,
  fade: 0.49,
});
const up = new Vector3(0, 1, 0),
  down = new Vector3(0, -1, 0);
const origin = new Vector3(),
  delta = new Vector3(),
  ray = createRayHit();
const staticRay = { dynamics: false };
const tau = 2 * Math.PI;

/** One convex cross section for rendering, wall runs, floors and grappling.
 * The crown of the prism reflects the same dimensions as its collision hull.
 * Keep its base on the chosen surface even on a thin bridge deck. */
export function vertex(i: number, height: number, band: number, out: Vector3) {
  const a = (i * tau) / FORGE.facets;
  const radius = band === 2 ? 0 : FORGE.radius;
  return out.set(Math.sin(a) * radius, band === 2 ? height : height * band * FORGE.tip, Math.cos(a) * radius);
}
const apothem = FORGE.radius * Math.cos(Math.PI / FORGE.facets);

export function crystalHull(height: number, yaw: number) {
  const planes = [[0, -1, 0, 0]];
  for (let i = 0; i < FORGE.facets; i++) {
    const a = ((i + 0.5) * tau) / FORGE.facets;
    planes.push([Math.sin(a), 0, Math.cos(a), apothem], [0, 1, 0, 0]);
  }
  return growHull(new Convex(new Vector3(), yaw, planes, 0, { surface: 'crystal' }), height);
}

// Scale the crown around its foot. The inverse-transpose of a vertical
// scale alters the sloping plane normals as well as their distances.
export function growHull(hull: Convex, height: number) {
  const rise = height * (1 - FORGE.tip);
  const inv = 1 / Math.hypot(rise, apothem);
  hull.radius = Math.max(height, Math.hypot(height * FORGE.tip, FORGE.radius)) + 0.01;
  for (let i = 1; i < hull.planes.length; i += 2) {
    const face = hull.planes[i],
      top = hull.planes[i + 1];
    top[0] = face[0] * rise * inv;
    top[1] = apothem * inv;
    top[2] = face[2] * rise * inv;
    top[3] = height * top[1];
  }
  return hull;
}

export function surfaceAt(world: CollisionWorld, point: Vector3, normal: Vector3) {
  origin.copy(point);
  origin.y = Math.max(1, Math.min(50, origin.y + 1.1));
  const floor = world.raycast(origin, down, origin.y + 0.15, staticRay, ray);
  if (floor && !floor.collider?.platform && floor.normal.y > 0.54) {
    point.copy(floor.point);
    normal.copy(floor.normal);
    return floor.collider ?? null;
  }
  normal.copy(up);
  point.y = 0;
  return null;
}

export function spikePhase(t: number) {
  return Math.min(1, Math.max(0, t / FORGE.rise));
}
export function extension(t: number) {
  if (t < 0) return 0;
  const f = spikePhase(t);
  return f * f * (3 - 2 * f);
}
// Intersect the horizontal sweep with the cylinder, then clip the time
// interval against the moving top and fixed base. The closest horizontal
// approach may happen before the tip even reaches the pilot.
export function eruptionHits(
  col: CollisionWorld,
  base: Vector3,
  from: Vector3,
  to: Vector3,
  lo: number,
  hi: number,
  ignore?: Convex,
) {
  if (hi < lo || hi <= 0) return false;
  const dx = to.x - from.x,
    dz = to.z - from.z,
    dy = to.y - from.y;
  const x = from.x - base.x,
    z = from.z - base.z,
    y = from.y - base.y;
  const a = dx * dx + dz * dz,
    b = x * dx + z * dz,
    c = x * x + z * z - FORGE.foot ** 2;
  let start = 0,
    end = 1;
  if (a < 1e-10) {
    if (c > 0) return false;
  } else {
    const disc = b * b - a * c;
    if (disc < 0) return false;
    const d = Math.sqrt(disc);
    start = Math.max(start, (-b - d) / a);
    end = Math.min(end, (-b + d) / a);
  }
  if (dy > 0) start = Math.max(start, (-0.35 - y) / dy);
  else if (dy < 0) end = Math.min(end, (-0.35 - y) / dy);
  else if (y < -0.35) return false;
  const relative = dy - (hi - lo),
    margin = lo + 0.84 - y;
  if (relative > 0) end = Math.min(end, margin / relative);
  else if (relative < 0) start = Math.max(start, margin / relative);
  else if (margin < 0) return false;
  if (start > end) return false;
  const u = a < 1e-10 ? end : Math.max(start, Math.min(end, -b / a));
  origin.copy(base);
  origin.y += 0.24;
  delta.lerpVectors(from, to, u).sub(origin);
  const dist = delta.length();
  return (
    dist < 0.31 ||
    !col.raycast(
      origin,
      delta.multiplyScalar(1 / dist),
      dist - 0.07,
      { dynamics: false, ignoreMoving: ignore },
      ray,
    )
  );
}

export function impulse(point: Vector3, anchor: Vector3, out: Vector3) {
  const dx = point.x - anchor.x,
    dz = point.z - anchor.z,
    r = Math.hypot(dx, dz);
  return r < 0.01 ? out.set(0, 1, 0.2).normalize() : out.set(dx / r, 0.87, dz / r).normalize();
}
