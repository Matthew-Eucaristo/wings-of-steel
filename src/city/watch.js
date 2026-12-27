import { DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, Vector3, PlaneGeometry } from 'three';
import { boxPlanes, Convex } from '../collision.js';
import { Masonry } from '../district.js';

const blue = 0x28343c,
  slate = 0x43505a,
  shade = 0x352f2a,
  chamfer = 0x736450,
  sandstone = 0xb29875,
  coping = 0xd8c7a5,
  brass = 0xb98747,
  wood = 0x553a2b;
const sceneFrame = new Object3D();
const turn = Math.PI;
const designWidth = 14.688;
const ranges = [0.58, 0.81, 1];
const face = new PlaneGeometry(1, 1);
function faceOf(m, x, y, z, w, h, color, angle = 0) {
  m.piece(face, x, y, z, w, h, 1, color, 0, angle);
}
// Distant towers retain the same light positions. Draw the windows as
// outward-facing planes without the reveals, hinges or inner faces.
function skyline() {
  const m = new Masonry();
  for (const [y, z, d, h, c] of [
    [1.91, 8.79, 12.83, 3.82, chamfer],
    [4.94, 8.55, 12.73, 0.818, sandstone],
    [16, 8.95, 12.613, 0.77, coping],
    [27.87, 8.95, 13, 0.966, sandstone],
    [53.249, 9.33, 13.658, 1.17, brass],
    [62.322, 9.4, 13.062, 1.489, slate],
  ])
    m.box(0, y, 0, d, h, z, c);
  m.basis(0, 0, turn);
  faceOf(m, 0, 7.178, 4.541, 5.412, 14.341, wood);
  faceOf(m, 0, 13.373, 4.565, 3.6, 3.6, wood, turn * 0.25);
  for (const sign of [-1, 1]) {
    faceOf(m, sign * 5.24, 29.39, 4.42, 1.231, 48.441, coping);
    faceOf(m, sign * 1.461, 14.91, 4.609, 0.742, 4.456, coping, sign * 0.819);
  }
  for (const h of [22.212, 58.198])
    for (const side of [-1, 0, 1]) {
      const x = side * (h < 30 ? 2.758 : 3.36);
      const wall = h < 30 ? 4.767 : 3.231;
      faceOf(m, x, h, 4.069, 1.507, wall, shade);
      if (h > 30 || side) faceOf(m, x, h, 4.192, 0.71, wall * 0.86, 0xfaad5b);
      faceOf(m, x, h - wall * 0.5, 4.283, 2.118, 0.291, coping);
    }
  for (const sign of [-1, 1]) {
    m.basis(0, 0, sign * turn * 0.5);
    for (const h of [22.2, 35, 47])
      for (const x of [-1.802, 1.802]) {
        faceOf(m, x, h, 6.069, 0.969, 3.893, shade);
        if (x * sign > 0) faceOf(m, x, h, 6.127, 0.53, 3.44, 0xfaad5b);
      }
  }
  return m.geometry();
}
function row() {
  const m = new Masonry();
  m.basis(0, 0, turn);
  faceOf(m, 0, -0.423, 7.115, designWidth, 0.681, coping);
  faceOf(m, 0, -1.767, 7.203, designWidth, 0.811, shade);
  for (const k of [-1, 0, 1]) {
    faceOf(m, k * 4.043, -5.231, 7.078, 0.89, 2.87, blue);
    faceOf(m, k * 4.043, -6.72, 7.113, 1.28, 0.28, coping);
    for (const side of [-1, 1]) {
      faceOf(m, k * 4.043 + side * 1.256, -3.138, 7.12, 2.27, 0.617, sandstone, -side * 0.774);
    }
  }
  for (const s of [-1, 1]) faceOf(m, s * 6.677, -6.301, 7.27, 0.989, 8.708, sandstone);
  return m.geometry();
}
function attic() {
  const m = new Masonry();
  for (let i = 0; i < 4; i++) {
    m.basis(0, 0, i * turn * 0.5);
    faceOf(m, 0, 1.263, 3.764, 7.45, 0.499, slate);
    faceOf(m, 0, -0.899, 3.648, 1.334, 2.567, shade);
    faceOf(m, 0, -0.886, 3.711, 0.697, 2.201, 0xfaad5b);
    faceOf(m, 0, -2.405, 3.771, 7.294, 0.484, coping);
  }
  return m.geometry();
}

