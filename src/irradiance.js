import { Data3DTexture, LinearFilter, Vector3 } from 'three';

// Coarse, terrain-aligned lighting probes. The static part is the integral
// over eight azimuth sectors, NOT a cached screen image. Each sample traces
// the horizon of the surrounding columns at six receiver elevations in one
// walk. RGB is one diffuse bounce, A the fraction of the sky blocked.
// Lighting intensity and hue remain dynamic in the material.
const spacing = 4,
  layer = 6,
  count = 6;
const taps = [2, 4, 7, 10, 15, 21, 30];
const step = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return taps.map((d) => [Math.round(d * Math.sin(a)), Math.round(d * Math.cos(a)), d * d]);
});
const margin = taps.at(-1);
const empty = 0x4648;
function swatch(color) {
  if (!color) return empty;
  const byte = (v, k) => Math.round(Math.min(1, Math.max(0, v)) * k);
  return (byte(color.r, 31) << 11) | (byte(color.g, 63) << 5) | byte(color.b, 31);
}

export class Irradiance {
  constructor(width, height, ox, oz, tile) {
    this.w = width;
    this.h = height;
    this.tile = tile;
    this.nx = width / spacing;
    this.nz = height / spacing;
    this.data = new Uint8Array(this.nx * this.nz * count * 4);
    this.texture = new Data3DTexture(this.data, this.nx, this.nz, count);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.name = 'Street irradiance';
    this.palette = new Uint16Array(width * height);
    this.dirty = new Set();
    this.cover = new Float32Array(count);
    this.limit = new Float32Array(count);
    this.tint = new Uint16Array(count);
    this.stride = width / tile;
    this.rows = height / tile;
    this.uniforms = {
      uDistrict: { value: this.texture },
      uBounce: { value: 1 },
      uSunBounce: { value: new Vector3() },
      uLampBounce: { value: 0 },
    };
    this.glsl = `
      uniform highp sampler3D uDistrict;
      uniform float uBounce, uLampBounce;
      uniform vec3 uSunBounce;
      vec4 sampleStreet(vec3 wp,vec3 n){
        vec3 uvw=vec3((wp.xz+1.85*n.xz-vec2(${ox}.0,${oz}.0))/vec2(${width}.0,${height}.0),
               (max(wp.y+1.0*n.y,0.)/${layer}.0+.5)/${count}.0);
        return texture(uDistrict,uvw)*uBounce*(1.-smoothstep(.8,1.1,uvw.z));
      }
    `;
  }
  clear() {
    this.dirty.clear();
    this.data.fill(0);
    this.palette.fill(0);
  }
  color(f) {
    const h = f.house;
    return swatch(h?.plaster ?? (f.round ? { r: 0.145, g: 0.19, b: 0.074 } : null));
  }
  invalidate(key) {
    // An enclosing wall changes the sky seen from nearby streets, including
    // cells on the opposite side of a tile boundary.
    const x = key % this.stride,
      z = (key - x) / this.stride;
    const ring = Math.ceil(margin / this.tile);
    for (let i = Math.max(0, z - ring); i <= Math.min(this.rows - 1, z + ring); i++)
      for (let j = Math.max(0, x - ring); j <= Math.min(this.stride - 1, x + ring); j++)
        this.dirty.add(i * this.stride + j);
  }
  flush(columns) {
    if (!this.dirty.size) return;
    for (const id of this.dirty) {
      const a = (id % this.stride) * this.tile,
        b = Math.floor(id / this.stride) * this.tile;
      for (let z = b; z < b + this.tile; z += spacing) {
        for (let x = a; x < a + this.tile; x += spacing) {
          this.trace(x + spacing / 2, z + spacing / 2, columns, 4 * ((z / spacing) * this.nx + x / spacing));
        }
      }
    }
    this.dirty.clear();
    this.texture.needsUpdate = true;
  }
  trace(x, z, columns, idx) {
    const { w, h, data, palette, cover, limit, tint } = this;
    const stride = this.nx * this.nz * 4;
    const self = columns[(x + w * z) * 2 + 1] * 0.5;
    for (let k = 0; k < count; k++) data.fill(0, idx + k * stride, idx + k * stride + 4);
    for (const sector of step) {
      cover.fill(0);
      // A sample under a solid footprint sees out past the wall. Never
      // count its own roof as a source of bounced light.
      let previous = self;
      for (let s = 0; s < sector.length; s++) {
        const ray = sector[s];
        const u = x + ray[0],
          v = z + ray[1];
        if (u < 0 || v < 0 || u >= w || v >= h) break;
        const j = u + v * w;
        const top = columns[2 * j + 1] * 0.5;
        const bottom = Math.min(previous, top);
        previous = bottom;
        if (!top || bottom >= top) continue;
        const attenuation = 1 - 0.64 * (s / (taps.length - 1));
        for (let k = 0; k < count; k++) {
          const rise = top - k * layer;
          if (rise <= 0) break;
          if (k * layer < bottom) continue;
          // Integral of cos(theta) over the covered wedge of the hemisphere.
          const weight = (rise * rise) / (ray[2] + rise * rise);
          if (weight <= cover[k]) continue;
          cover[k] = weight;
          limit[k] = attenuation;
          tint[k] = palette[j];
        }
      }
      for (let k = 0; k < count; k++) {
        const occ = cover[k];
        if (!occ) continue;
        const l = idx + k * stride,
          rgb = tint[k];
        const gain = occ * limit[k];
        data[l] += Math.round(gain * (rgb >> 11));
        data[l + 1] += Math.round(0.49 * gain * ((rgb >> 5) & 63));
        data[l + 2] += Math.round(gain * (rgb & 31));
        data[l + 3] += Math.round(occ * 31);
      }
    }
  }
  lighting(world) {
    const u = this.uniforms;
    const enable = world.gameRef?.prefs?.indirect !== false && world.gameRef?.quality !== 0;
    u.uBounce.value = +enable;
    const sun = world.sun;
    u.uSunBounce.value
      .set(sun.color.r, sun.color.g, sun.color.b)
      .multiplyScalar(Math.min(1.05, sun.intensity * 0.24));
    u.uLampBounce.value = world.lampPower.value;
  }
}

const illumination = `
  reflectedLight.indirectDiffuse*=1.-.49*street.a;
  reflectedLight.indirectSpecular*=1.-.28*street.a;
  // Skylight reflected from coloured stone, with a weaker warm lamp term.
  vec3 bounced=street.rgb*(vec3(.082,.087,.095)+.39*uSunBounce);
  bounced+=vec3(.116,.05,.014)*uLampBounce*street.a;
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounced;
`;

export function applyProbes(material, probes) {
  const prepare = material.onBeforeCompile;
  const base = material.customProgramCacheKey();
  material.customProgramCacheKey = () => base + '-street-v2';
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    Object.assign(shader.uniforms, probes.uniforms);
    shader.fragmentShader = probes.glsl + '\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      `
    #include <aomap_fragment>
    if(uBounce>.0){
      vec3 roomPt=cameraPosition-mat3(transpose(viewMatrix))*vViewPosition;
      vec3 roomNormal=inverseTransformDirection(normal,viewMatrix);
      vec4 street=sampleStreet(roomPt,roomNormal);
      ${illumination}
    }
    `,
    );
  };
}
