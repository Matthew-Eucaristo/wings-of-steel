import { chassis as c, stance } from './gait.ts';
import {
  hinge,
  assemble,
  tau,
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
} from './ironwork.js';

const halfPi = Math.PI * 0.5;
const sides = [-1, 1];

function axle(m, y, r, w) {
  m.drum(0, y, 0, r, w, night, 0, halfPi);
  for (const i of sides) {
    const j = 0.5 * w * i;
    m.drum(j, y, 0, r * 0.92, 0.45, brass, 0, halfPi);
    m.drum(j + i * 0.25, y, 0, r * 0.78, 0.35, blue, 0, halfPi);
    m.drum(j + i * 0.52, y, 0, r * 0.48, 0.5, brassDark, 0, halfPi);
    m.drum(j + i * 0.75, y, 0, r * 0.34, 0.18, gild, 0, halfPi);
    for (let k = 0; k < 6; ++k) {
      const a = (tau * k) / 6;
      m.drum(
        j + i * 0.46,
        y + Math.sin(a) * r * 0.64,
        Math.cos(a) * r * 0.64,
        r * 0.069,
        0.22,
        steel,
        0,
        halfPi,
      );
    }
  }
}
function hose(m, s, y, z, length, r, rotation = 0) {
  m.pipe(s, y, z, r, length, steel, rotation);
  for (const sign of sides) {
    const d = sign * length * 0.325;
    m.drum(
      s,
      y + d * Math.cos(rotation),
      z + d * Math.sin(rotation),
      r * 1.45,
      0.36 * length,
      brassDark,
      rotation,
    );
    m.drum(
      s,
      y + 0.62 * d * Math.cos(rotation),
      z + 0.62 * d * Math.sin(rotation),
      r * 1.67,
      0.63,
      brass,
      rotation,
    );
  }
}
export function leg(root, mats, side) {
  const thigh = hinge(root, c.hipSpan * side);
  const knee = hinge(thigh, 0, -c.thigh);
  const ankle = hinge(knee, 0, -c.shin);
  assemble(thigh, mats, (m, lights) => {
    axle(m, 0, 3.2, 7.3);
    m.drum(0, -8.21, 0, 2.61, 15, iron);
    m.taper(0, -6, 0, 4.31, 6.2, blue, Math.PI);
    m.drum(0, -5, 0, 4.26, 0.53, gild);
    m.drum(0, -8.95, 0, 3.64, 0.68, brass);
    for (const i of sides) {
      hose(m, i * 2.34, -11, -1.65, 10.45, 0.48);
      m.plate(i * 1.97, -9.4, 2.41, 2.7, 8.51, 1.35, ivory, 0, i * 0.095);
      m.box(i * 1.97, -9.55, 3.16, 0.3, 7.52, 0.25, brass, 0, i * 0.095);
    }
    for (let i = 0; i < 5; i++) {
      m.drum(0, -10 - i * 0.99, 0, 2.91, 0.48, steel);
      lights.drum(0, -10.45 - i * 0.99, 0, 2.76, 0.16, coal);
    }
  });
  assemble(knee, mats, (m, lights) => {
    axle(m, 0, 3.67, 7.8);
    m.taper(0, -8.1, -0.12, 3.68, 12.66, blue);
    m.plate(0, 0.41, 2.95, 5.87, 4.2, 3.06, ivory, 0.24);
    m.plate(0, 0.65, 4.27, 2.83, 2.83, 0.83, brass, 0.24, 0.785);
    lights.box(0, 0.65, 4.72, 1.38, 1.38, 0.17, hot, 0.24, 0.785);
    for (const i of sides) {
      m.plate(i * 2.17, -8.19, 2.14, 2.28, 10.68, 2.38, ivory, -0.1, -i * 0.09);
      hose(m, i * 2.86, -8.75, -1.92, 12.42, 0.52, -0.072);
      m.box(i * 2.38, -8.79, 3.45, 0.47, 9.47, 0.44, brass, -0.1, -i * 0.09);
      m.spike(i * 2.1, -4.68, -2.98, 1.26, 5.7, steel, -0.72);
    }
    m.plate(0, -8.49, 3.3, 1.92, 11.86, 1.33, brassDark, -0.1);
    for (const k of [3.12, 4.05, 5.13, 12.85, 13.97]) {
      m.drum(0, -k, 0, 3.94, 0.53, brassDark);
      m.drum(0, -k + 0.086, 0, 4.07, 0.26, brass);
    }
    m.plate(0, -13.64, 1, 8.94, 2.98, 7.46, iron);
  });
  assemble(ankle, mats, (m, lights) => {
    m.drum(0, 0, 0, 2.72, 7.04, iron, 0, halfPi);
    m.plate(0, -1.34, 1.86, 9.73, 3.46, 13.21, blue);
    m.plate(0, -2.7, 1.86, 10.04, 1.16, 13.55, night);
    for (let i = -1; i < 2; i++) {
      m.plate(i * 3.35, -1.18, 7.27, 3.18, 3.31, 5.11, ivory, 0.22);
      m.plate(i * 3.35, 0.48, 5.83, 3.11, 1.35, 3.8, brassDark, 0.24);
      m.box(i * 3.35, -2.84, 8.32, 3.13, 0.78, 3.12, iron);
      lights.box(i * 3.35, -1.84, 9.79, 2.49, 0.24, 0.2, coal);
      m.plate(i * 3.06, -1.5, -4.27, 2.87, 3.45, 2.46, steel, -0.12);
    }
    for (const i of sides) {
      m.plate(i * 4.87, -0.24, 1.64, 0.94, 2.96, 12.18, brassDark, 0.03);
      m.box(i * 5.36, -0.29, 1.64, 0.18, 0.56, 12.04, gild, 0.03);
    }
    for (let k = 0; k < 3; k++)
      m.plate(
        0,
        0.84 + k * 0.72,
        5.71 - k * 1.54,
        8.68 - 0.46 * k,
        0.69,
        2.21,
        k === 2 ? brass : steel,
        0.13,
      );
  });
  return { side, thigh, knee, ankle, stance: stance(), step: null };
}

