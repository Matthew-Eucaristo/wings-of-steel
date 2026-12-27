import { glove } from '../air/gloves.js';
// Keep rigid panels in joint space. A joint index and a surface description
// travel with each vertex so one draw can shade cloth, leather and brass.
import * as T from 'three';

const TAU = Math.PI * 2;
let swatch;
function twill() {
  if (swatch) return swatch;
  const side = 128,
    texels = new Uint8Array(side * side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const ridge = Math.sin(TAU * (x * 0.25 + y * 0.125));
      const thread = Math.cos(TAU * (y * 0.25 - x * 0.125));
      const slub = Math.sin(x * 27.24 + 21 * Math.cos(y * 12.41));
      texels[y * side + x] = 128 + ridge * 47 + thread * 31 + slub * 27;
    }
  swatch = new T.DataTexture(texels, side, side, T.RedFormat);
  swatch.name = 'Cross twill';
  swatch.wrapS = swatch.wrapT = T.RepeatWrapping;
  swatch.magFilter = T.LinearFilter;
  swatch.minFilter = T.LinearMipmapLinearFilter;
  swatch.generateMipmaps = true;
  swatch.needsUpdate = true;
  return swatch;
}

function tailoredMaterial() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true });
  mat.name = 'Halvard field uniform';
  // A regular map property lets context recovery re-upload the shared swatch.
  mat.map = twill();
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 surface; varying vec4 vFinish;\n' +
      s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vFinish=surface;');
    s.fragmentShader =
      'varying vec4 vFinish;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        float weave = texture2D(map,vMapUv*vec2(2.0,1.25)).r-.5;
        diffuseColor.rgb*=vFinish.z*(1.+vFinish.w*weave);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(vFinish.x+weave*vFinish.w*.42,.12,1.);',
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
  };
  mat.customProgramCacheKey = () => 'field-uniform-1';
  return mat;
}

