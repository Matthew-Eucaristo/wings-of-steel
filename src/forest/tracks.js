import { DataTexture, RedFormat, UnsignedByteType, LinearFilter, MathUtils } from 'three';

// Two samples per metre. The field only spans the inner side of the north
// wall. Stamping one sole costs a few dozen cells, independent of age or
// the number of fighters. Retain a sparse list for recovery.
const width = 1248,
  height = 544,
  left = -312,
  north = -388;
export const trackShader = /* glsl */ `
uniform sampler2D uTracks;
vec2 trackUV(vec2 xz){
  return (xz-vec2(-312.,-388.))/vec2(624.,272.);
}
`;

export class Tracks {
  constructor() {
    this.data = new Uint8Array(width * height);
    this.indices = new Int32Array(width * height);
    this.texture = new DataTexture(this.data, width, height, RedFormat, UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;
    this.texture.name = 'Trampled ground';
    this.reset();
  }
  reset() {
    if (this.count) {
      for (let i = 0; i < this.count; i++) this.data[this.indices[i]] = 0;
      this.texture.needsUpdate = true;
    }
    this.count = 0;
    this.elapsed = 0;
    this.dirty = false;
  }
  at(x, z) {
    const u = Math.floor((x - left) * 2),
      v = Math.floor((z - north) * 2);
    if (u < 0 || u >= width || v < 0 || v >= height) return 0;
    return this.data[u + v * width] / 255;
  }
  // Position the toes forward of the ankle and narrow the heel. Blasts
  // leave a circular depression, with less force at the perimeter.
  press(p, r, yaw = 0, step = false) {
    if (r < 0.1 || p.y > r + 1.8 || p.y < -r) return false;
    const x = p.x,
      z = p.z;
    const size = x * x + z * z;
    if (z > -124 || z < -370 || size > 370 * 370 || size < 218 * 218 || Math.abs(x) > 305) return false;
    const a = Math.cos(yaw),
      b = Math.sin(yaw);
    const reach = Math.min(12, r);
    const span = reach * (step ? 1.69 : 1.08);
    const x0 = Math.max(1, Math.floor((x - left - span) * 2)),
      x1 = Math.min(width - 2, Math.ceil((x - left + span) * 2));
    const z0 = Math.max(1, Math.floor((z - north - span) * 2)),
      z1 = Math.min(height - 2, Math.ceil((z - north + span) * 2));
    const level = step ? 1 : 0.89;
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const dx = (left + i * 0.5 + 0.25 - x) / reach,
          dz = (north + j * 0.5 + 0.25 - z) / reach;
        const u = dx * a - dz * b,
          v = dz * a + dx * b;
        const d = step ? Math.hypot(u / (v < 0 ? 0.51 : 0.64), (v - 0.34) / 1.08) : Math.hypot(u, v);
        if (d >= 1) continue;
        const index = i + j * width;
        const strength = Math.round(255 * level * (1 - MathUtils.smoothstep(d, 0.57, 1)));
        if (strength <= this.data[index]) continue;
        if (!this.data[index]) this.indices[this.count++] = index;
        this.data[index] = strength;
        this.dirty = true;
      }
    return true;
  }
  update(dt) {
    if (!this.count || dt <= 0) return;
    this.elapsed += dt;
    if (this.elapsed >= 0.1) {
      const delta = Math.floor(this.elapsed * 10 + 1e-6);
      let n = 0;
      for (let i = 0; i < this.count; i++) {
        const index = this.indices[i];
        const h = (this.data[index] = Math.max(0, this.data[index] - delta * 3));
        if (h) this.indices[n++] = index;
      }
      this.count = n;
      this.elapsed -= delta * 0.1;
      this.dirty = true;
    }
    if (this.dirty) {
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }
}
