import * as T from 'three';
import { Masonry } from '../district.js';
import { mulberry32 } from '../util.js';
import { marketPlan } from './marketPlan.js';
import { applyProbes } from '../irradiance.js';

const iron = 0x373438,
  gold = 0xdba654,
  pine = 0xab7242,
  oak = 0x764321,
  dark = 0x462918,
  linen = 0xf6e0b4;
const plank = [pine, oak, 0x91572e, 0x844527, 0x9e5e31];
const apple = [0xcb4126, 0xe7a52c, 0x709135, 0xe6bd63, 0x8c283c];
const sphere = new T.SphereGeometry(1, 6, 4),
  bun = new T.IcosahedronGeometry(1, 0);

function bench() {
  const a = new Masonry();
  a.box(0, 0.572, 0, 3.98, 1.066, 1.97, dark);
  for (let side of [-1, 1]) {
    for (let n = 0; n < 14; n++)
      a.box((n - 6.5) * 0.281, 0.573, side * 0.996, 0.272, 0.927, 0.038, plank[(n * 3 + 2) % 5]);
    for (let y of [0.14, 0.9]) a.box(0, y, side * 1.024, 4.07, 0.097, 0.038, oak);
    for (let i = 0; i < 2; i++) a.box(side * 2.007, 0.55, i - 0.5, 0.05, 0.79, 0.969, plank[i]);
    for (let z of [-0.947, 0.947]) {
      const x = side * 1.968;
      a.box(x, 1.5, z, 0.097, 3, 0.099, dark);
      a.box(x, 0.13, z, 0.155, 0.26, 0.159, iron);
      a.box(x, 2.803, z, 0.126, 0.084, 0.126, gold);
      a.box(side * 1.693, 2.603, z, 0.064, 0.872, 0.07, oak, 0, -side * 0.79);
      if (z > 0) a.box(side * 1.966, 1.77, z, 0.112, 0.68, 0.113, pine);
    }
  }
  for (let side of [-1, 1]) {
    a.box(0, 2.86, side * 0.989, 4.15, 0.104, 0.11, oak);
    a.box(0, 1.055, side * 1.035, 4.21, 0.12, 0.106, pine);
    a.box(2 * side, 2.85, 0, 0.088, 0.099, 2.18, dark);
  }
  a.box(0, 1.065, 0, 4.08, 0.08, 2.1, pine);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.733;
    a.box(x, 1.165, 0.46, 0.718, 0.13, 0.889, plank[i]);
    a.box(x, 1.237, 0.877, 0.667, 0.03, 0.051, linen);
    a.box(x, 1.237, 0.048, 0.667, 0.03, 0.051, pine);
  }
  return a.geometry();
}
function canopy() {
  const a = new Masonry();
  for (const side of [-1, 1]) {
    a.box(0, 3.157, 0.651 * side, 4.53, 0.07, 1.446, 0xffffff, side * 0.447);
    for (let i = -4; i <= 4; i += 2)
      a.box(0.5 * i, 3.162, 0.651 * side, 0.248, 0.075, 1.446, linen, side * 0.447);
    a.box(0, 2.729, 1.29 * side, 4.46, 0.228, 0.054, 0xffffff);
    for (let i = -4; i <= 4; i++)
      a.box(i * 0.49, 2.605, 1.29 * side, 0.438, 0.073, 0.058, i % 2 ? 0xffffff : linen);
  }
  a.box(0, 3.469, 0, 4.556, 0.089, 0.146, 0xffffff);
  const g = a.geometry();
  // The white panels take the individual vendor's colour. Preserve the
  // alternating undyed sailcloth panels across all six guilds.
  const tint = new Uint8Array(g.attributes.position.count);
  for (let i = 0; i < tint.length; i++) {
    const c = g.attributes.color;
    if (c.getZ(i) > 0.78) tint[i] = 1;
  }
  g.setAttribute('stripe', new T.BufferAttribute(tint, 1));
  return g;
}
function goods() {
  const a = new Masonry();
  const rng = mulberry32(38461);
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 0.737;
    for (let i = 0; i < 12; i++) {
      const px = x + ((i % 3) - 1) * 0.2;
      const pz = 0.174 + Math.floor(i / 3) * 0.193;
      const size = 0.092 + 0.033 * rng();
      const q = i % 3 === 1 && i > 4 && i < 9 ? 0.065 : 0;
      a.piece(bun, px, 1.284 + q, pz, size, size + q, size, apple[k], rng(), rng());
    }
  }
  const sack = new T.LatheGeometry(
    [
      [0.18, 0],
      [0.241, 0.254],
      [0.196, 0.405],
      [0.133, 0.484],
      [0.16, 0.55],
      [0.073, 0.538],
    ].map(([x, y]) => new T.Vector2(x, y)),
    9,
  );
  for (let k = 0; k < 3; k++) {
    const x = 1.43 - k * 0.454;
    const scale = 1 - k * 0.163;
    a.piece(sack, x, 1.09, -0.438, scale, scale, scale, linen, 0, -0.0834);
    a.piece(sphere, x, 1.076 + scale * 0.54, -0.438, 0.126, 0.079, 0.127, k % 2 ? 0xb53717 : 0xc5802e);
  }
  const jug = new T.LatheGeometry(
    [
      [0.115, 0],
      [0.228, 0.257],
      [0.214, 0.431],
      [0.086, 0.533],
      [0.088, 0.657],
      [0.107, 0.691],
      [0.064, 0.704],
      [0.05, 0.573],
    ].map(([x, y]) => new T.Vector2(x, y)),
    10,
  );
  for (let i = 0; i < 3; i++) {
    const h = 1.18 - rng() * 0.41;
    a.piece(jug, -1.47 + i * 0.51, 1.06, -0.49, h, h, h, [0xb16741, 0x4c7678, 0x636c40][i]);
    a.box(-1.47 + i * 0.51, 1.06 + 0.72 * h, -0.49, 0.1, 0.09, 0.1, pine);
  }
  a.box(0.035, 1.214, -0.423, 0.492, 0.079, 0.49, iron);
  a.box(0.035, 1.625, -0.423, 0.064, 0.89, 0.065, gold);
  a.box(0.035, 2.052, -0.423, 0.72, 0.046, 0.059, iron, 0, 0.018);
  for (let side of [-1, 1]) {
    const x = 0.035 + side * 0.353;
    for (let k of [-1, 1]) a.box(x, 1.87, -0.423 + k * 0.088, 0.013, 0.442, 0.013, iron, -k * 0.413);
    a.piece(sphere, x, 1.674, -0.423, 0.192, 0.054, 0.209, gold);
  }
  jug.dispose();
  sack.dispose();
  return a.geometry();
}

