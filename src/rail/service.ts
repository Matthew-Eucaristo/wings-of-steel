import { MathUtils, Vector3 } from 'three';
import { AIRYARD } from '../field.js';

// Coordinates are distances along the centreline. The locomotive is at s.
// Keeping the stationing in metres lets cars, bogies, footsteps and the
// airborne targeting controller share the same frame at any simulation rate.
export const VIADUCT = Object.freeze({
  radius: AIRYARD.radius + 92,
  height: 26,
  spanCount: 60,
  speed: 20,
  length: 15.8,
  cars: 7,
});
const { radius, height, length } = VIADUCT;
export const DEPARTURE = -74;
export const ROOF = 6.975;
export const STOPPING = 10;
export const RUNS = Object.freeze([
  {
    marker: 227,
    pace: 15,
    runners: [{ type: 'normal', side: 1, height: 35, seed: 883, car: 0, lead: 9, wait: 6 }],
  },
  {
    marker: 606,
    pace: 18,
    runners: [
      { type: 'sprinter', side: -1, height: 33.5, seed: 912, car: 3, lead: 12, wait: 5.8 },
      { type: 'normal', side: 1, height: 36, seed: 823, car: 6, lead: -14, wait: 9.8 },
    ],
  },
  {
    marker: 1060,
    pace: 21,
    runners: [{ type: 'armored', side: -1, height: 40, seed: 274, car: 2, lead: 29, wait: 6.3 }],
  },
]);

export function onRail(out: Vector3, s: number, lateral = 0, level = 0) {
  const a = s / radius;
  return out.set(
    AIRYARD.x + (radius + lateral) * Math.sin(a),
    height + level,
    AIRYARD.z + (radius + lateral) * Math.cos(a),
  );
}
export function railVelocity(out: Vector3, s: number, speed: number, lateral = 0, lateralSpeed = 0) {
  const a = s / radius;
  speed *= 1 + lateral / radius;
  return out.set(
    Math.cos(a) * speed + Math.sin(a) * lateralSpeed,
    0,
    -Math.sin(a) * speed + Math.cos(a) * lateralSpeed,
  );
}
export function carIndex(s: number, pos: Vector3) {
  const angle = s / radius - Math.atan2(pos.x - AIRYARD.x, pos.z - AIRYARD.z);
  return MathUtils.clamp(
    Math.round((Math.atan2(Math.sin(angle), Math.cos(angle)) * radius) / length),
    1,
    VIADUCT.cars - 1,
  );
}

export class Service {
  phase = 0;
  integrity = 100;
  saved = 0;
  strikes = 0;
  signals = 0;
  lastSignal = 0;
  distance = DEPARTURE;
  speed = 0;
  age = 0;
  get intact() {
    return this.integrity > 0;
  }
  get leg() {
    return RUNS[this.phase - 1];
  }
  get docked() {
    return this.phase > 0 && this.distance >= this.leg.marker;
  }
  start(phase: number) {
    if (!this.intact || phase !== this.phase + 1 || phase > RUNS.length || (this.phase && !this.docked))
      return false;
    this.phase = phase;
    this.age = 0;
    // Rolling start out of the opening shot.
    if (phase === 1) this.speed = this.leg.pace;
    return true;
  }
  // The driver eases off while the pilot is out on the wire and opens
  // the regulator once a section is secure. No sudden jumps at the signals.
  step(dt: number, threat: boolean, aboard: boolean, behind: number) {
    if (!(dt > 0) || !Number.isFinite(dt) || !this.intact || !this.phase) return;
    this.age += dt;
    if (this.docked) {
      this.speed = 0;
      return;
    }
    const gap = this.leg.marker - this.distance;
    const pace = threat ? this.leg.pace : aboard ? 47 : 31;
    // Account for the distance travelled *this* tick too. The next
    // speed u must satisfy (v+u)dt/2 + u²/(2a) <= remaining distance.
    const brake = STOPPING * dt;
    const safe = Math.max(
      0,
      Math.sqrt(Math.max(0, brake * brake * 0.25 + 2 * STOPPING * gap - this.speed * brake)) - brake * 0.5,
    );
    const target = Math.min(safe, pace * (1 - 0.92 * MathUtils.smootherstep(behind, 61, 125)));
    const previous = this.speed;
    this.speed += MathUtils.clamp(target - previous, -dt * STOPPING, dt * (threat ? 6.5 : 10.5));
    const move = (previous + this.speed) * 0.5 * dt;
    if (move + 1e-10 >= gap) {
      this.distance = this.leg.marker;
      this.speed = 0;
    } else this.distance += move;
  }
  hit(n: number) {
    if (!this.intact || !Number.isFinite(n) || n <= 0) return false;
    this.integrity = Math.max(0, this.integrity - n);
    this.strikes++;
    return true;
  }
  signal() {
    if (!this.intact || this.phase === this.lastSignal) return 0;
    this.lastSignal = this.phase;
    this.signals++;
    const repair = Math.min(14, 100 - this.integrity);
    this.integrity += repair;
    return repair;
  }
  prevent() {
    if (!this.intact) return;
    this.saved++;
    this.integrity = Math.min(100, this.integrity + 5);
  }
  rank(seconds: number, air: number) {
    const points =
      this.integrity +
      3 * this.signals +
      Math.min(12, air * 3) +
      Math.min(10, this.saved * 4) -
      Math.max(0, seconds - 64) * 0.31;
    return points >= 100 ? 'S' : points >= 80 ? 'A' : points >= 50 ? 'B' : 'C';
  }
}
