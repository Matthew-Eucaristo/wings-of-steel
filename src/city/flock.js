import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { mulberry32 } from '../random.js';

// A single flock uses three draw calls. Each pair of wings has its own
// stroke, bank, and launch delay. The silhouettes are made of primaries,
// a short fan tail, rounded head and tapering breast.
function geometry(wing) {
  const v = [],
    colors = [],
    c = new Color();
  function face(color, a, b, d) {
    v.push(...a, ...b, ...d);
    c.set(color);
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
  }
  function fan(color, a, ...edge) {
    for (let i = 1; i < edge.length; i++) face(color, a, edge[i - 1], edge[i]);
  }
  if (wing) {
    const h = [0, 0.027, 0.08],
      p = [0.245, 0.075, 0.16],
      k = [0.25, 0.035, -0.022],
      tip = [0.55, 0.035, -0.051];
    fan(0xeae8de, h, p, k, [0.11, -0.023, -0.13], [0, -0.024, -0.103]);
    face(0x959aa7, p, k, tip);
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const x = 0.555 - 0.355 * u * u,
        z = -0.045 - 0.16 * u;
      fan(
        i % 2 ? 0x505a6b : 0x667383,
        [0.147 + 0.08 * (1 - u), 0.043, 0.08 - 0.134 * u],
        [x, 0.012, z + 0.031],
        [x + 0.012, -0.008, z],
        [x - 0.155, -0.042, z - 0.011],
      );
    }
    face(0x737885, [0.092, 0.042, 0.103], [0.135, 0.037, -0.119], [0.195, 0.061, -0.033]);
  } else {
    function volume(cx, cy, cz, w, h, d, col, sides = 8, tilt = 0) {
      const rings = [];
      const sin = Math.sin(tilt),
        cos = Math.cos(tilt);
      for (let i = 0; i < 6; i++) {
        const lat = (i / 5 - 0.5) * Math.PI,
          r = Math.cos(lat),
          y = h * Math.sin(lat),
          path = [];
        for (let j = 0; j < sides; j++) {
          const az = (2 * Math.PI * j) / sides,
            z = d * r * Math.cos(az);
          path.push([cx + w * r * Math.sin(az), cy + y * cos - z * sin, cz + y * sin + z * cos]);
        }
        rings.push(path);
      }
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides,
            lo = rings[i],
            hi = rings[i + 1];
          if (i) face(col, lo[j], lo[k], hi[j]);
          if (i < 4) face(col, hi[j], lo[k], hi[k]);
        }
    }
    volume(0, 0, 0, 0.084, 0.093, 0.213, 0xb9bdc5, 10, -0.161);
    volume(0, 0.046, 0.113, 0.071, 0.104, 0.087, 0x476863, 9, -0.215);
    volume(0, 0.111, 0.157, 0.064, 0.064, 0.078, 0x49576b, 9);
    volume(0, 0.105, 0.235, 0.019, 0.013, 0.057, 0xb79462, 6, 0.095);
    for (const s of [-1, 1]) {
      volume(0.058 * s, 0.126, 0.181, 0.011, 0.013, 0.015, 0xe9a43c, 6);
      volume(0.065 * s, 0.126, 0.181, 0.007, 0.008, 0.01, 0x1b1717, 6);
      volume(0.037 * s, -0.089, -0.029, 0.011, 0.033, 0.012, 0xaf664a, 5, -0.41);
      volume(0.037 * s, -0.116, -0.019, 0.026, 0.007, 0.046, 0xb06d49, 5);
    }
    fan(0x3d4856, [0, 0.018, -0.06], [-0.086, -0.034, -0.29], [0, -0.027, -0.336], [0.086, -0.034, -0.29]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
const axis = new Vector3(0, 0, 1),
  side = new Quaternion(),
  stroke = new Quaternion(),
  actor = new Object3D();
const tau = 2 * Math.PI;

export class Flock extends Group {
  constructor(count = 36) {
    super();
    this.name = 'Halvard · clock pigeons';
    const r = mulberry32(1911);
    this.birds = Array.from({ length: count }, (_, i) => {
      const ledge = i % 4;
      const a = (ledge * Math.PI) / 2;
      const u = (Math.floor(i / 4) - 4) * 0.88;
      const low = ledge === 2;
      const z = low ? 5.422 : 5.862;
      const edge = low ? 43.64 + Math.round(Math.abs(u) / 1.29) * 0.27 : 50.135;
      return {
        x: Math.sin(a) * z + Math.cos(a) * u,
        y: edge,
        z: Math.cos(a) * z - Math.sin(a) * u,
        yaw: a + (r() - 0.5) * 1.41,
        delay: 0.37 + r() * 0.78,
        speed: 6.6 + 6.7 * r(),
        ascent: 1.7 + r() * 3.4,
        phase: tau * r(),
        rate: tau * (3.2 + 1.32 * r()),
        size: 0.71 + 0.39 * r(),
        arc: (r() - 0.5) * 0.95,
      };
    });
    const mat = new MeshStandardMaterial({ side: DoubleSide, vertexColors: true, roughness: 0.82 });
    const base = geometry(true),
      left = base.clone().scale(-1, 1, 1);
    left.computeVertexNormals();
    for (const body of [geometry(false), left, base]) {
      const m = new InstancedMesh(body, mat, count);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      this.add(m);
    }
    this.visible = false;
  }
  pose(t) {
    this.visible = true;
    const [body, left, right] = this.children;
    this.birds.forEach((b, i) => {
      const dt = Math.max(0, t - b.delay);
      const lift = 1 - Math.exp(-dt * 7),
        d = b.speed * (dt - lift / 7);
      const a = b.yaw + b.arc * dt * 0.25;
      const beat = b.rate * dt + b.phase;
      const flap = lift * (0.15 + Math.sin(beat) * 0.95) + (1 - lift) * 0.045;
      actor.scale.setScalar(b.size);
      actor.position.set(
        b.x + d * Math.sin(a),
        b.y + 0.122 * b.size + dt * b.ascent + lift * (1.66 + Math.sin(beat + 0.4) * 0.037),
        b.z + d * Math.cos(a),
      );
      actor.rotation.set(
        -8.63 * dt * Math.exp(-dt * 4.45) - 0.22 * lift,
        a + b.arc * dt * 0.25,
        b.arc * lift,
        'YXZ',
      );
      actor.updateMatrix();
      body.setMatrixAt(i, actor.matrix);
      side.copy(actor.quaternion);
      // Fold the primaries along the tail when the birds are perched.
      const fold = (1 - lift) * 1.408;
      actor.rotateY(fold);
      actor.rotateX((1 - lift) * 0.68);
      actor.quaternion.multiply(stroke.setFromAxisAngle(axis, flap));
      actor.updateMatrix();
      right.setMatrixAt(i, actor.matrix);
      actor.quaternion.copy(side);
      actor.rotateY(-fold);
      actor.rotateX((1 - lift) * 0.68);
      actor.quaternion.multiply(stroke.setFromAxisAngle(axis, -flap));
      actor.updateMatrix();
      left.setMatrixAt(i, actor.matrix);
    });
    for (const m of this.children) m.instanceMatrix.needsUpdate = true;
  }
}
