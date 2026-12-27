import * as THREE from 'three';

// The outer waterworks have a separate deployment perimeter. Keep combatants,
// reinforcements, time trials and the map in a single world coordinate system.
export const TOWN_R = 206;
// [x, z, roof elevation]. The collision mesh and signal objectives share these anchors.
export const SIGNAL_ROOFS = [
  [-111, 490, 58],
  [98, 648, 64],
  [-77, 714, 43],
];
export const CITY = Object.freeze({ x: 0, z: 0, radius: 386 });
export const WATERWORKS = Object.freeze({ x: 0, z: 604, radius: 199 });
export const AIRYARD = Object.freeze({ x: 665, z: 0, radius: 232 });
export const SPIRE = Object.freeze({ x: -697, z: 0, radius: 235 });
export const RAILWAY = Object.freeze({ ...AIRYARD, radius: 375 });
export function sector(arena) {
  if (arena === 'spire') return SPIRE;
  if (arena === 'rail') return RAILWAY;
  if (arena === 'airyard') return AIRYARD;
  return arena === 'aqueduct' ? WATERWORKS : CITY;
}

export function confine(point, arena, inset = 0) {
  const zone = sector(arena);
  const x = point.x - zone.x,
    z = point.z - zone.z;
  const distance = Math.hypot(x, z);
  const r = zone.radius - inset;
  if (distance > r) {
    point.x = zone.x + (x * r) / distance;
    point.z = zone.z + (z * r) / distance;
  }
  return point;
}

export function returnForce(p, v, arena, dt) {
  const zone = sector(arena);
  const x = p.x - zone.x,
    z = p.z - zone.z;
  const d = Math.hypot(x, z);
  const margin = d - zone.radius;
  if (margin <= 0) return false;
  const k = ((margin * 6 + 22) * dt) / d;
  v.x -= x * k;
  v.z -= z * k;
  if (margin > 44) confine(p, arena, -44);
  return true;
}

const near = [],
  testNormal = new THREE.Vector3();
export function reinforcementSite(world, arena, point, occupied = []) {
  const seed = point.clone();
  for (let k = 0; k < 55; k++) {
    const r = 4.7 * Math.sqrt(k),
      a = 2.399963 * k;
    point.set(seed.x + r * Math.sin(a), 5, seed.z + r * Math.cos(a));
    confine(point, arena, 24);
    world.col.nearby(point, near);
    if (near.some((c) => c.sphere(point, 4.7, testNormal) > 0)) continue;
    if (occupied.some((t) => t.alive && t.root.position.distanceToSquared(point) < 121)) continue;
    return point.setY(0);
  }
  return confine(seed, arena, 24).setY(0);
}

export function inSector(position, arena) {
  const zone = sector(arena);
  const x = position.x - zone.x;
  const z = position.z - zone.z;
  return x * x + z * z <= zone.radius * zone.radius;
}