export function assembleUniform(model, exclude) {
  const joints = [],
    pieces = [],
    tints = [];
  const inverse = new T.Matrix4(),
    matrix = new T.Matrix4(),
    normalMatrix = new T.Matrix3();
  const v = new T.Vector3();
  let size = 0,
    indexSize = 0;
  const gather = (parent, joint) => {
    for (const node of parent.children) {
      if (exclude.has(node)) continue;
      const pivot = node.isGroup ? node : joint;
      if (node.isMesh) {
        const g = node.geometry;
        if (
          !g.attributes.normal ||
          !g.attributes.uv ||
          !node.material.isMeshStandardMaterial ||
          node.material.transparent ||
          node.material.map ||
          node.material.emissive.getHex()
        )
          continue;
        let slot = joints.indexOf(pivot);
        if (slot === -1) slot = joints.push(pivot) - 1;
        pieces.push({ slot, node });
        size += g.attributes.position.count;
        indexSize += g.index?.count ?? g.attributes.position.count;
      }
      gather(node, pivot);
    }
  };
  const base = model.pelvis;
  model.root.updateMatrixWorld(true);
  gather(base, base);
  const positions = new Float32Array(3 * size),
    normals = new Float32Array(3 * size),
    uvs = new Float32Array(2 * size);
  const finish = new Uint8Array(4 * size);
  const colors = new T.Uint8BufferAttribute(new Uint8Array(size * 3), 3, true);
  const skinIndex = new Uint16Array(4 * size),
    skinWeight = new Uint8Array(4 * size);
  const index = size > 65535 ? new Uint32Array(indexSize) : new Uint16Array(indexSize);
  let start = 0,
    offset = 0;
  const removed = new Set(pieces.map((piece) => piece.node));
  for (const { slot, node } of pieces) {
    const { material: mat, geometry: geo } = node;
    const { position, normal, uv, shade } = geo.attributes;
    const root = joints[slot];
    inverse.copy(root.matrixWorld).invert();
    matrix.multiplyMatrices(inverse, node.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    tints.push({ mat, start, end: start + position.count });
    for (let j = 0; j < position.count; j++) {
      const n = j + start;
      v.fromBufferAttribute(position, j)
        .applyMatrix4(matrix)
        .toArray(positions, 3 * n);
      v.fromBufferAttribute(normal, j)
        .applyNormalMatrix(normalMatrix)
        .toArray(normals, 3 * n);
      uvs[n * 2] = uv.getX(j);
      uvs[n * 2 + 1] = uv.getY(j);
      skinIndex[n * 4] = slot;
      skinWeight[n * 4] = 255;
      finish[n * 4] = Math.round(mat.roughness * 255);
      finish[n * 4 + 1] = Math.round(mat.metalness * 255);
      finish[n * 4 + 2] = Math.round(255 * (shade ? shade.getX(j) : 1));
      finish[n * 4 + 3] = mat.metalness > 0.45 ? 18 : mat.roughness > 0.62 ? 93 : 50;
    }
    const count = geo.index?.count ?? position.count;
    for (let k = 0; k < count; k++) index[offset++] = start + (geo.index ? geo.index.getX(k) : k);
    start += position.count;
    // Detach the holstered rockets and other independently controlled objects.
    for (const child of [...node.children])
      if (!removed.has(child)) {
        matrix.multiplyMatrices(inverse, child.matrixWorld);
        matrix.decompose(child.position, child.quaternion, child.scale);
        root.add(child);
      }
    node.removeFromParent();
    geo.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geo.setAttribute('surface', new T.BufferAttribute(finish, 4, true));
  geo.setAttribute('color', colors);
  geo.setAttribute('skinIndex', new T.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new T.BufferAttribute(skinWeight, 4, true));
  geo.setIndex(new T.BufferAttribute(index, 1));
  const mesh = new T.SkinnedMesh(geo, tailoredMaterial());
  mesh.name = 'Field uniform';
  mesh.bind(
    new T.Skeleton(
      joints,
      joints.map(() => new T.Matrix4()),
    ),
    new T.Matrix4(),
  );
  mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.65);
  mesh.castShadow = !model.lightweight;
  mesh.receiveShadow = true;
  base.add(mesh);
  // Drop construction geometry from ownership. All rigid accessories have
  // already been copied. Only the packed buffers stay live for this outfit.
  const consumed = new Set(pieces.map((p) => p.node.geometry));
  model.ownedGeos = model.ownedGeos.filter((g) => !consumed.has(g));
  model.ownedGeos.push(geo);
  model.ownedMats.push(mesh.material);
  return { mesh, tints };
}

export function recolorUniform({ mesh, tints }) {
  const colors = mesh.geometry.attributes.color;
  for (const { mat, start, end } of tints) {
    const { r, g, b } = mat.color;
    for (let i = start; i < end; i++) colors.setXYZ(i, r, g, b);
  }
  colors.needsUpdate = true;
}

// Horizontal sections, bottom to top. Profiles give an actual silhouette to
// cuff folds and fabric tension. The last field shades recessed edges.
export function cutPanel(rows, n = 20, halfArc = Math.PI, theta = 0, wrinkle = 0) {
  const positions = [],
    uv = [],
    shade = [],
    faces = [];
  for (let r = 0; r < rows.length; r++) {
    const [y, w, d, z = 0, ao = 1] = rows[r];
    const phase = y * 71;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const a = theta + halfArc * (2 * u - 1);
      const weight = 1 + wrinkle * (0.58 * Math.sin(a * 5 + phase) + 0.42 * Math.cos(a * 8 - phase * 0.25));
      positions.push(w * Math.sin(a) * weight, y, z + d * Math.cos(a) * weight);
      uv.push(u, r / (rows.length - 1));
      shade.push(ao);
      if (r && i) {
        const b = r * (n + 1) + i;
        faces.push(b - n - 2, b - n - 1, b - 1, b - 1, b - n - 1, b);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  if (halfArc === Math.PI) {
    const a = geo.attributes.normal,
      v0 = new T.Vector3(),
      v1 = new T.Vector3();
    for (let i = 0; i < a.count; i += n + 1) {
      v0.fromBufferAttribute(a, i)
        .add(v1.fromBufferAttribute(a, i + n))
        .normalize();
      a.setXYZ(i, v0.x, v0.y, v0.z);
      a.setXYZ(i + n, v0.x, v0.y, v0.z);
    }
  }
  return geo;
}

function cord(points, radius) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    points.length * 2,
    radius,
    5,
  );
}
const band = (width, h, depth, steps = 14) =>
  new T.CylinderGeometry(width, width, h, steps).scale(1, 1, depth / width);

export function ridingCoat(m, mk, M) {
  const b = m.spine,
    hips = m.pelvis;
  const trim = m.trimMat;
  // Cross-sections of the under-suit, riding jacket and lower skirts.
  mk(
    cutPanel(
      [
        [-0.012, 0.138, 0.102, 0, 0.61],
        [0.054, 0.146, 0.106, 0, 0.88],
        [0.084, 0.142, 0.104, 0, 0.63],
        [0.113, 0.135, 0.108, 0, 0.96],
        [0.162, 0.144, 0.112, 0, 0.42],
        [0.48, 0.153, 0.117, 0, 0.55],
        [0.521, 0.075, 0.068, 0, 0.38],
      ],
      18,
      Math.PI,
      0,
      0.031,
    ),
    M.shirt,
    b,
  );
  mk(
    cutPanel(
      [
        [0.115, 0.156, 0.129, 0, 0.6],
        [0.128, 0.163, 0.138, 0, 0.9],
        [0.148, 0.167, 0.144],
        [0.16, 0.159, 0.138, 0, 0.74],
        [0.178, 0.158, 0.142, 0, 0.86],
        [0.192, 0.16, 0.139, 0, 0.97],
        [0.224, 0.158, 0.135, 0, 0.86],
        [0.258, 0.16, 0.136],
        [0.283, 0.17, 0.14, 0, 0.88],
        [0.34, 0.183, 0.15, 0.001],
        [0.39, 0.197, 0.155, 0.003],
        [0.423, 0.208, 0.15, 0.004],
        [0.461, 0.21, 0.144, 0.002, 0.87],
        [0.48, 0.197, 0.136, 0, 0.71],
        [0.506, 0.126, 0.106, 0, 0.54],
        [0.538, 0.079, 0.075, 0, 0.28],
      ],
      22,
      Math.PI,
      0,
      0.02,
    ),
    m.jacketMat,
    b,
  );
  // Reinforced front panels, tucked into the belt below the crossed straps.
  mk(
    cutPanel(
      [
        [0.147, 0.172, 0.147, 0, 0.48],
        [0.163, 0.161, 0.144, 0, 0.63],
        [0.27, 0.167, 0.146, 0, 0.9],
        [0.364, 0.19, 0.156, 0.004],
        [0.431, 0.213, 0.156, 0.004, 0.86],
        [0.492, 0.186, 0.13, 0, 0.67],
      ],
      10,
      0.55,
    ),
    m.skirtMat,
    b,
  );
  mk(band(0.165, 0.036, 0.145), M.strap, b, 0, 0.147);
  mk(band(0.167, 0.006, 0.147), m.trimMat, b, 0, 0.132);
  mk(band(0.185, 0.08, 0.15, 22), M.strap, hips, 0, 0.054);
  mk(band(0.187, 0.008, 0.151, 22), m.skirtMat, hips, 0, 0.084);
  mk(new T.BoxGeometry(0.082, 0.063, 0.027), trim, hips, 0, 0.057, 0.152);
  mk(new T.BoxGeometry(0.064, 0.049, 0.012), M.darkMetal, hips, 0, 0.057, 0.164);
  mk(new T.CylinderGeometry(0.018, 0.018, 0.008, 8), trim, hips, 0, 0.057, 0.173).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const lapel = mk(
      cutPanel(
        [
          [0.285, 0.003, 0.005, 0, 0.56],
          [0.324, 0.018, 0.012, 0, 0.78],
          [0.42, 0.038, 0.014],
          [0.47, 0.042, 0.019],
          [0.491, 0.012, 0.014],
        ],
        10,
      ),
      m.jacketMat,
      b,
      s * 0.054,
      0,
      0.152,
    );
    lapel.geometry.translate(0, -0.392, 0);
    lapel.position.y = 0.392;
    lapel.rotation.set(-0.04, -s * 0.23, -s * 0.411);
    mk(new T.BoxGeometry(0.034, 0.362, 0.018), M.strap, b, s * 0.109, 0.303, 0.143).rotation.set(
      0.005,
      s * 0.22,
      -s * 0.24,
    );
    mk(new T.BoxGeometry(0.039, 0.36, 0.018), M.strap, b, -s * 0.06, 0.31, -0.133).rotation.z = s * 0.56;
    mk(new T.BoxGeometry(0.034, 0.112, 0.024), M.strap, b, s * 0.066, 0.077, 0.12).rotation.z = s * 0.16;
    for (const y of [0.177, 0.214, 0.251, 0.287]) {
      mk(new T.CylinderGeometry(0.0055, 0.0055, 0.009, 8), trim, b, s * 0.028, y, 0.147).rotation.x =
        Math.PI / 2;
    }
    for (const z of [0.115, -0.087]) {
      const loop = mk(new T.BoxGeometry(0.032, 0.084, 0.021), m.skirtMat, hips, s * 0.117, 0.055, z);
      loop.rotation.y = s * (z > 0 ? 0.6 : -0.6);
    }
    // Hip pouch, overlapping flap, clasp and a shallow crease.
    mk(new T.BoxGeometry(0.07, 0.088, 0.055), m.skirtMat, hips, s * 0.124, -0.015, 0.133).rotation.y =
      s * 0.38;
    mk(new T.BoxGeometry(0.075, 0.036, 0.06), M.strap, hips, s * 0.124, 0.009, 0.137).rotation.y = s * 0.38;
    mk(new T.BoxGeometry(0.016, 0.024, 0.009), trim, hips, s * 0.134, -0.001, 0.166).rotation.y = s * 0.38;
    mk(
      cord(
        [
          [s * 0.136, 0.43, 0.127],
          [s * 0.154, 0.33, 0.107],
          [s * 0.136, 0.244, 0.088],
          [s * 0.142, 0.168, 0.083],
        ],
        0.0045,
      ),
      m.skirtMat,
      b,
    );
  }
  if (!m.lightweight) {
    mk(
      cord(
        [
          [0, 0.155, 0.15],
          [0, 0.273, 0.148],
          [0, 0.338, 0.161],
          [0, 0.426, 0.169],
        ],
        0.0035,
      ),
      M.strap,
      b,
    );
    for (const y of [0.177, 0.216, 0.255, 0.294, 0.332]) {
      mk(new T.BoxGeometry(0.05, 0.008, 0.006), M.strap, b, 0, y, y > 0.31 ? 0.161 : 0.148).rotation.z = 0.12;
    }
  }
}

