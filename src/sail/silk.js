import * as T from 'three';
import { mulberry32 } from '../util.js';
import { Rivets, iron, brass, gild, steel, night, wine, hinge, tau, cold } from '../bell/ironwork.js';

// A single mip chain serves the left and right sails in the field, as
// well as Veya's swatch in the close-up. All markings are in pattern
// space so that the stitch and woven edges follow a bent trailing spar.
const panelCount = 7,
  half = 2.97;
const threadRed = 0xb52c29;
export function pattern() {
  const w = 512,
    h = 256,
    raw = new Uint8Array(4 * w * h);
  const noise = mulberry32(4291),
    color = new T.Color(),
    ink = new T.Color();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / (w - 1),
        v = j / (h - 1),
        k = 4 * (i + j * w);
      const near = Math.min(v, 1 - v),
        seam = Math.abs(u * panelCount - Math.round(u * panelCount));
      const dx = (u - 0.59) * 2.4,
        dy = v - 0.46,
        r = Math.hypot(dx, dy);
      const angle = Math.atan2(dx, dy);
      const rays = 0.53 + 0.5 * Math.cos(14 * angle);
      const edge = v - 0.11 * (1 - Math.cos(u * tau * 1.45));
      // Gold compass on unbleached sailcloth. The crimson hem is doubled
      // because the bottom edge is the one that catches on masonry.
      let tone = 0xefd9b3;
      if (u > 0.854) tone = 0x24556a;
      if (u > 0.886 && u < 0.908) tone = 0xde9b3c;
      if (edge < 0.166 || u < 0.134) tone = 0x194350;
      if (Math.abs(edge - 0.184) < 0.016 || Math.abs(u - 0.149) < 0.007) tone = 0xd79d50;
      if (r < 0.21 + 0.12 * rays ** 2) tone = 0x973338;
      if (r < 0.195) tone = 0xde9337;
      if (r < 0.135) tone = 0x1c3749;
      if (r < 0.113 && Math.min(Math.abs(dy), Math.abs(dx)) < (0.113 - r) * 0.29) tone = 0xffe78d;
      if (v > 0.79 + 0.081 * Math.sin(6.4 * u) || u > 0.946) tone = 0x842030;
      if (v > 0.928 || v < 0.034 || u > 0.977) tone = threadRed;
      if (near < 0.016) tone = 0x431c22;
      if ((Math.abs(v - 0.957) < 0.0047 || Math.abs(v - 0.936) < 0.005) && (i + j) % 8 < 4) tone = 0xffb46a;
      if (seam < 0.03) tone = seam < 0.014 ? 0x482530 : 0xcc913f;
      const fiber = 0.76 + 0.12 * noise() + 0.056 * (i % 2) + 0.04 * (j % 2);
      const shading =
        0.79 +
        0.18 * Math.min(1, seam * 5) +
        0.08 * Math.sin(31 * u + 7 * v) +
        0.05 * Math.sin(57 * v - 43 * u);
      color.set(tone).multiplyScalar(fiber * shading);
      ink.copy(color).convertLinearToSRGB();
      raw[k] = Math.min(255, ink.r * 255);
      raw[k + 1] = Math.min(255, ink.g * 255);
      raw[k + 2] = Math.min(255, ink.b * 255);
      raw[k + 3] = 255;
    }
  const tex = new T.DataTexture(raw, w, h);
  tex.colorSpace = T.SRGBColorSpace;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = tex.needsUpdate = true;
  tex.anisotropy = 4;
  return tex;
}

export function cloth(x, v, out) {
  const bulge = Math.sin(Math.PI * ((x * panelCount) % 1));
  const crest = 0.46 + 0.192 * Math.sin(Math.PI * x) - 0.89 * x * x + 0.16 * Math.sin(2 * Math.PI * x);
  const chord = 0.84 + 0.73 * Math.sin(Math.PI * (x * 0.88 + 0.06)) - 0.53 * x ** 4 + 0.105 * bulge;
  const lift = 0.16 * Math.sin(Math.PI * x * 1.68) + 0.36 * x ** 5 + 0.048 * bulge * v;
  const arch = 0.19 * Math.sin(Math.PI * v ** 0.82) * (0.75 + 0.25 * Math.sin(Math.PI * x));
  return out.set(x * half, lift + arch - 0.18 * v * v, crest - chord * v);
}