function moulding() {
  const m = new Masonry();
  // One band per course. All decoration stops at its host's top joint.
  for (const s of [-1, 1]) {
    m.basis(0, 0, s === 1 ? 0 : turn);
    const w = designWidth + (s === 1 ? 0.53 : 0);
    const at = 7.01;
    m.box(0, -0.655, at - 0.048, w, 0.254, 0.24, chamfer);
    m.box(0, -0.427, at + 0.026, w, 0.181, 0.32, shade);
    m.box(0, -0.231, at + 0.023, w, 0.21, 0.394, coping);
    m.box(0, -0.072, at - 0.011, w, 0.139, 0.308, sandstone);
    for (const x of [-5.5, -1.83, 1.83, 5.5]) {
      m.box(x, -1.038, at - 0.067, 1.187, 0.636, 0.37, sandstone);
      m.box(x, -1.478, at - 0.033, 0.81, 0.367, 0.269, chamfer);
    }
  }
  return m.geometry();
}
function gallery() {
  const m = new Masonry();
  m.basis(0, 0, turn);
  m.box(0, -1.624, 6.981, designWidth, 0.36, 0.68, slate);
  m.box(0, -1.867, 7.024, designWidth, 0.164, 0.796, brass);
  m.box(0, -2.09, 7.058, designWidth, 0.274, 0.615, shade);
  for (const side of [-1, 1]) {
    m.box(6.691 * side, -4.102, 7.021, 1.01, 4.13, 0.641, sandstone);
    m.box(6.691 * side, -6.147, 7.032, 1.188, 0.261, 0.75, chamfer);
    m.box(6.691 * side, -8.073, 6.976, 0.762, 3.641, 0.427, sandstone);
    m.box(6.691 * side, -10.556, 6.994, 0.603, 1.388, 0.24, chamfer);
    m.box(6.691 * side, -4.103, 7.332, 0.43, 3.122, 0.122, chamfer);
  }
  for (let k = -1; k <= 1; k++) {
    const x = k * 4.043;
    m.box(x, -5.29, 6.988, 0.803, 2.837, 0.088, shade);
    m.box(x, -5.232, 7.025, 0.49, 2.78, 0.106, blue);
    m.box(x, -6.718, 7.076, 1.18, 0.238, 0.432, sandstone);
    m.box(x, -5.022, 7.089, 0.919, 0.186, 0.179, chamfer);
    for (const side of [-1, 1]) {
      m.box(x + side * 1.83, -2.882, 7.034, 0.65, 1.535, 0.401, chamfer);
      m.box(x + side * 1.73, -3.834, 7.081, 0.43, 0.563, 0.286, sandstone);
      m.box(x + side * 1.228, -3.328, 7.02, 2.11, 0.459, 0.317, sandstone, 0, -side * 0.757);
      m.box(x + side * 0.366, -2.609, 7.024, 1.033, 0.425, 0.319, coping, 0, -side * 0.294);
      m.box(x + side * 0.289, -3.861, 7.078, 0.658, 0.346, 0.162, chamfer, 0, -side * 0.529);
    }
  }
  return m.geometry();
}

