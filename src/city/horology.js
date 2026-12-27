import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
} from 'three';

const TAU = 2 * Math.PI;
const hub = 0x694235,
  brass = 0xc78138,
  highlight = 0xffd781,
  blue = 0x123140,
  bronze = 0x966335;
const m = new Object3D(),
  gold = new Color(0xfff7eb);

// All four faces are driven by one clock, set to 10:10 when the alarm
// sounds. Read the simulation clock so the hands pause with the scene.
export function angles(seconds, into = [0, 0, 0]) {
  const t = 10 * 3600 + 10 * 60 + seconds;
  into[0] = (-TAU * t) / 43200;
  into[1] = (-TAU * t) / 3600;
  const tick = Math.floor(seconds);
  const a = (seconds - tick) * 29;
  const step = 1 - Math.exp(-a) * Math.cos(1.28 * a);
  into[2] = (-TAU * (tick + step)) / 60;
  return into;
}
export function timepiece(Masonry) {
  const hand = new Masonry();
  hand.box(0, 0.281, 0, 0.078, 1.366, 0.043, hub);
  hand.box(0, 0.271, 0.019, 0.055, 1.38, 0.03, highlight);
  hand.box(0, 0.117, 0.024, 0.132, 0.191, 0.024, brass, 0, Math.PI * 0.25);
  hand.box(0, 0.831, 0.012, 0.163, 0.163, 0.042, hub, 0, Math.PI * 0.25);
  hand.box(0, 0.831, 0.033, 0.121, 0.121, 0.026, highlight, 0, Math.PI * 0.25);
  hand.box(0, 0.831, 0.055, 0.056, 0.056, 0.022, blue, 0, Math.PI * 0.25);
  hand.box(0, -0.232, 0.015, 0.142, 0.142, 0.044, brass, 0, Math.PI * 0.25);
  hand.box(0, -0.232, 0.036, 0.098, 0.098, 0.033, blue, 0, Math.PI * 0.25);
  const mesh = new InstancedMesh(
    hand.geometry(),
    new MeshStandardMaterial({
      roughness: 0.35,
      metalness: 0.51,
      vertexColors: true,
      emissive: 0xfbe5b9,
      emissiveIntensity: 0.105,
    }),
    12,
  );
  mesh.name = 'Halvard · clockwork';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const accent = new Color(0xff493a);
  const a = [];
  let last = NaN;
  const clock = {
    mesh,
    set(seconds) {
      if (seconds === last) return;
      last = seconds;
      angles(seconds, a);
      for (let face = 0; face < 4; face++) {
        const rot = (face * TAU) / 4;
        for (let h = 0; h < 3; h++) {
          const d = 5.309 + 0.102 * h;
          m.position.set(d * Math.sin(rot), 36, d * Math.cos(rot));
          m.rotation.set(0, rot, a[h], 'YXZ');
          m.scale.set(h === 0 ? 2.05 : h === 1 ? 1.28 : 0.49, h === 0 ? 1.94 : h === 1 ? 2.89 : 3.257, 1);
          m.updateMatrix();
          mesh.setMatrixAt(3 * face + h, m.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
  for (let i = 0; i < 12; i++) mesh.setColorAt(i, i % 3 === 2 ? accent : gold);
  clock.set(0);
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius = 8;
  return clock;
}

// Static bronze surrounds and pillars share the same draw as the
// balustrade. Bases and caps sandwich the stone, leaving no coplanar faces.
export function dialFrame(a) {
  const rivet = new SphereGeometry(0.06, 8, 5);
  const hoop = (r, w) => new TorusGeometry(r, w, 7, 72);
  const outer = hoop(3.586, 0.147),
    inner = hoop(3.383, 0.05),
    center = hoop(0.299, 0.072);
  const boss = new SphereGeometry(0.189, 16, 10);
  for (let i = 0; i < 4; i++) {
    a.basis(0, 0, (i * TAU) / 4);
    a.piece(outer, 0, 36, 5.232, 1, 1, 1, bronze);
    a.piece(inner, 0, 36, 5.28, 1, 1, 1, brass);
    a.piece(center, 0, 36, 5.515, 1, 1, 1, brass);
    a.piece(boss, 0, 36, 5.496, 1, 1, 1.44, highlight);
    for (let n = 0; n < 24; n++) {
      const phi = (n * TAU) / 24;
      a.piece(rivet, 3.59 * Math.sin(phi), 36 + 3.59 * Math.cos(phi), 5.374, 1, 1, 0.72, highlight);
    }
    for (const s of [-1, 1]) {
      for (const v of [-1, 1]) {
        a.box(3.36 * s, 36 + 3.38 * v, 5.09, 0.83, 0.83, 0.24, blue, 0, Math.PI / 4);
        a.box(3.36 * s, 36 + 3.38 * v, 5.225, 0.57, 0.57, 0.13, brass, 0, Math.PI / 4);
        a.box(3.36 * s, 36 + 3.38 * v, 5.316, 0.33, 0.33, 0.085, hub, 0, Math.PI / 4);
        a.piece(rivet, 3.36 * s, 36 + 3.38 * v, 5.379, 1.78, 1.78, 1.14, highlight);
      }
      // Knee braces meet both columns and the horizontal plates.
      a.box(s * 3.824, 46.46, 5.095, 0.241, 4.97, 0.33, hub);
      a.box(s * 3.823, 46.46, 5.266, 0.118, 4.94, 0.056, bronze);
      for (const sign of [-1, 1]) {
        const h = 46.43 + sign * 1.85;
        a.box(3.313 * s, h, 5.105, 0.234, 1.64, 0.283, bronze, 0, sign * s * 0.735);
        a.piece(rivet, s * 3.822, 46.43 + sign * 1.285, 5.307, 1.54, 1.54, 1.3, brass);
      }
      // Side rails support the central axle.
      if (i === 0 || i === 1) {
        a.box(s * 4.797, 48.83, 0, 1.034, 1.05, 8.282, hub);
        a.box(s * 4.797, 48.31, 0, 0.977, 0.117, 8.199, bronze);
        for (const v of [-1, 1]) {
          a.box(s * 4.997, 48.81, v * 2.634, 0.817, 1.257, 0.233, blue);
          a.piece(rivet, s * 5.399, 48.875, v * 2.634, 1.66, 1.66, 1.66, brass);
        }
      }
    }
    a.box(0, 43.902, 5.107, 7.915, 0.335, 0.431, hub);

    for (const [h, w, d, color] of [
      [43.535, 2.13, 0.5, hub],
      [43.865, 2.23, 0.178, brass],
      [44.13, 2.01, 0.373, bronze],
      [44.37, 1.92, 0.151, blue],
      [48.48, 1.97, 0.18, blue],
      [48.73, 2.05, 0.361, bronze],
      [48.99, 2.24, 0.184, brass],
      [49.34, 2.29, 0.54, hub],
    ]) {
      a.box(4.82, h, 4.82, w, d, w, color);
    }
    for (let j = 0; j < 4; j++) {
      a.box(4.82, 44.918 + j, 4.82, 1.826, 0.962, 1.826, j % 2 ? 0xaca290 : 0xb9ae96);
      a.box(4.82, 45.416 + j, 4.82, 1.791, 0.047, 1.791, hub);
    }
    a.box(4.82, 46.39, 5.74, 0.79, 3.54, 0.087, bronze);
    a.box(4.82, 46.39, 5.799, 0.63, 3.36, 0.087, blue);
    for (const sign of [-1, 1]) {
      a.box(4.82, 46.39 + sign * 0.99, 5.845, 0.25, 0.25, 0.087, brass, 0, Math.PI / 4);
    }
    a.box(4.82, 46.39, 5.86, 0.094, 1.924, 0.071, brass);
    a.box(4.82, 46.39, 5.874, 0.298, 0.298, 0.096, brass, 0, Math.PI / 4);
    a.box(4.82, 46.39, 5.937, 0.16, 0.16, 0.06, highlight, 0, Math.PI / 4);
  }
  a.basis(0, 0, 0);
  // Split oak decking and brass pin heads pick up the low sun.
  for (let i = -7; i <= 7; i++) {
    a.box(i * 0.636, 43.332, 0, 0.623, 0.097, 9.68, [0x896443, 0x795437, 0x795333, 0x8b6346][(i + 7) % 4]);
    for (const sign of [-1, 1]) {
      a.piece(rivet, i * 0.636, 43.371, 4.633 * sign, 0.862, 0.426, 0.862, bronze);
    }
  }
}
