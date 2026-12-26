import type { Vector3 } from 'three';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const SLING = {
  minimum: 17,
  gather: 0.12,
  window: 0.34,
  grace: 0.115,
  recovery: 0.64,
};

// An impulse is a change in speed. Filtering acceleration (m/s²), not the
// solver's last impulse (m/s), keeps a 240 Hz tick as useful as a 60 Hz tick.
export class Swing {
  tension = 0;
  bank = 0;
  charge = 0;
  gold = 0;
  grace = 0;
  underLoad = false;
  side = 0;
  ready = false;
  reset() {
    this.tension = this.bank = this.charge = this.gold = this.grace = this.side = 0;
    this.underLoad = this.ready = false;
  }

  step(
    dt: number,
    length: number,
    speedSq: number,
    radial: number,
    up: number,
    rise: number,
    impulse: number,
    pull: number,
    hand: number,
  ) {
    const transverseSq = Math.max(0, speedSq - radial * radial);
    const arc = transverseSq / Math.max(length, 2);
    // Include the motor pull as well as constraint tension. A tight radius can
    // build a release on approach even while the winch is pulling line in.
    const force = Math.min(320, pull + Math.max(0, impulse) / dt);
    this.tension += (force - this.tension) * -Math.expm1(-dt / 0.065);
    const load = clamp((this.tension + Math.min(115, arc) * 0.52 - 12) / 58);
    this.bank = hand * (0.18 + 0.65 * load);
    this.side = hand;
    const fast = speedSq >= SLING.minimum ** 2;
    const turning = transverseSq >= 0.48 * speedSq && length > 2.1;
    const curved = fast && turning && arc >= 12 && up > -0.38 && load > 0.28;
    if (curved) this.charge = clamp(this.charge + dt / SLING.gather);
    else this.charge = clamp(this.charge - dt / 0.18);

    // Open on the upswing, hold the cue through brief changes in radius (a
    // corner, or the second hook taking load), then require a new arc.
    if (curved && rise > 0.35 && this.charge >= 0.46) this.grace = SLING.grace;
    else this.grace = Math.max(0, this.grace - dt);
    this.ready = this.grace > 0 && fast && rise > -1.3;
    this.gold = Math.max(0, this.gold - dt);
    if (this.ready && !this.underLoad && this.charge >= 0.83 && load > 0.63 && rise > 1.0) {
      this.gold = SLING.window;
      this.underLoad = true;
    }
    if (!this.ready && this.charge < 0.08) this.underLoad = false;
    if (!this.ready) this.gold = 0;
  }
}

// The pilot keeps the tangent at release. Boost the actual speed without
// snapping the heading to the camera, even when flying sideways or backwards.
export function slingLaunch(v: Vector3, perfect: boolean) {
  const speed = v.length();
  const lift = perfect ? 5.2 : 3.4;
  const extra = Math.min(perfect ? 10 : 6, speed * (perfect ? 0.22 : 0.115));
  v.multiplyScalar(1 + extra / Math.max(speed, 1));
  v.y += lift;
  return v.length() - speed;
}

// The motor adds speed up to its rated limit. It cannot take away a pilot's
// existing momentum on the first tick after release. Drag still acts normally.
export function driveSpeed(speed: number, cap: number, gain: number) {
  return speed >= cap ? speed : Math.min(cap, speed + gain);
}
