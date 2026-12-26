import { MathUtils, Vector3 } from 'three';
import { AIRYARD } from '../field.js';

const { clamp, smootherstep } = MathUtils;
// Heights keep the bottom of the envelope above the fixed fleet. The
// aft line of the last berth stays clear of North Siding's vertical fin.
export const FLIGHT = Object.freeze({
  x: AIRYARD.x,
  y: 149,
  start: -153,
  end: 104,
  scale: 0.91,
  deckHeight: 15.42,
  deckCentre: 6,
  towSpeed: 61,
  towCooldown: 2.5,
});
export const SORTIES = Object.freeze([
  { station: -89, seconds: 16, escorts: [{ type: 'normal', side: 1, height: 13.5, seed: 711, wait: 6.5 }] },
  {
    station: -4,
    seconds: 19,
    escorts: [
      { type: 'sprinter', side: -1, height: 11.25, seed: 712, wait: 5.2 },
      { type: 'normal', side: 1, height: 14, seed: 12750, wait: 9.8 },
    ],
  },
  {
    station: FLIGHT.end,
    seconds: 23,
    escorts: [{ type: 'armored', side: 1, height: 20, seed: 274, wait: 6.4 }],
  },
]);

export class Passage {
  origin = new Vector3(FLIGHT.x, FLIGHT.y, FLIGHT.start);
  delta = new Vector3();
  speed = 0;
  phase = 0;
  age = 0;
  integrity = 100;
  strikes = 0;
  saved = 0;
  get leg() {
    return SORTIES[this.phase - 1];
  }
  get docked() {
    return this.phase > 0 && this.age >= this.leg.seconds;
  }
  get intact() {
    return this.integrity > 0;
  }
  start(phase: number) {
    if (!this.intact || phase !== this.phase + 1 || phase > SORTIES.length || (this.phase && !this.docked))
      return false;
    this.phase = phase;
    this.age = this.speed = 0;
    this.delta.setScalar(0);
    return true;
  }
  step(dt: number) {
    this.delta.setScalar(0);
    this.speed = 0;
    if (!(dt > 0) || !this.intact || !this.phase || this.docked) return;
    const from = this.phase === 1 ? FLIGHT.start : SORTIES[this.phase - 2].station;
    const leg = this.leg;
    this.age = Math.min(leg.seconds, this.age + dt);
    const z = clamp(
      from + (leg.station - from) * smootherstep(this.age, 0, leg.seconds),
      this.origin.z,
      leg.station,
    );
    this.delta.z = z - this.origin.z;
    this.origin.z = z;
    this.speed = this.delta.z / dt;
  }
  hit(damage: number) {
    if (!this.intact || !Number.isFinite(damage) || damage <= 0) return false;
    this.integrity = Math.max(0, this.integrity - damage);
    this.strikes++;
    return true;
  }
  repair(amount: number) {
    if (this.intact && amount > 0) this.integrity = Math.min(100, this.integrity + amount);
  }
  rank(seconds: number, air: number) {
    const points =
      this.integrity + Math.min(14, air * 4) + Math.min(7, this.saved * 3) - Math.max(0, seconds - 88) * 0.22;
    return points >= 100 ? 'S' : points >= 80 ? 'A' : points >= 50 ? 'B' : 'C';
  }
}

// A racetrack on each side of the ship. Never pass through the hull.
// Horizontal velocity is the derivative of the same curve used for pose,
// so the orbit controller can feed forward the true drift even mid-turn.
export function flyLane(
  p: Vector3,
  v: Vector3,
  path: Passage,
  side: number,
  height: number,
  time: number,
  rate: number,
  loss: number,
) {
  const a = time * rate;
  const c = Math.cos(a),
    s = Math.sin(a);
  const h = height >= 18 ? 8 : 0;
  p.set(
    path.origin.x + side * (49 + h - 13 * c),
    path.origin.y + 13.5 - height * 0.55 + Math.sin(2 * a) * 6 - loss,
    path.origin.z + 6 + s * 36,
  );
  v.set(side * 13 * s * rate, 12 * Math.cos(2 * a) * rate, path.speed + 36 * c * rate);
}
const line = new Vector3();
export function winchVelocity(velocity: Vector3, at: Vector3, anchor: Vector3, delta: number, drift: number) {
  line.subVectors(anchor, at);
  const length = line.length();
  if (length < 3.3) return true;
  line.multiplyScalar(clamp((length - 2.8) * 3.3, 6, FLIGHT.towSpeed) / length);
  line.z += drift;
  velocity.lerp(line, 1 - Math.exp(-11 * delta));
  return false;
}
