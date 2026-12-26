// Recorded at a bounded frequency in wall-clock game seconds. A hit pause
// is part of the performance. A pause menu is not.
export const SAMPLE_HZ = 30;
export const ROLL = 16;
export const TAIL = 1.05;

export class Film {
  constructor(width, seconds = ROLL, frequency = SAMPLE_HZ) {
    if (!Number.isInteger(width) || width < 1 || !(seconds > 0 && frequency > 0))
      throw new RangeError('Bad film dimensions');
    this.width = width;
    this.seconds = seconds;
    this.interval = 1 / frequency;
    // Include both endpoints and room for an off-grid finish.
    this.frames = new Array(Math.ceil(seconds * frequency) + 2);
    this.cursor = this.size = 0;
    this.marks = [];
    this.time = this.due = 0;
    this.stop = Infinity;
    this.pair = { left: null, right: null, t: 0 };
  }
  get complete() {
    return this.time >= this.stop;
  }
  get start() {
    return this.size ? this.at(0).time : 0;
  }
  get end() {
    return this.size ? this.at(this.size - 1).time : 0;
  }
  get duration() {
    return this.end - this.start;
  }
  at(i) {
    return this.frames[(this.cursor - this.size + i + this.frames.length) % this.frames.length];
  }

  advance(dt, finished, source) {
    if (this.complete) return false;
    this.time += Math.max(dt, 0);
    if (finished && this.stop === Infinity) this.stop = this.time + TAIL;
    if (this.time + 1e-8 < this.due && !this.complete) return false;
    return this.write(source);
  }

  write(source) {
    if (this.size && this.end >= this.time) return false;
    // A delayed frame skips the missed deadlines, it does not generate a
    // sequence of duplicates or move the cadence by a fraction each tick.
    this.due = (Math.floor((this.time + 1e-8) / this.interval) + 1) * this.interval;
    const frame = (this.frames[this.cursor] ??= { time: 0, data: new Float32Array(this.width) });
    frame.time = this.time;
    source.capture(frame.data);
    this.cursor = (this.cursor + 1) % this.frames.length;
    this.size = Math.min(this.frames.length, this.size + 1);
    while (this.size > 1 && this.duration > this.seconds + 1e-8) this.size--;
    while (this.marks.length && this.marks[0].time < this.start - 1e-8) this.marks.shift();
    return true;
  }

  seek(time) {
    if (!this.size) return null;
    const pair = this.pair;
    let lo = 0,
      hi = this.size - 1;
    while (lo < hi) {
      const i = (lo + hi) >>> 1;
      if (this.at(i).time < time) lo = i + 1;
      else hi = i;
    }
    const a = this.at(Math.max(0, lo - 1)),
      b = this.at(lo);
    pair.left = a.data;
    pair.right = b.data;
    pair.t = a === b ? 0 : Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time)));
    return pair;
  }

  adjacent(time, dir, margin = 0.05) {
    if (dir > 0) return this.marks.find((m) => m.time > time + margin)?.time ?? this.end;
    for (let i = this.marks.length - 1; i >= 0; i--)
      if (this.marks[i].time < time - margin) return this.marks[i].time;
    return this.start;
  }
}
