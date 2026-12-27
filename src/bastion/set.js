import * as T from 'three';
import { Rivets, iron, night, brass, gild, brassDark, steel, wine, casting } from '../bell/ironwork.js';
import { lantern } from '../couriers/station.js';
import { mulberry32 } from '../util.js';

const pine = 0xba7040,
  oak = 0x713f26,
  seam = 0x391f1b,
  cloth = 0xe8cea0;

function painting(group, writer, w, h, x, y, z) {
  const page = document.createElement('canvas');
  page.width = 1024;
  page.height = 384;
  const ctx = page.getContext('2d');
  writer(ctx);
  const tex = new T.CanvasTexture(page);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const card = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({
      map: tex,
      roughness: 0.69,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.18,
    }),
  );
  card.position.set(x, y, z);
  group.add(card);
}
function flour(ctx) {
  ctx.fillStyle = '#263735';
  ctx.fillRect(0, 0, 1024, 384);
  ctx.fillStyle = '#ffc36e';
  ctx.strokeStyle = '#dfa260';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 22, 984, 340);
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 34, 960, 316);
  ctx.textAlign = 'center';
  ctx.font = 'bold 117px Georgia,serif';
  ctx.fillText('L A R K', 512, 222);
  ctx.font = 'bold 35px Georgia,serif';
  ctx.fillText('•   O V E N   &   M I L L   •', 512, 300);
  ctx.fillStyle = '#e4a858';
  ctx.beginPath();
  ctx.ellipse(512, 82, 42, 19, -0.15, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 116 : 908, 269);
    ctx.rotate(-side * 0.26);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -168);
    ctx.stroke();
    for (let i = 0; i < 4; i++)
      for (const j of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(18 * j, -46 - i * 30, 10, 23, j * 0.79, 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.restore();
  }
}
export function bakery(mats) {
  const group = new T.Group(),
    m = new Rivets(),
    lit = new Rivets(),
    stash = new Rivets();
  const roll = mulberry32(64191);
  // A double wooden shutter opens onto the street. All the loaves have
  // cut marks above the crust, with each rack in a single draw.
  for (let i = 0; i < 28; i++) {
    m.box((i - 13.5) * 0.22, 2.31, -0.22, 0.218, 4.62, 0.16, i % 3 ? oak : 0x83482b);
  }
  m.box(0, 2.71, -0.073, 6.23, 0.24, 0.24, seam);
  m.box(0, 1.92, -0.021, 4.53, 1.58, 0.18, night);
  lit.box(0, 1.94, 0.076, 4.23, 1.39, 0.048, new T.Color(2.02, 0.85, 0.251));
  for (let i = -2; i <= 2; i++) m.box(i * 0.76, 1.94, 0.147, 0.057, 1.44, 0.043, oak);
  for (const i of [-1, 1]) {
    m.box(0, 1.94 + i * 0.29, 0.155, 4.38, 0.038, 0.068, oak);
    m.plate(i * 2.24, 1.55, 0.12, 0.24, 3.2, 0.32, seam);
    for (let j = 0; j < 6; j++) m.disc(i * 2.24, 0.43 + j * 0.431, 0.285, 0.04, 0.019, brass);
    m.box(i * 1.99, 1.62, 0.171, 0.38, 1.65, 0.095, wine);
    m.box(i * 1.99, 2.19, 0.223, 0.39, 0.068, 0.025, pine);
    m.box(i * 1.99, 1.23, 0.223, 0.39, 0.068, 0.025, pine);
  }
  for (let i = -4; i <= 4; i++) {
    m.box(i * 0.5, 2.835, 0.566, 0.496, 0.073, 1.24, i % 2 ? wine : cloth, 0.195);
    m.plate(i * 0.5, 2.611, 1.163, 0.496, 0.218, 0.063, i % 2 ? wine : cloth);
  }
  m.box(0, 0.53, 0.42, 4.87, 0.97, 0.74, oak);
  for (let j = -10; j < 11; j++) m.box(j * 0.227, 0.56, 0.803, 0.213, 0.84, 0.042, j % 3 ? pine : 0x905433);
  m.plate(0, 1.067, 0.475, 5.08, 0.154, 1, brassDark);
  m.plate(0, 1.15, 0.494, 4.98, 0.035, 0.927, pine);
  m.box(0, 0.273, 0.882, 4.96, 0.081, 0.091, oak);
  m.plate(0, 3.663, 0.014, 3.47, 1.384, 0.36, brassDark);
  painting(group, flour, 3.309, 1.241, 0, 3.662, 0.201);
  const loaf = new T.SphereGeometry(1, 16, 10);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = s * (0.62 + j * 0.389);
      const y = 1.243 + roll() * 0.016;
      stash.basis(x, 0.514, s * 0.15 + roll() * 0.31);
      stash.piece(loaf, 0, y, 0, 0.168, 0.139, 0.335, j % 2 ? 0xe29a48 : 0xc97b37);
      for (let k = -1; k <= 1; k++)
        stash.piece(loaf, 0, y + 0.127, k * 0.112, 0.086, 0.014, 0.023, 0xffcf7a, k * -0.132, 0.1);
    }
  }
  group.add(
    m.finish(mats.metal),
    lit.finish(mats.light, false),
    stash.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
  );
  const lamp = lantern();
  lamp.lamp.position.set(-0.105, 1.167, 0.69);
  group.add(lamp.lamp);
  return { group, ...lamp };
}
export function workbench(mats) {
  const group = new T.Group(),
    m = new Rivets(),
    gold = new Rivets();
  // A slice cut from the original bell is now a small shift gong.
  for (const x of [-0.63, 0.63])
    for (const z of [-0.19, 0.19]) {
      m.box(x, 0.513, z, 0.091, 1.02, 0.08, oak);
      m.plate(x, 0.107, z, 0.107, 0.17, 0.097, iron);
    }
  for (let j = -2; j <= 2; j++) m.plate(0, 1, 0.106 * j, 1.47, 0.101, 0.104, j % 2 ? oak : pine);
  for (const s of [-1, 1]) {
    m.box(0, 0.851, s * 0.195, 1.3, 0.142, 0.074, oak);
    m.box(0, 0.868, s * 0.196, 1.42, 0.026, 0.079, brassDark);
  }
  const x = 0.24,
    z = 0.008;
  m.box(x, 1.072, z, 0.348, 0.043, 0.294, iron);
  m.disc(x, 1.285, z, 0.169, 0.047, brassDark);
  m.disc(x, 1.285, z - 0.028, 0.142, 0.014, brass);
  m.bead(x, 1.285, z - 0.029, 0.03, gild);
  m.disc(x, 1.285, z + 0.029, 0.145, 0.017, brass);
  m.disc(x, 1.285, z + 0.044, 0.115, 0.013, 0x955029);
  m.ring(x, 1.285, z + 0.052, 0.113, gild);
  m.bead(x, 1.285, z + 0.049, 0.046, brass);
  m.ring(x, 1.462, z, 0.035, iron);
  for (const s of [-1, 1]) m.pipe(x + s * 0.127, 1.224, z, 0.012, 0.269, brass);
  gold.ring(x, 1.285, z + 0.056, 0.082, new T.Color(1.43, 0.53, 0.081));
  const round = casting([
    [0, 0],
    [0.059, 0],
    [0.064, 0.055],
    [0.063, 0.221],
    [0.051, 0.273],
    [0.034, 0.307],
    [0.029, 0.351],
    [0, 0.351],
  ]);
  for (let j = 0; j < 3; j++) {
    const x = -0.638 + 0.129 * j;
    m.piece(round, x, 1.061, 0.133, 1, 1, 1, brass);
    m.drum(x, 1.112, 0.133, 0.066, 0.018, steel);
    m.drum(x, 1.268, 0.133, 0.065, 0.021, brassDark);
  }
  const glint = gold.finish(mats.light, false);
  glint.material = mats.light.clone();
  glint.material.transparent = true;
  group.add(m.finish(mats.metal), glint);
  const lamp = lantern();
  lamp.lamp.position.set(-0.363, 1.054, -0.086);
  group.add(lamp.lamp);
  const tool = new Rivets();
  tool.drum(0, 0.112, 0, 0.014, 0.281, oak);
  tool.bead(0, 0, 0, 0.021, brassDark);
  tool.bead(0, 0.257, 0, 0.034, brass);
  const hammer = tool.finish(mats.metal);
  group.add(hammer);
  return { group, ...lamp, hammer, glint };
}
