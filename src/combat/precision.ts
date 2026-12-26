import { Vector3 } from 'three';
import { closestPointOnSegment } from '../util.js';
import { clearLine } from '../physics/orbit.ts';
import type { CollisionWorld } from '../collision.js';

type Part = {
  a: Vector3;
  b: Vector3;
  r: number;
  side?: number;
  wingIndex?: number;
  part: string;
  owner: Body;
};
type Body = {
  alive: boolean;
  flight?: { wings: { sides: { broken: number }[] } };
  armCut: number[];
  parts: Part[];
  nape: { c: Vector3; r: number };
};

const point = new Vector3();

export function exposed(part: Part | null) {
  if (!part?.owner?.alive || part.part === 'torso') return false;
  if (part.part === 'wing') return (part.owner.flight?.wings.sides[part.wingIndex ?? 0]?.broken ?? 1) <= 0;
  if (part.part === 'arm' || part.part === 'hand') return part.owner.armCut[part.side === 1 ? 1 : 0] <= 1.2;
  return part.part === 'leg' || part.part === 'ankle' || part.part === 'head' || part.part === 'neck';
}

export function bodyLabel(part: Part | null) {
  if (!part?.owner?.alive) return '';
  const side = part.side === 1 ? 'R' : 'L';
  if (part.part === 'wing') return exposed(part) ? side + ' WING' : 'DISABLED';
  if (part.part === 'hand' || part.part === 'arm') return exposed(part) ? side + ' ARM' : 'DISABLED';
  if (part.part === 'leg' || part.part === 'ankle') return side + ' LEG';
  if (part.part === 'head') return 'EYES';
  if (part.part === 'neck') return 'NECK';
  return 'TORSO';
}

// Test the animated segment again at contact. A head or hand can move
// behind cover during the wind-up. Disabled elbows no longer have a target.
export function reachable(col: CollisionWorld, pos: Vector3, part: Part, reach: number, out: Vector3) {
  if (!exposed(part)) return false;
  closestPointOnSegment(pos, part.a, part.b, out);
  return out.distanceToSquared(pos) < (part.r + reach) ** 2 && clearLine(col, pos, out);
}

// In Smart mode protect a point-blank limb strike from the distant nape
// magnet. A committed orbit always takes precedence over this proximity test.
export function pickCut(
  col: CollisionWorld,
  pos: Vector3,
  lock: Body | null,
  sight: Part | null,
  focused: boolean,
  orbiting: boolean,
  reach: number,
) {
  if (orbiting) return null;
  if (focused) return exposed(sight) ? sight : null;
  const body = lock?.alive ? lock : sight?.owner;
  if (!body?.alive) return null;
  const neckGap = pos.distanceTo(body.nape.c) - body.nape.r;
  if (neckGap <= 1.65 || neckGap > reach + 15) return null;
  let gap = Math.min(1.65, neckGap - 1.4);
  let best: Part | null = null;
  for (const part of body.parts) {
    if (!part.side || !reachable(col, pos, part, gap, point)) continue;
    const next = point.distanceTo(pos) - part.r;
    if (next < gap) {
      gap = next;
      best = part;
    }
  }
  return best;
}
