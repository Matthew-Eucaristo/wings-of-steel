import type { Vector3 } from 'three';

/** Short, recoverable strains. Don't change the reticle, cable tension, jump
 * height, reaction window or ability to get out of a grab. */
export const TRAUMA = Object.freeze({
  legs: { label: 'Legs · Stride', duration: 4.5 },
  chest: { label: 'Ribs · Gas use', duration: 5.5 },
  left: { label: 'Left arm · Cable', duration: 4 },
  right: { label: 'Right arm · Cable', duration: 4 },
});
export type Strain = keyof typeof TRAUMA;
const regions = Object.keys(TRAUMA) as Strain[];
export type Injuries = Record<Strain, number>;
export function healthy(): Injuries {
  return { legs: 0, chest: 0, left: 0, right: 0 };
}

// The force vector points away from the contact. A force towards the pilot's
// right shoulder came from the left. Vertical ground landings load both legs.
export function location(force: Vector3, right: Vector3, crash = false): Strain {
  if (crash && force.y > 0.6) return 'legs';
  const across = force.dot(right);
  if (Math.abs(across) < 0.53) return 'chest';
  return across > 0 ? 'left' : 'right';
}

export function bruise(injuries: Injuries, where: Strain, damage: number) {
  if (!(damage >= 9)) return;
  const magnitude = Math.min(1, 0.56 + (damage - 9) * 0.044);
  injuries[where] = Math.max(injuries[where], magnitude);
}
export function recover(injuries: Injuries, seconds: number, rate: number) {
  for (const r of regions) {
    if (injuries[r] > 0) injuries[r] = Math.max(0, injuries[r] - (seconds * rate) / TRAUMA[r].duration);
  }
}
export function strongest(injuries: Injuries) {
  let selected: Strain | null = null;
  let most = 0;
  for (const r of regions) {
    if (injuries[r] > most) {
      selected = r;
      most = injuries[r];
    }
  }
  return selected;
}
export function cableFactor(injuries: Injuries, side: number) {
  return 1 - 0.16 * (side < 0 ? injuries.left : injuries.right);
}
export function strideFactor(injuries: Injuries) {
  return 1 - 0.13 * injuries.legs;
}
export function gasFactor(injuries: Injuries) {
  return 1 + 0.12 * injuries.chest;
}
