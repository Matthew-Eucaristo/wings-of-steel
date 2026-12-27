import {
  Color,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';

const gold = 0xecaa4a,
  bronze = 0xbb7533,
  iron = 0x473533,
  green = 0x385b51;
const TAU = Math.PI * 2;
function casting(parts, roughness) {
  const geo = parts.geometry();
  // Slightly mottled bronze, including streaks of oxidation near the rim.
  const a = geo.getAttribute('position'),
    c = geo.getAttribute('color'),
    tone = new Color();
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    const f =
      0.72 + 0.23 * Math.sin(x * 13 + y * 4) * Math.sin(z * 13 - x * 2 + y * 3) + 0.09 * Math.cos(y * 32);
    tone.fromBufferAttribute(c, i).multiplyScalar(f);
    c.setXYZ(i, tone.r, tone.g, tone.b);
  }
  const mesh = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, metalness: 0.62, roughness }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function belfry(Masonry) {
  const yoke = new Group();
  yoke.position.y = 48.41;
  const b = new Masonry();
  // The profile returns along the inside of the bell so the sound bow and
  // the dark mouth remain solid when seen at an angle.
  const profile = [
    [0, 3.04],
    [0.17, 3.03],
    [0.81, 2.7],
    [0.99, 2.44],
    [1.13, 1.55],
    [1.23, 0.98],
    [1.47, 0.54],
    [1.68, 0.26],
    [1.9, 0.08],
    [1.93, 0],
    [2.09, 0],
    [2.14, 0.08],
    [2.12, 0.15],
    [1.76, 0.47],
    [1.43, 0.98],
    [1.36, 1.32],
    [1.28, 2.25],
    [1.24, 2.52],
    [1.1, 2.77],
    [0.93, 2.86],
    [0.44, 3.01],
    [0.27, 3.1],
    [0.24, 3.65],
    [0, 3.65],
  ];
  b.piece(
    new LatheGeometry(
      profile.map(([x, y]) => new Vector2(x, y)),
      72,
    ),
    0,
    -3.71,
    0,
    1,
    1,
    1,
    bronze,
  );
  for (const [h, r, w, col] of [
    [0.09, 2.12, 0.055, gold],
    [0.32, 1.92, 0.052, green],
    [0.49, 1.76, 0.07, gold],
    [0.74, 1.592, 0.026, gold],
    [0.85, 1.52, 0.036, gold],
    [1.06, 1.42, 0.042, iron],
    [1.12, 1.41, 0.05, gold],
    [2.17, 1.28, 0.04, green],
    [2.28, 1.29, 0.051, gold],
    [2.59, 1.21, 0.056, gold],
    [3, 0.55, 0.06, bronze],
  ]) {
    b.piece(new TorusGeometry(r, w, 6, 72), 0, h - 3.71, 0, 1, 1, 1, col, Math.PI / 2);
  }
  const bead = new SphereGeometry(0.056, 8, 6);
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48;
    b.basis(0, 0, a);
    b.piece(bead, 0, -3.104, 1.68, 1, 1.2, 1, gold);
    if (i % 2 === 1) b.box(0, -1.31, 1.258, 0.092, 0.092, 0.069, gold, 0.07, Math.PI / 4);
    if (i % 8 === 0) {
      // Six sets of raised inlay pick up the low sun as the bell turns.
      b.box(0, -2.06, 1.35, 0.072, 0.83, 0.071, gold, -0.1);
      b.box(0, -1.875, 1.37, 0.18, 0.18, 0.07, iron, -0.1, Math.PI / 4);
      b.box(0, -1.875, 1.42, 0.106, 0.106, 0.046, gold, -0.1, Math.PI / 4);
      for (let side of [-1, 1])
        for (let j = 0; j < 3; j++)
          b.box(
            side * (0.343 - 0.029 * j),
            -1.913 - j * 0.153,
            1.33,
            0.42 - 0.078 * j,
            0.084,
            0.097,
            j === 1 ? bronze : gold,
            -0.13,
            side * (0.42 + j * 0.043),
          );
    } else if (i % 4 === 0) {
      b.box(0, -2.073, 1.352, 0.135, 0.135, 0.072, green, -0.086, Math.PI / 4);
      b.box(0, -2.073, 1.387, 0.087, 0.087, 0.04, gold, -0.086, Math.PI / 4);
    }
  }
  b.basis(0, 0, 0);
  for (const s of [-1, 1]) {
    b.piece(new TorusGeometry(0.36, 0.098, 8, 20), 0.47 * s, -0.46, 0, 1, 1, 1, bronze);
    b.box(1.24 * s, 0.18, 0, 0.22, 0.54, 1.56, iron);
    b.box(1.24 * s, -0.05, 0, 0.24, 0.16, 1.61, gold);
  }
  const hammer = new Masonry();
  hammer.box(0, -1.92, 0, 0.156, 3.87, 0.156, iron);
  hammer.piece(new SphereGeometry(0.41, 24, 16), 0, -3.72, 0, 1, 1.09, 1, iron);
  hammer.piece(new TorusGeometry(0.396, 0.043, 6, 24), 0, -3.72, 0, 1, 1, 1, gold, Math.PI / 2);
  const clapper = casting(hammer, 0.41);
  yoke.add(casting(b, 0.32), clapper);
  yoke.name = 'Halvard · curfew bell';
  return {
    yoke,
    clapper,
    ring(t) {
      // Different periods make the clapper catch the lip, then hang free.
      const decay = Math.exp(-t * 0.46);
      yoke.rotation.x = decay * 0.655 * Math.sin(t * 3.68 + 1);
      clapper.rotation.x = decay * 0.455 * Math.sin(t * 4.62 - 1.62);
    },
    reset() {
      yoke.rotation.x = clapper.rotation.x = 0;
    },
  };
}
