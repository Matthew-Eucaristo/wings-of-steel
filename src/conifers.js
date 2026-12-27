import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foothillHaze } from './horizon.js';
import { RAILWAY } from './field.js';
import { mulberry32 } from './util.js';

// Stand back from the runners on the viaduct. At this distance branch gaps
// matter more than individual needles. Bake the crowns once, with enough
// coverage to hold through the mip chain at panoramic view distance.
export function needles() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const c = canvas.getContext('2d'),
    rng = mulberry32(221);
  function stroke(x, y, a, b, w, tint) {
    c.strokeStyle = tint;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  stroke(256, 1011, 256, 48, 19, '#694637');
  for (let i = 0; i < 88; i++) {
    const q = i / 88,
      lift = 869 - q * 832;
    const reach = 14 + Math.pow(1 - q, 0.69) * 193;
    for (const k of [-1, 1]) {
      const x0 = 256 + rng() * 6 - 3;
      const x1 = x0 + reach * (0.29 + rng() * 0.75) * k,
        y1 = lift + (1.1 - q) * rng() * 85 + 6;
      stroke(x0, lift, x1, y1, 7, '#183027');
      for (let j = 0; j < 21; j++) {
        const f = j / 21;
        const x = x0 + (x1 - x0) * f,
          y = lift + (y1 - lift) * f;
        const s = 3 + (11 + 36 * (1 - q)) * (1 - f * 0.6);
        const length = (0.53 + rng()) * s;
        const green = (32 + q * 68 + rng() * 23) | 0;
        const tint = 'rgb(' + Math.round(green * 0.59) + ',' + green + ',' + Math.round(green * 0.72) + ')';
        stroke(x, y, x + k * length * 0.74, y + length * (rng() * 2.9 - 1.44), 6 + s * 0.21, tint);
        stroke(x, y, x - k * length * 0.31, y - length * 0.61, 4 + s * 0.15, tint);
      }
    }
  }
  stroke(256, 115, 256, 13, 8, '#477247');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}
export function pineBelt(radius, hills) {
  const cards = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(8, 16, 1, 2);
    // Incline the outer tips a little so the crown reads from above the train.
    g.rotateX(0.21)
      .translate(0, 7.52, 0)
      .rotateY((i * 2 * Math.PI) / 3);
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let j = 0; j < p.count; j++) {
      const k = 0.22 + (0.9 * (p.getY(j) + 0.38)) / 16;
      colors.set([k * 0.85, k, k * 0.96], j * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    cards.push(g);
  }
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: needles(),
    side: THREE.DoubleSide,
    alphaTest: 0.36,
  });
  const geometry = mergeGeometries(cards);
  for (const g of cards) g.dispose();
  const ring = 2192;
  const count = ring + (hills ? 2380 : 0);
  foothillHaze(mat, false);
  const mesh = new THREE.InstancedMesh(geometry, mat, count);
  const rng = mulberry32(125),
    m = new THREE.Matrix4(),
    v = new THREE.Vector3(),
    tint = new THREE.Color();
  for (let i = 0; i < ring; i++) {
    const a = ((i + rng()) * Math.PI * 2) / ring;
    const d = i%3 ? radius - 57 + rng() * 16 + Math.sin(a * 14) * 5
      : radius + 65 + rng()*30+Math.sin(a*11)*6;
    const s = 0.47 + rng() * 0.75;
    m.makeRotationY(a + rng() * 2).scale(v.set(s, s * (0.71 + rng() * 0.54), s));
    m.setPosition(Math.sin(a) * d, 0, Math.cos(a) * d);
    mesh.setMatrixAt(i, m);
    const shade = 0.51 + rng() * 0.68;
    mesh.setColorAt(i, tint.setRGB(shade * (0.89 + 0.34 * rng()), shade, shade * (0.86 + 0.27 * rng())));
  }
  if (hills) {
    const g = hills.geometry;
    const p = g.attributes.position;
    const index = g.index.array;
    const normal = g.attributes.normal;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3();
    // Barycentric planting respects the actual hill triangles, independent
    // of seed, grid resolution and the amplitude of each outcrop.
    let written = ring;
    for (let j = 0; j < 24000 && written < count; j++) {
      const item = 3 * Math.floor((rng() * index.length) / 3);
      const k = index[item];
      if (normal.getY(k) < 0.67 || p.getY(k) < 6 || p.getY(k) > 89 || p.getX(k) < -82) continue;
      a.fromBufferAttribute(p, k);
      const stand = Math.sin(0.043 * a.x + 0.013 * a.z) * 0.55 + Math.sin(0.068 * a.z - 0.008 * a.x) * 0.43;
      if (stand < -0.28 || (a.y > 74 && stand < 0.34)) continue;
      b.fromBufferAttribute(p, index[item + 1]).sub(a);
      c.fromBufferAttribute(p, index[item + 2]).sub(a);
      const u = Math.sqrt(rng()),
        q = u * rng();
      a.addScaledVector(b, u - q).addScaledVector(c, q);
      const size = 0.42 + 0.77 * rng();
      m.makeRotationY(rng() * 6.28).scale(v.set(size, size * (1 + rng() * 0.71), size));
      m.setPosition(a.x, a.y - 1.35, a.z);
      mesh.setMatrixAt(written, m);
      const light = 0.47 + 0.43 * rng() + 0.21 * stand;
      mesh.setColorAt(written++, tint.setRGB(light * 0.69, light, light * 0.92));
    }
    mesh.count = written;
  }
  mesh.name = 'Aster · Fir belt';
  mesh.computeBoundingSphere();
  return mesh;
}

