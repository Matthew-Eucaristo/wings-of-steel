import { Quaternion, Vector3 } from 'three';

// Use the courier's chest frame so bank, body scale and the swing of the
// head can't pull the mitts off the line. The WebGL mesh shares these joints.
const down = new Vector3(0, -1, 0);
const axis = new Vector3(),
  point = new Vector3(),
  elbow = new Vector3(),
  along = new Vector3(),
  aim = new Vector3(),
  local = new Quaternion();
export const latch = Object.freeze(new Vector3(0, 0.209, 0.209));

export function holdLine(actor, tether, t) {
  const { chest, arms, elbows, hands } = actor;
  chest.worldToLocal(axis.copy(tether)).sub(latch);
  const span = axis.length();
  axis.divideScalar(Math.max(0.001, span));
  // When a quick turn swings a pilot behind the runner or below their
  // feet, hug both shoulder straps instead of reaching through the torso.
  const grip = Math.min(1, Math.max(0, (axis.z + 0.04) * 5), Math.max(0, (span - 0.23) * 6));
  for (let i = 0; i < 2; i++) {
    const side = 2 * i - 1,
      upper = arms[i],
      lower = elbows[i],
      hand = hands[i];
    const upperLength = lower.position.length(),
      lowerLength = hand.position.length();
    const hold = i ? 0.273 : 0.134;
    point.copy(latch).addScaledVector(axis, hold);
    point.x += side * 0.018;
    point.lerp(aim.set(side * 0.115, 0.283, 0.159), 1 - grip);
    // Wrist to centre of the closed glove. Fold both elbows away from
    // the pack to leave the scarf and chin clear.
    aim.set(-side * 0.57, 0.41 + axis.y * 0.25, 0.84).normalize();
    point.addScaledVector(aim, -0.078).sub(upper.position);
    const d = Math.min(upperLength + lowerLength - 0.001, Math.max(0.012, point.length()));
    along.copy(point).normalize();
    const x = (d * d + upperLength * upperLength - lowerLength * lowerLength) / (2 * d);
    elbow.set(side * 0.83, -0.84, 0.05 + 0.08 * Math.sin(t * 3.4 + i));
    elbow
      .addScaledVector(along, -elbow.dot(along))
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, upperLength * upperLength - x * x)))
      .addScaledVector(along, x);
    upper.quaternion.setFromUnitVectors(down, along.copy(elbow).normalize());
    local.copy(upper.quaternion).invert();
    point.sub(elbow).normalize().applyQuaternion(local);
    lower.quaternion.setFromUnitVectors(down, point);
    local.copy(upper.quaternion).multiply(lower.quaternion).invert();
    hand.quaternion.setFromUnitVectors(down, aim.applyQuaternion(local));
  }
}
