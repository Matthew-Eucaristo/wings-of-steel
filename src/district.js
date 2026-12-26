import { markPart } from './city/ornament.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

const TAU = Math.PI * 2;
const brass = 0xc99043;
const stone = 0xac9d86;
const iron = 0x303539;
const beam = 0x473027;

// Bake small ornaments into the same indexed mesh and vertex color buffer.
// The basis maps x/y/z to the facade's tangent, up vector and outward normal.
const unit = new THREE.BoxGeometry();
const point = new THREE.Vector3();
const tint = new THREE.Color();

export class Masonry {
  positions = [];
  normals = [];
  colors = [];
  indices = [];
  constructor(x = 0, z = 0, yaw = 0) {
    this.basis(x, z, yaw);
  }
  basis(x, z, yaw) {
    this.x = x;
    this.z = z;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  piece(geo, x, y, z, w, h, d, color, pitch = 0, roll = 0) {
    const faceStart = this.indices.length;
    const start = this.positions.length / 3;
    const { position, normal } = geo.attributes;
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const cr = Math.cos(roll),
      sr = Math.sin(roll);
    const c = this.c,
      s = this.s;
    tint.set(color);
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i) * w,
        py = position.getY(i) * h,
        pz = position.getZ(i) * d;
      const a = x + px * cr - py * sr,
        b = py * cr + px * sr;
      const u = z + pz * cp + b * sp;
      this.positions.push(this.x + a * c + u * s, y + b * cp - pz * sp, this.z - a * s + u * c);
      const nx = normal.getX(i) / w,
        ny = normal.getY(i) / h,
        nz = normal.getZ(i) / d;
      const m = nx * cr - ny * sr,
        n = ny * cr + nx * sr,
        v = nz * cp + n * sp;
      point.set(m * c + v * s, n * cp - nz * sp, -m * s + v * c).normalize();
      this.normals.push(point.x, point.y, point.z);
      const occlusion = 0.87 + 0.13 * position.getY(i);
      this.colors.push(tint.r * occlusion, tint.g * occlusion, tint.b * occlusion);
    }
    if (geo.index) for (const i of geo.index.array) this.indices.push(start + i);
    else for (let i = 0; i < position.count; i++) this.indices.push(start + i);
    if (this.bands) markPart(this.bands, faceStart, this.indices.length, w, h, d);
  }
  box(...args) {
    this.piece(unit, ...args);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setIndex(this.indices);
    if (this.bands) g.userData.bands = this.bands;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((this.positions.length / 3) * 2), 2));
    return g;
  }
}

