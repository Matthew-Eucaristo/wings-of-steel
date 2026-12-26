// The entire gallery runs in seconds. Input and timing stay independent of XR
// presentation, so the same course can also be played with a mouse.
export const ROUND_SECONDS = 30;
export const PLATE_RADIUS = 0.57;
export const BULL_RADIUS = PLATE_RADIUS * 0.32;
const LANES = [0, -2, 1, 2, -1, 1, -2, 2, 0, -1, 2, -2, 1, 0, 2, -1, 1];
const ALTITUDES = [1.68, 2.66, 1.25, 2.12, 1.45, 2.85, 1.28];

export class Drill {
  constructor() {
    this.reset();
  }
  reset() {
    this.elapsed = this.age = this.score = this.index = this.shots = this.hits = 0;
    this.run = this.longest = this.perfect = this.escaped = 0;
    this.state = 'ready';
  }
  get left() {
    return Math.max(0, ROUND_SECONDS - this.elapsed);
  }
  get accuracy() {
    return this.shots ? Math.round((this.hits * 100) / this.shots) : 0;
  }
  get multiplier() {
    return Math.min(4, 1 + Math.floor(this.run / 4));
  }
  get lifetime() {
    return Math.max(1.25, 2.5 - this.index * 0.055);
  }
  place(target) {
    const i = this.index;
    const sway = i === 0 ? 0 : Math.sin(this.age * (1.7 + Math.min(2, i * 0.09)) + i) * 0.67;
    target.x = LANES[i % LANES.length] * 1.84 + sway;
    target.y = ALTITUDES[i % ALTITUDES.length] + 0.18 * Math.sin(this.age * 2.7);
    target.z = -8.65 - ((i * 7) % 9) * 0.245;
    return target;
  }
  advance(dt) {
    if (this.state !== 'live' || !Number.isFinite(dt) || dt <= 0) return;
    this.age += Math.min(this.left, dt);
    this.elapsed = Math.min(ROUND_SECONDS, this.elapsed + dt);
    while (this.age >= this.lifetime) {
      this.age -= this.lifetime;
      this.escaped++;
      this.run = 0;
      this.index++;
    }
    if (!this.left) this.state = 'complete';
  }
  shoot(radialDistance) {
    if (this.state === 'complete') return 0;
    this.state = 'live';
    this.shots++;
    if (!(radialDistance >= 0 && radialDistance <= PLATE_RADIUS)) {
      this.run = 0;
      return 0;
    }
    const perfect = radialDistance <= BULL_RADIUS;
    if (perfect) this.perfect++;
    const points = (perfect ? 150 : 100) * this.multiplier;
    this.score += points;
    this.hits++;
    this.index++;
    this.run++;
    this.longest = Math.max(this.run, this.longest);
    this.age = 0;
    return points;
  }
}

// A ray can begin at either controller or the desktop camera. The plate's face
// is coplanar with the XY plane. Do not accept hits from behind the player.
export function plateDistance(ray, target) {
  const { origin: o, direction: d } = ray;
  if (d.z >= -1e-5 || o.z < target.z) return Infinity;
  const t = (target.z - o.z) / d.z;
  return Math.hypot(o.x + d.x * t - target.x, o.y + d.y * t - target.y);
}
