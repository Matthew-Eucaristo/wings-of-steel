import { Vector3, MathUtils } from 'three';
const { clamp, smoothstep } = MathUtils;

// The harness carries a pair of reefable glider wings. Headings and
// climb angles are in radians. Velocities and wind speeds are in m/s.
export const SAIL = {
  stall: 13,
  trim: 24,
  rush: 43,
  spring: 46,
  span: 3.14,
  rushTime: 1.38,
  launchCost: 7,
  burn: 8.5,
  lift: 18,
  ringRadius: 14,
  cooldown: 0.24,
};
export const wind = [new Vector3(-69, 64, 521.75), new Vector3(-8, 67, 568), new Vector3(53, 70, 614)];
const front = wind[2].clone().sub(wind[0]).setY(0).normalize();
const side = new Vector3(-front.z, 0, front.x);
const delta = new Vector3();
export const bearing = Math.atan2(front.x, front.z);

// A pilot can fly either way through a wind wheel, but never charge it
// merely by hovering in the air alongside the tower.
export function inside(from: Vector3, to: Vector3, at: Vector3) {
  const a = delta.subVectors(from, at).dot(front);
  const b = delta.subVectors(to, at).dot(front);
  if (a > 0 === b > 0) return false;
  const alpha = a / (a - b);
  delta.lerpVectors(from, to, alpha).sub(at);
  return delta.y ** 2 + delta.dot(side) ** 2 <= SAIL.ringRadius ** 2;
}
export class Canopy {
  open = false;
  reef = 0;
  bank = 0;
  pitch = 0;
  yaw = 0;
  speed = 0;
  stalled = false;
  thrust = false;
  gust = 0;
  airtime = 0;
  strain = 0;
  reset() {
    this.open = this.stalled = this.thrust = false;
    this.reef = this.bank = this.pitch = this.yaw = this.gust = this.speed = this.airtime = this.strain = 0;
  }
  launch(v: Vector3, azimuth: number, assisted = false) {
    this.reef = 0;
    this.speed = v.length();
    this.open = true;
    this.stalled = this.thrust = false;
    this.bank = this.airtime = this.gust = this.strain = 0;
    const h = Math.hypot(v.x, v.z);
    if (assisted) {
      this.speed = Math.max(this.speed, SAIL.spring);
      this.yaw = azimuth;
      this.pitch = 0.117;
      this.reef = 0.26;
      this.vector(v);
    } else {
      this.yaw = h < 0.5 ? azimuth : Math.atan2(v.x, v.z);
      this.pitch = clamp(Math.atan2(v.y, h), -1.48, 1.48);
    }
  }
  fold() {
    this.open = this.stalled = this.thrust = false;
    this.gust = 0;
  }
  vector(v: Vector3) {
    const h = Math.cos(this.pitch) * this.speed;
    v.set(h * Math.sin(this.yaw), this.speed * Math.sin(this.pitch), h * Math.cos(this.yaw));
  }
  // Apply the wing's rotation between two half-gravity impulses. Neither
  // lift nor rudder may manufacture speed. The only sources of external
  // energy are a capstan launch, the burners and the wheel updraft.
  advance(
    v: Vector3,
    dt: number,
    gravity: number,
    bearing: number,
    pitch: number,
    turn: number,
    drive: number,
    thrust: boolean,
  ) {
    if (!this.open || dt <= 0) return;
    this.airtime += dt;
    this.reef = Math.min(1, this.reef + 4.7 * dt);
    this.gust = Math.max(0, this.gust - dt);
    this.thrust = thrust;
    const gust = this.gust > 0 ? Math.min(1, this.gust * 3.8) : 0;
    const down = (gravity - 12 * gust) * dt * 0.5;
    v.y -= down;
    let speed = v.length();
    const flat = Math.hypot(v.x, v.z);
    const h = flat > 0.05 ? Math.atan2(v.x, v.z) : this.yaw;
    const a = Math.atan2(v.y, flat);
    const wing = smoothstep(this.reef, 0, 1);
    const lift = wing * smoothstep(speed, 6.5, SAIL.trim);
    const response = lift * clamp(49 / Math.max(speed, 1), 0.69, 1.45);
    const target = bearing - turn * 0.803;
    const err = Math.atan2(Math.sin(target - h), Math.cos(target - h));
    const sway = clamp(err * 1.14, -1, 1);
    const steering = clamp(4.13 * err, -2.05, 2.05) * response;
    this.bank += (-sway * 1.14 * lift - this.bank) * (1 - Math.exp(-dt * 6.7));
    this.strain = Math.abs(this.bank);
    this.stalled = this.airtime > 0.37 && speed < SAIL.stall && this.gust <= 0;
    const nose = clamp(pitch + drive * 0.025 - 0.047 + 0.029 * gust, -1.36, 0.94);
    // Keep a little authority in a stall. Let gravity pull the nose over
    // and restore the airflow before the next attempt to climb.
    const maxCorrection = lift * (2.9 - 0.65 * this.strain);
    const correction = clamp((nose - a) * 5.45, -maxCorrection, maxCorrection);
    const compensate = ((gravity * Math.cos(a)) / Math.max(speed, 9)) * lift;
    this.pitch = clamp(a + (correction + compensate) * dt, -1.53, 1.44);
    this.yaw = h + steering * dt;
    const induced = wing * (0.024 + 0.048 * this.strain + 0.049 * Math.abs(correction));
    const drag = 0.016 + induced + 0.000012 * speed ** 2 + Math.max(0, speed - 69) * 0.056;
    let power = thrust ? clamp((67 - speed) * 1.19, 0, 29) : 0;
    if (gust) power += clamp((61 - speed) * 4.74, 0, 34) * gust;
    speed = (speed + power * dt) * Math.exp(-drag * dt);
    this.speed = speed;
    this.vector(v);
    v.y -= down;
    this.speed = v.length();
    this.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
  }
}
export class WindRun {
  mask = 0;
  chain = 0;
  best = 0;
  total = 0;
  distance = 0;
  high = 0;
  charged = 0;
  strikes = 0;
  cracked = 0;
  point = new Vector3();
  reset(pos: Vector3) {
    this.strikes =
      this.cracked =
      this.mask =
      this.chain =
      this.best =
      this.total =
      this.distance =
      this.high =
      this.charged =
        0;
    this.point.copy(pos);
  }
  save() {
    const { strikes, cracked, distance, high, best, total } = this;
    return { strikes, cracked, distance, high, best, total };
  }
  spend() {
    if (this.charged <= 0) return false;
    this.charged = 0;
    this.strikes++;
    return true;
  }
  start(pos: Vector3) {
    this.chain = 0;
    this.mask = 0;
    this.point.copy(pos);
  }
  advance(pos: Vector3, canopy: Canopy, dt: number, cooling: Float32Array) {
    this.charged = Math.max(0, this.charged - dt);
    for (let i = 0; i < cooling.length; i++) cooling[i] = Math.max(0, cooling[i] - dt);
    if (!canopy.open) return -1;
    this.distance += pos.distanceTo(this.point);
    this.high = Math.max(this.high, canopy.speed);
    let passed = -1;
    for (let i = 0; i < wind.length; i++) {
      if (this.mask & (1 << i) || cooling[i] > 0 || !inside(this.point, pos, wind[i])) continue;
      this.mask |= 1 << i;
      cooling[i] = 4.5;
      this.chain++;
      this.best = Math.max(this.best, this.chain);
      this.total++;
      canopy.gust = 1.65;
      passed = i;
      break;
    }
    if (canopy.speed >= SAIL.rush && canopy.pitch < -0.24 && canopy.reef > 0.91) this.charged = SAIL.rushTime;
    this.point.copy(pos);
    return passed;
  }
}
