import * as T from 'three';
import { chassis } from './gait.ts';
import {
  hinge,
  assemble,
  casting,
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
  hot,
  coal,
  cold,
} from './ironwork.js';

const bell = casting(
  [
    [0.04, 3],
    [0.52, 3],
    [0.78, 2.81],
    [0.73, 2.43],
    [1.73, 2.1],
    [2.05, 1.78],
    [2.19, 1.15],
    [2.48, -0.35],
    [2.79, -1.22],
    [3.51, -2.31],
    [3.53, -2.64],
    [3.14, -2.64],
    [2.94, -2.23],
    [2.31, -1.11],
    [2.03, 0.13],
    [1.74, 1.67],
    [1.36, 1.91],
    [0, 2.23],
  ].reverse(),
  36,
);
const faces = [-1, 1];
const halfPi = Math.PI / 2;

function oscillator(mats, body, x, y, z) {
  const frame = hinge(body, x, y, z);
  assemble(frame, mats, (a, l) => {
    for (const i of faces) {
      a.plate(3.96 * i, -2.65, 0, 1.03, 9.38, 5.3, blue);
      a.box(3.96 * i, -5.81, 0, 1.47, 1.47, 6.1, brass);
      a.box(3.96 * i, -0.67, 0, 1.41, 1.23, 6.13, ivory);
      a.box(0, 0.11, i * 2.35, 8.28, 1.47, 0.88, brassDark);
      a.disc(i * 3.91, 0.06, 3.1, 0.85, 1, brass);
      a.box(i * 3.96, -3.26, 2.78, 0.51, 3.79, 0.33, gild);
      l.disc(i * 3.91, 0.06, 3.69, 0.55, 0.38, hot);
      a.plate(0, -7.33, i * 3.17, 10.06, 1.25, 1.69, steel);
      a.box(0, -7.33, i * 4.01, 10.27, 0.43, 0.44, brass);
      for (let k = -1; k <= 1; ++k) {
        a.spike(i * 4.26, 1.72, 2.41 * k, 0.57, 3.05, gild);
      }
    }
    a.plate(0, -7.66, 0.16, 8.45, 1.41, 6.32, iron);
    a.plate(0, -8.33, 0.16, 6.42, 1.62, 6.02, brassDark);
    a.drum(0, 0, 0, 0.52, 10.12, steel, 0, halfPi);
  });
  const pivot = hinge(frame);
  assemble(pivot, mats, (a, l) => {
    a.piece(bell, 0, -3.55, 0, 1, 1, 1, gild);
    a.drum(0, -0.66, 0, 0.62, 1.47, brassDark);
    for (const [dy, r] of [
      [-1.81, 2.06],
      [-2.15, 2.16],
      [-4.26, 2.56],
      [-5.54, 3.29],
      [-6.06, 3.56],
    ]) {
      a.ring(0, dy, 0, r, dy === -6.06 ? gild : brassDark, halfPi);
    }
    a.radial(12, (i) => {
      a.box(0, -3.32, 2.31, 0.67, 1.31, 0.16, brassDark, -0.19);
      l.box(0, -3.27, 2.46, 0.36, 0.85, 0.13, i % 3 ? coal : hot, -0.19);
    });
  });
  const clapper = hinge(pivot, 0, -1.87, 0);
  assemble(clapper, mats, (a) => {
    a.drum(0, -2.16, 0, 0.27, 4.3, steel);
    a.bead(0, -4.61, 0, 0.71, iron);
  });
  return { pivot, clapper, frame };
}