export function sleeve(m, mk, M, sh, el, hand, s) {
  const n = m.lightweight ? 10 : 14;
  mk(
    cutPanel(
      [
        [-0.3, 0.03, 0.034, 0, 0.58],
        [-0.278, 0.052, 0.05, 0, 0.7],
        [-0.268, 0.061, 0.058],
        [-0.25, 0.055, 0.054, 0, 0.65],
        [-0.235, 0.064, 0.061],
        [-0.211, 0.056, 0.055, 0, 0.82],
        [-0.175, 0.066, 0.066],
        [-0.107, 0.073, 0.075, 0, 0.84],
        [-0.084, 0.072, 0.073, 0, 0.61],
        [-0.03, 0.064, 0.063, 0, 0.45],
        [0.034, 0.051, 0.05, 0, 0.4],
      ],
      n,
      Math.PI,
      0,
      0.048,
    ),
    m.jacketMat,
    sh,
  );
  mk(new T.SphereGeometry(0.052, 10, 8), M.strap, el);
  mk(
    cutPanel(
      [
        [-0.28, 0.031, 0.032, 0, 0.51],
        [-0.239, 0.043, 0.041],
        [-0.174, 0.05, 0.05],
        [-0.082, 0.052, 0.05, 0, 0.57],
        [-0.063, 0.058, 0.055],
        [-0.021, 0.05, 0.049, 0, 0.66],
        [0, 0.049, 0.05, 0, 0.4],
      ],
      n,
      Math.PI,
      0,
      0.03,
    ),
    m.jacketMat,
    el,
  );
  mk(band(0.048, 0.055, 0.045), M.strap, el, 0, -0.228);
  if (m.performer) glove(m, mk, M, hand, s);
  else {
    mk(new T.SphereGeometry(0.039, 10, 8), M.strap, hand, 0, -0.021, 0).scale.set(0.89, 1.31, 1.11);
    mk(new T.SphereGeometry(0.03, 8, 6), M.strap, hand, -s * 0.023, -0.014, 0.021).scale.set(0.57, 1.08, 0.61);
    mk(new T.BoxGeometry(0.028, 0.057, 0.055), m.sheathMat, hand, s * 0.021, -0.013, 0.003);
    if (m.lightweight) return;
    for (let i = 0; i < 4; i++) {
      mk(new T.SphereGeometry(0.013, 7, 5), m.bootsMat, hand, -s * 0.009, 0.009 - i * 0.018, 0.032).scale.set(
        2.2,
        0.91,
        1.13,
      );
      mk(new T.BoxGeometry(0.021, 0.011, 0.026), m.metalMat, hand, s * 0.028, 0.009 - i * 0.017, 0.021);
    }
  }
  for (const y of [-0.139, -0.152]) mk(band(0.073, 0.007, 0.073), M.strap, sh, 0, y);
  mk(new T.BoxGeometry(0.021, 0.034, 0.012), m.trimMat, sh, 0, -0.146, 0.069);
  mk(new T.SphereGeometry(0.028, 10, 8), m.sheathMat, el, s * 0.051, -0.127, 0).scale.set(0.43, 1.26, 0.94);
  mk(new T.SphereGeometry(0.012, 8, 4), m.trimMat, el, s * 0.063, -0.126, 0).scale.set(0.59, 1, 1);
}

