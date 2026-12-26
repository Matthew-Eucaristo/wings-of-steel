// Articulated ironwork. The plates use the same local space as the hit rig,
// so collisions and attack telegraphs still follow the animated anatomy.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const STEEL = 0x48525b,
  RIM = 0xc7ab78,
  GOLD = 0xffcd7a,
  ASH = 0x242d35;
const palette = {
  normal: [0x373b40, 0x805042, 0xa58163],
  abnormal: [0x3a292f, 0xb13821, 0xe58547],
  sprinter: [0x384451, 0x932e20, 0xd19458],
  crawler: [0x454e43, 0x435447, 0xaa9966],
  tank: [0x3b4245, 0x4e3d2d, 0xb99e6a],
  beast: [0x553b2d, 0x743d29, 0xc68742],
  armored: [0x5f6667, 0x762922, 0xe1b36c],
  warhammer: [0xbfc9cb, 0x29445a, 0xb78144],
  founder: [0x363139, 0x792721, GOLD],
};
const color = new THREE.Color();
const unit = new THREE.BoxGeometry();
const rivet = new THREE.SphereGeometry(0.5, 7, 5);
const spike = new THREE.ConeGeometry(0.5, 1, 6);
const temp = new THREE.Vector3(),
  rot = new THREE.Euler();