function window(m, x, y, z, width, height, light) {
  const w = width,
    h = height;
  m.box(x, y, z, w, h, 0.214, shade);
  m.box(x, y, z + 0.122, 0.675 * w, h * 0.93, 0.105, blue);
  for (const sign of [-1, 1]) {
    m.box(x + sign * 0.552 * w, y, z + 0.082, 0.142 * w, h + 0.17, 0.34, chamfer);
    m.box(x + sign * 0.294 * w, y + h * 0.52, z + 0.084, 0.96 * w, 0.224, 0.364, sandstone, 0, -sign * 0.674);
  }
  m.box(x, y - 0.5 * h, z + 0.093, 1.66 * w, 0.294, 0.587, coping);
  if (light) m.box(x, y, z + 0.179, w * 0.467, h * 0.867, 0.046, 0xfaad5b);
  m.box(x, y + 0.13 * h, z + 0.232, w, 0.103, 0.132, chamfer);
}
function storey() {
  const m = new Masonry();
  for (let face = 0; face < 4; face++) {
    m.basis(0, 0, (face * turn) / 2);
    for (const s of [-1, 1]) {
      m.box(2.936 * s, 0.48, 3.506, 0.38, 0.925, 0.266, slate);
      m.box(2.936 * s, 0.976, 3.544, 0.41, 0.139, 0.338, sandstone);
    }
    m.box(0, 0.362, 3.506, 7.12, 0.11, 0.2, chamfer);
    m.box(0, 0.296, 3.518, 7.26, 0.045, 0.316, brass);
    m.box(0, 0.201, 3.54, 7.411, 0.097, 0.43, slate);
    m.box(0, 0.731, 3.52, 7.17, 0.103, 0.369, sandstone);
    m.box(0, 1.307, 3.556, 7.723, 0.324, 0.605, slate);
    m.box(0, 1.107, 3.562, 7.426, 0.087, 0.576, coping);
    window(m, 0, -0.876, 3.514, 1.13, 2.431, true);
    for (const s of [-1, 1]) m.box(2.936 * s, -0.809, 3.526, 0.278, 2.776, 0.292, sandstone);
    m.box(0, -2.413, 3.516, 7.222, 0.49, 0.499, slate);
    m.box(0, -2.711, 3.551, 7.264, 0.151, 0.335, brass);
  }
  return m.geometry();
}

