import { Vector3 } from 'three';
import { createRayHit } from '../collision.js';

const origin = new Vector3(),
  normal = new Vector3(),
  direction = new Vector3();
const nearby = [],
  hit = createRayHit();
const fixed = { dynamics: false };

// The physics capsule already guarantees clearance at the upper chest.
// Trace from that point even when camera smoothing lags behind a sharp turn.
// Correct for the view frustum and the overhang of decorative eave boards.
export function protectCamera(col, pilot, eye, fp) {
  const padding = fp ? 0.135 : 0.25;
  origin.copy(pilot).y += 0.25;
  direction.subVectors(eye, origin);
  const length = direction.length();
  if (length < 0.001) return;
  direction.multiplyScalar(1 / length);
  const wall = col.raycast(origin, direction, length + padding, fixed, hit);
  if (wall) eye.copy(origin).addScaledVector(direction, Math.max(0, wall.t - padding));
  col.nearby(eye, nearby);
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      const pad = c.surface === 'roof' ? padding + 0.31 : c.house ? padding + 0.2 : padding;
      const depth = c.sphere(eye, pad, normal);
      if (depth <= 0) continue;
      eye.addScaledVector(normal, depth + 0.002);
      moved = true;
    }
    if (!moved) break;
  }
  nearby.length = 0;
}
