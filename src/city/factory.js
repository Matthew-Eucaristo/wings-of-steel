import * as T from 'three';
import { Masonry } from '../district.js';
import { VCylinder } from '../collision.js';
import { mulberry32 } from '../util.js';

const brass = 0xe2b568,
  cream = 0xe7d3a9,
  iron = 0x3b4448,
  dark = 0x20272d,
  slate = 0x546263;
const colors = [0x2b6259, 0x753f24, 0x893d31, 0x335868, 0x584c3f];
const tube = new T.CylinderGeometry(1, 1, 1, 12);
const disc = new T.CylinderGeometry(1, 1, 1, 24);
const marks = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
// A stencilled siding code with two real digits remains readable from a cable.
function numeral(a, x, y, z, digit, size) {
  for (const key of marks[digit]) {
    const i = 'agd'.indexOf(key);
    if (i !== -1) a.box(x, y + (1 - i) * size, z, size * 0.94, size * 0.192, 0.045, cream);
    else {
      const j = 'fbec'.indexOf(key);
      a.box(
        x + ((j % 2) - 0.5) * size,
        y + (j < 2 ? 0.5 : -0.5) * size,
        z,
        0.192 * size,
        size * 0.84,
        0.045,
        cream,
      );
    }
  }
}

export function millUV(geometry, w, d, h) {
  const { uv, position, color } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const width = i < 8 ? d : w;
    const span = Math.max(2, Math.round(width / 5.46));
    const floors = Math.max(2, Math.round((h - 1.2) / 5.25));
    uv.setXY(i, ((uv.getX(i) * 8) / width) * span, ((uv.getY(i) * 6.4) / (h - 1.2)) * floors);
    if (position.getY(i) < 0) color.setXYZ(i, color.getX(i) * 0.62, color.getY(i) * 0.6, color.getZ(i) * 0.57);
  }
  return geometry;
}

function shutter(a, half, code, paint, large) {
  const z = half + 0.17,
    top = large ? 6.9 : 5.53,
    w = large ? 7.08 : 5.78;
  a.box(0, top * 0.5, z - 0.1, w + 0.9, top, 0.36, iron);
  a.box(0, top * 0.5, z + 0.06, w + 0.21, top - 0.14, 0.16, dark);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + 0.17);
    a.box(x, top * 0.5, z + 0.23, 0.34, top, 0.32, slate);
    a.box(x, top * 0.113, z + 0.39, 0.35, top * 0.226, 0.077, brass);
    for (let k = 0; k < 3; k++) a.box(x, 0.338 + k * 0.36, z + 0.435, 0.36, 0.162, 0.046, dark, 0, 0.346);
    a.box(side * w * 0.25, top * 0.5, z + 0.18, w * 0.5 - 0.084, top - 0.3, 0.146, paint);
    a.box(side * w * 0.25, top * 0.5, z + 0.258, w * 0.5 - 0.1, 0.16, 0.063, iron);
    a.box(side * w * 0.25, top * 0.16, z + 0.26, w * 0.5 - 0.09, 0.21, 0.1, brass);
    a.box(side * w * 0.25, top * 0.889, z + 0.26, w * 0.5 - 0.09, 0.1, 0.078, cream);
    for (let k = 0; k <= 4; k++)
      a.box(side * (0.14 + (k * (w * 0.5 - 0.23)) / 4), top * 0.51, z + 0.259, 0.06, top - 0.38, 0.093, slate);
    a.box(side * 0.233, 2.3, z + 0.322, 0.084, 0.66, 0.14, brass);
  }
  a.box(0, top + 0.22, z, w + 1.66, 0.47, 0.83, slate);
  a.box(0, top + 0.43, z + 0.38, w + 1.78, 0.106, 0.36, brass);
  for (const side of [-1, 1]) {
    a.box(side * 0.555, top * 0.702, z + 0.31, 1.12, 1.72, 0.086, paint);
    numeral(a, side * 0.554, top * 0.702, z + 0.384, side < 0 ? Math.floor(code / 10) : code % 10, 0.665);
    a.box(side * 2.08, top * 0.704, z + 0.326, 1.255, 0.113, 0.108, cream);
    a.box(side * 1.91, top * 0.651, z + 0.321, 0.704, 0.095, 0.086, cream);
  }
}

// Put real metal cylinders on the flat buildings. Keep them inside the
// parapet and away from the central landing area, attach them to their owner.
function fan(house, a, add, lx, lz, r) {
  const { x, z, yaw, h } = house;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const dx = x + c * lx + s * lz,
    dz = z - s * lx + c * lz;
  const base = h + 0.16;
  for (const [y, radius, dy, tone] of [
    [0.31, r, 0.63, iron],
    [0.65, r * 1.014, 0.13, brass],
    [0.721, r * 0.89, 0.035, dark],
    [0.776, r * 0.21, 0.14, cream],
  ]) {
    a.piece(disc, lx, base + y, lz, radius, dy, radius, tone);
  }
  for (let i = 0; i < 4; i++) {
    a.basis(dx, dz, yaw + (i * Math.PI) / 4);
    a.box(0, base + 0.764, 0, r * 0.177, 0.045, r * 1.688, slate);
  }
  a.basis(x, z, yaw);
  add(new VCylinder(dx, dz, r, base - 0.06, base + 0.845, { surface: 'metal' }));
}
function louver(a, w, h, rise) {
  const z = w * 0.5 + 0.046;
  const r = Math.min(rise * 0.328, 2.42);
  const y = h + 0.385 * rise;
  a.piece(disc, 0, y, z, r, 0.256, r, iron, Math.PI / 2);
  a.piece(disc, 0, y, z + 0.155, r * 0.89, 0.14, r * 0.89, brass, Math.PI / 2);
  a.piece(disc, 0, y, z + 0.231, r * 0.814, 0.06, r * 0.814, dark, Math.PI / 2);
  for (let i = -3; i < 4; i++) {
    const len = 2 * r * Math.sqrt(0.828 ** 2 - (i * 0.206) ** 2);
    a.box(0, y + i * r * 0.206, z + 0.284, len, r * 0.128, 0.16, slate, -0.16);
  }
}
function lantern(a, x, y, z) {
  a.box(x, y + 0.21, z, 0.25, 0.392, 0.4, iron);
  a.box(x, y, z + 0.28, 0.69, 0.086, 0.64, dark);
  a.box(x, y - 0.135, z + 0.28, 0.51, 0.214, 0.455, brass);
  a.box(x, y - 0.267, z + 0.28, 0.54, 0.065, 0.476, slate);
}