let shared;
function iron() {
  if (shared) return shared;
  shared = new THREE.MeshStandardMaterial({
    roughness: 0.46,
    metalness: 0.63,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  shared.customProgramCacheKey = () => 'oiled-plate';
  shared.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 metalCoord;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n metalCoord=position;');
    sh.fragmentShader =
      'varying vec3 metalCoord;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float streak=sin(metalCoord.y*163.+sin(metalCoord.x*17.)+metalCoord.z*27.);
      float grain=fract(sin(dot(floor(metalCoord*105.),vec3(25.3,59.3,83.1)))*1359.);
      diffuseColor.rgb *= .93+.054*streak+.12*grain;
    `,
      );
  };
  return shared;
}

class Smith {
  position = [];
  colors = [];
  indices = [];
  point(x, y, z, c, v = 1) {
    this.position.push(x, y, z);
    color.set(c);
    this.colors.push(color.r * v, color.g * v, color.b * v);
  }
  // A segmented plate curves around a joint. A pinched trailing edge
  // keeps each overlap legible from the side as well as the front.
  shell(x, y, z, w, h, d, mid, half, c, trim, point = 0.1, segments = 12) {
    const start = this.position.length / 3;
    const profile = [
      [0, 0.83],
      [0.085, 0.98],
      [0.165, 1],
      [0.84, 1.02],
      [0.92, 1.035],
      [1, 0.95],
    ];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        a = mid + (t - 0.5) * half * 2;
      const tip = 1 - Math.abs(2 * t - 1);
      for (let j = 0; j < profile.length; j++) {
        const [f, s] = profile[j];
        const scale = s * (1 + tip * 0.029);
        const edge = j === 4;
        this.point(
          x + Math.sin(a) * w * scale,
          y + h * (0.5 - f) - point * tip * f * f,
          z + Math.cos(a) * d * scale,
          edge ? trim : c,
          j === 5 ? 0.44 : j === 0 ? 0.68 : j === 1 ? 1.22 : 1,
        );
        if (i > 0 && j > 0) {
          const k = start + i * profile.length + j,
            l = k - profile.length;
          this.indices.push(l - 1, l, k - 1, l, k, k - 1);
        }
      }
    }
  }
  piece(geo, x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) {
    const start = this.position.length / 3;
    const p = geo.attributes.position;
    rot.set(rx, ry, rz, 'YXZ');
    for (let i = 0; i < p.count; i++) {
      temp.set(p.getX(i) * w, p.getY(i) * h, p.getZ(i) * d).applyEuler(rot);
      this.point(x + temp.x, y + temp.y, z + temp.z, c, 0.96 + 0.15 * p.getY(i));
    }
    for (const index of geo.index.array) this.indices.push(index + start);
  }
  attach(root, scale = 1) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, iron());
    mesh.scale.setScalar(scale);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
}

export function armorPalette(t) {
  return palette[t.type === 'founder' || t.height > 50 ? 'founder' : t.type] || palette.normal;
}

export function kit(t) {
  const rnd = mulberry32(t.seed + 5623);
  const isLord = t.type === 'founder' || t.height > 50;
  const isSiege = t.type === 'warhammer';
  const heavy = t.isBoss || t.type === 'tank' || isLord;
  const [iron, cloth, trim] = armorPalette(t);
  const g = t.prop.girth;
  const waist = new Smith();
  // Apron, split tassets and a broad belt. Leave room for the moving thighs.
  waist.shell(0, -0.22, 0, 1.12 * g, 1.02, 1.01 * g, 0, Math.PI, cloth, ASH, 0.19);
  waist.shell(0, 0.29, 0, 1.1 * g, 0.4, 0.87 * g, 0, Math.PI, ASH, trim, 0, 18);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.62832;
    waist.shell(
      0,
      -0.22,
      -0.04,
      1.24 * g,
      0.85,
      1.05 * g,
      a,
      0.29,
      i % 2 === 0 ? iron : STEEL,
      trim,
      0.12 + rnd() * 0.22,
      4,
    );
    waist.piece(rivet, Math.sin(a) * 1.28 * g, 0.06, Math.cos(a) * 1.08 * g, 0.09, 0.09, 0.09, trim);
  }
  waist.piece(unit, 0, 0.21, 0.94 * g, 0.43, 0.43, 0.12, trim, 0, 0, 0.7854);
  waist.piece(unit, 0, 0.21, 1.01 * g, 0.26, 0.26, 0.08, ASH, 0, 0, 0.7854);
  waist.attach(t.hips);
  const mantle = new Smith();
  if (heavy) {
    for (let j = 0; j < 3; j++)
      mantle.shell(
        0,
        1.64 - j * 0.4,
        0.055,
        1.17 * g - 0.064 * j,
        0.58,
        0.94 * g - 0.055 * j,
        0,
        2.74,
        iron,
        trim,
        0.23,
        16,
      );
    mantle.shell(0, 2.22, 0, 1.34 * g, 0.74, 1.03 * g, 0, Math.PI, iron, trim, 0.48, 22);
    for (const s of [-1, 1]) {
      mantle.piece(unit, s * 0.27, 2.04, 1.08 * g, 0.13, 0.72, 0.11, trim, 0.16, s * 0.2, -s * 0.71);
      mantle.piece(rivet, s * 0.8 * g, 2.34, 0.89 * g, 0.16, 0.16, 0.16, GOLD);
    }
    mantle.piece(unit, 0, 1.78, 1.115 * g, 0.33, 0.33, 0.1, GOLD, 0.1, 0, 0.785);
  } else {
    // Narrow diagonal bindings for the fast units.
    for (const s of [-1, 1]) {
      mantle.piece(unit, s * 0.39 * g, 1.71, 0.721 * g, 0.22, 1.94, 0.16, cloth, 0, s * 0.18, -s * 0.52);
      mantle.piece(unit, s * 0.39 * g, 1.72, -0.63 * g, 0.23, 2.02, 0.17, cloth, 0, -s * 0.17, -s * 0.5);
    }
    mantle.piece(unit, 0, 1.08, 0.83 * g, 0.28, 0.28, 0.12, RIM, 0, 0, 0.785);
  }
  mantle.shell(0, 2.51, 0, 0.93 * g, 0.39, 0.81 * g, 0, Math.PI, cloth, trim, 0.23, 16);
  if (!heavy) {
    // A leather brigandine with a raised centre buckle.
    mantle.shell(0, 2.016, 0.066, 1.22 * g, 0.957, 1.03 * g, 0, 2.91, iron, trim, 0.27, 18);
    for (const side of [-1, 1]) {
      mantle.piece(
        unit,
        side * 0.398 * g,
        2.065,
        1.032 * g,
        0.98 * g,
        0.145,
        0.098,
        cloth,
        0.1,
        side * 0.358,
        side * 0.472,
      );
      mantle.piece(rivet, side * 0.595 * g, 2.208, 1.021 * g, 0.145, 0.145, 0.098, RIM);
    }
    mantle.piece(unit, 0, 1.889, 1.156 * g, 0.28, 0.28, 0.103, trim, 0.09, 0, 0.785);
  }
  if (isSiege) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        mantle.piece(
          spike,
          side * (0.97 + j * 0.37),
          2.87 - j * 0.18,
          -0.575,
          0.51,
          2.34 - j * 0.24,
          0.61,
          0x8ec4d7,
          -0.35,
          0,
          -side * (0.41 + j * 0.28),
        );
      }
    }
  }
  if (isLord) {
    for (const side of [-1, 1])
      for (let j = 0; j < 4; j++)
        mantle.piece(
          unit,
          side * (1 + j * 0.28),
          2.94 - j * 0.129,
          -0.73,
          0.23,
          1.98 - j * 0.165,
          0.235,
          j % 2 ? cloth : trim,
          -0.4,
          0,
          -side * (0.51 + j * 0.21),
        );
  }
  mantle.attach(t.spine);
  const helmet = new Smith();
  helmet.shell(0, 1.08, -0.04, 0.78, 0.68, 0.9, 0, Math.PI, iron, trim, 0.1, 20);
  helmet.piece(rivet, 0, 1.36, -0.04, 1.42, 0.63, 1.55, iron);
  for (const s of [-1, 1]) {
    helmet.shell(0, 0.44, 0.015, 0.78, 0.89, 0.87, s * 1.39, 0.54, iron, trim, 0.17, 7);
    helmet.piece(unit, s * 0.32, 0.805, 0.78, 0.68, 0.135, 0.17, trim, 0, s * 0.23, s * 0.23);
    helmet.piece(rivet, s * 0.735, 0.56, 0.3, 0.18, 0.27, 0.27, trim);
    if (heavy) {
      helmet.piece(spike, s * 0.87, 1.25, 0.02, 0.53, 1.21, 0.48, trim, -0.17, 0, -s * 0.61);
      helmet.piece(unit, s * 0.355, 0.18, 0.711, 0.38, 0.48, 0.13, iron, 0.12, s * 0.42, -s * 0.22);
    }
    if (t.type === 'sprinter' || t.type === 'abnormal')
      for (let j = 0; j < 3; j++)
        helmet.piece(
          spike,
          s * 0.68,
          0.8 + j * 0.18,
          -0.51,
          0.18,
          0.95 - j * 0.1,
          0.21,
          cloth,
          -1.28,
          0,
          -s * 0.49,
        );
  }
  helmet.piece(unit, 0, 0.8, 0.834, 0.175, heavy ? 0.75 : 0.45, 0.14, iron, 0.08);
  if (isLord || isSiege) {
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.33;
      helmet.piece(
        spike,
        Math.sin(a) * 0.85,
        1.76,
        Math.cos(a) * 0.69,
        0.34,
        0.74 + 0.36 * Math.cos(i * Math.PI),
        0.28,
        trim,
        0.26,
        0,
        -a * 0.52,
      );
    }
  }
  // Different headgear and harnesses convey an attacker's role in silhouette.
  if (t.type === 'tank' || t.type === 'armored') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const v = i * 0.135;
        helmet.piece(
          unit,
          side * 0.328,
          0.322 - v,
          0.701,
          0.46,
          0.098,
          0.144,
          iron,
          0,
          side * 0.34,
          side * 0.06,
        );
      }
      helmet.piece(unit, side * 0.545, 0.176, 0.65, 0.122, 0.56, 0.165, trim, 0.035, side * 0.22, side * 0.19);
    }
    helmet.shell(0, 1.21, 0, 0.846, 0.42, 0.936, 0, Math.PI, iron, ASH, 0.044, 17);
    helmet.piece(unit, 0, 1.33, -0.03, 0.19, 0.41, 1.89, trim, 0.09);
  } else if (t.type === 'beast') {
    // A rake of battered iron spines like the teeth of a portcullis.
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        helmet.piece(
          spike,
          side * (0.57 + j * 0.069),
          0.33 - j * 0.104,
          -0.029,
          0.49,
          1.18,
          0.58,
          cloth,
          Math.PI + 0.45,
          0,
          side * 0.38,
        );
      }
      helmet.piece(spike, side * 0.37, 0.045, 0.857, 0.212, 0.692, 0.144, 0xead3ab, -0.17, 0, -side * 0.18);
    }
  } else if (t.type === 'sprinter' || t.type === 'abnormal') {
    for (let j = 0; j < 7; j++) {
      helmet.piece(
        spike,
        0,
        1.58 + 0.072 * Math.sin(j * 0.68),
        0.46 - j * 0.235,
        0.19,
        0.73 + j * 0.057,
        0.51,
        j % 2 ? cloth : 0xa9442c,
        -0.53 - j * 0.063,
      );
    }
  } else if (t.type === 'normal') {
    helmet.piece(unit, 0, 0.98, 0.862, 0.26, 0.26, 0.12, trim, 0, 0, 0.7854);
    if (rnd() > 0.55) helmet.piece(unit, 0, 1.421, 0, 0.158, 0.323, 1.47, cloth);
  }
  helmet.attach(t.head, t.prop.head);
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    // Knee plates taper into greaves. The lower blade still catches the
    // rear tendon. A strapped boot covers the foot all the way to the toe.
    const leg = new Smith();
    const runner = t.type === 'sprinter' || t.type === 'abnormal';
    const shoe = heavy ? iron : ASH;
    const guard = heavy ? 0.51 : 0.44;
    leg.shell(0, -0.095, 0.045, guard, 0.65, guard * 0.97, 0, heavy ? 2.45 : 1.46, iron, trim, 0.19, 10);
    leg.piece(unit, 0, -0.03, guard + 0.04, 0.225, 0.225, 0.065, trim, 0, 0, 0.7854);
    for (let j = 0; j < 2; j++) {
      const at = j === 0 ? -0.59 : -1.51;
      const r = j === 0 ? 0.495 : 0.422;
      leg.shell(0, at, 0, r, 0.19, r, 0, Math.PI, cloth, j === 0 ? trim : ASH, 0.025, 10);
    }
    if (heavy || runner) {
      leg.shell(0, -1.05, 0.048, 0.49, 1.24, 0.51, 0, 1.24, iron, trim, 0.22, 9);
      leg.piece(unit, 0, -1.13, 0.55, 0.072, 1.16, 0.08, trim, 0.022, 0, 0);
    }
    leg.shell(0, -2, 0, 0.352, 0.56, 0.35, 0, Math.PI, shoe, trim, 0.02, 10);
    leg.attach(t.knees[i]);
    const boot = new Smith();
    boot.piece(unit, 0, -0.272, 0.303, 0.642, 0.147, 1.32, 0x271d1b);
    boot.piece(unit, 0, -0.127, 0.035, 0.636, 0.336, 0.74, shoe);
    boot.piece(rivet, 0, -0.134, 0.608, 0.723, 0.395, 0.845, shoe);
    boot.piece(unit, 0, -0.192, 0.66, 0.685, 0.086, 0.53, trim);
    for (const j of [0, 1]) boot.piece(unit, 0, 0.014 - j * 0.031, 0.218 + j * 0.16, 0.69, 0.093, 0.09, cloth);
    boot.attach(t.ankles[i]);
    if (heavy || i === 1) {
      const armor = new Smith();
      const r = heavy ? 0.75 : 0.56;
      armor.piece(rivet, sign * 0.04, 0.05, -0.04, r * 2, r * 1.43, r * 2, iron);
      armor.shell(0, -0.12, 0, r, 0.48, r, sign * 1.57, 2.34, iron, trim, 0.3);
      if (heavy) {
        armor.shell(0, -0.49, 0, r * 0.93, 0.37, r * 0.93, sign * 1.57, 2.14, iron, trim, 0.2);
        const count = t.type === 'beast' ? 6 : 3;
        for (let j = 0; j < count; j++) {
          armor.piece(
            spike,
            sign * (0.26 + j * 0.13),
            0.57 - j * 0.064,
            -0.16 + j * 0.11,
            0.29,
            0.76 + rnd() * 0.44,
            0.3,
            isSiege ? 0xa6d7df : trim,
            -0.18,
            0,
            -sign * (0.2 + j * 0.22),
          );
        }
      }
      armor.attach(t.shoulders[i]);
    }
    if (heavy || t.type === 'crawler') {
      const arm = new Smith();
      for (let j = 0; j < 3; j++)
        arm.shell(
          0,
          -0.76 - 0.38 * j,
          0,
          0.47 - j * 0.05,
          0.52,
          0.48 - j * 0.05,
          0,
          Math.PI,
          iron,
          trim,
          0.08,
          10,
        );
      arm.attach(t.elbows[i]);
    }
  }
}
