import * as T from 'three';
import {
  hinge,
  assemble,
  night,
  iron,
  brass,
  gild,
  steel,
  brassDark,
  ivory,
  pearl,
  blue,
  verdigris,
  wine,
  hot,
  coal,
  white,
  cold,
} from './ironwork.js';
import { dialFace } from './dial.js';
const halfPi = Math.PI * 0.5;
const sides = [-1, 1];

function liftFrame(housing, mats) {
  assemble(housing, mats, (a, l) => {
    a.plate(0, 0.11, 0, 17.53, 7.21, 12, iron);
    a.plate(0, -1.47, 4.68, 15, 6.99, 6.13, brassDark, -0.2);
    for (let k = 0; k < 3; k++) {
      a.plate(0, 0.13 - k * 2, 7.69 - k * 0.31, 11.97 - k * 2.34, 2.31, 1.36, blue, -0.27);
      a.box(0, -0.75 - k * 2, 8.26 - k * 0.31, 11.85 - k * 2.34, 0.38, 0.34, gild, -0.27);
    }
    for (const i of sides) {
      a.plate(i * 8.74, 0.48, -0.36, 4.1, 6.27, 10.64, ivory, 0.17);
      a.plate(i * 8, -3.62, -1.68, 6.34, 7.43, 7.77, wine, 0.13, i * 0.22);
      for (const k of [0, 1, 2]) {
        a.plate(
          i * (11.46 + k * 0.39),
          -0.48 - k * 2.29,
          -0.4,
          2.34,
          3.12,
          10.42 + 0.48 * k,
          blue,
          0.16,
          i * 0.37,
        );
        a.plate(
          i * (11.56 + k * 0.39),
          -1.37 - k * 2.29,
          -0.4,
          2.61,
          0.38,
          10.63 + 0.5 * k,
          gild,
          0.16,
          i * 0.37,
        );
      }
    }
    // A movable passenger lift set into the belt.
    a.plate(0, -1, 8.32, 4.42, 6.83, 0.42, night);
    for (const side of sides) {
      a.box(0.76 * side, -1.34, 8.67, 1.48, 4.76, 0.36, brassDark);
      a.box(1.83 * side, -1, 8.68, 0.32, 6.29, 0.38, brass);
      l.box(0.76 * side, 0.084, 8.88, 0.68, 1.19, 0.14, hot);
    }
    a.box(0, -3.93, 9, 5.13, 0.53, 2.89, steel);
    for (const k of [0, 1, 2]) a.box(0, -1.22 - k * 0.97, 8.94, 3.19, 0.2, 0.24, brass);
    // Car number nine. Match the brass knocker's face to the pilot’s
    // fingertips, including the thickness of the glove and guard.
    for (const side of sides) {
      const x = side * 0.74;
      for (const y of [-0.96, -1.91, -2.91]) {
        a.box(x, y, 8.867, 1.26, 0.4, 0.05, night);
        a.box(x, y, 8.896, 1.19, 0.334, 0.036, blue);
        a.box(x, y, 8.92, 1.13, 0.281, 0.023, iron);
        for (const column of [-1, 1]) {
          const u = x + 0.537 * column;
          for (const v of [-0.108, 0.108]) a.bead(u, y + v, 8.945, 0.015, gild);
        }
      }
      for (const i of [-1, 1]) {
        a.box(x + i * 0.42, 0.071, 8.937, 0.061, 1.46, 0.08, brass);
        a.box(x, 0.071 + i * 0.713, 8.938, 0.88, 0.08, 0.081, brass);
      }
      const hinge = side * 1.449;
      for (const u of [-1.61, -1.91, -2.59, -2.89]) {
        a.drum(hinge, u, 8.939, 0.062, 0.29, iron);
        a.drum(hinge, u - 0.09, 8.939, 0.067, 0.051, brass);
        a.drum(hinge, u + 0.105, 8.939, 0.068, 0.034, gild);
      }
      for (let j = 0; j < 8; j++) a.bead(x - 0.433 + j * 0.123, -2.19, 9.059, 0.024, brassDark);
    }
    a.disc(0.669, -1.923, 8.945, 0.159, 0.052, brass);
    a.disc(0.669, -1.923, 8.981, 0.135, 0.044, night);
    a.disc(0.669, -1.923, 9.016, 0.086, 0.052, gild);
    a.ring(0.669, -1.923, 9.004, 0.13, brass);
    a.face(10, 0.669, -1.923, 9.025, 0.108, 0.016, 0.016, 0.056, steel);
    for (const side of sides) {
      const x = -0.724 + side * 0.075;
      a.box(x, -1.9, 8.946, 0.024, 0.21, 0.032, gild, 0, side < 0 ? 0 : -0.55);
      for (const k of sides) a.box(x, -1.9 + k * 0.096, 8.946, side < 0 ? 0.085 : 0.153, 0.019, 0.038, gild);
    }
    a.box(-0.649, -1.9, 8.946, 0.024, 0.21, 0.032, gild, 0, 0.55);
    a.disc(0, 1.48, 8.6, 0.88, 0.56, brass);
    l.disc(0, 1.48, 8.97, 0.55, 0.24, cold);
    a.drum(0, 4.44, 0, 6.56, 8.1, night);
    for (let k = 0; k < 5; k++) {
      a.drum(0, 2.82 + 1.23 * k, 0, 7.41, 0.62, k === 0 ? gild : steel);
      l.drum(0, 3.31 + 1.23 * k, 0, 6.82, 0.49, k < 3 ? coal : hot);
    }
    for (const i of sides) {
      for (const f of sides) {
        a.drum(i * 5.71, 6.48, 3.14 * f, 1.42, 9.93, brassDark, 0.08 * f, -0.25 * i);
        a.drum(i * 5.71, 6, 3.14 * f, 1.24, 8.96, steel, 0.11 * f, -0.25 * i);
        a.drum(i * 5.3, 4.44, 3 * f, 1.63, 0.57, brass, 0.08 * f, -0.25 * i);
      }
    }
  });
}

