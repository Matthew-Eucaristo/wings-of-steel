// Both carriage and rifled barrel are reusable indexed meshes. The trunnion is
// the pitch pivot. Recoil translates only the bore along the artillery axis.
import * as T from 'three';
import { Masonry } from '../district.js';
import { GUN } from '../combat/ballistics.ts';

const bronze = 0xc6974a,
  light = 0xf5d88b,
  wood = 0x62321f,
  oak = 0x9b6234,
  iron = 0x303648,
  steel = 0x566474;
function workshop() {
  const carriage = new Masonry(),
    bore = new Masonry();
  const rail = new T.CylinderGeometry(1, 1, 1, 14);
  const stud = new T.SphereGeometry(1, 7, 5);
  const band = new T.TorusGeometry(1, 0.103, 6, 22);
  for (let side = -1; side <= 1; side += 2) {
    const x = side * 0.55;
    const grip = side * 0.32;
    carriage.box(grip, .85,-1.455,.069,.08,.435,steel);
    carriage.piece(rail,grip,1.036,-1.67,.024,.415,.024,bronze);
    carriage.piece(rail,grip,1.158,-1.67,.034,.149,.034,wood);
    carriage.piece(stud,grip,1.245,-1.67,.035,.027,.035,bronze);
    carriage.box(x, 0.44, -0.1, 0.22, 0.39, 2.65, wood);
    carriage.box(x, 0.89, -0.12, 0.21, 0.54, 1.65, oak);
    carriage.box(x, 1.15, -0.12, 0.24, 0.16, 1.12, iron);
    for (let j = -1; j <= 1; j++) {
      carriage.box(x, 0.685, 0.68 * j - 0.1, 0.236, 0.718, 0.097, iron);
      carriage.piece(stud, x * 1.23, 0.868, 0.68 * j - 0.1, 0.053, 0.04, 0.04, bronze);
    }
    for (const z of [-1.03, 0.75]) {
      carriage.piece(rail, x * 1.48, 0.398, z, 0.398, 0.245, 0.398, iron, 0, Math.PI / 2);
      carriage.piece(rail, x * 1.5, 0.398, z, 0.32, 0.26, 0.32, oak, 0, Math.PI / 2);
      carriage.piece(rail, x * 1.6, 0.398, z, 0.16, 0.29, 0.16, bronze, 0, Math.PI / 2);
      carriage.piece(rail, 0, 0.398, z, 0.107, 2.15, 0.107, steel, 0, Math.PI / 2);
    }
    carriage.piece(rail, x * 1.08, GUN.elevation, 0, 0.203, 0.42, 0.203, iron, 0, Math.PI / 2);
    carriage.piece(rail, x * 1.1, GUN.elevation, 0, 0.129, 0.45, 0.129, bronze, 0, Math.PI / 2);
    carriage.piece(stud, x * 1.49, GUN.elevation, 0, 0.064, 0.07, 0.07, light);
  }
  carriage.box(0, 0.67, -0.03, 0.96, 0.14, 1.7, wood);
  carriage.box(0, 0.78, -1.24, 0.86, 0.53, 0.13, iron);
  carriage.box(0, 0.84, -1.307, 0.195, 0.195, 0.025, bronze, 0, 0.785);
  // Royal-blue blued steel, stepped butt, reinforced throat and dark muzzle.
  const points = [
    [0, -0.947],
    [0.14, -0.925],
    [0.28, -0.868],
    [0.37, -0.76],
    [0.396, -0.64],
    [0.396, -0.39],
    [0.35, 0.56],
    [0.324, 0.62],
    [0.263, 2.31],
    [0.29, 2.47],
    [0.32, 2.52],
    [0.324, 2.645],
    [0.312, 2.7],
    [0.29, 2.738],
    [0.213, 2.738],
    [0.195, 2.68],
    [0.185, 1.22],
    [0, 1.22],
  ].map(([r, y]) => new T.Vector2(r, y));
  const lathe = new T.LatheGeometry(points, 28);
  bore.piece(lathe, 0, 0, 0, 1, 1, 1, iron, Math.PI / 2);
  for (const [z, r, color] of [
    [-0.738, 0.379, bronze],
    [-0.618, 0.399, light],
    [-0.29, 0.39, bronze],
    [0.51, 0.351, bronze],
    [0.66, 0.325, bronze],
    [1.55, 0.292, steel],
    [2.32, 0.275, bronze],
    [2.52, 0.319, bronze],
    [2.685, 0.306, light],
  ]) {
    bore.piece(band, 0, 0, z, r, r, r, color);
  }
  bore.piece(rail, 0, 0, 2.5, 0.201, 0.02, 0.201, 0x07070a, Math.PI / 2);
  bore.piece(stud, 0, 0, -0.951, 0.13, 0.13, 0.141, bronze);
  bore.box(0, 0.393, -0.35, 0.126, 0.09, 0.19, bronze);
  bore.box(0, 0.446, -0.35, 0.071, 0.024, 0.08, light);
  bore.box(0, 0.346, 2.55, 0.06, 0.127, 0.125, bronze);
  for (const x of [-0.209, 0.209]) bore.box(x, 0.221, 1.38, 0.034, 0.038, 1.37, bronze);
  for (const geo of [rail, stud, lathe, band]) geo.dispose();
  const material = (metalness, roughness) =>
    new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness });
  const mesh = (a, m) => {
    const obj = new T.Mesh(a.geometry(), m);
    obj.castShadow = obj.receiveShadow = true;
    return obj;
  };
  return [mesh(carriage, material(0.27, 0.56)), mesh(bore, material(0.72, 0.31))];
}
let templates;
export function artillery() {
  templates ??= workshop();
  const [base, tube] = templates.map((mesh) => mesh.clone());
  const barrel = new T.Group();
  barrel.position.y = GUN.elevation;
  barrel.add(tube);
  const root = new T.Group();
  root.add(base, barrel);
  return { root, barrel, tube };
}
