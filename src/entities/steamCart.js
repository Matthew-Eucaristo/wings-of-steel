import { CylinderGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry } from 'three';
import { Masonry } from '../district.js';

const steel = 0x4f5c68,
  gunmetal = 0x2c3339,
  navy = 0x223456,
  ink = 0x161b22,
  enamel = 0xa93127;
const brass = 0xc7984a,
  gold = 0xffd77c,
  oak = 0x603b25,
  wood = 0x824c2c,
  linen = 0xeae0bf;
const quarter = Math.PI / 2;

// Static hardware moves with the chassis. One indexed mesh replaces the
// individual deck, shield plates and barrels. The axles still rotate freely.
export function steamCart() {
  const a = new Masonry();
  const cylinder = new CylinderGeometry(1, 1, 1, 18);
  const band = new TorusGeometry(1, 0.068, 6, 20);
  const bolt = new SphereGeometry(1, 7, 5);
  const plate = (x, y, z, r, d, c) => a.piece(cylinder, x, y, z, r, d, r, c, quarter);
  const stud = (x, y, z, r = 0.053) => a.piece(bolt, x, y, z, r, r, r, brass);

  // Deck, undercarriage, sprung buffers and axle housings.
  a.box(0, 0.91, 0, 3.38, 0.4, 5.4, oak);
  a.box(0, 1.16, 0, 3.46, 0.098, 5.49, gunmetal);
  for (let i = -5; i <= 5; i++) a.box(i * 0.31, 1.31, 0, 0.299, 0.224, 5.3, i % 2 ? wood : oak);
  for (const side of [-1, 1]) {
    a.box(side * 1.09, 0.67, 0, 0.28, 0.35, 5.53, gunmetal);
    for (const z of [-1.7, 1.7]) {
      if (side > 0) a.piece(cylinder, 0, 0.68, z, 0.13, 3.64, 0.13, steel, 0, quarter);
      a.box(side * 1.28, 0.68, z, 0.27, 0.31, 1.17, brass);
    }
    a.box(2.07 * side, 0.53, 0, 0.99, 0.14, 2.28, gunmetal);
    for (let n = -7; n <= 7; n++) a.box(2.17 * side, 0.597, n * 0.146, 0.72, 0.034, 0.093, steel);
    a.box(2.565 * side, 0.559, 0, 0.053, 0.098, 2.29, brass);
    for (const z of [-0.84, 0.84]) {
      a.box(2.12 * side, 0.38, z, 0.79, 0.11, 0.12, steel, 0, side * 0.39);
      a.piece(cylinder, 1.987 * side, 1.92, z + 0.36, 0.045, 0.82, 0.045, brass);
      for (const y of [1.53, 2.31]) a.box(1.927 * side, y, z + 0.36, 0.164, 0.074, 0.084, steel);
    }
    for (const z of [-2.82, 2.82]) {
      plate(side * 1.09, 0.78, z, 0.159, 0.26, steel);
      plate(side * 1.09, 0.78, z * 1.058, 0.28, 0.109, ink);
    }
  }

  // Four latched pressure vessels, heads, riveted rims and individual plugs.
  for (const x of [-0.565, 0.565])
    for (const y of [1.98, 2.993]) {
      plate(x, y, 0.055, 0.501, 3.33, enamel);
      for (const z of [-1.488, -0.82, 0.094, 1, 1.6]) {
        plate(x, y, z, 0.521, 0.117, gunmetal);
        plate(x, y, z, 0.53, 0.039, brass);
      }
      for (const [r, z, color] of [
        [0.512, 1.744, steel],
        [0.445, 1.794, brass],
        [0.403, 1.82, enamel],
        [0.159, 1.84, oak],
        [0.124, 1.89, gold],
      ])
        plate(x, y, z, r, 0.064, color);
      for (let n = 0; n < 8; n++)
        stud(x + Math.cos((n * quarter) / 2) * 0.34, y + Math.sin((n * quarter) / 2) * 0.34, 1.863, 0.027);
    }
  for (const side of [-1, 1]) {
    a.box(side * 1.17, 2.1, 1.27, 0.144, 1.49, 0.198, oak);
    a.box(side * 0.62, 1.46, 1.861, 1.24, 0.22, 0.17, brass);
    a.box(side * 0.41, 1.81, 1.912, 1.96, 0.17, 0.13, wood, 0, side * 0.42);
  }
  // Riveted prow with a pressure gauge, valve and tow hook.
  for (let i = 0; i < 5; i++) a.box(0, 0.96 + i * 0.191, 2.553, 3.37, 0.181, 0.276, i % 2 ? oak : wood);
  a.box(0, 1.863, 2.58, 3.662, 0.137, 0.35, brass);
  a.box(0, 0.986, 2.699, 3.63, 0.187, 0.132, steel);
  for (const side of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      const x = side * (0.68 + n * 0.89);
      a.box(x, 1.373, 2.722, 0.161, 0.92, 0.084, gunmetal);
      for (const y of [1.1, 1.42, 1.736]) stud(x, y, 2.775, 0.049);
    }
    a.box(side * 1.19, 1.41, 2.708, 0.75, 0.122, 0.09, brass, 0, -side * 0.65);
  }
  plate(0, 1.548, 2.768, 0.49, 0.19, gunmetal);
  plate(0, 1.548, 2.876, 0.428, 0.095, brass);
  plate(0, 1.548, 2.93, 0.362, 0.036, linen);
  for (let j = -6; j <= 6; j++) {
    const r = 0.36 * j;
    a.box(
      0.288 * Math.sin(r),
      1.548 + 0.288 * Math.cos(r),
      2.953,
      0.024,
      j % 2 ? 0.046 : 0.088,
      0.02,
      j > 3 ? enamel : ink,
      0,
      -r,
    );
  }
  a.box(0.085, 1.617, 2.976, 0.035, 0.259, 0.022, enamel, 0, -0.916);
  plate(0, 1.548, 2.975, 0.067, 0.054, gunmetal);
  a.piece(band, 0, 0.74, 2.788, 0.207, 0.207, 0.405, brass, quarter);
  // The brass wings on both flanks are visible from a roof and at road level.
  for (const side of [-1, 1]) {
    a.basis(0, 0, side * quarter);
    a.box(0, 1.759, 1.756, 5.207, 1.56, 0.203, gunmetal);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.677;
      a.box(x, 1.946, 1.87, 0.591, 0.987, 0.061, navy);
      for (const y of [1.535, 2.365]) stud(x, y, 1.92, 0.032);
    }
    a.box(0, 1.956, 1.926, 0.722, 0.722, 0.083, brass, 0, Math.PI / 4);
    a.box(0, 1.956, 1.98, 0.59, 0.59, 0.055, enamel, 0, Math.PI / 4);
    a.box(0, 1.988, 2.019, 0.076, 0.607, 0.071, gold);
    a.box(0, 2.073, 2.021, 0.305, 0.071, 0.072, gold);
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        a.box(
          sign * (0.91 - 0.083 * j),
          2.183 - 0.173 * j,
          1.99,
          1.164 - 0.159 * j,
          0.108,
          0.064,
          j === 0 ? gold : brass,
          0,
          sign * 0.31,
        );
      a.box(sign * 1.953, 1.925, 1.952, 0.274, 0.274, 0.087, brass, 0, Math.PI / 4);
    }
  }
  const mesh = new Mesh(
    a.geometry(),
    new MeshStandardMaterial({ vertexColors: true, metalness: 0.31, roughness: 0.48 }),
  );
  mesh.name = 'Convoy · steam tender';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
