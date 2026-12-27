import { ORBIT } from '../physics/orbit.ts';
import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';

const { clamp, smoothstep } = MathUtils;
type Body = { s: number; heading: number; nape: { c: Vector3 } };

// Separate the acceleration needed to cover the old launch distance from
// the much smaller damage volume. Exiting the strike strips the extra assist.
export const CLOSE = Object.freeze({ impulse: 14, turn: 24, approach: 0.062, linger: 0.128 });
export function edgeRange(s: number) {
  return Math.min(2.9, 1.55 + 0.37 * s);
}
export function followNeck(to: Vector3, target: Body, from: Vector3, rear: number) {
  to.subVectors(target.nape.c, from);
  to.y += 0.045 * target.s;
  if (rear > ORBIT.rear) {
    to.x -= Math.sin(target.heading) * 0.87;
    to.z -= Math.cos(target.heading) * 0.87;
  }
  return to;
}
export function inFlank(rear: number, entry: number, turn: number) {
  return rear > ORBIT.rear || (entry > ORBIT.rear && rear > 0.02 && Math.cos(turn) > 0.92);
}

// Up to contact, pose the strike by remaining distance. At contact use
// simulation time so the hand holds its mark for the full hit stop.
export class CutPose {
  point = new Vector3();
  age = Infinity;
  weight = 0;
  travel = 0;
  side = 0;
  paired = false;
  edge = 0;
  reset() {
    this.age = Infinity;
    this.weight = this.travel = 0;
    this.side = 0;
    this.paired = false;
    this.edge = 0;
  }
  start(point: Vector3, side: number, paired: boolean) {
    this.reset();
    this.point.copy(point);
    this.side = side;
    this.paired = paired;
  }
  approach(p: Vector3, target: Body) {
    this.point.copy(target.nape.c);
    const rem = p.distanceTo(this.point) - edgeRange(target.s);
    this.weight = 1 - smoothstep(rem, 0.04, 5.25);
    this.travel = -0.56 * smoothstep(rem, 0, 4.2);
  }
  // Durability is spent immediately. Keep the last few inches visible
  // during hit stop, even if this is the strike that breaks the steel.
  blade(remaining: number) {
    return remaining || (this.weight > 0.45 ? this.edge : 0);
  }
  connect(point: Vector3, edge: number) {
    this.edge = edge;
    this.point.copy(point);
    this.age = 0;
    this.weight = 1;
    this.travel = 0;
  }
  tick(dt: number) {
    if (!Number.isFinite(this.age)) return;
    this.age += dt;
    const a = clamp(this.age / CLOSE.linger, 0, 1);
    this.weight = 1 - smoothstep(a, 0.04, 1);
    this.travel = 0.88 * smoothstep(a, 0, 0.9);
    if (a >= 1) this.reset();
  }
}

type Rig = { sh: Object3D[]; el: Object3D[]; hand: Object3D[]; blades: Object3D[] };
const down = new Vector3(0, -1, 0);
const axis = new Vector3(),
  aim = new Vector3(),
  pole = new Vector3(),
  elbow = new Vector3(),
  wrist = new Vector3();
const shoulderWorld = new Vector3(),
  handWorld = new Vector3(),
  local = new Vector3();
const rotation = new Quaternion(),
  arc = new Quaternion(),
  basis = new Quaternion(),
  parentInv = new Quaternion();

// Rotate a joint toward a direction in world space, preserving bind twist.
// The bounds prevent a wrist from snapping backwards on an overshoot.
function steer(node: Object3D, axis: Vector3, direction: Vector3, weight: number, limit: number) {
  if (direction.lengthSq() < 1e-8) return;
  node.parent!.getWorldQuaternion(parentInv).invert();
  local.copy(direction).normalize().applyQuaternion(parentInv);
  basis.copy(node.quaternion);
  arc.setFromUnitVectors(axis, local);
  // axis is specified in parent space, already carrying the animated pose.
  rotation.multiplyQuaternions(arc, basis);
  const angle = basis.angleTo(rotation);
  node.quaternion.slerp(rotation, weight * Math.min(1, limit / Math.max(1e-6, angle)));
  node.updateMatrixWorld(true);
}