// The standard hangs from the rear edge of the stone. Slotted galleries
// below and dark metal rain gutters at the crown frame each red banner.
function watchhouse() {
  const m = new Masonry();
  for (const [h, w, d, th, c] of [
    [1.65, 13, 8.91, 3.3, chamfer],
    [3.35, 13.57, 9.43, 0.67, sandstone],
    [4.1, 12.89, 8.93, 0.89, chamfer],
    [5.05, 12.75, 8.45, 0.36, coping],
    [15.69, 12.338, 8.499, 0.461, shade],
    [16.05, 12.676, 8.701, 0.247, brass],
    [16.39, 12.837, 8.935, 0.425, sandstone],
    [27.53, 12.341, 8.662, 0.81, chamfer],
    [28.13, 13.274, 9.01, 0.493, coping],
    [52.734, 13.111, 9.181, 0.264, shade],
    [53.16, 13.705, 9.487, 0.37, brass],
    [54.811, 13.45, 9.32, 0.278, sandstone],
    [61.48, 12.99, 8.964, 0.374, slate],
    [61.94, 13.519, 9.419, 0.546, shade],
    [62.33, 13.331, 9.212, 0.38, sandstone],
    [62.741, 13.915, 9.849, 0.372, brass],
    [63.005, 13.787, 9.728, 0.239, slate],
  ])
    m.box(0, h, 0, w, th, d, c);
  for (const s of [-1, 1]) {
    m.box(s * 5.237, 29.47, -4.024, 1.261, 48.673, 0.969, sandstone);
    m.box(s * 5.237, 29.11, -4.543, 0.671, 47.679, 0.147, chamfer);
    for (const y of [7.21, 15.27, 26.53, 29.26, 50.88]) {
      m.box(s * 5.237, y, -4.338, 1.617, 0.617, 1.042, slate);
      m.box(s * 5.237, y + 0.349, -4.393, 1.831, 0.237, 1.032, brass);
    }
    m.box(s * 4.04, 52.718, -4.973, 0.389, 0.811, 0.686, blue);
    m.box(s * 5.241, 39.923, -4.701, 0.743, 0.743, 0.227, brass, 0, turn * 0.25);
    m.box(s * 5.241, 39.923, -4.791, 0.476, 0.476, 0.185, blue, 0, turn * 0.25);
    m.box(s * 4.8, 65.581, -3.5, 2.915, 0.241, 2.019, sandstone);
    m.box(s * 4.8, 66.269, -3.5, 3.111, 0.357, 2.261, slate);
  }
  m.box(0, 66.269, -3.5, 3.111, 0.357, 2.261, slate);
  m.box(0, 52.633, -4.891, 9.933, 0.217, 0.277, brass);
  m.basis(0, 0, turn);
  for (const x of [-3.36, 0, 3.36]) window(m, x, 58.198, 4.04, 1.216, 3.403, true);
  for (const x of [-2.758, 0, 2.758]) window(m, x, 22.212, 4.022, 1.382, 4.894, x !== 0);
  m.box(0, 7.05, 4.644, 5.12, 14.06, 0.276, wood);
  m.box(0, 13.385, 4.617, 3.6, 3.6, 0.443, wood, 0, turn * 0.25);
  m.box(0, 7.84, 4.833, 0.182, 15.389, 0.165, shade);
  for (const s of [-1, 1]) {
    m.box(s * 2.826, 6.655, 4.447, 0.75, 13.335, 0.875, sandstone);
    m.box(s * 1.514, 14.914, 4.579, 0.679, 4.451, 0.754, coping, 0, s * 0.819);
    m.box(s * 2.77, 13.464, 4.522, 1.181, 0.586, 0.938, chamfer);
  }
  for (let j = 0; j < 5; j++) m.box(0, 1.677 + 2.591 * j, 4.801, 5.016, 0.372, 0.249, blue);
  for (const s of [-1, 1]) {
    m.basis(0, 0, s * turn * 0.5);
    for (const h of [22.2, 35, 47]) {
      for (const x of [-1.802, 1.802]) window(m, x, h, 6.012, 0.877, 3.897, s * x > 0);
    }
  }
  return m.geometry();
}

