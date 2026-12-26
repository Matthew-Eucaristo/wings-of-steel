import { napeHealth, napeArmor } from '../combat/vitals.js';
// Shared validation for the browser and local relay. No Three.js dependency.
const COLORS = ['skinTone', 'eyeColor', 'hairColor', 'scarfColor', 'jacketColor', 'bladeAura'];
const STYLES = ['expression', 'accessory', 'hairStyle', 'capeStyle', 'pantsTheme', 'rigFinish', 'crest'];
export const MAX_SCOUTS = 8;
export const HUNT = Object.freeze(
  [
    { x: -12, z: 26, type: 'normal', height: 13 },
    { x: 11, z: 35, type: 'sprinter', height: 9 },
    { x: 0, z: 68, type: 'tank', height: 18 },
    { x: 0, z: 96, type: 'armored', height: 20 },
    { x: 0, z: 120, type: 'crawler', height: 8 },
  ].map((t) => ({ ...t, hp: napeHealth(t.type), armor: napeArmor(t.type) })),
);

export function roomName(value) {
  if (typeof value !== 'string') return '';
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9_-]{1,24}$/.test(code) ? code : '';
}
export function callsign(value) {
  if (typeof value !== 'string') return 'Scout';
  return (
    value
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .slice(0, 16) || 'Scout'
  );
}
export function appearance(data) {
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const key of COLORS)
    if (typeof data[key] === 'string' && /^#[0-9a-f]{6}$/i.test(data[key])) out[key] = data[key];
  for (const key of STYLES)
    if (typeof data[key] === 'string' && /^[a-z0-9_-]{1,20}$/i.test(data[key])) out[key] = data[key];
  return out;
}
export function vector(value, length = 3, max = 4096) {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((n) => Number.isFinite(n) && Math.abs(n) <= max)
  );
}
export function validState(msg) {
  if (!vector(msg.p) || !vector(msg.v, 3, 500) || !vector(msg.q, 4, 1.01)) return false;
  const len = Math.hypot(...msg.q);
  return (
    len > 0.85 &&
    len < 1.15 &&
    (msg.h == null || vector(msg.h)) &&
    Number.isFinite(msg.sl) &&
    msg.sl >= -1 &&
    msg.sl <= 1
  );
}
export const PVP_DAMAGE = { pistol: 26, blade: 42, spear: 55, cannon: 50 };
export function validWeapon(weapon) {
  return typeof weapon === 'string' && Object.hasOwn(PVP_DAMAGE, weapon);
}
export function validScout(id) {
  return typeof id === 'string' && /^s[0-9]{1,12}$/.test(id);
}

// Return the nearest hit on a finite ray. Limiting the ray to the closest
// solid wall prevents shots passing through a roof to an opponent behind it.
export function rayPeer(peers, from, dir, maxDistance, radius = 1.12) {
  let target = null;
  let best = maxDistance;
  for (const peer of peers.values()) {
    if (!peer.ready || peer.dead) continue;
    const x = peer.pos.x - from.x,
      y = peer.pos.y - from.y,
      z = peer.pos.z - from.z;
    const along = x * dir.x + y * dir.y + z * dir.z;
    if (along < 0 || along > maxDistance + radius) continue;
    const disc = radius * radius - (x * x + y * y + z * z - along * along);
    if (disc < 0) continue;
    const t = Math.max(0, along - Math.sqrt(disc));
    if (t < best) {
      best = t;
      target = peer;
    }
  }
  return target ? { peer: target, distance: best } : null;
}