function canvas() {
  const pos = [],
    uv = [],
    idx = [],
    q = new T.Vector3();
  const uCount = panelCount * 8,
    vCount = 12;
  for (let j = 0; j <= vCount; j++)
    for (let i = 0; i <= uCount; i++) {
      const u = i / uCount,
        v = j / vCount;
      cloth(u, v, q);
      pos.push(q.x, q.y, q.z);
      uv.push(u, v);
      if (i === uCount || j === vCount) continue;
      const a = i + (uCount + 1) * j,
        b = a + uCount + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bake a tube in a local frame between arbitrary points. The two lines
// from each wrist take the pull as the outer wing unfolds.
export function pin(m, a, b, r, color) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z;
  const l = Math.hypot(dx, dz);
  m.basis((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, Math.atan2(dx, dz));
  m.drum(0, (a.y + b.y) * 0.5, 0, r, Math.hypot(l, dy), color, Math.atan2(l, dy));
  m.basis(0, 0, 0);
}

function ribs(mats) {
  const m = new Rivets(),
    lights = new Rivets(),
    a = new T.Vector3(),
    b = new T.Vector3();
  m.flat = lights.flat = true;
  for (let i = 0; i < panelCount; i++) {
    const u = i / panelCount;
    cloth(u, 0, a);
    cloth((i + 1) / panelCount, 0, b);
    pin(m, a, b, 0.037, i % 2 ? steel : iron);
    cloth(u, 0.02, a);
    m.bead(a.x, a.y, a.z, 0.047, gild);
    if (i !== 0) {
      const steer = new T.Vector3(0.39, -0.247, -0.13);
      if (i === 1 || i === 5) pin(m, steer, a, 0.011, brass);
    }
    cloth(u, 0.992, a);
    cloth((i + 1) / panelCount, 0.992, b);
    m.bead(a.x, a.y, a.z, 0.025, gild);
    if (i === 5 || i === 6) pin(lights, a, b, 0.016, cold);
  }
  for (let i = 0; i <= panelCount; i++) {
    for (let j = 0; j < 4; j++) {
      cloth(i / panelCount, j / 4, a);
      cloth(i / panelCount, (j + 1) / 4, b);
      if (i !== 0 && i !== panelCount && j > 1) continue;
      pin(m, a, b, i === 0 || i === panelCount ? 0.022 : 0.012, j === 0 ? brass : steel);
    }
  }
  m.plate(0.118, 0.075, 0.16, 0.17, 0.112, 0.76, iron, -0.1);
  m.drum(0.07, 0.129, 0.193, 0.076, 0.138, brass);
  m.drum(0.07, 0.21, 0.193, 0.042, 0.021, gild);
  m.box(0.346, -0.25, -0.13, 0.32, 0.047, 0.053, night);
  pin(m, new T.Vector3(0.055, 0.066, 0.27), new T.Vector3(0.273, -0.246, -0.13), 0.028, brass);
  const tip = cloth(1, 0.86, new T.Vector3());
  pin(m, tip, new T.Vector3(tip.x + 0.087, tip.y + 0.04, tip.z - 0.345), 0.047, brass);
  lights.bead(tip.x, tip.y, tip.z, 0.051, cold);
  const bones = m.finish(mats.metal);
  bones.add(lights.finish(mats.light, false));
  return bones;
}
export function bobbin(mats) {
  const m = new Rivets(),
    lamps = new Rivets();
  m.flat = true;
  m.plate(0, 0, -0.02, 0.46, 0.22, 0.73, iron);
  for (const side of [-1, 1]) {
    const x = side * 0.157;
    m.plate(x, -0.061, 0.05, 0.153, 0.17, 1.03, night, -0.061);
    m.box(x, 0.077, -0.01, 0.099, 0.052, 0.74, wine);
    m.drum(x, 0.088, -0.29, 0.092, 0.096, gild);
    m.disc(x, 0, -0.385, 0.14, 0.227, brass);
    m.disc(x, 0, -0.504, 0.113, 0.044, steel);
    m.disc(x, 0, -0.531, 0.093, 0.017, iron);
    lamps.disc(x, 0, -0.549, 0.058, 0.009, cold);
    m.ring(x, 0, -0.531, 0.111, gild);
    for (let j = 0; j < 4; j++) m.box(x, 0.125, 0.038 + j * 0.059, 0.135, 0.021, 0.029, brass);
  }
  m.drum(0, 0.149, 0.103, 0.144, 0.05, brass);
  m.drum(0, 0.184, 0.103, 0.111, 0.024, iron);
  for (let i = 0; i < 6; i++) {
    m.basis(0, 0.103, (i * tau) / 6);
    m.box(0, 0.21, 0.047, 0.018, 0.025, 0.093, gild);
  }
  lamps.drum(0, 0.214, 0.103, 0.034, 0.039, cold);
  const model = m.finish(mats.metal);
  model.add(lamps.finish(mats.light, false));
  return model;
}

export function fabric(mats) {
  if (mats.sail) return mats.sail;
  const time = { value: 0 };
  const linen = new T.MeshStandardMaterial({ map: pattern(), side: T.DoubleSide, roughness: 0.77 });
  linen.customProgramCacheKey = () => 'veya-linen-v1';
  linen.onBeforeCompile = (sh) => {
    sh.uniforms.flutter = time;
    sh.vertexShader =
      'uniform float flutter;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float flap=sin(9.7*position.x+position.z*4.2+flutter*17.);
      float ripple=sin(27.*position.z+position.x*18.+flutter*21.);
      transformed.y+=(flap*.041+ripple*.018)*pow(uv.y,3.);
   `,
      );
  };
  const clothMesh = new T.Mesh(canvas(), linen);
  clothMesh.castShadow = clothMesh.receiveShadow = true;
  const side = new T.Group();
  side.add(clothMesh, ribs(mats));
  return (mats.sail = { side, time });
}

export function kit(parent, mats) {
  const frame = hinge(parent);
  frame.name = 'Veya’s red thread';
  const { side, time } = fabric(mats);
  frame.add(bobbin(mats));
  const twins = [];
  for (const sign of [-1, 1]) {
    const node = hinge(frame, sign * 0.166, 0, 0);
    node.scale.x = sign;
    node.add(side.clone());
    twins.push(node);
  }
  return { frame, twins, time };
}
