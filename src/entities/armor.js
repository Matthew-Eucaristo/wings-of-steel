// Articulated ironwork. The plates use the same local space as the hit rig,
// so collisions and attack telegraphs still follow the animated anatomy.
import * as THREE from 'three';
import { coronet, harness } from './regalia.js';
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
export function iron() {
  if (shared) return shared;
  shared = new THREE.MeshStandardMaterial({
    roughness: 0.46,
    metalness: 0.63,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  shared.customProgramCacheKey = () => 'inlaid-plate-v2';
  shared.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute vec2 aFinish; varying vec2 vFinish; varying vec3 metalCoord;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n metalCoord=position;vFinish=aFinish;',
      );
    sh.fragmentShader =
      'varying vec2 vFinish; varying vec3 metalCoord;\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      // Filter tool marks by the projection footprint. Surface coordinates
      // precede skeletal deformation, so scratches travel with each piece.
      vec3 plateP=metalCoord;
      float pitch=plateP.y*265.+plateP.x*22.+sin(plateP.z*11.)*3.;
      float tool=sin(pitch)*(.5+.5*sin(plateP.x*11.+plateP.y*6.));
      float hair=1.-smoothstep(.52,3.1,fwidth(pitch));
      float grain=sin(plateP.z*19.+sin(plateP.x*31.)) * sin(plateP.x*10.+plateP.y*26.);
      float peel=smoothstep(.19,.91,grain)*(.5+.5*sin(plateP.y*39.+plateP.z*17.));
      float wear=(.055*tool*hair+.052*grain);
      diffuseColor.rgb*=1.+wear+vec3(.042,.016,-.054)*peel;
      diffuseColor.rgb+=vec3(.005,.006,.008)*(.29+peel)*vFinish.x;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(vFinish.y+wear*.74+.14*peel,.24,.92);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor=vFinish.x*(1.-.29*peel);
      `,
        );
  };
  return shared;
}

class Smith {
  constructor(cloth, trim) {
    this.cloth = cloth;
    this.trim = trim;
  }
  position = [];
  colors = [];
  finish = [];
  indices = [];
  point(x, y, z, c, v = 1) {
    this.position.push(x, y, z);
    const soft = c === this.cloth;
    const fine = c === this.trim || c === RIM || c === GOLD;
    this.finish.push(soft ? 14 : fine ? 212 : 152, soft ? 202 : fine ? 78 : 121);
    color.set(c);
    this.colors.push(Math.min(1, color.r * v), Math.min(1, color.g * v), Math.min(1, color.b * v));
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
  // A row is the outer edge of a folded plate, followed by the sharp
  // crease and the burnished lip. Work from the centre out on each side.
  ridge(side, rows) {
    const start = this.position.length / 3;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      for (let j = 0; j < row.length; j++) {
        const [x, y, z, c, shine] = row[j];
        this.point(x * side, y, z, c, shine);
        if (i && j) {
          const k = start + i * row.length + j,
            a = k - row.length - 1;
          if (side > 0) this.indices.push(a, a + 1, k - 1, k, k - 1, a + 1);
          else this.indices.push(a, k - 1, a + 1, k, a + 1, k - 1);
        }
      }
    }
  }
  // Dome fitted over the temple plates, with a flared lower rolled seam.
  casque(steel, edge) {
    const rows = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i * Math.PI) / 14;
      const x = Math.sin(a),
        z = Math.cos(a);
      const y = 0.745 + 0.135 * x * x - 0.113 * Math.max(0, -z) - 0.064 * Math.max(0, z) ** 6;
      rows.push([
        [0.004 * x, 1.658, 0.004 * z - 0.037, steel, 0.94],
        [0.296 * x, 1.594, 0.36 * z - 0.034, steel, 1.1],
        [0.553 * x, 1.472, 0.626 * z - 0.031, steel, 1.05],
        [0.67 * x, 1.343, 0.754 * z - 0.03, steel, 1.02],
        [0.753 * x, 1.177, 0.852 * z - 0.026, steel, 0.97],
        [0.784 * x, 1.05, 0.891 * z - 0.024, steel, 0.73],
        [0.795 * x, 1.021, 0.909 * z - 0.021, edge, 0.78],
        [0.791 * x, 0.995, 0.893 * z - 0.024, steel, 0.57],
        [0.815 * x, y + 0.055, 0.921 * z - 0.027, steel, 0.87],
        [0.818 * x, y + 0.025, 0.926 * z - 0.026, edge, 1.05],
        [0.803 * x, y, 0.889 * z - 0.031, steel, 0.62],
        [0.606 * x, y + 0.03, 0.723 * z - 0.028, steel, 0.43],
      ]);
    }
    this.ridge(1, rows);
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
    geo.setAttribute('aFinish', new THREE.Uint8BufferAttribute(this.finish, 2, true));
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
  const waist = new Smith(cloth, trim);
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
  const mantle = new Smith(cloth, trim);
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
      mantle.piece(rivet, s * 0.85 * g, 2.175, 0.826 * g, 0.14, 0.14, 0.105, trim, 0, s * 0.62);
    }
    // Keep the underside continuous when seen from behind.
    mantle.shell(0, 1.044, -0.076, 0.818 * g, 1.41, 0.873 * g, Math.PI, 0.84, ASH, ASH, 0.1, 9);
  }
  // A quilted collar follows the neck, leaving the rear weak point exposed.
  const gorget = new Smith(cloth, trim);
  for (let i = 0; i < 3; i++)
    gorget.shell(
      0,
      0.054 + 0.099 * i,
      0,
      0.577 - i * 0.019,
      0.178,
      0.578 - i * 0.018,
      0,
      1.69,
      cloth,
      i === 2 ? trim : ASH,
      0.097,
      12,
    );
  gorget.attach(t.neck);
  mantle.shell(0, 2.51, 0, 0.93 * g, 0.39, 0.81 * g, 0, Math.PI, cloth, trim, 0.23, 16);
  if (!heavy) {
    // A leather brigandine with a raised centre buckle.
    mantle.shell(0, 2.016, 0.066, 1.22 * g, 0.957, 1.03 * g, 0, 2.91, iron, trim, 0.27, 18);
  }
  harness(mantle, g, heavy, iron, trim, cloth);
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
  const helmet = new Smith(cloth, trim);
  helmet.casque(iron, trim);
  for (const s of [-1, 1]) {
    helmet.shell(0, 0.424, -0.04, 0.755, 0.96, 0.82, s * 1.5, 0.54, iron, trim, 0.21, 9);
    const brow = [];
    for (let i = 0; i <= 10; i++) {
      const a = i * 0.118,
        f = Math.sin(a);
      const z = Math.cos(a) * 0.922 - 0.012;
      const y = 0.58 + 0.344 * f - 0.065 * f * f;
      brow.push([
        [f * 0.799, y + 0.211 - 0.095 * f, z - 0.066, iron, 0.8],
        [f * 0.832, y + 0.141 - 0.064 * f, z + 0.013, iron, 1.1],
        [f * 0.852, y + 0.098 - 0.044 * f, z + 0.03, trim, 1.22],
        [f * 0.849, y + 0.056 - 0.036 * f, z + 0.016, trim, 0.83],
        [f * 0.812, y + 0.008, z - 0.029, iron, 0.57],
        [f * 0.724, y + 0.012, z - 0.101, ASH, 0.4],
      ]);
    }
    helmet.ridge(s, brow);
    // Fine ears of brass spring from the central ridge.
    for (let i = 0; i < 5; i++) {
      const a = 0.28 + i * 0.306;
      helmet.piece(
        rivet,
        s * Math.sin(a) * 0.775,
        1.114,
        0.881 * Math.cos(a) - 0.039,
        0.071,
        0.069,
        0.066,
        trim,
      );
    }
    for (let i = 0; i < 3; i++) {
      const y = 0.365 - i * 0.136;
      helmet.shell(0, y, -0.04, 0.773, 0.151, 0.841, s * 1.526, 0.512, iron, i === 2 ? trim : ASH, 0.178, 8);
      helmet.piece(rivet, s * 0.72, y - 0.094, 0.259, 0.076, 0.069, 0.072, trim);
    }
    helmet.piece(rivet, s * 0.716, 0.581, 0.251, 0.204, 0.285, 0.295, trim);
    helmet.piece(rivet, s * 0.777, 0.581, 0.265, 0.111, 0.148, 0.155, iron);
    const bridge = [
      [
        [0, 1.49, 0.576, trim],
        [0, 1.486, 0.631, trim],
        [0, 1.46, 0.667, iron],
      ],
      [
        [0.057, 1.307, 0.789, trim, 0.7],
        [0.067, 1.289, 0.811, trim],
        [0.061, 1.211, 0.83, iron],
      ],
      [
        [0.129, 1.098, 0.832, trim, 0.73],
        [0.142, 1.076, 0.883, trim],
        [0.105, 1.01, 0.915, iron],
      ],
      [
        [0.096, 0.863, 0.91, trim],
        [0.118, 0.825, 0.93, iron],
        [0.081, 0.637, 0.889, iron],
      ],
    ];
    helmet.ridge(s, bridge);
    if (heavy) {
      helmet.piece(spike, s * 0.87, 1.25, 0.02, 0.53, 1.21, 0.48, trim, -0.17, 0, -s * 0.61);
      helmet.shell(0, 0.159, 0.027, 0.746, 0.52, 0.853, s * 0.84, 0.368, iron, trim, 0.152, 8);
      for (let j = 0; j < 3; j++)
        helmet.shell(0, 0.27 - 0.114 * j, 0.025, 0.756, 0.087, 0.871, s * 0.856, 0.31, ASH, trim, 0.093, 7);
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
  helmet.piece(rivet, 0, 0.967, 0.897, 0.151, 0.228, 0.125, trim);
  helmet.piece(rivet, 0, 0.957, 0.933, 0.121, 0.18, 0.108, cloth);
  if (heavy) helmet.piece(spike, 0, 0.653, 0.866, 0.266, 0.65, 0.204, iron, Math.PI - 0.11);
  if (isLord || isSiege) coronet(helmet, isSiege, iron, trim, cloth);
  // Different headgear and harnesses convey an attacker's role in silhouette.
  if (t.type === 'tank' || t.type === 'armored') {
    helmet.shell(0, 1.249, -0.043, 0.794, 0.29, 0.932, Math.PI, 2.872, iron, trim, 0.055, 19);
    for (let j = 0; j < 8; j++) {
      const a = j * 0.334;
      helmet.piece(
        spike,
        0,
        1.103 + 0.61 * Math.sin(a),
        -0.036 + 0.853 * Math.cos(a),
        0.19,
        0.38,
        0.279,
        j % 2 ? iron : trim,
        Math.PI * 0.5 - a,
      );
    }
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
        1.484 + 0.112 * Math.sin((j + 0.23) * 0.71) - 0.058 * Math.max(0, j - 4) ** 2,
        0.46 - j * 0.203,
        0.19,
        0.73 + j * 0.057,
        0.51,
        j % 2 ? cloth : 0xa9442c,
        -0.53 - j * 0.063,
      );
    }
  } else if (t.type === 'normal') {
    if (t.prop.crest > 0.55)
      for (let i = 0; i < 6; i++) {
        const a = (i + 1) * 0.409;
        helmet.piece(
          rivet,
          0,
          1.21 + 0.417 * Math.sin(a),
          0.775 * Math.cos(a),
          0.139,
          0.179,
          0.37,
          cloth,
          1.57 - a,
        );
      }
  }
  helmet.attach(t.head, t.prop.head);
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    // Knee plates taper into greaves. The lower blade still catches the
    // rear tendon. A strapped boot covers the foot all the way to the toe.
    const leg = new Smith(cloth, trim);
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
    const boot = new Smith(cloth, trim);
    boot.piece(unit, 0, -0.272, 0.303, 0.642, 0.147, 1.32, 0x271d1b);
    boot.piece(unit, 0, -0.127, 0.035, 0.636, 0.336, 0.74, shoe);
    boot.piece(rivet, 0, -0.134, 0.608, 0.723, 0.395, 0.845, shoe);
    boot.piece(unit, 0, -0.192, 0.66, 0.685, 0.086, 0.53, trim);
    for (const j of [0, 1]) boot.piece(unit, 0, 0.014 - j * 0.031, 0.218 + j * 0.16, 0.69, 0.093, 0.09, cloth);
    boot.attach(t.ankles[i]);
    const bindings = new Smith(cloth, trim);
    const size = heavy ? 0.71 : 0.602;
    bindings.shell(0, -1.32, 0, size, 0.162, size, 0, Math.PI, cloth, trim, 0.046, 14);
    bindings.shell(0, -1.59, 0, 0.574, 0.098, 0.574, 0, Math.PI, ASH, trim, 0.02, 14);
    bindings.shell(0, -0.894, 0, 0.71, 0.847, 0.735, sign * 1.403, 0.84, iron, trim, 0.21, 8);
    bindings.attach(t.thighs[i]);
    const cuff = new Smith(cloth, trim);
    if (heavy) {
      // Wider at the elbow than the underlying flexor. A flared vambrace
      // covers the plain joint while remaining part of the detachable arm.
      cuff.shell(0, -0.158, 0, 0.428, 0.408, 0.437, 0, Math.PI, iron, trim, 0.113, 12);
      cuff.shell(0, -0.478, 0, 0.442, 0.318, 0.449, 0, Math.PI, cloth, iron, 0.086, 12);
      cuff.shell(0, -1.382 * t.prop.arm, 0, 0.339, 0.286, 0.334, 0, Math.PI, iron, trim, 0.058, 12);
    }
    cuff.shell(0, -1.626 * t.prop.arm, 0, 0.322, 0.377, 0.315, 0, Math.PI, cloth, trim, 0.093, 11);
    cuff.shell(0, -1.776 * t.prop.arm, 0, 0.278, 0.117, 0.284, 0, Math.PI, ASH, trim, 0.051, 11);
    cuff.attach(t.elbows[i]);
    if (heavy || i === 1) {
      const armor = new Smith(cloth, trim);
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
      const arm = new Smith(cloth, trim);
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
