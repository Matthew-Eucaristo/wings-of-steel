import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { headLatheGeo } from '../playerModel.js';
import { portrait, crown, lockOfHair } from '../entities/portrait.js';
import { stationery } from '../air/letters.js';
import { mergeStaticMeshes } from '../util.js';

const { smootherstep } = T.MathUtils;
const mat = (color, shine = 0.74, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness: shine, metalness, emissive: color, emissiveIntensity: 0.19 });
const put = (geometry, material, parent, x = 0, y = 0, z = 0) => {
  // RoundedBoxGeometry is non-indexed. Normalize its representation
  // before grouping the wood, cloth and brass by material.
  if (!geometry.index)
    geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};
function group(parent, x, y, z) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const box = (p, m, x, y, z, w, h, d, r = 0) =>
  put(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, p, x, y, z);
const oval = (p, m, x, y, z, w, h, d) => {
  const mesh = put(new T.SphereGeometry(1, 18, 12), m, p, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
};
function brassNumber(label) {
  const page = document.createElement('canvas');
  page.width = 384;
  page.height = 216;
  const ctx = page.getContext('2d');
  ctx.fillStyle = '#192331';
  ctx.fillRect(0, 0, 384, 216);
  ctx.fillStyle = ctx.strokeStyle = '#fbe3a5';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 368, 200);
  ctx.font = 'bold 33px Georgia,serif';
  ctx.textAlign = 'center';
  ctx.fillText('A S T E R', 192, 63);
  ctx.font = 'bold 125px Georgia,serif';
  ctx.fillText(label, 192, 177);
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map });
}
function interior(root) {
  const oak = mat('#9b4a22'),
    shadow = mat('#291516'),
    metal = mat('#f4b758', 0.34, 0.68);
  const plush = mat('#244856'),
    piping = mat('#58999e'),
    curtain = mat('#922d23');
  const wall = mat('#c29866'),
    facing = mat('#643122');
  const cabin = group(root, 0, 0, 0);
  // Windows open to the actual moving landscape. No cut-out or copied sky.
  for (let j = -12; j <= 12; j++) box(cabin, j % 3 ? facing : oak, 0, 2.66, j * 0.19, 13.6, 0.092, 0.178);
  for (const s of [-1, 1]) {
    box(cabin, oak, 0, 3.035, 2.23 * s, 14, 0.74, 0.106);
    box(cabin, wall, 0, 5.59, 2.23 * s, 14, 1.23, 0.106);
    for (const y of [2.85, 3.35, 5.11, 5.24]) {
      box(cabin, shadow, 0, y, s * 2.146, 14, 0.094, 0.14);
      box(cabin, metal, 0, y + 0.024, s * 2.065, 14, 0.016, 0.016);
    }
    box(cabin, facing, 0, 3.418, s * 2.181, 14, 0.084, 0.203, 0.023);
    box(cabin, facing, 0, 4.73, s * 2.19, 14, 0.047, 0.091);
    for (let j = -3; j <= 3; j++) {
      let x = j * 1.86 - 0.52;
      box(cabin, facing, x, 4.26, s * 2.21, 0.307, 1.78, 0.18, 0.043);
      box(cabin, metal, x + 0.129, 4.26, s * 2.105, 0.023, 1.77, 0.025);
      for (let k = -2; k <= 2; k++) {
        const fold = put(
          new T.CylinderGeometry(0.099, 0.064, 1.41, 9),
          curtain,
          cabin,
          x + k * 0.075,
          4.34,
          s * (2.021 + 0.028 * Math.cos(k * 3)),
        );
        fold.rotation.z = -k * 0.024;
        put(
          new T.CylinderGeometry(0.068, 0.105, 0.258, 9),
          curtain,
          cabin,
          x + k * 0.066,
          3.51,
          s * (2.007 + 0.022 * Math.cos(k * 3)),
        );
      }
      box(cabin, metal, x, 3.65, s * 2, 0.418, 0.079, 0.232, 0.037);
    }
  }
  box(cabin, wall, 0, 6, 0, 14, 0.15, 4.6);
  box(cabin, facing, -5.7, 4.27, 0, 0.19, 3.58, 4.61);
  // Car six, seats 11 & 12. Furnishing and character scale are in metres.
  for (const x of [-4.05, -2.17, -0.29, 3.45, 5.34]) {
    for (const [index, z] of [-0.71, -1.54].entries()) {
      box(cabin, shadow, x + 0.29, 2.93, z, 0.72, 0.42, 0.79, 0.047);
      box(cabin, plush, x + 0.3, 3.174, z, 0.77, 0.198, 0.795, 0.083);
      box(cabin, piping, x + 0.647, 3.181, z, 0.079, 0.024, 0.733, 0.01);
      const back = group(cabin, x, 3.13, z);
      back.rotation.z = 0.109;
      box(back, oak, 0, 0.472, 0, 0.134, 1.24, 0.82, 0.056);
      box(back, plush, 0.103, 0.465, 0, 0.192, 1.09, 0.766, 0.074);
      for (let k = -2; k <= 2; k++) {
        box(back, plush, 0.162, 0.426, k * 0.139, 0.138, 0.913, 0.146, 0.063);
        oval(back, shadow, 0.224, 0.471, k * 0.139, 0.015, 0.015, 0.015);
      }
      box(back, metal, 0.115, 1.037, 0, 0.097, 0.023, 0.773, 0.009);
      box(back, wall, 0.174, 0.893, 0, 0.154, 0.22, 0.46, 0.034);
      if (x === -0.29) {
        box(back, metal, 0.257, 0.89, 0, 0.022, 0.134, 0.232, 0.009);
        const board = put(
          new T.PlaneGeometry(0.217, 0.122),
          brassNumber(index ? '12' : '11'),
          back,
          0.271,
          0.89,
          0,
        );
        board.rotation.y = Math.PI / 2;
      }
      for (const side of [-1, 1]) {
        box(cabin, oak, x + 0.26, 3.409, z + 0.398 * side, 0.71, 0.071, 0.071, 0.029);
        box(cabin, metal, x + 0.49, 3.314, z + 0.398 * side, 0.037, 0.169, 0.037, 0.016);
      }
    }
  }
  // The envelope is resting on the place beside her.
  const note = put(new T.PlaneGeometry(0.385, 0.253), stationery(false), cabin, 0.074, 3.286, -1.536);
  note.rotation.order = 'YXZ';
  note.rotation.set(-Math.PI * 0.5, 1.28, 0);
  const satchel = group(cabin, -0.14, 3.273, -1.78);
  box(satchel, facing, 0.073, 0.114, 0, 0.09, 0.217, 0.26, 0.025);
  box(satchel, oak, 0.1, 0.158, 0, 0.067, 0.111, 0.264, 0.024);
  box(satchel, metal, 0.132, 0.135, 0, 0.022, 0.054, 0.063, 0.01);
  mergeStaticMeshes(cabin, new Set([note]), false);
  return note;
}