export function ridingBoot(m, mk, M, hip, knee, foot, s) {
  const n = m.lightweight ? 10 : 14;
  mk(
    cutPanel(
      [
        [-0.459, 0.056, 0.055, 0.002, 0.55],
        [-0.425, 0.065, 0.069, 0, 0.78],
        [-0.395, 0.072, 0.074, 0.003],
        [-0.376, 0.068, 0.073, 0, 0.67],
        [-0.332, 0.072, 0.078],
        [-0.253, 0.084, 0.091],
        [-0.19, 0.087, 0.096, 0, 0.76],
        [-0.125, 0.094, 0.109, 0.001],
        [-0.1, 0.093, 0.103, 0.005, 0.86],
        [-0.045, 0.097, 0.115, 0, 0.68],
        [0.011, 0.078, 0.113, 0, 0.52],
      ],
      n,
      Math.PI,
      0,
      0.031,
    ),
    m.pantsMat,
    hip,
  );
  for (const [y, w, d] of [
    [-0.178, 0.094, 0.103],
    [-0.295, 0.085, 0.088],
  ]) {
    mk(band(w, 0.032, d), M.strap, hip, 0, y).rotation.x = s * 0.068;
    mk(new T.BoxGeometry(0.022, 0.038, 0.017), m.trimMat, hip, s * 0.034, y + 0.005, d - 0.004).rotation.y =
      s * 0.4;
    mk(new T.BoxGeometry(0.015, 0.021, 0.018), M.strap, hip, s * 0.034, y + 0.005, d - 0.001).rotation.y =
      s * 0.4;
  }
  mk(new T.BoxGeometry(0.023, 0.25, 0.018), M.strap, hip, s * 0.055, -0.21, 0.079).rotation.set(
    0.075,
    s * 0.45,
    -s * 0.084,
  );
  mk(new T.SphereGeometry(0.062, 12, 8), m.bootsMat, knee);
  mk(
    cutPanel(
      [
        [-0.404, 0.049, 0.051, 0, 0.49],
        [-0.368, 0.051, 0.055],
        [-0.347, 0.055, 0.061],
        [-0.329, 0.051, 0.058, 0, 0.66],
        [-0.299, 0.06, 0.062, 0, 0.88],
        [-0.245, 0.063, 0.074, -0.004],
        [-0.176, 0.07, 0.08, -0.007],
        [-0.117, 0.07, 0.077, -0.004, 0.89],
        [-0.075, 0.073, 0.07, 0, 0.76],
        [-0.021, 0.062, 0.063, 0, 0.64],
      ],
      n,
      Math.PI,
      0,
      0.019,
    ),
    m.bootsMat,
    knee,
  );
  mk(band(0.073, 0.024, 0.079), M.strap, knee, 0, -0.12);
  mk(band(0.064, 0.022, 0.066), M.strap, knee, 0, -0.29);
  for (const [y, z] of [
    [-0.12, 0.079],
    [-0.29, 0.067],
  ]) {
    mk(new T.BoxGeometry(0.023, 0.028, 0.011), m.trimMat, knee, s * 0.03, y, z - 0.008).rotation.y = s * 0.43;
  }
  // A distinct toe, fitted instep, heel and sole so the ankle can articulate.
  mk(
    cutPanel(
      [
        [-0.068, 0.056, 0.13, 0.055, 0.71],
        [-0.053, 0.062, 0.135, 0.054],
        [-0.039, 0.061, 0.134, 0.053],
        [-0.02, 0.06, 0.124, 0.05],
        [-0.008, 0.057, 0.107, 0.036],
        [0.011, 0.054, 0.074, 0.006],
        [0.034, 0.053, 0.059, 0.001, 0.86],
        [0.064, 0.05, 0.059, 0.002, 0.55],
      ],
      n,
    ),
    m.bootsMat,
    foot,
  );
  mk(
    cutPanel(
      [
        [-0.084, 0.001, 0.001],
        [-0.082, 0.058, 0.134, 0.055, 0.56],
        [-0.067, 0.066, 0.14, 0.056],
        [-0.056, 0.063, 0.137, 0.056, 0.89],
        [-0.055, 0.001, 0.001],
      ],
      n,
    ),
    M.strap,
    foot,
  );
  mk(new T.SphereGeometry(0.054, 12, 6), m.sheathMat, foot, 0, -0.035, 0.131).scale.set(0.98, 0.52, 1.16);
  if (m.lightweight) return;
  mk(
    cord(
      [
        [s * 0.038, -0.34, 0.04],
        [s * 0.043, -0.26, 0.051],
        [s * 0.044, -0.156, 0.056],
        [s * 0.054, -0.081, 0.044],
      ],
      0.004,
    ),
    m.skirtMat,
    knee,
  );
  for (let i = 0; i < 4; i++) {
    mk(
      new T.BoxGeometry(0.07, 0.007, 0.012),
      m.skirtMat,
      foot,
      0,
      0.024 - i * 0.011,
      0.064 + i * 0.018,
    ).rotation.y = (i % 2 ? 1 : -1) * 0.17;
    mk(new T.BoxGeometry(0.075, 0.008, 0.018), m.bootsMat, foot, 0, -0.082, 0.022 + i * 0.039);
  }
}