// Analytic two-bone arm with a lateral elbow pole and wrist follow-through.
// The arm and blade lengths never change. Save the unmodified animation so
// this additive pass cannot feed back into damped joints on the next tick.
export class StrikeIK {
  saved = Array.from({ length: 6 }, () => new Quaternion());
  mask = 0;
  release(model: Rig) {
    for (let i = 0; i < 2; i++) {
      if (!(this.mask & (1 << i))) continue;
      const k = i * 3;
      model.sh[i].quaternion.copy(this.saved[k]);
      model.el[i].quaternion.copy(this.saved[k + 1]);
      model.hand[i].quaternion.copy(this.saved[k + 2]);
    }
    this.mask = 0;
  }
  save(model: Rig, i: number) {
    const k = i * 3;
    this.mask |= 1 << i;
    this.saved[k].copy(model.sh[i].quaternion);
    this.saved[k + 1].copy(model.el[i].quaternion);
    this.saved[k + 2].copy(model.hand[i].quaternion);
  }
  solve(model: Rig, contact: CutPose) {
    if (!contact?.weight) return;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      if (!contact.paired && side !== contact.side) continue;
      const upper = model.sh[i],
        lower = model.el[i],
        hand = model.hand[i];
      this.save(model,i);
      upper.getWorldPosition(shoulderWorld);
      upper.parent!.getWorldQuaternion(basis);
      pole.set(side, -0.58, -0.22).normalize().applyQuaternion(basis);
      aim.subVectors(contact.point, shoulderWorld).addScaledVector(pole, -contact.travel);
      const d = aim.length();
      if (d < 0.15) continue;
      aim.multiplyScalar(1 / d);
      pole.addScaledVector(aim, -pole.dot(aim));
      if (pole.lengthSq() < 0.0001) pole.set(0, 0, 1).cross(aim);
      pole.normalize();
      const a = lower.position.length(),
        b = hand.position.length();
      const reach = clamp(d - 0.92, a * 0.78, (a + b) * 0.996);
      const x = (a * a + reach * reach - b * b) / (2 * reach);
      const y = Math.sqrt(Math.max(0, a * a - x * x));
      elbow.copy(aim).multiplyScalar(x).addScaledVector(pole, y);
      axis.copy(down).applyQuaternion(upper.quaternion);
      steer(upper, axis, elbow, contact.weight, Math.PI);
      lower.getWorldPosition(handWorld);
      wrist.copy(shoulderWorld).addScaledVector(aim, reach).sub(handWorld);
      axis.copy(down).applyQuaternion(lower.quaternion);
      steer(lower, axis, wrist, contact.weight, 2.4);
      hand.getWorldPosition(handWorld);
      aim.subVectors(contact.point, handWorld).addScaledVector(pole, -contact.travel);
      axis.set(0, 1, 0).applyQuaternion(model.blades[i].quaternion).applyQuaternion(hand.quaternion);
      steer(hand, axis, aim, contact.weight, 2.72);
    }
  }
}

// The cockpit is an independently projected scene. Unproject the impact
// through its lens and intersect the ray with the sphere centred on the
// grip. A wrist rotation alone then brings the real tip onto that pixel.
const ray = new Vector3(),
  tip = new Vector3(),
  desired = new Vector3();
export function sightBlade(
  root: Object3D,
  sword: Object3D,
  projection: Vector3,
  tanHalfFov: number,
  aspect: number,
  weight: number,
) {
  if (weight <= 0 || projection.z >= 1 || projection.z <= -1) return;
  ray.set(projection.x * aspect * tanHalfFov, projection.y * tanHalfFov, -1).normalize();
  tip
    .set(-0.036, 0, -1)
    .multiply(sword.scale)
    .applyQuaternion(sword.quaternion)
    .add(sword.position)
    .applyQuaternion(root.quaternion);
  const grip = root.position;
  const along = ray.dot(grip);
  const disc = along * along + tip.lengthSq() - grip.lengthSq();
  if (disc < 1e-6) return;
  desired
    .copy(ray)
    .multiplyScalar(along + Math.sqrt(disc))
    .sub(grip)
    .normalize();
  arc.setFromUnitVectors(tip.normalize(), desired);
  rotation.multiplyQuaternions(arc, root.quaternion);
  root.quaternion.slerp(rotation, weight);
}
