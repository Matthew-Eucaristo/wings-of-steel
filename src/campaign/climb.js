import { Vector3, TorusGeometry, Mesh, MeshStandardMaterial } from 'three';
import { Masonry } from '../district.js';
import { createRayHit } from '../collision.js';

const outward = new Vector3(),
  sight = new Vector3(),
  hand = new Vector3(),
  toward = new Vector3();
const ray = createRayHit(),
  statics = { dynamics: false };
const anchorY = -3.8,
  span = 9.7,
  reach = 6.3;
const sides = 4,
  eyes = [-reach, 0, reach];

// The eyelets are part of the tower frame. Their lower course remains
// reachable from beneath the stone cornice. Aim assistance never needs to
// put a hook through the roof and the normal cable solver still wraps it.
export function fittings() {
  const frame = new Masonry(),
    ring = new TorusGeometry(0.74, 0.135, 6, 18);
  for (let i = 0; i < sides; i++) {
    frame.basis(0, 0, (i * Math.PI) / 2);
    for (const x of eyes) {
      frame.box(x, anchorY, 7.92, 0.31, 0.28, 3.21, 0x342e30);
      frame.box(x, anchorY - 0.92, 7.82, 0.26, 0.25, 3.15, 0x413831, -0.59);
      frame.box(x, anchorY - 0.79, 6.6, 0.93, 2.55, 0.32, 0xcc9a57);
      frame.box(x, anchorY, 9.25, 0.46, 0.55, 0.8, 0xc79645);
      frame.piece(ring, x, anchorY, span, 1, 1, 1, 0xffbf53);
    }
    frame.box(0, anchorY - 0.81, span, 13.9, 0.12, 0.12, 0xb68740);
  }
  ring.dispose();
  return new Mesh(
    frame.geometry(),
    new MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.37 }),
  );
}

export function eyelets(goal) {
  const points = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI) / 2,
      s = Math.round(Math.sin(a)),
      c = Math.round(Math.cos(a));
    for (const x of eyes) {
      const normal = new Vector3(s, 0, c);
      const point = new Vector3(goal.x + c * x + span * s, goal.y - 6 + anchorY, goal.z - s * x + span * c);
      points.push({ point, goal, normal });
    }
  }
  return points;
}

export function findEye(anchors, ground, from, camera, forward, right, side, world) {
  const goal = anchors[0].goal;
  const rise = goal.y - 6 - ground.y;
  if (rise < 1.05 || ground.distanceToSquared(goal) > 89 * 89) return null;
  const d = sight.subVectors(goal, camera).length();
  if (d < 0.1) return null;
  const alignment = sight.dot(forward) / d;
  const close = ground.distanceToSquared(goal) < 28 * 28;
  if (alignment < (close ? 0.69 : 0.94)) return null;
  let best = null,
    record = Infinity;
  for (const eye of anchors) {
    const face = outward.subVectors(ground, goal).dot(eye.normal);
    if (face < 5.5) continue;
    const line = hand.subVectors(eye.point, from);
    const distance = line.length();
    if (distance < 0.55 || distance > 91) continue;
    const offset = side * toward.subVectors(eye.point, goal).dot(right);
    const score = distance - 0.48 * face - 0.15 * offset;
    if (score >= record || world.raycast(from, line.divideScalar(distance), distance - 0.12, statics, ray))
      continue;
    record = score;
    best = eye;
  }
  return best;
}

// The runner kicks off the masonry as the winch reaches its last metres.
// The release is ballistic. Input steers the kick, and collision is never
// bypassed even when approaching from under the cornice.
export function climbVelocity(eye, p, v, gravity) {
  const lip = eye.goal.y - 6;
  const n = eye.normal;
  const delta = outward.subVectors(p, eye.goal);
  const lateral = delta.dot(n);
  const dy = lip - p.y;
  if (lateral < 4 || dy > 14 || p.distanceToSquared(eye.point) > 19 * 19 || dy < -0.3) return false;
  // When both hooks land on adjacent faces the two taut lines can pin
  // the belt at the corner, about 8.4 m from the tower axis. Let the foot
  // plant on the wall and slide clear of the trim after releasing the lines.
  if (lateral < 7.35) {
    const off = Math.min(15, (8.8 - lateral) * 7);
    v.addScaledVector(n, Math.max(0, off - v.dot(n)));
    if (dy < 5 && dy > 2.4) v.y = Math.min(v.y, (dy - 2.4) * 6);
    return false;
  }
  if (dy > 6 || lateral > 13) return false;
  v.y = Math.max(v.y, Math.sqrt(2 * gravity * Math.max(1, dy + 2.75)));
  const past = delta.setY(0).normalize();
  const inward = v.dot(past);
  v.addScaledVector(past, Math.max(-20, Math.min(12, -inward - 9)));
  return true;
}
