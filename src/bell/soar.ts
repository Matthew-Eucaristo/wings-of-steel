import { MathUtils } from 'three';

// Flight takes place around the moving boiler in local coordinates.
// The flight starts at the last position on the head. The exponential
// climb quickly clears both shoulder towers before the first bank.
export interface Bearing {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  pitch: number;
}
export function soar(
  out: Bearing,
  seconds: number,
  hand: number,
  pressure: number,
  origin: Pick<Bearing, 'x' | 'y' | 'z'>,
) {
  const t = Math.max(seconds, 0);
  const unfurl = MathUtils.smootherstep(t, 0, 1.06);
  const peel = 1 - Math.exp(-1.22 * t);
  const omega = 0.49 + pressure * 0.054;
  const radius = 39 * peel;
  const u = omega * t + 0.17 * Math.sin(1.24 * t);
  const a = u + 0.36;
  out.x = hand * Math.cos(a) * radius + origin.x * (1 - peel);
  out.z = Math.sin(a) * radius + origin.z * (1 - peel);
  out.y = origin.y + (1 - Math.exp(-2.03 * t)) * (90 - origin.y) + Math.sin(t * 1.46) * 10.13;
  out.y -= unfurl * (6.31 + 4.3 * Math.sin(0.69 * t));
  out.y = Math.max(67, out.y);
  out.yaw = -hand * a;
  out.roll = hand * (0.22 * Math.sin(t * 1.86) - 0.41) * unfurl;
  out.pitch = -0.13 * Math.cos(1.46 * t);
  return out;
}