export function foundryDetails(house, rise, code, add) {
  const { x, z, yaw, w, h, d } = house;
  const a = new Masonry(x, z, yaw);
  a.bands = [];
  const paint = colors[code % colors.length],
    rng = mulberry32(code * 1394731);
  const floors = Math.max(2, Math.round((h - 1.2) / 5.25));
  for (let i = 0; i < 4; i++) {
    const front = i % 2 === 0,
      width = front ? w : d,
      half = (front ? d : w) * 0.5;
    const bays = Math.max(2, Math.round(width / 5.46));
    a.basis(x, z, yaw + (i * Math.PI) / 2);
    const zf = half + 0.071;
    a.box(0, 1.242, zf, width + 0.468, 0.264, 0.341, 0xae9068);
    a.box(0, h - 0.032, zf, width + 0.6, 0.416, 0.638, iron);
    a.box(0, h - 0.184, zf + 0.324, width + 0.6, 0.091, 0.103, brass);
    for (let n = 0; n <= bays; n++) {
      const px = -width * 0.5 + (n * width) / bays;
      const corner = n === 0 || n === bays;
      const column = corner ? 0.69 : 0.378;
      if (!front && corner) continue;
      const foot = front && Math.abs(px) < 4.24 ? 7.3 : 0;
      a.box(px, (h + foot) * 0.5, zf, column, h - foot, 0.42, slate);
      a.box(px, (h + foot) * 0.5, zf + 0.184, column * 0.53, h - foot, 0.126, iron);
      a.box(px, h - 0.437, zf, column + 0.229, 0.42, 0.606, 0xbc9b73);
      if (!foot) {
        a.box(px, 0.73, zf, column + 0.264, 1.46, 0.678, 0x897459);
        if (!corner && n % 2 === 0) lantern(a, px, 4.4, zf + 0.157);
      }
    }
    for (let floor = 1; floor < floors; floor++) {
      const band = 1.2 + ((h - 1.2) * floor) / floors;
      a.box(0, band, zf, width, 0.138, 0.208, iron);
    }
    if (front) {
      shutter(a, half, code, paint, h > 17);
      const side = i === 0 ? -1 : 1;
      a.piece(tube, side * (width / 2 - 0.52), h * 0.5, zf + 0.2, 0.145, h, 0.145, 0x8c5a37);
      for (let k = 1; k <= 3; k++)
        a.piece(tube, side * (width / 2 - 0.52), h * k * 0.25, zf + 0.2, 0.176, 0.18, 0.176, slate);
    } else if (rise > 0) {
      louver(a, w, h, rise);
      for (const sign of [-1, 1]) {
        const sl = Math.hypot(d * 0.5, rise);
        a.box(
          sign * (d * 0.25 + 0.3),
          h + rise * (0.5 - 0.6 / d) - 0.051,
          w * 0.5 + 0.307,
          sl * (1 + 1.2 / d),
          0.397,
          0.515,
          iron,
          0,
          -sign * Math.atan2(rise, d / 2),
        );
      }
    }
  }
  a.basis(x, z, yaw);
  if (rise) {
    a.box(0, h + rise, 0, w + 1.34, 0.24, 0.578, slate);
    for (const side of [-1, 1]) {
      const pitch = Math.atan2(rise, d * 0.5) * side,
        length = Math.hypot(d * 0.5, rise);
      const span = w * 0.72;
      const zc = side * 0.215 * d,
        yc = h + rise * 0.57 + 0.134;
      a.box(0, yc, zc, span, 0.16, length * 0.338, 0x35434a, pitch);
      a.box(0, yc + 0.086, zc, span - 0.33, 0.087, length * 0.338 - 0.31, 0x719094, pitch);
      for (let i = -5; i <= 5; i++)
        a.box(i * span * 0.1, yc + 0.135, zc, 0.145, 0.177, length * 0.353, iron, pitch);
      a.box(0, yc + 0.155, zc, span, 0.133, 0.104, slate, pitch);
    }
  } else {
    const side = rng() < 0.5 ? 1 : -1,
      radius = 1.68 + rng() * 0.32;
    for (const s of [-1, 1]) fan(house, a, add, s * (w / 2 - 3.8), side * (d / 2 - 4.1), radius);
    for (const s of [-1, 1]) {
      a.box(0, h + 1.075, s * (d * 0.5 - 0.3), w, 0.122, 0.74, slate);
      a.box(s * (w * 0.5 - 0.3), h + 1.075, 0, 0.74, 0.122, d, slate);
    }
  }
  return a.geometry();
}
