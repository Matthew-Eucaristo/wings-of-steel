import * as T from 'three';
import { Rivets } from '../bell/ironwork.js';
import { mulberry32 } from '../util.js';
import { front } from '../entities/face.js';

// Narrow ribbons follow the same millimetre profile as the face sculpt.
// Offset just enough for the orbital expression mesh near the outer lids.
function etchings(a) {
  const pos = [],
    indices = [],
    hues = [],
    color = new T.Color();
  const stroke = (curve, dy, dz, offset, shade) => {
    color.setHex(shade);
    for (let j = 0; j <= 16; j++) {
      const u = j / 16,
        taper = Math.max(0.025, Math.sin(Math.PI * u) ** 0.64);
      const [x, y] = curve(u);
      const i = pos.length / 3;
      for (const s of [-1, 1]) {
        const b = y + s * dy * taper;
        pos.push(0.001 * x, 0.001 * b, 0.001 * (front(x, b) + offset + dz * taper));
        hues.push(color.r, color.g, color.b);
      }
      if (j > 0) indices.push(i - 2, i, i + 1, i - 2, i + 1, i - 1);
    }
  };
  const fold = 0x8a5138,
    light = 0xc58966;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      stroke(
        (t) => [s * (55 + 13 * t), 91 - 2 * k + (0.78 - k) * t * 4 + 1.9 * Math.sin(t * 2)],
        0.46,
        0.16,
        3.42,
        fold,
      );
    }
    stroke((t) => [s * (19 + 35 * t), 84.2 - 4.66 * Math.sin(t * 3) + 2 * t], 0.63, 0.14, 3.4, fold);
    stroke((t) => [s * (23 + 22 * t), 82.12 - 4.41 * Math.sin(t * 2)], 0.58, 0.09, 3.55, light);
    for (let k = 0; k < 2; k++) {
      stroke((t) => [s * (4 + 2 * k + t * 3.99), 109 + 14 * t - 4 * k], 1.16, 0.1, 1.24, fold);
    }
  }
  for (const y of [131, 136])
    stroke(
      (t) => [t * 76 - 38, y - 2.3 * Math.sin(3.14 * t) + 0.47 * Math.sin(10 * t)],
      0.36,
      0.12,
      0.69,
      fold,
    );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(hues, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  a.head.add(
    new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        roughness: 0.93,
      }),
    ),
  );
}

export function whiskers(a) {
  etchings(a);
  const wool = new Rivets();
  const roll = mulberry32(8056431);
  const oval = new T.SphereGeometry(1, 10, 8);
  const hair = [0x8d867d, 0x756d66, 0x958877, 0x827869, 0x5d564a, 0x837965];
  const puff = (x, y, z, w, h, d, lean = 0, pitch = 0, id = 0) =>
    wool.piece(oval, x, y, z, w, h, d, hair[id % 6], pitch, lean);
  const chin = new T.Group();
  const charcoal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  for (let i = 0; i < 2; i++) {
    const s = 2 * i - 1;
    a.brows[i].scale.set(1.07, 1.62, 1.03);
    puff(0.052 * s, 0.025, 0.05, 0.015, 0.034, 0.022, -0.48 * s, 0.29);
    puff(0.068 * s, 0.051, 0.033, 0.014, 0.032, 0.021, -0.44 * s, 0.35, 1);
    puff(0.081 * s, 0.072, 0.018, 0.011, 0.038, 0.017, -0.24 * s, 0.04, 3);
    for (let j = 0; j < 52; j++) {
      const u = roll();
      puff(
        s * (0.035 + 0.048 * u + (0.5 - roll()) * 0.01),
        0.011 + 0.066 * u,
        0.067 - 0.047 * u,
        0.004,
        0.017 + 0.009 * roll(),
        0.012,
        -s * (0.39 + 0.32 * roll()),
        -0.13,
        j,
      );
    }
    puff(0.018 * s, 0.047, 0.082, 0.018, 0.006, 0.006, -s * 0.21, 0.1, 4);
    for (let j = 0; j < 36; j++) {
      const u = j / 35;
      puff(
        s * (0.004 + 0.031 * u),
        0.051 - 0.01 * u,
        0.087 - 0.009 * u,
        0.003,
        0.004 + 0.009 * u + 0.003 * roll(),
        0.0045,
        0.92 * s,
        0.008,
        Math.floor(6 * roll()),
      );
    }
    puff(s * 0.034, 0.032, 0.075, 0.006, 0.013, 0.006, s * 0.31, 0.09, 5);
  }
  puff(0, 0.002, 0.059, 0.047, 0.021, 0.021, 0.014, 0.06, 3);
  for (let j = 0; j < 62; j++) {
    const x = (j - 30.5) / 31;
    puff(
      0.043 * x,
      0.003 + 0.015 * x * x,
      0.076 - 0.014 * x * x,
      0.003,
      0.017 + 0.009 * roll(),
      0.005,
      -0.35 * x,
      -0.21,
      Math.floor(6 * roll()),
    );
  }
  chin.add(wool.finish(charcoal, false));
  a.head.add(chin);
  return chin;
}