export function houseDetails(house, roofRise) {
  const { x, z, yaw, w, d, h } = house;
  const rand = mulberry32((Math.fround(x * 8721689) ^ Math.fround(z * 414521)) >>> 0);
  const a = new Masonry(x, z, yaw);
  a.bands = [];
  const depth = d / 2;
  const bays = Math.max(2, Math.round(w / 3.9));
  const width = w / bays;
  const door = (Math.floor(rand() * bays) - (bays - 1) * 0.5) * width;
  const shutter = [0x264747, 0x63423a, 0x434d5c, 0x534535, 0x22433b][Math.floor(rand() * 5)];
  const stripe = [0xa94133, 0x326260, 0x284964, 0xc98940][Math.floor(rand() * 4)];
  const shop = rand() > 0.48;
  const balcony = rand() > 0.55 && h > 9;
  for (const side of [-1, 1]) {
    const z = side * depth;
    a.box(door, 1.69, z, 2.13, 3.38, 0.42, 0x251f1b);
    a.box(door, 1.51, z + side * 0.23, 1.76, 2.98, 0.13, shutter);
    a.box(door, 1.58, z + side * 0.31, 0.06, 2.65, 0.09, beam);
    a.box(door, 3.31, z + side * 0.14, 2.39, 0.23, 0.54, stone);
    a.box(door, 0.13, z + side * 0.32, 2.5, 0.26, 0.93, stone);
    a.box(door + 0.25, 1.36, z + side * 0.35, 0.11, 0.28, 0.13, brass);
    for (const y of [0.59, 2.45]) a.box(door, y, z + side * 0.32, 1.79, 0.1, 0.06, iron);
    if (h > 10) a.box(0, 4.36, z, w, 0.19, 0.52, beam);
    if ((side === 1 && shop) || (side === -1 && rand() > 0.63)) {
      const count = 9;
      const awning = Math.min(w - 0.6, 5.35);
      const cx = Math.min(w / 2 - awning / 2, Math.max(door, -w / 2 + awning / 2));
      for (let i = 0; i < count; i++) {
        const fabric = i % 2 ? 0xe9d3a5 : stripe;
        const k = cx + ((i - 4) * awning) / count;
        a.box(k, 3.43, z + side * 0.85, awning / count, 0.09, 1.93, fabric, side * 0.32);
        a.box(k, 3.02, z + side * 1.75, awning / count, 0.25, 0.1, fabric);
      }
      for (const s of [-1, 1])
        a.box(cx + s * awning * 0.45, 3.02, z + side * 0.91, 0.09, 0.1, 1.87, beam, -side * 0.16);
    }
    if (side === 1 && balcony) {
      const span = w * 0.66,
        level = h > 14 ? 10.8 : 7.6;
      a.box(0, level, z + side * 0.62, span, 0.2, 1.62, beam);
      a.box(0, level + 1, z + side * 1.41, span, 0.12, 0.13, shutter);
      for (let j = 0; j <= 10; j++)
        a.box((j / 10 - 0.5) * span, level + 0.5, z + side * 1.41, 0.09, 1, 0.09, shutter);
      for (const s of [-1, 1]) {
        a.box(s * span * 0.5, level + 1, z + side * 0.72, 0.12, 0.12, 1.43, shutter);
        a.box(s * span * 0.43, level - 0.53, z + side * 0.64, 0.17, 0.2, 1.63, beam, -side * 0.76);
      }
    }
  }
  if (roofRise) {
    const y = h + roofRise,
      pitch = Math.atan2(roofRise, depth);
    a.box(0, y + 0.04, 0, w + 1.28, 0.23, 0.37, 0x5e4535);
    for (const side of [-1, 1]) {
      a.box(0, h - 0.59 * Math.tan(pitch) - 0.08, side * (depth + 0.55), w + 1.2, 0.22, 0.25, beam);
      for (const end of [-1, 1]) {
        a.box(
          end * (w / 2 + 0.55),
          h + roofRise * 0.5 - 0.22,
          side * (depth / 2 + 0.22),
          0.16,
          0.32,
          Math.hypot(depth, roofRise) + 0.86,
          beam,
          side * pitch,
        );
      }
    }
    if (rand() < 0.48 && roofRise > 3.4) {
      // A little copper-capped dormer above the inner street.
      const offset = (rand() - 0.5) * w * 0.44;
      const z = -depth * 0.59,
        height = h + roofRise * 0.41;
      a.box(offset, height + 0.31, z + 0.54, 2.12, 2.1, 1.72, stone);
      a.box(offset, height + 0.61, z - 0.36, 1.33, 1.15, 0.1, 0x242b31);
      a.box(offset, height + 0.61, z - 0.44, 0.1, 1.22, 0.12, beam);
      a.box(offset, height + 0.64, z - 0.45, 1.36, 0.09, 0.12, beam);
      a.box(offset, height + 1.55, z + 0.77, 2.47, 0.19, 2.75, 0x475758, -0.22);
    }
  }
  return a.geometry();
}