function belfry(torso, mats) {
  assemble(torso, mats, (a, l) => {
    // Tiered copper armour bridged over an open furnace.
    a.plate(0, 13.6, -1.13, 21, 14.58, 12.71, blue);
    a.plate(0, 17, -1.9, 28, 11.68, 12.85, iron);
    a.plate(0, 20.02, -1.6, 36.2, 6.5, 14.96, verdigris);
    a.plate(0, 22.26, -1.9, 39.84, 3.09, 14.3, brassDark);
    a.plate(0, 23.65, -1.94, 42.5, 0.55, 14.7, gild);
    a.plate(0, 24, -1.88, 22.61, 3.74, 14.06, iron);
    a.plate(0, 26.15, -1.65, 20.67, 0.78, 14.34, brass);
    a.drum(0, 27.32, -1, 8.16, 3.19, blue);
    for (let k = 0; k < 3; k++) {
      a.drum(0, 26.73 + k * 0.94, -1, 8.59, 0.57, steel);
      l.drum(0, 27.11 + k * 0.94, -1, 8.32, 0.23, hot);
    }
    for (const i of sides) {
      for (let k = 0; k < 4; k++) {
        const x = i * (8.91 + k * 1.36),
          y = 11.4 + 3.22 * k;
        a.plate(x, y, 3.13, 6.74, 5.17, 6.84, k % 2 ? pearl : ivory, 0.12, -i * 0.43);
        a.plate(x + i * 0.21, y - 0.5, 6.53, 7.48, 0.72, 0.91, brass, 0.12, -i * 0.43);
        a.box(x + i * 0.35, y + 0.21, 6.73, 5.85, 0.29, 0.82, steel, 0.12, -i * 0.43);
        a.bead(x + i * 2.49, y + 0.64, 6.77, 0.35, gild);
      }
      a.plate(i * 14.41, 20.19, 3.12, 5.61, 4.75, 8.32, blue, 0, -i * 0.39);
      a.disc(i * 15.16, 20.72, 7.43, 2.53, 1.35, brass);
      a.disc(i * 15.16, 20.72, 8.33, 2.12, 0.64, iron);
      l.disc(i * 15.16, 20.72, 8.71, 1.67, 0.34, hot);
      a.face(8, i * 15.16, 20.72, 8.91, 0.84, 0.16, 1.86, 0.23, brassDark);
      for (let j = 0; j < 4; j++) {
        const x = i * (17.82 + j * 2.76);
        a.box(x, 20, -1.24, 2.87, 4.21, 11, iron, 0, j < 2 ? 0 : -0.19 * i);
        a.box(x, 22.24, -1.25, 2.72, 0.3, 11.43, brass);
        a.box(x, 20.27, 4.36, 1.79, 2.46, 0.52, brassDark);
        l.box(x, 20.32, 4.71, 0.61, 1.87, 0.21, coal);
        a.box(x, 20.27, -6.78, 1.24, 4.01, 0.38, ivory);
        a.plate(x, 17.52 + j * 0.45, -1.24, 4.33, 1.34, 8.38, steel, 0, j < 2 ? 0 : -0.25 * i);
      }
      // Cooling flues span the back with a spiral procession of lamps.
      for (let j = 0; j < 4; j++) {
        const x = i * (6.24 + j * 2.73),
          z = -8.95 + 0.65 * j;
        const y = 35.72 - j * 2.56;
        a.pipe(x, (y + 9) * 0.5, z, 1.11, y - 9, iron);
        a.pipe(x, (y + 12) * 0.5, z, 1.39, y - 14, brassDark);
        for (const d of [0, 1.24, 6.79]) a.drum(x, y - d, z, 1.51, 0.68, brass);
        a.drum(x, y + 0.37, z, 1.24, 0.19, night);
        l.drum(x, y + 0.44, z, 0.93, 0.16, coal);
        l.drum(x, y - 2.21, z, 1.41, 0.43, hot);
        a.box(x, 16.75, z - 1.37, 0.36, 14.71, 0.37, gild);
      }
    }
    // Radial window around the two toothed ratchets.
    for (const i of sides) {
      const y = 16.26,
        z = i > 0 ? 6.66 : -8.85;
      a.disc(0, y, z, 8.83, 3.28, night);
      a.disc(0, y, z + i * 1.62, 8.25, 0.51, brassDark);
      l.disc(0, y, z + i * 1.92, 7.93, 0.23, i === 1 ? hot : coal);
      a.ring(0, y, z + i * 1.96, 8.09, gild);
      a.ring(0, y, z + i * 2.13, 7.64, brass);
      a.face(32, 0, y, z + i * 2.21, 8.38, 0.5, 1.68, 0.48, steel);
      a.face(8, 0, y, z + i * 2.74, 6.93, 0.34, 3.63, 0.72, brassDark);
    }
  });
  const wheels = sides.map((i) => {
    const m = hinge(torso, 0, 16.26, i > 0 ? 9 : -11.39);
    assemble(m, mats, (a, l) => {
      a.disc(0, 0, 0, 5.54, 1.23, blue);
      a.ring(0, 0, i * 0.38, 5.56, gild);
      a.face(24, 0, 0, 0, 6.09, 0.92, 2.24, 0.92, iron);
      a.face(12, 0, 0, i * 0.72, 3.49, 1.46, 3.56, 0.46, steel);
      l.face(12, 0, 0, i, 0.02 + 3.58, 0.58, 2.41, 0.28, i === 1 ? hot : coal);
      a.disc(0, 0, i * 0.92, 2.6, 1.33, brassDark);
      a.ring(0, 0, i * 1.52, 2.28, gild);
      l.disc(0, 0, i * 1.7, 1.81, 0.43, white);
      a.face(8, 0, 0, i * 1.88, 1.42, 0.28, 1.31, 0.3, iron);
      a.disc(0, 0, i * 2, 0.99, 0.42, brass);
    });
    return m;
  });
  return wheels;
}

