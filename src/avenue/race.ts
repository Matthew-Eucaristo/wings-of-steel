import { Vector3, MathUtils } from 'three';

// The finish is far enough from the iron wheels to let a pilot change lanes.
export const avenue = [
  new Vector3(0, 24, 117),
  new Vector3(0, 30, 188),
  new Vector3(0, 23, 255),
  new Vector3(0, 29, 326),
];
const { clamp } = MathUtils;
export const width = 7.8;
export const rise = 10.8;
export const close = 15;
export const limit = 19;

export function crosses(from: Vector3, to: Vector3, centre: Vector3) {
  // Intersect a swept segment with the aperture. Testing only the end
  // point can miss the entire marker at boost speed on a long frame.
  const a = from.z - centre.z,
    b = to.z - centre.z;
  if (a === b || a <= 0 === b <= 0) return -1;
  const t = a === 0 ? 0 : a / (a - b);
  const x = Math.abs(from.x + t * (to.x - from.x) - centre.x);
  const y = Math.abs(from.y + t * (to.y - from.y) - centre.y);
  return x <= width && y <= rise ? t : -1;
}

export class Flight {
  last = new Vector3();
  index = 0;
  start = -1;
  time = -1;
  splits = new Float32Array(avenue.length);
  reset(pos: Vector3) {
    this.last.copy(pos);
    this.index = 0;
    this.start = this.time = -1;
    this.splits.fill(0);
  }
  get target() {
    return avenue[this.index];
  }
  update(pos: Vector3, clock: number, dt: number, valid: boolean) {
    const t = valid && this.target ? crosses(this.last, pos, this.target) : -1;
    this.last.copy(pos);
    if (t < 0) return false;
    const stamp = clock - dt * (1 - t);
    if (!this.index) this.start = stamp;
    const split = stamp - this.start;
    this.splits[this.index++] = split;
    if (!this.target) this.time = split;
    return true;
  }
  elapsed(clock: number) {
    return this.start < 0 ? 0 : this.time < 0 ? clock - this.start : this.time;
  }
}

export type Result = 'waiting' | 'win' | 'lose' | 'skip' | 'tie' | 'dnf';

export class Match {
  pilot = new Flight();
  dax = new Flight();
  clock = 0;
  result: Result = 'waiting';
  reset(player: Vector3, rival: Vector3, retry: boolean) {
    this.clock = 0;
    this.pilot.reset(player);
    this.dax.reset(rival);
    this.result = retry ? 'skip' : 'waiting';
  }
  get open() {
    return this.result === 'waiting';
  }
  get racing() {
    return this.open && this.pilot.index > 0;
  }
  get goal() {
    return this.open ? this.pilot.target : undefined;
  }
  // Assisted differential braking. Bias the two line tensions towards
  // the next opening without adding speed, crossing a wall, turning the
  // camera or changing the player's chosen side. Drop out on manual input.
  guide(dt: number, p: Vector3, v: Vector3, forward: Vector3) {
    const c = this.goal;
    if (!c || v.z < 10 || forward.z < 0.92 || Math.abs(forward.y) > 0.29 || Math.abs(p.x) > 20 || p.z > c.z + 1)
      return;
    const t = Math.max(0.28, (c.z - p.z) / v.z);
    const x = clamp((c.x - p.x) / t, -0.38 * v.z, 0.38 * v.z);
    const y = clamp((c.y - p.y) / t, -0.21 * v.z, 0.21 * v.z);
    const speed = v.length();
    const k = 1 - Math.exp(-dt * 11.5);
    v.x += clamp((x - v.x) * k, -112 * dt, 112 * dt);
    v.y += clamp((y - v.y) * k, -72 * dt, 72 * dt);
    v.setLength(speed);
  }
  holdFinish(rail: number, z: number) {
    const goal = this.goal;
    return (
      !!goal &&
      rail === avenue.length &&
      this.pilot.index === avenue.length - 1 &&
      z <= goal.z &&
      z > goal.z - 14
    );
  }
  judge(command: boolean, down: boolean) {
    if (!this.open) return;
    const { pilot, dax, clock } = this;
    if (!pilot.index && (clock >= close || command || down)) {
      this.result = 'skip';
      return;
    }
    const expired = pilot.index && pilot.elapsed(clock) >= limit;
    if (pilot.time >= 0) {
      if (dax.time >= 0) {
        const delta = Math.round(100 * pilot.time) - Math.round(100 * dax.time);
        this.result = delta > 0 ? 'lose' : delta < 0 ? 'win' : 'tie';
      } else if (command || down) this.result = 'dnf';
      // Let the rival physically reach the finish. A blocked pilot never
      // leaves the race open indefinitely or records a fictional time.
      else if (clock - pilot.start > pilot.time + 4.25)
        this.result = dax.start >= 0 && dax.elapsed(clock) > pilot.time + 0.012 ? 'win' : 'dnf';
    } else if (expired || down || command) this.result = 'dnf';
  }
}