function passenger(root) {
  const cloth = mat('#225257'),
    coat = mat('#326875'),
    trim = mat('#ffc357', 0.35, 0.46);
  const scarf = mat('#e06624'),
    hem = mat('#8e2119'),
    skin = mat('#efc09e');
  const hair = mat('#452222'),
    silk = mat('#773925'),
    wool = mat('#d59139'),
    boot = mat('#442423');
  const girl = group(root, 0.048, 3.333, -0.71);
  girl.rotation.y = 1.38;
  const body = group(girl, 0, 0, 0);
  // Seated passenger with articulated hands and a round pilot's knit cap.
  oval(body, cloth, 0, 0.055, 0, 0.18, 0.158, 0.136);
  put(new T.CylinderGeometry(0.129, 0.177, 0.336, 18), coat, body, 0, 0.205, 0);
  oval(body, coat, 0, 0.356, 0, 0.174, 0.087, 0.117);
  box(body, cloth, 0, 0.206, 0.153, 0.039, 0.23, 0.027, 0.011);
  for (let i = 0; i < 3; i++) oval(body, trim, 0, 0.128 + 0.069 * i, 0.173, 0.015, 0.016, 0.011);
  for (const y of [0.387, 0.428]) {
    const band = put(new T.TorusGeometry(0.119, 0.042, 10, 28), scarf, body, 0, y, 0);
    band.rotation.set(Math.PI / 2, 0.064, 0.26);
  }
  box(body, scarf, -0.089, 0.289, 0.144, 0.092, 0.217, 0.052, 0.023).rotation.z = -0.17;
  const head = group(body, 0, 0.432, 0.027);
  head.scale.setScalar(1.31);
  put(headLatheGeo(), skin, head).scale.set(0.954, 1.04, 1.03);
  const kid = {
    skinMat: skin,
    trimMat: trim,
    irisMat: mat('#5f886a', 0.22),
    browMat: hair,
    hairMat: hair,
    sheenMat: silk,
  };
  portrait(kid, head, put, group, {
    eyeWhite: mat('#fff7df', 0.26),
    lips: mat('#a34538'),
    sparkle: new T.MeshBasicMaterial({ color: 0xfffceb }),
    pupil: mat('#1c1320', 0.24),
  });
  crown(kid, head, put);
  kid.mouthMesh.scale.set(1.02, 2.14, 1);
  kid.mouthMesh.position.z += 0.0029;
  for (let i = -3; i <= 3; i++) {
    const lock = put(
      lockOfHair(0.044, 0.065, 0.018, i * 0.43),
      i % 3 ? silk : hair,
      head,
      0.0233 * i,
      0.183,
      0.09 - 0.005 * i * i,
    );
    lock.rotation.set(0.17, i * 0.21, i * 0.18);
  }
  const freckles = mat('#b76440');
  const limbs = [];
  for (const side of [-1, 1]) {
    const stem = group(head, side * 0.093, 0.115, 0.024);
    stem.rotation.z = side * 0.1;
    for (let i = 0; i < 5; i++)
      oval(stem, i % 2 ? hair : silk, (i % 2) * 0.008, -0.026 * i, -0.016, 0.023 - i * 0.0016, 0.027, 0.023);
    oval(stem, scarf, 0, -0.133, -0.016, 0.023, 0.012, 0.024);
    oval(stem, hair, 0, -0.158, -0.016, 0.014, 0.022, 0.014);
    for (let j = 0; j < 4; j++)
      oval(
        head,
        freckles,
        side * (0.042 + j * 0.006),
        0.068 + Math.sin(j) * 0.004,
        0.077 - 0.004 * j,
        0.0014,
        0.0014,
        0.0022,
      );
    const upper = group(body, side * 0.147, 0.341, 0);
    oval(upper, cloth, 0, -0.081, 0, 0.061, 0.132, 0.063);
    const fore = group(upper, 0, -0.181, 0);
    oval(fore, coat, 0, -0.088, 0, 0.054, 0.122, 0.053);
    put(new T.CylinderGeometry(0.061, 0.058, 0.034, 14), wool, fore, 0, -0.155, 0);
    const wrist = group(fore, 0, -0.181, 0);
    oval(wrist, skin, 0, -0.04, 0, 0.039, 0.048, 0.027);
    for (let j = -1; j < 3; j++) {
      const finger = oval(
        wrist,
        skin,
        (j - 0.5) * 0.017,
        -0.084,
        0,
        0.009,
        0.041 - 0.005 * Math.abs(j - 0.5),
        0.011,
      );
      finger.rotation.z = (j - 0.5) * 0.16;
    }
    oval(wrist, skin, -side * 0.04, -0.044, 0.008, 0.014, 0.031, 0.014).rotation.z = -side * 0.63;
    const shin = group(girl, side * 0.083, -0.017, 0.271);
    oval(girl, cloth, side * 0.083, -0.004, 0.16, 0.076, 0.063, 0.173);
    oval(shin, cloth, 0, -0.12, 0, 0.061, 0.152, 0.06);
    put(new T.CylinderGeometry(0.061, 0.059, 0.24, 12), boot, shin, 0, -0.22, 0);
    oval(shin, boot, 0, -0.34, 0.027, 0.07, 0.055, 0.124);
    limbs.push({ upper, fore, wrist, shin });
  }
  // A hand-knitted cap, little brass wings and a soft pompom.
  oval(head, wool, 0, 0.189, -0.021, 0.121, 0.082, 0.126);
  oval(head, hem, 0.014, 0.265, -0.034, 0.038, 0.034, 0.038);
  for (let i = 0; i < 49; i++) {
    const a = (i * Math.PI * 2) / 49;
    const rib = oval(
      head,
      i % 3 ? wool : scarf,
      0.109 * Math.sin(a),
      0.169,
      0.116 * Math.cos(a) - 0.013,
      0.011,
      0.027,
      0.015,
    );
    rib.rotation.y = a;
  }
  for (const s of [-1, 1]) oval(head, trim, s * 0.012, 0.177, 0.121, 0.018, 0.006, 0.005).rotation.z = s * 0.52;
  mergeStaticMeshes(girl, new Set([kid.mouthMesh, ...kid.brows]), false);
  return (t) => {
    const stand = smootherstep(t, 0.14, 1.42),
      wave = smootherstep(t, 0.84, 1.62) * (1 - smootherstep(t, 4.07, 5.57));
    const dance = Math.sin(6.9 * t),
      breath = Math.sin(2.8 * t);
    body.rotation.x = 0.23 - 0.32 * stand + 0.038 * breath;
    head.rotation.set(
      0.25 - 0.45 * stand + 0.039 * Math.cos(t * 4),
      0.19 - 0.57 * stand + 0.09 * breath,
      -0.126 * stand + 0.061 * Math.sin(t * 3.2),
    );
    for (const [i, { upper, fore, wrist, shin }] of limbs.entries()) {
      const side = i ? 1 : -1;
      const amt = i === 0 ? wave : 0;
      upper.rotation.set(-0.45 - 0.38 * amt, 0, side * (0.122 + 0.86 * amt));
      fore.rotation.set(-0.985 - 0.87 * amt, 0, side * (1.1 + 0.19 * dance) * amt);
      wrist.rotation.z = amt * dance * 0.45;
      shin.rotation.x = -0.041 - 0.36 * Math.sin(3 * t + Math.PI * i);
      kid.brows[i].rotation.z = side * (0.11 - 0.25 * stand);
      kid.lids[i].scale.y =
        (1 - 0.123 * stand) * (1 - 0.94 * Math.pow(Math.max(0, Math.cos(t * 2.1 - 0.51)), 151));
    }
  };
}
export class Cabin {
  constructor(car) {
    this.car = car;
    this.group = new T.Group();
    this.group.visible = false;
    this.outside = car.children.slice();
    this.note = interior(this.group);
    this.animate = passenger(this.group);
    car.add(this.group);
  }
  show(inside) {
    if (this.group.visible === inside) return;
    this.group.visible = inside;
    for (const part of this.outside) part.visible = !inside;
  }
}