const merchants = ['FENN & CO.', 'IRIS MILL', 'VIREL', 'SUNVALE', 'SALT & BAY', 'OLD PIER'];
function guilds() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  for (const [i, name] of merchants.entries()) {
    ctx.save();
    ctx.translate((i % 2) * 512, Math.floor(i / 2) * 256);
    ctx.fillStyle = '#281913';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = ['#822a26', '#215650', '#913e24', '#433551', '#652434', '#375640'][i];
    ctx.fillRect(9, 9, 494, 238);
    ctx.strokeStyle = '#e5bc74';
    ctx.lineWidth = 5;
    ctx.strokeRect(17, 17, 478, 222);
    ctx.lineWidth = 2;
    ctx.strokeRect(27, 27, 458, 202);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffdea2';
    ctx.font = 'bold 59px Georgia, serif';
    ctx.fillText(name, 256, 146, 412);
    ctx.font = 'bold 27px Georgia, serif';
    ctx.fillText('H A L V A R D', 256, 205);
    for (let s of [-1, 1]) {
      ctx.fillRect(246 + s * 119 - 54, 66, 119, 3);
      ctx.fillRect(253 + s * 137 - 43, 58, 89, 3);
      ctx.save();
      ctx.translate(256, 82);
      ctx.rotate(s * 0.29);
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.ellipse(12 * s, j * -10 - 9, 10, 4, s * -0.74, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.name = 'Merchant plaques';
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const g = new T.PlaneGeometry(1.16, 0.58);
  g.translate(0, 2.386, 1.042);
  const material = new T.MeshStandardMaterial({ map, roughness: 0.7 });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec2 signOffset;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv = (vMapUv+signOffset)/vec2(2.,3.);',
      );
  };
  material.customProgramCacheKey = () => 'guild-letters-v1';
  return { g, material };
}

function batch(world, g, material, shadows, name, n) {
  const mesh = new T.InstancedMesh(g, material, n);
  mesh.name = name;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  applyProbes(material, world.shelter.probes);
  world.scene.add(mesh);
  return mesh;
}

const p = new T.Vector3(),
  out = new T.Vector3();
