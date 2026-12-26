import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The intact rosette and its eight fragments use the same bevelled profile.
// In local neck space the rear face points along negative Z.
const spacing = Math.PI / 4;
const alloy = new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.74,
  roughness: 0.355,
  side: THREE.DoubleSide,
});
const ring = [
  [0, -0.249, 0xf5db95],
  [0.232, -0.216, 0xc59951],
  [0.255, -0.209, 0x473225],
  [0.302, -0.17, 0xffce71],
  [0.351, -0.16, 0x35313b],
  [0.371, -0.142, 0x313f52],
  [0.674, -0.089, 0x9a9f9c],
  [0.694, -0.076, 0x453836],
  [0.723, -0.102, 0xfccd70],
  [0.777, -0.104, 0xf9d98b],
  [0.805, -0.058, 0xb9874c],
  [0.81, 0.015, 0x483621],
  [0.724, 0.124, 0x443530],
  [0, 0.142, 0x1e1e23],
];
const metal = new THREE.Color();

function petal() {
  const p = [],
    rgb = [],
    index = [];
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4 - 0.5) * spacing;
    for (let j = 0; j < ring.length; j++) {
      const [r, z, c] = ring[j];
      const rim = i === 0 || i === 4,
        crest = i === 2 && j >= 5 && j < 7;
      p.push(Math.sin(a) * r, Math.cos(a) * r, z + (rim ? 0.012 : crest ? -0.027 : 0));
      metal.setHex(c).multiplyScalar(rim ? 0.58 : crest ? 1.34 : 1);
      rgb.push(metal.r, metal.g, metal.b);
      if (i && j) {
        const k = i * ring.length + j,
          b = k - ring.length;
        index.push(b - 1, k - 1, b, k, b, k - 1);
      }
    }
  }
  // Flat cut faces at the edges of each segment.
  for (const s of [0, 4]) {
    const n = p.length / 3;
    for (let j = 0; j < ring.length; j++) {
      const k = 3 * (s * ring.length + j);
      p.push(p[k], p[k + 1], p[k + 2]);
      rgb.push(0.107, 0.094, 0.081);
      if (j > 1) {
        if (s) index.push(n, n + j - 1, n + j);
        else index.push(n, n + j, n + j - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const wedge = petal();
const zaxis = new THREE.Vector3(0, 0, 1);
const pose = new THREE.Matrix4().makeRotationX(-0.178);
pose.setPosition(0, 0.437, -0.615);
const local = new THREE.Matrix4();
const center = new THREE.Vector3(0, 0.507, 0);
const transforms = Array.from({ length: 8 }, (_, i) =>
  pose.clone().multiply(new THREE.Matrix4().makeRotationAxis(zaxis, (i + 0.5) * spacing)),
);
const combined = mergeGeometries(transforms.map((transform) => wedge.clone().applyMatrix4(transform)));
export const plateParts = {
  geo: wedge.clone().translate(0, -center.y, 0),
  material: alloy,
  count: transforms.length,
  // Return the transform of the fragment's centre of mass, not the pivot
  // at the middle of the rosette. Tangents therefore fan out on fracture.
  part(neck, i, position, rotation, scale) {
    local.multiplyMatrices(neck.matrixWorld, transforms[i]).decompose(position, rotation, scale);
    position.copy(center).applyMatrix4(local);
  },
};

export function neckGuard(neck) {
  const m = new THREE.Mesh(combined.clone(), alloy);
  m.name = 'Nape rosette';
  m.castShadow = m.receiveShadow = true;
  neck.add(m);
  return m;
}
