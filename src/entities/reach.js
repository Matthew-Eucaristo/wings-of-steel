import * as T from 'three';

const forward = new T.Vector3(),
  elbow = new T.Vector3(),
  shoulder = new T.Vector3(),
  toward = new T.Vector3(),
  below = new T.Vector3(0, -1, 0);
const worldQ = new T.Quaternion(),
  parentQ = new T.Quaternion(),
  desired = new T.Quaternion();
function rotate(joint, dir, weight) {
  joint.getWorldQuaternion(worldQ);
  joint.parent.getWorldQuaternion(parentQ).invert();
  forward.copy(below).applyQuaternion(worldQ);
  desired.setFromUnitVectors(forward, dir.normalize()).multiply(worldQ).premultiply(parentQ);
  joint.quaternion.slerp(desired, weight);
  joint.updateMatrixWorld(true);
}
// Bend each elbow towards its own side. Clamping the reach at both ends
// keeps the two-link solve finite at a full extension or a bent wrist.
export function placeHand(a, i, weight, goal, tip, yaw = 0) {
  const top = a.sh[i],
    fore = a.el[i],
    wrist = a.hand[i];
  top.getWorldPosition(shoulder);
  toward.subVectors(goal, shoulder);
  const A = fore.position.length(),
    B = wrist.position.length();
  const d = T.MathUtils.clamp(toward.length(), Math.abs(A - B) + 0.001, A + B - 0.001);
  toward.normalize();
  const along = (A * A - B * B + d * d) / (2 * d);
  const x = i ? 0.72 : -0.72;
  elbow.set(Math.cos(yaw) * x - Math.sin(yaw) * 0.76, -0.45, -Math.sin(yaw) * x - Math.cos(yaw) * 0.76);
  elbow
    .addScaledVector(toward, -elbow.dot(toward))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, A * A - along * along)))
    .addScaledVector(toward, along);
  rotate(top, elbow, weight);
  fore.getWorldPosition(elbow);
  rotate(fore, elbow.subVectors(goal, elbow), weight);
  rotate(wrist, tip, weight);
}
