import * as THREE from 'three';
import { createRayHit } from '../collision.js';

const up = new THREE.Vector3(0, 1, 0);
const down = new THREE.Vector3(0, -1, 0);
const air = new THREE.Vector3();
const inward = new THREE.Vector3();
const hit = createRayHit();
const staticOnly = { dynamics: false };
const normal = new THREE.Vector3();

type Cable = {
  state: string;
  owner: unknown;
  target: THREE.Vector3;
  path?: { count: number; near: THREE.Vector3 };
};
const pivotOf = (h: Cable) => (h.path?.count ? h.path.near : h.target);
type Surface = { sphere: (p: THREE.Vector3, r: number, n: THREE.Vector3) => number };
type World = {
  raycast: (
    p: THREE.Vector3,
    d: THREE.Vector3,
    length: number,
    options: object,
    out: ReturnType<typeof createRayHit>,
  ) => ReturnType<typeof createRayHit> | null;
  nearby: (p: THREE.Vector3, out: Surface[]) => Surface[];
};

const candidates: Surface[] = [];

// The space above the scout, the lip itself and the space for the capsule
// beyond the lip must all be clear. Probe from above so a shallow overhang
// doesn't turn into a false positive for a tall, unbroken wall.
export interface Vault {
  normal: THREE.Vector3;
  edge: number | null;
  lift: number;
  lip: number;
}

export function vaultState(): Vault {
  return { normal: new THREE.Vector3(), edge: null, lift: 0, lip: 0 };
}
export function probeLedge(
  col: World,
  pos: THREE.Vector3,
  outward: THREE.Vector3,
  radius: number,
  reach: number,
  result: Vault,
) {
  inward.copy(outward).negate().setY(0).normalize();
  // A deep cornice can hide the roof from a straight vertical probe. Test
  // short outward offsets and reject anything beyond a single kick's reach.
  const extra = reach > 2 ? 1.87 : 0.14;
  let space = 0,
    offset = 0;
  for (let x = 0.08; x < extra; x += 0.41) {
    air.copy(pos).addScaledVector(outward, x);
    const ceiling = col.raycast(air, up, reach + 2.25, staticOnly, hit);
    space = ceiling ? ceiling.t - 0.54 : reach + 1.56;
    offset = x;
    if (space >= reach + 1.3) break;
  }
  if (space < 1.45) return false;
  air.copy(pos).addScaledVector(inward, 1.35);
  air.y += space;
  const top = col.raycast(air, down, space + 0.66, staticOnly, hit);
  if (!top || top.normal.y < 0.67) return false;
  const rise = space - top.t;
  if (rise > reach || rise < -0.63 || space - rise < 1.32) return false;
  air.y = pos.y + rise + 1.25;
  col.nearby(air, candidates);
  for (const collider of candidates) {
    if (collider.sphere(air, radius + 0.03, normal) > 0) return false;
  }
  result.lift = rise;
  result.lip = pos.y + rise;
  result.edge = offset > 0.1 ? pos.dot(outward) + offset + radius + 0.24 : null;
  result.normal.copy(outward);
  return true;
}

export function steerVault(pos: THREE.Vector3, v: THREE.Vector3, vault: Vault, dt: number, gravity: number) {
  const n = vault.normal;
  const away = v.dot(n);
  const slide = (vault.edge ?? 0) - vault.normal.dot(pos);
  const popping = vault.edge !== null && pos.y < vault.lip + 0.97;
  const side = popping ? Math.min(13, slide / dt) : -10;
  if (popping && slide > 0.09 && pos.y < vault.lip - 0.45) {
    // Prevent the head from meeting the underside before clearing the trim.
    v.y = Math.max(-1, Math.min(v.y, Math.max(0, (vault.lip - pos.y - 3.08) * 4.5)));
  } else if (popping && pos.y < vault.lip + 0.97) {
    v.y = Math.max(v.y, Math.sqrt(Math.max(1, 2 * gravity * (vault.lip + 1.56 - pos.y))));
  }
  // Preserve tangential motion and normal collision resolution throughout.
  if (popping || away > side) v.addScaledVector(n, side - away);
}

export function nearCable(cables: Cable[], pos: THREE.Vector3) {
  return cables.some((h) => h.state === 'attached' && !h.owner && pivotOf(h).distanceToSquared(pos) < 6.4 ** 2);
}

// Treat the takeoff as a ballistic jump, so the capsule still collides every
// substep, and fast upward motion or a lateral wall run isn't thrown away.
export function vaultVelocity(
  v: THREE.Vector3,
  rise: number,
  gravity: number,
  outward: THREE.Vector3,
  winched: boolean,
) {
  const vy = Math.sqrt(2 * gravity * (Math.max(0, rise) + 1.74));
  v.y = Math.max(v.y, vy + 1.35);
  const thrust = winched ? 7.8 : 5.5;
  const into = -v.dot(outward);
  if (into < thrust) v.addScaledVector(outward, into - thrust);
}

// A commanded approach into the wall with a solid cable close by becomes
// a climb. Keep part of the impact for feedback and risky high-speed runs.
export function wallCatch(
  cables: Cable[],
  pos: THREE.Vector3,
  forward: THREE.Vector3,
  n: THREE.Vector3,
  speed: number,
) {
  if (speed < 13 || Math.abs(n.y) > 0.24 || forward.dot(n) > -0.66) return 0;
  const linked = cables.some((c) => {
    if (c.state !== 'attached' || c.owner) return false;
    const target = pivotOf(c);
    return (
      target.y >= pos.y - 0.15 &&
      target.y - pos.y < 21 &&
      (target.x - pos.x) ** 2 + (target.z - pos.z) ** 2 < 12 ** 2
    );
  });
  if (!linked) return 0;
  return Math.min(52, speed * 0.72);
}

// Keep a useful high anchor during the last approach. A steep cable points
// nearly perpendicular to horizontal input, which looks like a stale anchor
// to a directional score even as it's lifting the scout up the wall.
export function supportingAnchor(h: Cable, pos: THREE.Vector3, forward: THREE.Vector3) {
  const target = pivotOf(h);
  if (h.owner || h.state !== 'attached' || target.y <= pos.y + 0.7) return false;
  const dx = target.x - pos.x,
    dz = target.z - pos.z;
  return dx * dx + dz * dz < 11 * 11 && dx * forward.x + dz * forward.z >= -1.5;
}
