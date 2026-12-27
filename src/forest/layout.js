import { Vector3 } from 'three';
import { TOWN_R } from '../field.js';

const TAU = Math.PI * 2;
// Plan the forest before building meshes. This is the original sequence
// of growth sites and branch bearings, also used by recorded flight trials.
// Finer detail uses its own local seed and cannot move the scenery.
export function plantRedwoods(random, obstacles, wallRadius) {
  const forest = [];
  for (let tries = 0; tries < 2000 && forest.length < 70; tries++) {
    const a = Math.PI + (random() - 0.5) * 2.3;
    const r = TOWN_R + 26 + random() * (wallRadius - TOWN_R - 50);
    const x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 22) ** 2)) continue;
    const height = 72 + random() * 30;
    const radius = 2.8 + random() * 2.4;
    const rot = random() * 6;
    const roots = Array.from({ length: 5 }, (_, i) => (i / 5) * TAU + random());
    const arms = [],
      leaves = [];
    const n = 4 + Math.floor(random() * 4);
    for (let i = 0; i < n; i++) {
      const y = height * (0.38 + random() * 0.42);
      const bearing = random() * TAU;
      const length = 12 + random() * 10;
      const pitch = 0.25 + random() * 0.4;
      const dir = new Vector3(
        Math.sin(bearing) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(bearing) * Math.cos(pitch),
      );
      const width = 0.6 + random() * 0.5;
      const start = new Vector3(x, y, z);
      const end = start.clone().addScaledVector(dir, length);
      const size = 6 + random() * 4;
      const dye = Math.floor(random() * 4),
        spin = random() * 6;
      arms.push({ start, end, dir, width, bearing, length });
      leaves.push({ center: end.clone().setY(end.y + 1.1), size, dye, spin, high: false, bearing });
    }
    for (let i = 0; i < 5; i++) {
      const size = 9 + random() * 6;
      const bearing = random() * TAU,
        range = random() * 9;
      const dye = Math.floor(random() * 4);
      const center = new Vector3(
        x + Math.sin(bearing) * range,
        height - 4 + random() * 10,
        z + Math.cos(bearing) * range,
      );
      const spin = random() * 6;
      leaves.push({ center, size, dye, spin, high: true, bearing });
    }
    forest.push({ x, z, height, radius, rot, roots, arms, leaves });
    obstacles.push({ x, z, r: radius + 1, h: height });
  }
  return forest;
}
