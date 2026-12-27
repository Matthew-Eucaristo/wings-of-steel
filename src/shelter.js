// A world-space occlusion atlas is shared by the ground, grass and rain.
// R is sky occlusion, G is solid roof height (half-metre steps). Stamp only
// the footprints that overlap a dirty tile. Overlap is order independent, so
// removing one building never removes the footprint of an adjacent structure.
import { Irradiance } from './irradiance.js';
import * as THREE from 'three';
const width = 1952,
  height = 1344,
  tileEdge = 32;
export const originX = -992,
  originZ = -512;
const stride = width / tileEdge;
const clamp = (n, upper) => Math.min(upper, Math.max(n, 0));
export const shelterGLSL = `
uniform sampler2D uShelter;
vec2 shelterUV(vec2 p){
  return (p - vec2(${originX}.0,${originZ}.0)) / vec2(${width}.0,${height}.0);
}
`;

function footprint(c) {
  if (c.kind === 'cyl') {
    if (c.y0 > 1 || c.y1 < 0.4) return;
    return { x: c.x, z: c.z, cos: 1, sin: 0, w: c.r, d: c.r, top: c.y1, round: true, tree: c.surface==='wood' };
  }
  if (c.rampart) {
    const h = c.rampart;
    return { x: h.x, z: h.z, cos: c.cos, sin: c.sin, w: h.width / 2, d: h.depth / 2, top: h.top, house: h };
  }
  if (c.kind !== 'convex' || c.planes.length !== 6) return;
  const p = c.planes;
  const top = c.c.y + p[2][3];
  if (c.c.y - p[3][3] > 1 || top < 0.35 || p[2][1] !== 1 || p[3][1] !== -1) return;
  return {
    x: c.c.x,
    z: c.c.z,
    cos: c.cos,
    sin: c.sin,
    w: p[0][3],
    d: p[4][3],
    top: c.house?.top || top,
    house: c.house,
  };
}

export class Shelter {
  constructor() {
    this.probes = new Irradiance(width, height, originX, originZ, tileEdge);
    this.pixels = new Uint8Array(width * height * 2);
    this.texture = new THREE.DataTexture(this.pixels, width, height, THREE.RGFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.bins = new Map();
    this.casters = [];
    this.tiles = new Map();
    this.dirty = new Set();
  }
  bake(colliders) {
    this.bins.clear();
    this.casters.length = 0;
    this.tiles.clear();
    this.dirty.clear();
    this.pixels.fill(0);
    this.probes.clear();
    for (const c of colliders) {
      const f = footprint(c);
      if (!f) continue;
      const { cos, sin, w, d, house, top } = f;
      f.tint = this.probes.color(f);
      if (top > 2 && w > .48 && d > .48) {
        f.worldX = f.x;
        f.worldZ = f.z;
        this.casters.push(f);
      }
      f.penumbra = Math.min(16, 1.4 + Math.sqrt(top) * 1.78, 2 + Math.min(w, d) * 3.5);
      f.contact = Math.min(0.86, 0.14 + Math.sqrt(top) * 0.18, Math.min(w, d) * 0.36 + 0.17);
      f.x -= originX;
      f.z -= originZ;
      const hx = Math.abs(cos) * w + Math.abs(sin) * d + f.penumbra;
      const hz = Math.abs(sin) * w + Math.abs(cos) * d + f.penumbra;
      f.x0 = clamp(Math.floor(f.x - hx), width);
      f.x1 = clamp(Math.ceil(f.x + hx), width);
      f.z0 = clamp(Math.floor(f.z - hz), height);
      f.z1 = clamp(Math.ceil(f.z + hz), height);
      const keys = [];
      for (let z = Math.floor(f.z0 / tileEdge); z * tileEdge < f.z1; z++) {
        for (let x = Math.floor(f.x0 / tileEdge); x * tileEdge < f.x1; x++) {
          const id = z * stride + x;
          if (!this.bins.has(id)) this.bins.set(id, []);
          this.bins.get(id).push(f);
          this.dirty.add(id);
          keys.push(id);
        }
      }
      if (house) this.tiles.set(house, [...(this.tiles.get(house) || []), ...keys]);
    }
    this.flush();
    this.texture.needsUpdate = true;
  }
  invalidate(house) {
    for (const id of this.tiles.get(house) || []) this.dirty.add(id);
  }
  flush() {
    if (!this.dirty.size) return 0;
    const n = this.dirty.size;
    for (const id of this.dirty) {
      this.stamp(id);
      this.probes.invalidate(id);
    }
    this.probes.flush(this.pixels);
    this.dirty.clear();
    this.texture.needsUpdate = true;
    return n;
  }
  stamp(id) {
    const x0 = (id % stride) * tileEdge,
      z0 = Math.floor(id / stride) * tileEdge;
    const x1 = x0 + tileEdge,
      z1 = z0 + tileEdge;
    const data = this.pixels;
    for (let z = z0; z < z1; z++) data.fill(0, 2 * (z * width + x0), 2 * (z * width + x1));
    for (const f of this.bins.get(id)) {
      if (f.house?.dead) continue;
      const right = Math.min(x1, f.x1),
        back = Math.min(z1, f.z1);
      const high = Math.min(255, Math.ceil((f.house?.top ?? f.top) * 2));
      for (let z = Math.max(z0, f.z0); z < back; z++) {
        const dz = z + 0.5 - f.z;
        for (let x = Math.max(x0, f.x0); x < right; x++) {
          const dx = x + 0.5 - f.x;
          const u = Math.max(0, Math.abs(f.cos * dx - f.sin * dz) - f.w);
          const v = Math.max(0, Math.abs(f.sin * dx + f.cos * dz) - f.d);
          const r = f.round ? Math.max(0, Math.sqrt(dx * dx + dz * dz) - f.w) : Math.sqrt(u * u + v * v);
          const k = Math.max(0, 1 - r / f.penumbra);
          const edge = Math.max(0, 1 - r / 2.5);
          const amount = f.contact * (0.52 * edge * edge + 0.48 * k * k);
          const i = 2 * (z * width + x);
          data[i] = Math.max(data[i], Math.round(amount * 255));
          if (r === 0 && high > data[i + 1]) {
            data[i + 1] = high;
            this.probes.palette[i >> 1] = f.tint;
          }
        }
      }
    }
  }
}