export class Market {
  constructor(world) {
    this.world = world;
    this.active = [];
    this.nearby = [];
    this.stalls = marketPlan();
    const n = this.stalls.length;
    this.bench = batch(
      world,
      bench(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      true,
      'Market · counters',
      n,
    );
    const roof = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    roof.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute float stripe;\n' +
        s.vertexShader.replace(
          '#include <color_vertex>',
          `
         vColor = color;
         #ifdef USE_INSTANCING_COLOR
           if(stripe>.5)vColor*=instanceColor;
         #endif
       `,
        );
    };
    roof.customProgramCacheKey = () => 'market-canvas-v1';
    this.canopy = batch(world, canopy(), roof, true, 'Market · pitched cloth', n);
    this.goods = batch(
      world,
      goods(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }),
      false,
      'Market · goods',
      n,
    );
    const { g, material } = guilds();
    this.signs = batch(world, g, material, false, 'Market · signs', n);
    this.signs.geometry.setAttribute('signOffset', new T.InstancedBufferAttribute(new Float32Array(n * 2), 2));
    this.batches = [this.bench, this.canopy, this.goods, this.signs];
    for (const mesh of this.batches) mesh.visible = false;
    for (const h of this.stalls) {
      for (const c of h.cols) world.col.add(c);
      h.matrix = new T.Matrix4().makeRotationY(h.yaw).setPosition(h.x, 0, h.z);
    }
  }

  update(eye, quality, range = 1) {
    let count = 0,
      close = 0;
    const far = (quality === 0 ? 98 : 176) * range,
      near = [17, 27, 38][quality] * range;
    const signs = this.signs.geometry.attributes.signOffset;
    const visible = this.world.street;
    let changed = false,
      products = false;
    const linked = this.active;
    const inReach = this.nearby;
    for (const h of this.stalls) {
      if (h.dead) continue;
      const r = eye.distanceToSquared(h.bench.c);
      if (r > far * far || !visible.visible(h.bench.c, 3.75, 3.49)) continue;
      const vendor = h.id % 6;
      if (r < near * near && visible.visible(h.bench.c, 2.85)) {
        if (inReach[close] !== h) {
          inReach[close] = h;
          products = true;
          this.goods.setMatrixAt(close, h.matrix);
          this.signs.setMatrixAt(close, h.matrix);
          signs.setXY(close, vendor % 2, 2 - Math.floor(vendor / 2));
        }
        close++;
      }
      if (linked[count] !== h) {
        linked[count] = h;
        changed = true;
        this.bench.setMatrixAt(count, h.matrix);
        this.canopy.setMatrixAt(count, h.matrix);
        this.canopy.setColorAt(count, h.plaster);
      }
      count++;
    }
    for (const mesh of this.batches) {
      const goods = mesh === this.goods || mesh === this.signs;
      mesh.count = goods ? close : count;
      mesh.visible = mesh.count > 0;
      if (goods ? products : changed) mesh.instanceMatrix.needsUpdate = true;
    }
    if (products) signs.needsUpdate = true;
    if (changed) this.canopy.instanceColor.needsUpdate = true;
  }

  damage(h, hit, direction, amount) {
    if (h.dead || this.world.gameRef?.mode === 'network') return false;
    h.hp -= amount;
    const audible = this.world.gameRef?.player?.pos.distanceToSquared(h.bench.c) < 97 * 97;
    const at = hit || h.bench.c;
    if (audible) this.world.gameRef.audio.structureCrack?.(at);
    if (h.hp > 0) return false;
    h.hp = 0;
    h.dead = true;
    const w = this.world;
    for (const c of h.cols) w.col.remove(c);
    w.gameRef?.onHouseCollapse?.(h);
    w.shelter.invalidate(h);
    out.copy(h.bench.c).sub(at);
    out.y = 0;
    if (direction) out.addScaledVector(direction, 0.62);
    out.normalize();
    for (let i = 0; i < 8; i++) {
      p.set((i % 4) - 1.5, i < 4 ? 1.1 : 2.93, i % 2 ? 0.52 : -0.52).applyMatrix4(h.matrix);
      const piece = w.spawnChunk(
        p.x,
        p.y,
        p.z,
        0.74 + Math.random() * 0.64,
        0.12,
        0.26,
        out.x * 9 + Math.random() * 7 - 3.5,
        2 + Math.random() * 6,
        out.z * 9 + Math.random() * 7 - 3.5,
        5,
        Math.random() * 6 - 3,
        -4,
        'wood',
        h.yaw,
      );
      if (i >= 4 && i % 2) piece.tint?.copy(h.plaster);
    }
    w.debris.sync(w.chunks);
    if (audible) w.gameRef.vfx.dust(h.bench.c, 2.7, 9);
    return true;
  }
  blast(pos, r, force, dir) {
    if (pos.y > r + 3.52) return;
    for (const h of this.stalls) {
      if (h.dead) continue;
      for (const c of h.cols)
        if (c.sphere(pos, r, out) > 0) {
          this.damage(h, pos, dir, force);
          break;
        }
    }
  }
  reset() {
    let changed = false;
    for (const h of this.stalls) {
      h.hp = h.maxHp;
      if (!h.dead) continue;
      h.dead = false;
      changed = true;
      for (const c of h.cols) this.world.col.add(c);
      this.world.shelter.invalidate(h);
    }
    return changed;
  }
}
