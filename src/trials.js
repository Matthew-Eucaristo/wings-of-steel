import { GoldLine, Recorder, readTrack, saveTrack } from './flightTrack.js';
import { sector } from './field.js';
import * as THREE from 'three';
import { savePrefs } from './util.js';

const courses = {
  town: {
    name: 'Bell Tower Circuit',
    gold: 18,
    silver: 27,
    points: [
      [2, 23, -24],
      [16, 27, 6],
      [32, 29, 42],
      [19, 25, 88],
      [-24, 26, 109],
      [-45, 31, 67],
      [-27, 33, 16],
      [-11, 39, -11],
    ],
    targets: [
      [-12, 26],
      [11, 35],
      [0, 68],
      [0, 96],
      [0, 120],
    ],
  },
  forest: {
    name: 'Redwood Run',
    gold: 21,
    silver: 31,
    points: [
      [-9, 32, -255],
      [38, 38, -231],
      [64, 42, -255],
      [86, 32, -310],
      [38, 47, -339],
      [-23, 54, -326],
      [-58, 36, -290],
      [-29, 29, -261],
    ],
    targets: [
      [11, -237],
      [-16, -244],
      [37, -269],
      [-36, -289],
      [5, -321],
    ],
  },
  spire: {
    name: 'Carillon Dive',
    gold: 21,
    silver: 32,
    points: [
      [-697, 46.8, -53],
      [-657, 27, -15],
      [-682, 15, 32],
      [-730, 27, 49],
      [-761, 48, 10],
      [-748, 66, -36],
      [-703, 53, -71],
      [-656, 38, -33],
    ],
    targets: [
      [-716, 19],
      [-681, -26],
      [-652, 0],
      [-734, -14],
      [-697, 44],
    ],
  },
  airyard: {
    name: 'Mooring Run',
    gold: 23,
    silver: 34,
    points: [
      [665, 30, -124],
      [681, 33, -78],
      [653, 20, -36],
      [669, 32, 11],
      [683, 35, 61],
      [661, 44, 119],
      [621, 54, 134],
      [626, 63, 82],
    ],
    targets: [
      [649, -84],
      [687, -5],
      [648, 62],
      [683, 125],
      [620, 114],
    ],
  },
  aqueduct: {
    name: 'Spillway Dive',
    gold: 21,
    silver: 31,
    points: [
      [-27, 30, 495],
      [-5, 19, 555],
      [3, 23, 599],
      [35, 37, 640],
      [71, 30, 616],
      [72, 17, 549],
      [23, 32, 519],
      [-24, 56, 580],
    ],
    targets: [
      [12, 479],
      [48, 524],
      [0, 556],
      [23, 618],
      [-47, 610],
    ],
  },
  ramparts: {
    name: 'Bastion Sprint',
    gold: 19,
    silver: 28,
    points: [
      [-15, 19, 222],
      [21, 24, 211],
      [50, 26, 247],
      [29, 23, 293],
      [24, 35, 338],
      [-18, 29, 352],
      [-39, 31, 323],
      [-23, 24, 277],
    ],
    targets: [
      [3, 254],
      [17, 294],
      [-8, 295],
      [3, 319],
      [-2, 342],
    ],
  },
};

const normal = new THREE.Vector3();
const scratch = [];
const delta = new THREE.Vector3();
const near = new THREE.Vector3();

export function course(arena) {
  return courses[arena] || courses.town;
}

export function clockTime(t) {
  if (!Number.isFinite(t) || t < 0) return '–:––.––';
  const hundredths = Math.floor(t * 100 + 1e-6);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    Math.floor(hundredths / 6000) + ':' + pad(Math.floor(hundredths / 100) % 60) + '.' + pad(hundredths % 100)
  );
}

// Shift a gate off a trunk, rooftop or tower. Stable candidate order keeps
// the same course and record line for a given world seed across retries.
export function findClearSpot(world, desired, radius, ground = false, arena = 'town') {
  const zone = sector(arena);
  const p = desired.clone();
  for (let j = 0; j < 320; j++) {
    const a = j * 2.39996,
      r = 1.76 * Math.sqrt(j);
    p.set(
      desired.x + r * Math.cos(a),
      desired.y + (ground ? 0 : Math.floor(j / 65) * 3),
      desired.z + r * Math.sin(a),
    );
    if (Math.hypot(p.x - zone.x, p.z - zone.z) > zone.radius - 21) continue;
    world.col.nearby(p, scratch);
    if (scratch.every((c) => c.sphere(p, radius, normal) <= 0)) return p.clone();
  }
  return desired.clone();
}

export function crossed(a, b, point, radius = 4.8) {
  delta.subVectors(b, a);
  near.subVectors(point, a);
  const f = THREE.MathUtils.clamp(near.dot(delta) / Math.max(1e-8, delta.lengthSq()), 0, 1);
  return near.addScaledVector(delta, -f).lengthSq() <= radius * radius;
}

export function medal(time, route) {
  return time <= route.gold ? 'GOLD' : time <= route.silver ? 'SILVER' : 'BRONZE';
}

export class TimeTrial {
  constructor(arena, world, prefs) {
    this.arena = arena;
    this.route = course(arena);
    this.points = this.route.points.map((xyz) =>
      findClearSpot(world, new THREE.Vector3(...xyz), 5.15, false, arena),
    );
    this.last = world.getArenaSpawn(arena).clone();
    this.index = 0;
    this.time = 0;
    this.splits = [];
    this.resetIn = 0;
    const record = prefs.trialBests?.[arena];
    if (Number.isFinite(record?.time) && record.time > 0 && record.splits?.length === this.points.length)
      this.record = record;
    this.recorder = new Recorder();
    this.best = readTrack(arena, this.record, this.points);
    this.guide = new GoldLine(this.points, this.route.gold);
    this.setRace(prefs.race ?? 'best');
  }
  get goal() {
    return this.points[this.index];
  }
  get finished() {
    return this.index === this.points.length;
  }
  setRace(mode) {
    this.opponent = mode === 'off' ? null : mode === 'best' && this.best ? this.best : this.guide;
    const prior = this.index - 1;
    this.delta = this.opponent && prior > 0 ? this.splits[prior] - this.opponent.splits[prior] : null;
  }
  advance(pos, dt, pilot) {
    if (this.finished) return false;
    if (this.index > 0) this.time += dt;
    const hit = crossed(this.last, pos, this.goal);
    if (this.index || hit)
      this.recorder.push(this.time, pos, pilot, hit && this.index + 1 === this.points.length);
    this.last.copy(pos);
    if (!hit) return false;
    this.splits.push(this.time);
    this.delta = this.opponent && this.index ? this.time - this.opponent.splits[this.index] : null;
    this.difference = this.delta ?? (this.record ? this.time - this.record.splits[this.index] : null);
    this.index++;
    if (this.finished) {
      this.resetIn = 5;
      this.medal = medal(this.time, this.route);
      this.improved = !this.record || this.record.time > this.time;
    }
    return true;
  }
  save(prefs) {
    if (!this.finished || !this.improved) return;
    this.record = { time: this.time, splits: this.splits.slice() };
    prefs.trialBests = { ...prefs.trialBests, [this.arena]: this.record };
    savePrefs(prefs);
    saveTrack(this.arena, this.recorder, this.points, this.record);
  }
}