function illustration(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function paintClock(c) {
  c.translate(512, 512);
  const gradient = c.createRadialGradient(-50, -55, 15, 0, 0, 500);
  gradient.addColorStop(0, '#638087');
  gradient.addColorStop(0.46, '#133844');
  gradient.addColorStop(0.65, '#101e2a');
  gradient.addColorStop(0.86, '#242c39');
  gradient.addColorStop(1, '#13191f');
  c.fillStyle = gradient;
  c.fillRect(-512, -512, 1024, 1024);
  const gold = '#edc77f';
  const ring = (r, w, color) => {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  };
  ring(495, 32, '#af783d');
  ring(473, 6, gold);
  ring(442, 5, gold);
  ring(320, 8, gold);
  ring(308, 4, '#9c804e');
  ring(242, 4, gold);
  ring(117, 5, gold);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 81px Georgia, serif';
  const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 60; i++) {
    c.fillStyle = gold;
    const width = i % 5 === 0 ? 13 : 5;
    c.fillRect(-width / 2, -469, width, 26);
    if (i % 5 === 0) {
      c.fillStyle = '#ffe9b7';
      c.fillText(roman[i / 5], 0, -377);
      c.strokeStyle = '#b19052';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(0, -293);
      c.lineTo(48, -121);
      c.lineTo(0, -80);
      c.lineTo(-48, -121);
      c.closePath();
      c.stroke();
    }
    c.rotate(TAU / 60);
  }
  for (const [angle, length, width] of [
    [-0.98, 264, 25],
    [1.02, 404, 14],
  ]) {
    c.save();
    c.rotate(angle);
    c.strokeStyle = '#191915';
    c.lineWidth = 9;
    c.fillStyle = '#ffe39f';
    c.beginPath();
    c.moveTo(0, -length);
    c.lineTo(width * 1.7, -length + 65);
    c.lineTo(width * 0.7, -length + 70);
    c.lineTo(width, 86);
    c.lineTo(0, 138);
    c.lineTo(-width, 86);
    c.lineTo(-width * 0.7, -length + 70);
    c.lineTo(-width * 1.7, -length + 65);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
  ring(35, 26, gold);
}

function paintStandard(c) {
  const g = c.createLinearGradient(0, 0, 512, 0);
  ['#691d22', '#bc3833', '#9a2325', '#c53b30', '#8c2428', '#722025'].forEach((v, i) =>
    g.addColorStop(i / 5, v),
  );
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(512, 0);
  c.lineTo(512, 824);
  c.lineTo(256, 1024);
  c.lineTo(0, 824);
  c.fill();
  c.strokeStyle = c.fillStyle = '#f1c580';
  c.lineWidth = 10;
  for (const n of [18, 36]) {
    c.beginPath();
    c.moveTo(n, 0);
    c.lineTo(n, 812 - n * 0.5);
    c.lineTo(256, 1004 - n);
    c.lineTo(512 - n, 812 - n * 0.5);
    c.lineTo(512 - n, 0);
    c.stroke();
  }
  c.translate(256, 445);
  c.beginPath();
  c.arc(0, 0, 159, 0, TAU);
  c.stroke();
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(14, 18 + i * 22);
      c.quadraticCurveTo(39, -52 + i * 26, 197 - i * 32, -65 + i * 35);
      c.quadraticCurveTo(148 - i * 18, -15 + i * 31, 74 - i * 10, -24 + i * 32);
      c.lineTo(14, 18 + i * 22);
      c.fill();
    }
    c.restore();
  }
  c.beginPath();
  c.moveTo(0, -226);
  c.lineTo(14, -53);
  c.lineTo(45, -23);
  c.lineTo(13, -27);
  c.lineTo(0, 214);
  c.lineTo(-13, -27);
  c.lineTo(-45, -23);
  c.lineTo(-14, -53);
  c.fill();
}