function surface(world) {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.71, metalness: 0.118 });
  mat.customProgramCacheKey = () => 'garrison-slots-v1';
  // Reserve a saturated orange in the vertex palette for lamp glass.
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWindowGlow = world.lampPower;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWindowGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
     float panes=smoothstep(.656,.766,vColor.r)*smoothstep(.254,.329,vColor.g)* (1.-smoothstep(.121,.214,vColor.b));
     totalEmissiveRadiance+=panes*vec3(1.,.43,.141)*uWindowGlow*uWindowGlow*2.56;`,
      );
  };
  return mat;
}
function pool(geo, material, n, shade, name, world) {
  const b = new InstancedMesh(geo, material, n);
  b.name = name;
  b.instanceMatrix.setUsage(DynamicDrawUsage);
  b.castShadow = shade;
  b.receiveShadow = true;
  b.frustumCulled = false;
  b.visible = false;
  b.count = 0;
  world.scene.add(b);
  return b;
}
function anchor(x, y, z, yaw, h, d = 0) {
  sceneFrame.position.set(x, y, z);
  sceneFrame.rotation.set(0, yaw, 0);
  sceneFrame.scale.set(1, h, 1);
  sceneFrame.updateMatrix();
  return { position: new Vector3(x, y + d, z), matrix: sceneFrame.matrix.clone() };
}
function emit(b, record) {
  if (b.userData.last[b.count] !== record) {
    b.setMatrixAt(b.count, record.matrix);
    b.userData.last[b.count] = record;
    b.instanceMatrix.needsUpdate = true;
  }
  b.count++;
}
export class Watch {
  constructor(w) {
    this.world = w;
    this.towers = [];
    this.keep = [];
    this.courses = w.ramparts.piers.map((p) => {
      const ledges = p.blocks.map((b) => anchor(p.x, b.top, p.z, p.yaw, 1, -7));
      return { ledges, p };
    });
    const mat = surface(w);
    this.girt = pool(moulding(), mat, 640, false, 'Fortifications · courses', w);
    this.line = pool(gallery(), mat, 160, false, 'Fortifications · arrow loops', w);
    this.house = pool(watchhouse(), mat, 40, true, 'Fortifications · outposts', w);
    this.turret = pool(storey(), mat, 128, true, 'Fortifications · rooftops', w);
    this.farGate = pool(skyline(), mat, 40, false, 'Fortifications · distant outposts', w);
    this.farLine = pool(row(), mat, 160, false, 'Fortifications · distant galleries', w);
    this.farTurret = pool(attic(), mat, 128, false, 'Fortifications · distant rooftops', w);
    this.all = [this.girt, this.line, this.house, this.turret, this.farGate, this.farLine, this.farTurret];
    for (const batch of this.all) batch.userData.last = [];
  }
  guard(x, z, yaw, h) {
    const record = anchor(x, 0, z, yaw, 1, h * 0.5);
    this.keep.push(record);
    // The permanent watchhouses are independent of the destructible bays.
    // Give the lips and standing cover their own anchor edges.
    const hull = (u, y, v, a, b, c) => {
      const center = new Vector3(
        x + u * Math.cos(yaw) + v * Math.sin(yaw),
        y,
        z + v * Math.cos(yaw) - u * Math.sin(yaw),
      );
      return this.world.col.add(new Convex(center, yaw, boxPlanes(a, b, c), Math.hypot(a, b, c) + 0.001));
    };
    hull(0, h - 0.47, 0, 6.72, 0.63, 4.627);
    for (let j = -1; j <= 1; j++) hull(j * 4.8, h + 1.23, -3.5, 1.49, 1.22, 1.052);
  }
  tower(x, z, yaw, top) {
    const record = anchor(x, top - 1.408, z, yaw, 1);
    this.towers.push(record);
  }
  update(eye, range, quality) {
    const view = this.world.street;
    for (const m of this.all) m.count = 0;
    const full = range * (ranges[quality] ?? 1);
    const wallFar = (full * 381 + 81) ** 2;
    const detail = (full * 113 + 18) ** 2;
    const stepDown = (full * 158 + 30) ** 2;
    const lineDown = (full * 113 + 33) ** 2;
    for (const { p, ledges } of this.courses) {
      const top = ledges[p.standing - 1];
      if (!top || eye.distanceToSquared(top.position) > wallFar) continue;
      for (let i = p.standing - 1; i >= 0; i--) {
        const b = ledges[i],
          d = eye.distanceToSquared(b.position);
        if (i !== 3 && d > stepDown) continue;
        if (!view.visible(b.position, 14)) continue;
        if (i === 3) {
          b.near = d < (b.near ? lineDown * 1.18 : lineDown);
          if (!b.near) {
            emit(this.farLine, b);
            continue;
          }
          emit(this.line, b);
        }
        emit(this.girt, b);
      }
    }
    const far = (full * 412 + 112) ** 2;
    for (const k of this.keep) {
      const d = k.position.distanceToSquared(eye);
      if (d > far || !view.visible(k.position, 36)) continue;
      const near = d < (k.near ? detail * 1.18 : detail);
      k.near = near;
      emit(near ? this.house : this.farGate, k);
    }
    const roof = (full * 322 + 62) ** 2;
    for (const t of this.towers) {
      const d = t.position.distanceToSquared(eye);
      if (d > roof || !view.visible(t.position, 8)) continue;
      const near = d < (t.near ? detail * 1.18 : detail);
      t.near = near;
      emit(near ? this.turret : this.farTurret, t);
    }
    for (const m of this.all) m.visible = !!m.count;
  }
}
