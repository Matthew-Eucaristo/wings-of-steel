import { AIRYARD } from './field.js';
import { mulberry32 } from './util.js';
export const RACE_SEED = 7319;
export function yardSeed(n) {
  const i = Math.round(Number(n));
  return Number.isFinite(i) && n !== '' ? Math.min(999999, Math.max(1, i)) : RACE_SEED;
}

// Coordinates relative to the railway. The three maintenance aisles and the
// switchyard at the north end stay clear regardless of the construction seed.
export const cranes = [
  [-34, -105, 1, 43],
  [34, -41, -1, 51],
  [-34, 31, 1, 47],
  [34, 100, -1, 50],
];
export const furnaces = [
  [-96, -70],
  [101, 78],
  [96, -70],
  [-96, 78],
];
export const moorings = [
  [48, 83, -28, 0.86, 1.1, '#9f3229'],
  [-56, 78, 41, -0.93, 1.04, '#154861'],
  [11, 98, 154, 1.92, 1.32, '#73283b'],
  [-123, 97, -82, 0.42, 0.92, '#9c5025'],
];

export function yardPlan(seed) {
  const rng = mulberry32(yardSeed(seed));
  const buildings = [];
  const roll = (lo, hi) => lo + (hi - lo) * rng();
  for (const side of [-1, 1]) {
    for (let col = 0; col < 4; col++) {
      for (let row = -5; row <= 5; row++) {
        // Uninterrupted rail and cross streets. A few extra courtyards in each district.
        const u = side * (63 + col * 37),
          v = row * 34;
        if (Math.hypot(u, v) > 196 || row === 0 || Math.abs(row) === 4 || (col === 1 && Math.abs(row) === 2))
          continue;
        if (col > 0 && rng() < 0.12) continue;
        const w = roll(18, 27),
          d = roll(17, 24),
          h = roll(10, 28) + (col > 1 ? roll(1, 10) : 0);
        const flat = rng() < 0.36;
        buildings.push({
          x: AIRYARD.x + u + roll(-2, 2),
          z: AIRYARD.z + v + roll(-2, 2),
          w,
          d,
          h,
          flat,
          yaw: Math.PI * (side > 0 ? 0.5 : -0.5) + (rng() - 0.5) * 0.08,
          material: Math.floor(rng() * 5),
        });
      }
    }
  }
  return buildings;
}
