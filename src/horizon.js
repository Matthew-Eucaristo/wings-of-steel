import * as THREE from 'three';
import { mulberry32 } from './util.js';

// A periodic height profile keeps the mountain chain continuous at north.
// The ridges are decorative. Their whole silhouette costs two low-poly strips.
export function ridge(layer) {
  const rnd = mulberry32(351 + layer);
  const slices = 480,
    slopes = 7,
    positions = [],
    colors = [],
    indices = [];
  const fog = new THREE.Color(layer ? 0x71849a : 0x43576a);
  const peak = new THREE.Color(layer ? 0xd2deec : 0x89919b);
  const snow = new THREE.Color(0xfff5eb);
  const tmp = new THREE.Color();
  const noise = [6, 13, 29, 65, 151, 310].map((count) => Array.from({ length: count }, () => rnd() - 0.5));
  function sample(i, t) {
    const a = noise[i],
      x = t * a.length;
    const j = Math.floor(x);
    return THREE.MathUtils.lerp(a[j % a.length], a[(j + 1) % a.length], x - j);
  }
  for (let i = 0; i < slices; i++) {
    const t = i / slices;
    const base = layer ? 2370 : 1400;
    const h =
      base *
      (0.123 +
        0.064 * layer +
        sample(0, t) * 0.105 +
        sample(1, t) * 0.13 +
        sample(2, t) * 0.099 +
        sample(3, t) * 0.051 +
        sample(4, t) * 0.03 +
        sample(5, t) * 0.012);
    const depth = sample(1, t) * 86 + sample(2, t) * 123 + sample(3, t) * 53;
    for (let j = 0; j < slopes; j++) {
      const v = j / (slopes - 1);
      const a = Math.PI * 2 * t + Math.sin(v * 4 + i * 0.046) * 0.009;
      const r = base * (0.6 + 0.4 * v) + depth + v * (rnd() - 0.5) * 36;
      const y = -35 + v * h + (j === slopes - 1 ? 0 : 45 * (rnd() - 0.5));
      positions.push(Math.sin(a) * r, y, Math.cos(a) * r);
      tmp.copy(fog).lerp(peak, v * 0.77);
      if (layer) tmp.lerp(snow, THREE.MathUtils.smoothstep(y + rnd() * 102, 455, 612));
      tmp.multiplyScalar(0.83 + rnd() * 0.34);
      colors.push(tmp.r, tmp.g, tmp.b);
      if (j === 0) continue;
      const k = i * slopes + j,
        m = ((i + 1) % slices) * slopes + j;
      indices.push(k - 1, k, m - 1, m - 1, k, m);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
