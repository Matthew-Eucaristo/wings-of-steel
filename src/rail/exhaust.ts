// Keep a short, time-indexed trail of chimney positions. Exhaust stays
// over the point of emission when the driver changes speed. It ages on
// the same clock as the world, so pause and hit stop remain in sync.
const RATE = 7;
export const PUFFS = 27;
type Point = { time: number; s: number };
export class Exhaust {
  private readonly path = new Float64Array(PUFFS);
  private at = 0;
  private last: Point = { time: -Infinity, s: 0 };
  private slot = 0;
  plume = 0;

  reset() {
    this.last.time = -Infinity;
  }
  record(time: number, s: number) {
    const now = Math.floor(time * RATE),
      last = this.last;
    const dt = time - last.time;
    // A replay seek, restart or switch between menu and story should
    // never leave a 1 km streak along the viaduct.
    if (dt < 0 || dt > PUFFS / RATE || Math.abs(s - last.s) > Math.max(0.25, dt * 53)) {
      this.at = 0;
      this.path.fill(s);
    } else if (dt > 0) {
      for (let k = this.slot + 1; k <= now; k++) {
        this.at = (this.at + 1) % PUFFS;
        this.path[this.at] = last.s + (s - last.s) * ((k / RATE - last.time) / dt);
      }
    }
    this.plume = time * RATE - now;
    this.slot = now;
    last.time = time;
    last.s = s;
  }
  age(i: number) {
    return (i + this.plume) / PUFFS;
  }
  station(i: number) {
    return this.path[(this.at + PUFFS - i) % PUFFS];
  }
}