export function foothills(radius) {
  const n = 372,
    layers = 18;
  const positions = [],
    colors = [],
    idx = [];
  const rng = mulberry32(71422),
    shade = new THREE.Color(),
    baze = new THREE.Color('#617553');
  const outcrop = new THREE.Color('#816854'),
    peak = new THREE.Color('#57556a');
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const far = 266 + Math.sin(3 * a) * 63 + Math.cos(7 * a) * 56;
    // Keep the first slope outside even the 44 m flight overshoot.
    const base=Math.max(radius+15,RAILWAY.radius+48);
    // Leave a sight line west to the towers of Halvard and the aqueduct.
    const visible = THREE.MathUtils.smoothstep(Math.sin(a), -0.44, 0.02);
    const stones = rng();
    for (let j = 0; j <= layers; j++) {
      const k = j / layers;
      const d = base + k * far;
      const x = d * Math.sin(a),
        z = d * Math.cos(a);
      const crest = Math.sin(Math.pow(k, 1.05 + Math.sin(a * 2) * 0.32) * Math.PI);
      const height =
        47 +
        19 * Math.cos(a * 6 + k * 2) +
        15 * Math.cos(a * 11 - k * 2) +
        12 * Math.sin(a * 24 + k * 4) +
        13 * Math.sin(a * 43 - k * 5) +
        19 * Math.sin(a * 3 + k * 10) +
        9 * Math.sin(76 * a + 2 * k) +
        stones * 15;
      const y = -3 + visible * crest * Math.max(5, height + 15 * (rng() - 0.5));
      positions.push(x, y, z);
      shade
        .copy(baze)
        .lerp(outcrop, Math.max(0.1, y / 85))
        .lerp(peak, 0.1 + k * 0.57)
        .multiplyScalar(0.64 + 0.32 * rng());
      colors.push(shade.r, shade.g, shade.b);
      if (j === 0) continue;
      const v = i * (layers + 1) + j,
        m = ((i + 1) % n) * (layers + 1) + j;
      idx.push(v - 1, v, m - 1, m - 1, v, m);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(
    g,
    foothillHaze(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), true),
  );
  mesh.name = 'Aster · Outlying hills';
  return mesh;
}