function mask(head, mats) {
  assemble(head, mats, (a, l) => {
    a.plate(0, 0, -1.57, 13.48, 11.42, 9.3, blue, -0.11);
    for (const i of sides) {
      a.plate(i * 6.89, -0.65, -1.5, 2.45, 12.55, 8.31, ivory, -0.24, -i * 0.087);
      a.plate(i * 7.31, 2.17, -1.25, 2.58, 6.1, 8.7, brass, -0.16, -i * 0.1);
      for (let j = 0; j < 3; j++) {
        a.plate(
          i * (7.5 + j * 1.17),
          1.65 + j * 2.13,
          -0.14 - j * 0.68,
          1.31,
          5.35,
          3.23,
          steel,
          -0.08,
          -i * 0.41,
        );
        a.spike(i * (9.15 + j * 1.21), 5.73 + j * 2.12, -0.62 - j * 0.68, 0.87, 6.1, gild, -0.1, -i * 0.4);
      }
      a.disc(i * 5.56, -4.63, 2.77, 1.41, 1.02, brass);
      l.disc(i * 5.56, -4.63, 3.32, 0.92, 0.35, hot);
    }
    a.disc(0, 0, 2.55, 7.54, 2.47, iron);
    a.ring(0, 0, 3.68, 7.15, brass);
    a.face(12, 0, 0, 3.67, 7.13, 0.74, 1.32, 0.73, pearl);
    a.ring(0, 0, 4.23, 6.44, gild);
    a.ring(0, 0, 4.63, 6.07, night);
    a.face(16, 0, 0, 4.14, 7.44, 0.52, 2.51, 0.65, brass, Math.PI / 16);
    a.box(0, 6.54, -0.77, 8.69, 2.28, 7.36, iron);
    a.plate(0, 7.33, -0.88, 8.92, 1.43, 7.74, gild);
    a.drum(0, 9, -0.81, 4.24, 3.17, blue);
    l.drum(0, 9.31, -0.81, 4.28, 0.71, cold);
    a.drum(0, 10.44, -0.81, 4.97, 0.74, brass);
    a.box(0, -5.9, 3.21, 3.68, 1.26, 3.86, ivory);
    a.spike(0, -7.24, 5.11, 1.82, 5.23, gild, -2.91);
    a.disc(0, 0, -6.26, 6.18, 1.21, brassDark);
    a.disc(0, 0, -7.14, 5.53, 1.02, iron);
    a.face(24, 0, 0, -7.75, 4.35, 0.73, 2.31, 0.72, steel);
    l.ring(0, 0, -7.99, 4.1, hot);
    for (let i = -3; i <= 3; i++) a.box(i * 0.82, 0, -8, 0.51, 5.61, 0.99, steel);
  });
  const dial = new T.Mesh(
    new T.CircleGeometry(5.84, 48),
    new T.MeshBasicMaterial({ map: dialFace(true), color: new T.Color(2.36, 1.88, 1.12) }),
  );
  dial.position.z = 4.62;
  head.add(dial);
  return [0, 1].map((i) => {
    const h = hinge(head, 0, 0, 4.84 + i * 0.44);
    assemble(h, mats, (a, l) => {
      const len = i === 0 ? 4.39 : 3.25;
      a.box(0, len * 0.33, 0, 0.35, len * 1.38, 0.38, iron);
      a.box(0, len - 0.49, 0, 0.94, 0.94, 0.31, night, 0, 0.785);
      a.disc(0, 0, 0, 0.74, 0.58, gild);
      l.disc(0, 0, 0.4, 0.52, 0.18, cold);
    });
    return h;
  });
}

export function cuirass(root, mats) {
  liftFrame(root, mats);
  const torso = hinge(root, 0, 0, 0);
  const wheels = belfry(torso, mats);
  const head = hinge(torso, 0, 35.06, 1.83);
  const hands = mask(head, mats);
  return { torso, head, wheels, hands };
}
