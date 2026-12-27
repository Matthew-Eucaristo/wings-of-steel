// The upper row holds a curved bracken frond and a low clump of grass.
// Bottom cells supply bellflowers and sunlit plumes. Each sprite starts
// at the middle of the cell's lower edge, where the geometry touches soil.
import { mulberry32 } from '../random.js';

export function wildflowerAtlas() {
  const map =
    typeof document === 'undefined' ? new OffscreenCanvas(512, 512) : document.createElement('canvas');
  map.width = map.height = 512;
  const c = map.getContext('2d', { willReadFrequently: true });
  const random = mulberry32(7581);
  const pi = Math.PI;
  const greens = ['#64903f', '#7ba544', '#88b750', '#5fa14f', '#a4bc4e'];
  function leaf(x, y, w, h, rot, color) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-w, -h * 0.34, 0, -h);
    c.quadraticCurveTo(w * 0.74, -h * 0.58, 0, 0);
    c.fill();
    c.restore();
  }
  function stalk(x, y, a, b, thickness, color) {
    c.strokeStyle = color;
    c.lineWidth = thickness;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  const offset = (i) => 7 * Math.sin(i * 0.18);
  for (let i = 0; i < 23; i++) {
    const f = i / 23,
      x = 128 + offset(i),
      y = 251 - f * 224;
    stalk(x, y, 128 + offset(i + 1), y - 10, 4.2 - 2.2 * f, '#c8b667');
    const shade = 0.78 + f * 0.28;
    for (let sign of [-1, 1]) {
      const w = (0.45 + 0.75 * Math.sin(0.63 + f * 2.82)) * (1 - f * 0.25);
      const angle = sign * (1.32 - 0.75 * f + random() * 0.16);
      const v = 105 * w * (0.89 + 0.1 * random());
      const tint = greens[Math.floor(random() * 5)];
      leaf(x, y, 14 * w, v, angle, tint);
      for (let i = 0; i < 8; i++) {
        const t = i / 9;
        const bx = x + Math.sin(angle) * t * v,
          by = y - Math.cos(angle) * t * v;
        leaf(bx, by, 8 * w, (0.12 + 0.08 * random()) * v, angle + 0.54, tint);
        leaf(bx, by, 8 * w, (0.17 + 0.09 * random()) * v, angle - 0.54, tint);
      }
      stalk(x, y, x + Math.sin(angle) * v * 0.83, y - Math.cos(angle) * v * 0.83, shade, '#a5b858');
    }
  }
  leaf(128 + offset(23), 30, 11, 25, -0.22, '#b3cd58');

  for (let i = 0; i < 69; i++) {
    const x = 384 + (random() - 0.5) * 150;
    const size = 81 + random() * 153;
    const sign = random() > 0.5 ? 1 : -1;
    const dx = sign * Math.min(random() * 86, 120 - sign * (x - 384));
    c.fillStyle = greens[Math.floor(random() * 5)];
    c.beginPath();
    c.moveTo(x - 5, 253);
    c.quadraticCurveTo(x - 5, 235 - size * 0.68, x + dx, 253 - size);
    c.quadraticCurveTo(x + 7, 246 - size * 0.47, x + 4, 253);
    c.fill();
  }
  for (let bed = 0; bed < 2; bed++) {
    const base = 128 + 256 * bed;
    const colors = bed
      ? ['#ffb730', '#ffeecd', '#f39d36', '#ffc852']
      : ['#ddd5ff', '#999bff', '#aa8feb', '#f9ddfe'];
    for (let i = 0; i < 38; i++) {
      const x = base + (random() - 0.5) * 155;
      leaf(
        x,
        510,
        8 + random() * 17,
        27 + 86 * random(),
        (random() - 0.5) * 0.97,
        greens[Math.floor(random() * 4)],
      );
    }
    for (let i = 0; i < 14; i++) {
      const x = base + (random() - 0.5) * 173,
        y = 279 + random() * 138;
      const root = base + (x - base) * 0.62;
      stalk(root, 509, x, y, 2.7, '#96ae40');
      for (let j = 0; j < 7; j++) {
        const f = 0.2 + j * 0.098;
        const bx = root + (x - root) * f,
          by = 509 + (y - 509) * f;
        leaf(bx, by, 14, 23 + 22 * random(), (j % 2 === 0 ? 1 : -1) * (0.68 + 0.52 * random()), greens[j % 5]);
      }
      for (let j = 0; j < 4; j++) {
        const X = x + (j ? random() * 24 - 12 : 0),
          Y = y + 14 * j;
        const petal = colors[Math.floor(random() * 4)];
        if (bed && j > 0) {
          leaf(x, y + 9 * j, 9, 12 + random() * 6, (j % 2 ? 1 : -1) * 1.1, petal);
          continue;
        }
        for (let k = 0; k < 6; k++) leaf(X, Y, bed ? 13 : 9, bed ? 16 : 10, (k * pi) / 3, petal);
        c.fillStyle = bed ? '#f48712' : '#ffc76a';
        c.beginPath();
        c.arc(X, Y, bed ? 5 : 3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  return { canvas: map, srgb: true, repeat: false, anisotropy: 2 };
}