export function landmarks(world, standards) {
  const a = new Masonry(),
    faces = [],
    cloth = [];
  const disc = new THREE.CircleGeometry(3.56, 64);
  const bell = new THREE.LatheGeometry(
    [
      [0.17, 0],
      [2.08, 0],
      [2.12, 0.12],
      [1.78, 0.45],
      [1.41, 0.95],
      [1.26, 2.41],
      [1, 2.8],
      [0.26, 2.94],
      [0.22, 3.62],
    ].map((v) => new THREE.Vector2(...v)),
    24,
  );
  a.piece(bell, 0, 44.7, 0, 1, 1, 1, brass);
  a.piece(new THREE.SphereGeometry(0.38, 12, 8), 0, 44.46, 0, 1, 1, 1, iron);
  a.box(0, 48.9, 0, 9.8, 1.19, 1.3, beam);
  a.box(0, 71.46, 0, 0.27, 4.99, 0.27, brass);
  a.piece(new THREE.SphereGeometry(0.53, 12, 10), 0, 71.6, 0, 1, 1, 1, brass);
  for (const [y, w, h, col] of [
    [0.9, 11.3, 1.8, stone],
    [3, 10.7, 0.41, stone],
    [12.1, 10.81, 0.6, stone],
    [13.1, 11, 0.27, iron],
    [29.9, 11, 0.35, iron],
    [30.5, 11.4, 0.72, stone],
    [31.1, 10.9, 0.18, brass],
    [40.9, 10.89, 0.32, iron],
    [41.6, 11.9, 0.52, stone],
    [43.21, 11.7, 0.2, brass],
    [49.86, 12.02, 0.55, stone],
    [50.95, 11.7, 0.28, iron],
  ]) {
    a.box(0, y, 0, w, h, w, col);
  }
  for (let i = 0; i < 4; i++) {
    const angle = (i * TAU) / 4;
    a.basis(0, 0, angle);
    a.box(4.82, 21.5, 4.82, 1.17, 42, 1.17, stone);
    a.box(4.82, 3.5, 4.82, 1.64, 7, 1.64, stone);
    a.box(4.82, 46.52, 4.82, 1.76, 5.7, 1.76, stone);
    a.box(4.82, 52, 4.82, 1.73, 2.76, 1.73, stone);
    a.piece(new THREE.ConeGeometry(1.32, 5, 8), 4.82, 55.8, 4.82, 1, 1, 1, iron);
    a.box(4.82, 58.6, 4.82, 0.18, 1.9, 0.18, brass);
    a.box(0, 28.95, 5.36, 6.71, 0.21, 0.32, brass);
    for (let j = -3; j <= 3; j++) {
      const length = Math.abs(j) * 0.54;
      a.box(j * 1.29, 43.4, 5.21, 1.27, length + 0.48, 0.7, stone);
      a.box(j * 1.29, 49.44, 5.21, 1.27, length + 0.48, 0.7, stone);
    }
    for (const j of [-1, 0, 1]) {
      const y = j ? 6.61 : 6.16;
      const height = j ? 5.8 : 7.9;
      const cap = y + height / 2;
      a.box(j * 2.39, y, 5.05, 1.49, height, 0.25, 0x181f22);
      a.box(j * 2.39, y, 5.23, 0.11, height, 0.11, brass);
      for (const side of [-1, 1]) {
        a.box(j * 2.39 + side * 0.38, cap + 0.24, 5.06, 0.94, 0.81, 0.26, 0x181f22, 0, -side * 0.69);
        a.box(j * 2.39 + side * 0.8, y, 5.23, 0.17, height, 0.42, stone);
        a.box(j * 2.39 + side * 0.48, cap + 0.43, 5.2, 0.22, 1.32, 0.41, stone, 0, side * 0.77);
      }
      a.box(j * 2.39, cap - 1.36, 5.22, 1.5, 0.12, 0.11, brass);
    }
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    faces.push(
      disc
        .clone()
        .rotateY(angle)
        .translate(dx * 5.23, 36, dz * 5.23),
    );
    standards.push([dx * 5.56, 28.89, dz * 5.56, angle, 5.45, 13.6]);
  }
  for (const [x, y, z, yaw, w, h] of standards) {
    const g = new THREE.PlaneGeometry(w, h, 6, 9);
    g.rotateY(yaw).translate(x, y - h / 2, z);
    cloth.push(g);
  }
  const clock = illustration(1024, 1024, paintClock);
  const clockMat = new THREE.MeshStandardMaterial({
    map: clock,
    emissiveMap: clock,
    emissive: 0xffce91,
    emissiveIntensity: 0.68,
    metalness: 0.32,
    roughness: 0.43,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    map: illustration(512, 1024, paintStandard),
    side: THREE.DoubleSide,
    alphaTest: 0.45,
    roughness: 0.88,
  });
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = world.uniformsTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float wave = sin(position.x*.49+position.z*.48+uTime*2.6+uv.y*4.8);
      transformed += normal * (.55 + .46*wave) * (1.-uv.y);
      transformed.y += .14*wave*(1.-uv.y);
    `,
      );
  };
  const ornaments = new THREE.Mesh(
    a.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.14 }),
  );
  ornaments.castShadow = ornaments.receiveShadow = true;
  const banners = new THREE.Mesh(mergeGeometries(cloth), flagMat);
  banners.receiveShadow = true;
  world.scene.add(ornaments, banners, new THREE.Mesh(mergeGeometries(faces), clockMat));
}

// Distinctive silhouette for the south entrance and artillery bastions.
// Reuse the standard fabric shader on the permanent towers. The inset gate
// and its radial frame disappear with the stone plug at the moment of impact.
export function gateway(world) {
  const fort = new Masonry();
  const door = new Masonry(0, 380, Math.PI);
  const rust = 0x9f3927,
    arch = 0xac9471;
  for (const s of [-1, 1]) {
    fort.basis(0, 0, 0);
    const x = 25 * s;
    fort.box(x, 29, 379, 10.4, 58, 8.5, stone);
    for (const [h, th, w] of [
      [3, 6, 12.4],
      [7, 1, 11.4],
      [22, 1.3, 11],
      [41, 0.83, 11],
      [55, 1.9, 12.6],
      [58, 1.4, 13],
    ]) {
      fort.box(x, h, 378.6, w, th, w * 0.83, h === 22 ? brass : arch);
    }
    for (let i = -1; i <= 1; i++) {
      fort.box(x + 4.45 * i, 60, 374.2, 2.72, 3.7, 2.48, stone);
      fort.box(x + 4.45 * i, 61.95, 374.2, 3.02, 0.49, 2.61, arch);
      fort.box(x + 3.26 * i, 50.6, 374.67, 0.81, 4.52, 0.43, iron);
    }
    for (let side of [-1, 1]) fort.box(x + side * 4.13, 28.7, 374.86, 1.56, 52, 1.52, arch);
    world.standards.push([x, 47, 373.52, Math.PI, 6.34, 21.8]);
    for (const [bx, z, h] of [
      [s * 34, 336, 22],
      [s * 44, 214, 19],
    ]) {
      for (let j = 0; j < 4; j++) {
        fort.basis(bx, z, (j * Math.PI) / 2);
        for (const side of [-1, 1]) fort.box(side * 3.94, h / 2, 4.75, 1.36, h, 1.12, stone);
        for (const level of [1.4, h * 0.5, h - 1]) fort.box(0, level, 4.88, 10.7, 0.72, 1.05, arch);
        for (let k = -1; k <= 1; k++) fort.box(k * 2.6, h * 0.73, 4.81, 0.58, 3, 0.28, iron);
      }
      fort.basis(bx, z, 0);
      world.standards.push([bx, h * 0.66, z - 5.83, Math.PI, 3.62, 9.1]);
    }
  }
  door.box(0, 9.8, 0.35, 22, 20, 0.8, iron);
  for (let i = 0; i < 21; i++) {
    const u = i - 10;
    const y = 18.7 + Math.sqrt(117 - u * u);
    door.box(u, y / 2, 0.94, 0.955, y, 0.62, i % 2 === 1 ? 0x604028 : beam);
  }
  for (const s of [-1, 1]) {
    door.box(s * 12.4, 9.4, 1.52, 3.2, 18.8, 3.45, arch);
    door.box(s * 12.4, 2, 1.6, 4.88, 4, 4.38, stone);
    door.box(s * 12.4, 18.8, 1.6, 5.2, 1.3, 4.26, stone);
    for (const y of [2, 9, 17, 23]) {
      door.box(s * 5.4, y, 1.35, 10.48, 0.65, 0.56, iron);
      for (let k = 1; k <= 5; k++) door.box(s * 1.9 * k, y, 1.64, 0.28, 0.28, 0.21, brass, 0, 0.785);
    }
    door.box(s * 5.3, 12.72, 1.21, 12.1, 0.55, 0.57, iron, 0, -s * 0.65);
    door.box(s * 0.43, 14, 1.15, 0.61, 28, 0.62, iron);
    door.box(s * 17.4, 28, 0.83, 2.14, 56, 2.4, stone);
  }
  for (let i = 0; i < 25; i++) {
    const a = ((i + 0.5) * Math.PI) / 25;
    door.box(
      12.15 * Math.cos(a),
      18.8 + 12.15 * Math.sin(a),
      1.68,
      i === 12 ? 4.9 : 3.32,
      1.51,
      3.9,
      i % 2 ? stone : arch,
      0,
      a,
    );
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 3.83;
    door.box(x, 46, 0.26, 1.08, 5.4, 0.96, iron);
    door.box(x, 49, 0.32, 2.04, 1.14, 1.38, arch);
  }
  for (const y of [36, 42, 51, 55]) door.box(0, y, 1.1, 40, 1.46, 2.5, arch);
  door.box(0, 36, 2, 6.9, 6.9, 2.6, rust, 0, Math.PI / 4);
  door.box(0, 36, 3.4, 3.9, 3.9, 0.3, brass, 0, Math.PI / 4);
  door.box(0, 36, 3.7, 2, 2, 0.38, iron, 0, Math.PI / 4);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 });
  const mesh = new THREE.Mesh(fort.geometry(), mat);
  mesh.receiveShadow = mesh.castShadow = true;
  world.scene.add(mesh);
  const gate = new THREE.Mesh(door.geometry(), mat);
  gate.position.copy(world.breachPlug.position).multiplyScalar(-1);
  gate.castShadow = gate.receiveShadow = true;
  world.breachPlug.add(gate);
}