export function arm(root, mats, side) {
  const shoulder = hinge(root, c.armSpan * side, c.yoke - 3.8, 1.9);
  const elbow = hinge(shoulder, 0, -16.31, 0);
  const claw = hinge(elbow, 0, -c.reach, 0);
  assemble(shoulder, mats, (m, l) => {
    axle(m, 0, 4.28, 8.12);
    m.bead(0, 0.5, 0, 4.4, iron);
    m.drum(0, -9.55, 0, 3.62, 10, iron);
    for (const i of sides) {
      m.plate(i * 2.77, -6.29, 2.28, 2.1, 8.77, 3.2, ivory, 0, i * 0.11);
      hose(m, i * 2.11, -9.53, -2.65, 11.97, 0.62, 0.11);
    }
    for (let k = 0; k < 3; k++) {
      const scale = 5.87 - k * 0.42;
      m.taper(0, -1.14 - k * 2.4, 0, scale, 3.77, k === 0 ? verdigris : blue);
      m.drum(0, -2.94 - k * 2.4, 0, scale + 0.07, 0.44, k === 0 ? gild : brass);
      m.box(0, -1.46 - k * 2.37, -scale * 0.92, 1.44, 0.96, 0.45, night);
    }
    for (let k = 0; k < 4; k++) {
      m.drum(0, -9.81 - k * 1.13, 0, 3.89, 0.6, steel);
      l.drum(0, -9.32 - k * 1.13, 0, 3.72, 0.25, coal);
    }
    m.spike(4.6 * side, -3.96, -2, 1.86, 10.56, ivory, -0.45, -side * 0.37);
  });
  assemble(elbow, mats, (m, l) => {
    axle(m, 0, 3.8, 8.32);
    m.taper(0, -8.52, 0, 4.31, 13.87, blue, Math.PI);
    m.radial(8, (j) => {
      m.plate(0, -8.76, 3.8, 2.67, 11.2, 1.07, j % 2 ? ivory : steel, -0.087);
      if (!(j % 2)) m.box(0, -8.7, 4.47, 0.29, 10.34, 0.24, gild, -0.087);
    });
    m.taper(0, -13, 0, 5.41, 7.55, iron);
    for (const k of [4.4, 12, 12.95, 17.04]) {
      m.drum(0, -k, 0, k === 4.4 ? 4.71 : 5.73, 0.67, brassDark);
      m.drum(0, -k + 0.21, 0, k === 4.4 ? 4.76 : 5.76, 0.24, gild);
    }
    m.drum(0, -18.81, 0, 4.66, 4.65, night);
    m.radial(12, (j) => {
      m.box(0, -14.89, 5.24, 1.81, 3.77, 0.68, j % 2 ? blue : wine);
      l.box(0, -14.96, 5.71, 0.62, 2.78, 0.3, hot);
      m.box(0, -18.99, 4.47, 0.85, 4.28, 0.58, brass);
    });
    for (const sign of sides) hose(m, sign * 3.17, -8.01, -2.71, 12.78, 0.47);
  });
  assemble(claw, mats, (m) => {
    m.plate(0, -2.13, 0, 8.74, 6.26, 7.62, blue);
    m.plate(0, -2.13, -3.58, 8.01, 5.67, 1.65, ivory);
    m.disc(0, -2.04, -4.54, 1.92, 0.55, brass);
    m.plate(-side * 4.04, -3.67, 2.61, 2.66, 5.01, 2.39, brassDark, -0.44, side * 0.18);
    m.plate(-side * 3.23, -6.21, 4.3, 2.39, 2.78, 2.41, pearl, -0.38, -side * 0.41);
  });
  const fist = hinge(claw, 0, -4.57, -0.46);
  assemble(fist, mats, (m) => {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 2.21;
      const length = i === 0 || i === 3 ? 3.34 : 4.06;
      m.plate(x, -length * 0.39, 0, 2.06, length, 3.96, steel, -0.12);
      m.plate(x, -length * 0.39, -1.77, 1.74, length - 0.48, 0.84, ivory, -0.12);
      m.drum(x, -length + 0.46, 0.38, 1.48, 1.93, brassDark, 0, halfPi);
      m.plate(x, -length - 0.69, 1.18, 1.87, 2.92, 2.87, ivory, -0.66);
      m.plate(x, -length - 1.57, 2.89, 1.76, 2.8, 1.6, brass, -1.39);
    }
  });
  return { side, shoulder, elbow, claw, fist };
}
