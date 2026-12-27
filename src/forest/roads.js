import { DataTexture, RGFormat, UnsignedByteType, LinearFilter } from 'three';

const width = 1248,
  height = 544;
const px = (x) => Math.floor((x + 312) * 2);
const pz = (z) => Math.floor((z + 388) * 2);
const bound = (n, max) => Math.min(Math.max(0, n), max - 1);

// Fair both curves between hardpoints. Project each spring back out
// of the root skirts. One pass is paid at world creation, never in flight.
function path(seeds, trees) {
  const path = seeds.map((p) => ({ ...p }));
  const blockers = trees.map((t) => ({ x: t.x, z: t.z, r: t.radius + 5.2 }));
  for (const dx of [-6.1, 6.1]) for (const dz of [-6.1, 6.1]) blockers.push({ x: dx, z: dz - 280, r: 5.5 });
  for (let pass = 0; pass < 84; pass++) {
    for (let j = 1; j < path.length - 1; j++) {
      const i = pass % 2 === 0 ? j : path.length - 1 - j;
      const a = path[i - 1],
        b = path[i],
        c = path[i + 1];
      if (b.lock) continue;
      b.x += 0.31 * (a.x + c.x - 2 * b.x) + 0.013 * (seeds[i].x - b.x);
      b.z += 0.31 * (a.z + c.z - 2 * b.z) + 0.013 * (seeds[i].z - b.z);
      for (const p of blockers) {
        const x = b.x - p.x,
          z = b.z - p.z;
        const d = x * x + z * z;
        if (d >= p.r * p.r || !d) continue;
        const k = p.r / Math.sqrt(d) - 1;
        b.x += x * k;
        b.z += z * k;
      }
    }
  }
  // Two rounds of corner cutting approximate a quadratic B-spline.
  // Keep the two ends, where the dirt joins the inner and outer aprons.
  let points = path;
  for (let pass = 0; pass < 2; pass++) {
    const curve = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      for (const k of [0.25, 0.75]) curve.push({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
    }
    curve.push(points.at(-1));
    points = curve;
  }
  return points;
}
function ring(i) {
  const a = i * 0.016;
  const r = Math.abs(i) <= 2 ? 280 : 280 + 6 * Math.sin(a * 11) + 5 * Math.sin(a * 18);
  return { x: r * Math.sin(a), z: -r * Math.cos(a), lock: Math.abs(i) <= 2 };
}
function radial(i) {
  const p = i < 0 ? i * 4.42 : i * 3.61;
  return { x: i > 0 ? -Math.min(8, i * 0.94) : 0, z: -280 + p, lock: Math.abs(i) <= 1 };
}
export function timberRoads(trees) {
  const ringPath = path(
    Array.from({ length: 133 }, (_, i) => ring(i - 66)),
    trees,
  );
  const cross = path(
    Array.from({ length: 41 }, (_, i) => radial(i - 20)),
    trees,
  );
  return [ringPath, cross];
}

export class Trails {
  constructor() {
    this.texture = new DataTexture(
      new Uint8Array(width * height * 2),
      width,
      height,
      RGFormat,
      UnsignedByteType,
    );
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.name = 'North woods · trail and contact';
    this.data = this.texture.image.data;
  }
  bake(trees) {
    this.paths = timberRoads(trees);
    const data = this.data;
    data.fill(0);
    function stamp(x, z, r, strength = 1) {
      const left = bound(px(x - r), width),
        right = bound(px(x + r), width);
      const top = bound(pz(z - r), height),
        bottom = bound(pz(z + r), height);
      for (let j = top; j <= bottom; j++)
        for (let i = left; i <= right; i++) {
          const dx = i * 0.5 - 311.75 - x,
            dz = j * 0.5 - 387.75 - z;
          const power = Math.max(0, 1 - (dx * dx + dz * dz) / (r * r));
          const k = (i + j * width) * 2 + 1;
          data[k] = Math.max(data[k], Math.round(255 * strength * power * power));
        }
    }
    for (const p of this.paths) {
      for (let k = 1; k < p.length; k++) {
        const a = p[k - 1],
          b = p[k],
          x = b.x - a.x,
          z = b.z - a.z;
        const len2 = x * x + z * z;
        const left = bound(px(Math.min(a.x, b.x) - 7), width),
          right = bound(px(Math.max(a.x, b.x) + 7), width);
        const top = bound(pz(Math.min(a.z, b.z) - 7), height),
          bottom = bound(pz(Math.max(a.z, b.z) + 7), height);
        for (let j = top; j <= bottom; j++)
          for (let i = left; i <= right; i++) {
            const dx = i * 0.5 - 311.75 - a.x,
              dz = j * 0.5 - 387.75 - a.z;
            const u = Math.min(1, Math.max(0, (dx * x + dz * z) / len2));
            const dist = Math.sqrt((dx - u * x) ** 2 + (dz - u * z) ** 2);
            const track = 2 * (i + j * width);
            data[track] = Math.max(data[track], Math.round(255 - 39 * dist));
          }
      }
    }
    for (const t of trees) stamp(t.x, t.z, t.radius * 2.9);
    for (const x of [-6.1, 6.1]) for (const z of [-273.9, -286.1]) stamp(x, z, 4.1);
    this.stamp = stamp;
    this.texture.needsUpdate = true;
  }
  distance(x, z) {
    const i = px(x),
      j = pz(z);
    if (i < 0 || i >= width || j < 0 || j >= height) return Infinity;
    return (255 - this.data[(i + j * width) * 2]) / 39;
  }
}