export function mechanism(parent, mats, index, halo) {
  const side = [-1, 1, 0][index];
  const prime = !side;
  const box = hinge(
    parent,
    side * chassis.bellOffset,
    prime ? 14.41 : chassis.yoke + chassis.towerHeight,
    prime ? -0.81 : 0.78,
  );
  const casing = hinge(box);
  const base = hinge(casing);
  const tower = !prime ? oscillator(mats, base, 0, -4.22, 0) : null;
  if (prime) {
    assemble(base, mats, (a, l) => {
      a.radial(8, (i) => {
        a.box(0, -1.45, 3.66, 2.27, 5.18, 0.72, iron);
        a.spike(0, 3.4, 3.87, 0.81, 6.2, brass, -0.14);
        a.bead(0, 1.54, 4.16, 0.49, pearl);
        l.box(0, -1.85, 4.12, 1.62, 2.73, 0.33, i % 2 ? hot : coal);
      });
      a.drum(0, -4.35, 0, 4.71, 1.67, night);
      a.drum(0, -4.13, 0, 5.01, 0.55, gild);
    });
  } else {
    assemble(base, mats, (a, l) => {
      a.plate(0, -13.48, 0, 8.71, 2.78, 9.45, blue);
      for (const i of faces) {
        a.plate(i * 3.63, -12.43, -1.47, 2.04, 4.12, 6.72, ivory, -0.17);
        a.disc(i * 3.64, -12.07, 2.06, 0.72, 1.39, brass);
        l.disc(i * 3.64, -12.07, 2.83, 0.42, 0.32, hot);
      }
      a.drum(0, -14.96, 0, 5.27, 0.54, brass);
      a.drum(0, -3.46, 0, 4.57, 1.32, brassDark);
    });
  }

  // The bolt physically slides out of the bayonet once its collar releases.
  const bolt = hinge(casing);
  const petal = faces.map((i) => {
    const wing = hinge(casing);
    assemble(wing, mats, (a, l) => {
      a.plate(i * 3.09, 0, 0, 1.55, 6.84, 6.31, blue);
      a.plate(i * 2.76, 0, 2.73, 1.82, 6.51, 1.46, brass);
      a.plate(i * 2.76, 0, -2.73, 1.82, 6.51, 1.46, brass);
      for (const z of faces) {
        a.box(i * 3.42, 0, 3.62 * z, 0.36, 6.21, 0.39, gild);
        a.box(i * 3.83, 0, 3.69 * z, 1.43, 1.43, 0.71, ivory, 0, 0.785);
        l.box(i * 3.83, 0, 4.02 * z, 0.79, 0.79, 0.46, hot, 0, 0.785);
      }
      a.plate(i * 2.28, 3.32, 0, 3.55, 2.43, 7.34, prime ? brass : verdigris, 0, 0.43 * i);
      a.spike(i * 3.41, 6.08, 0, 0.99, 5.68, prime ? gild : ivory, 0, -0.13 * i);
      a.box(i * 3.94, 0, 0, 0.35, 4.11, 5.81, night);
      for (let j = -2; j < 3; j++) l.box(4.12 * i, 0, 1.12 * j, 0.37, 3.67, 0.51, coal, 0.06);
    });
    return wing;
  });
  assemble(bolt, mats, (a) => {
    a.disc(0, 0, 0, 2.59, 8.26, brass);
    a.disc(0, 0, 0, 2.03, 9.33, gild);
    for (const i of faces) {
      a.disc(0, 0, 4.63 * i, 2.13, 0.72, gild);
      a.disc(0, 0, 5 * i, 1.71, 0.39, brassDark);
      a.face(12, 0, 0, i * 4.11, 2.43, 0.47, 0.84, 1.1, pearl);
      a.box(0, 0, i * 5.16, 1.86, 1.86, 0.56, night, 0, Math.PI * 0.25);
      a.ring(0, 0, i * 5.08, 1.78, brass);
    }
  });
  const signal = new T.MeshBasicMaterial({ color: 0xffc65a });
  const bulb = hinge(bolt);
  const embers = assemble(bulb, mats, (a) => {
    for (const i of faces) {
      a.box(0, 0, i * 5.44, 1.26, 1.26, 0.13, pearl, 0, 0.785);
      a.ring(0, 0, i * 4.93, 2.13, pearl);
      a.ring(0, 0, i * 4.88, 2.36, pearl);
    }
  }).body;
  embers.material = signal;
  embers.castShadow = false;
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      blending: T.AdditiveBlending,
      color: 0xffac26,
      depthWrite: false,
      transparent: true,
      opacity: 0.44,
    }),
  );
  glow.scale.set(18, 18, 1);
  bulb.add(glow);
  const back = glow.clone();
  bulb.add(back);
  glow.position.z = 5.66;
  back.position.z = -5.66;
  const turbine = hinge(casing);
  assemble(turbine, mats, (a, l) => {
    a.bead(0, 0, 0, 2.12, iron);
    a.ring(0, 0, 0, 2.46, brass);
    for (const i of faces) {
      l.disc(0, 0, i * 2, 1.85, 1.52, prime ? coal : cold);
      a.face(12, 0, 0, 2.87 * i, 1.67, 0.16, 1.17, 0.31, brass);
      l.bead(0, 0, i * 2.72, 1.34, hot);
    }
    l.ring(0, 0, 0, 1.97, cold, Math.PI * 0.5);
    l.ring(0, 0, 0, 2.15, hot, 0.62);
  });
  return { box, base, bolt, turbine, casing, petal, signal, tower, index, glow, halo: bulb };
}

export function stage(panel, active, pulled, damage, clock, rattle = 0, primeLift = 0) {
  const { base, bolt, petal, signal, glow, tower, index, turbine, casing } = panel;
  const lit = index === active && damage < 1;
  const armed = T.MathUtils.clamp(pulled, 0, 1);
  const u = T.MathUtils.smootherstep(armed, 0.15, 1);
  turbine.visible = lit && armed > 0.21;
  turbine.rotation.set(0.43 * Math.sin(3 * clock), -clock * 1.56, clock * 2.71);
  if (index === 2 && !panel.airborne) {
    panel.box.position.y = 10.12 + 4.29 * primeLift;
    panel.box.visible = primeLift > 0.005;
  }
  bolt.visible = armed < 1 && damage < 1;
  bolt.rotation.z = armed * 2.94 + clock * 0.16;
  bolt.position.z = 6.88 * u;
  signal.color.set(lit ? 0xffc65c : 0x704413);
  signal.color.multiplyScalar(lit ? 3.45 + 1.43 * Math.sin(clock * 5.1) : 0.74);
  glow.material.opacity = lit ? 0.77 : 0.04;
  for (let j = 0; j < 2; j++) {
    const sign = faces[j];
    petal[j].position.x = sign * u * 1.78;
    petal[j].rotation.z = -sign * (0.19 * u + damage * 0.27);
    petal[j].position.y = -u * 1.72;
  }
  if (tower) {
    const swing = (0.053 + rattle * 0.81) * Math.sin(clock * 3.18 + index);
    tower.pivot.rotation.x = swing;
    tower.clapper.rotation.x = -0.79 * swing;
  }
  casing.visible = damage < 1 && base.visible;
}
