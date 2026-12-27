import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Masonry } from '../district.js';
import { mulberry32 } from '../util.js';

export const iron = 0x222838,
  night = 0x0e1626,
  brass = 0xd89643,
  gild = 0xf5c366,
  rust = 0x944132,
  blue = 0x29566c,
  verdigris = 0x33868b,
  ivory = 0xd8c9b0,
  pearl = 0xffe4ba,
  brassDark = 0x77422a,
  steel = 0x65778b,
  chalk = 0xf4eee2,
  wine = 0x902237;
export const hot = new T.Color(3.91, 1.24, 0.23),
  white = new T.Color(3.1, 2.46, 1.28),
  coal = new T.Color(3.5, 0.155, 0.027),
  cold = new T.Color(0.21, 2.88, 3.26);
export const tau = Math.PI * 2;
// Masonry computes planar UVs, so vertices across the box's UV seams
// can share storage where both position and normal match.
const round = mergeVertices(new RoundedBoxGeometry(1, 1, 1, 1, 0.09).deleteAttribute('uv'), 1e-5);
const cylinder = new T.CylinderGeometry(1, 1, 1, 16);
const spiked = new T.ConeGeometry(1, 1, 8);
const bead = new T.SphereGeometry(1, 12, 8);
const band = new T.TorusGeometry(1, 0.072, 7, 32);
const pipe = new T.CylinderGeometry(1, 1, 1, 8, 1, true);
const outward = new T.CylinderGeometry(0.73, 1, 1, 12);
const versions = new WeakMap();
const distant = new Map([
  [round, new T.BoxGeometry()],
  [cylinder, new T.CylinderGeometry(1, 1, 1, 8)],
  [bead, new T.SphereGeometry(1, 6, 4)],
  [band, new T.TorusGeometry(1, 0.072, 4, 16)],
  [pipe, new T.CylinderGeometry(1, 1, 1, 6, 1, true)],
  [outward, new T.CylinderGeometry(0.73, 1, 1, 8)],
]);

// Select a complete rigid link at once. Both meshes use the same origin,
// physics joints, projected texture and lamp animation. Cloned debris and
// all eight balcony doors share these immutable buffers.
export function metalDetail(root) {
  const list = [];
  const center = new T.Vector3();
  root.traverse((node) => {
    const pair = versions.get(node.geometry);
    if (pair) list.push({ node, pair });
  });
  return (eye, quality, zoom = 1) => {
    const range = [23, 38, 58][quality] * Math.max(0.82, Math.min(2, zoom));
    for (const { node, pair } of list) {
      const sphere = pair.high.boundingSphere;
      const d2 = center.copy(sphere.center).applyMatrix4(node.matrixWorld).distanceToSquared(eye);
      const boundary = range + sphere.radius + (node.geometry === pair.high ? 6 : 0);
      node.geometry = d2 > boundary * boundary ? pair.low : pair.high;
    }
  };
}

export function hinge(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function rollTexture() {
  // Periodic streaks, mill scale and hand-cut scratches in three packed
  // channels. Mipmaps keep them quiet during a high-speed flank.
  const n = 256,
    data = new Uint8Array(n * n * 4);
  const rng = mulberry32(282828);
  for (let y = 0; y < n; y++) {
    let stripe = rng();
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4;
      const fleck = rng();
      const warp = 0.39 * Math.sin(((tau * y) / n) * 4) + 0.62 * Math.cos((tau * (y * 3 + x * 2)) / n);
      const pit = Math.max(0, Math.sin((tau * x * 7) / n + warp * 7) * Math.sin((tau * y * 9) / n - warp));
      stripe = stripe * 0.943 + 0.057 * rng();
      data[k] = Math.min(255, 202 + 43 * stripe + 19 * fleck - 34 * pit);
      data[k + 1] = Math.min(255, 94 + 88 * stripe + 32 * fleck + 74 * pit);
      data[k + 2] = Math.min(255, 12 + 24 * fleck + 136 * pit * pit);
      data[k + 3] = 255;
    }
  }
  for (let j = 0; j < 410; j++) {
    const x = n * rng(),
      y = n * rng(),
      angle = rng() > 0.54 ? rng() - 0.5 : rng() * tau;
    const len = rng() ** 3 * 53 + 2;
    for (let u = 0; u < len; ++u) {
      const xx = Math.round(x + u * Math.cos(angle)),
        yy = Math.round(y + u * Math.sin(angle));
      const k = ((yy & 255) * n + (xx & 255)) * 4;
      data[k] = rng() < 0.39 ? 122 : 249;
      data[k + 1] = 92;
      data[k + 2] = 15;
    }
  }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function foundry() {
  const patina = { value: rollTexture() },
    flash = { value: 0 },
    furnace = { value: 0 };
  const metal = new T.MeshStandardMaterial({ roughness: 0.49, metalness: 0.59, vertexColors: true });
  metal.customProgramCacheKey = () => 'carillon-brushed-metal';
  metal.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { plate: patina, ringHit: flash, kiln: furnace });
    s.vertexShader =
      'varying vec2 vPlate;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlate=uv;');
    s.fragmentShader =
      'uniform sampler2D plate;uniform float ringHit,kiln;varying vec2 vPlate;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 grind = texture2D(plate,vPlate).rgb;
        float warm = smoothstep(.04,.36,diffuseColor.r-diffuseColor.b);
        float enamel = smoothstep(.46,.9,diffuseColor.g);
        diffuseColor.rgb*=grind.r*1.14;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.151,.137),warm*grind.b*.64);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(.16+.46*grind.g-.063*warm,.16,.79);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(.51+.23*warm,.17,enamel);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        totalEmissiveRadiance+=vec3(.055,.098,.164)*rim;
        totalEmissiveRadiance+=vec3(.81,.154,.017)*warm*kiln;
        totalEmissiveRadiance+=vec3(1.62,.45,.16)*ringHit;
      `,
        );
  };
  return { metal, light: new T.MeshBasicMaterial({ vertexColors: true }), flash, furnace };
}

export function casting(points, sides = 24) {
  return new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r, y)),
    sides,
  );
}

// One indexed draw per rigid part and an optional second pass of lamps.
// Radii use metres, up is Y, and the local chest looks along +Z.
export class Rivets extends Masonry {
  piece(geo, x, y, z, w, h, d, color, pitch = 0, roll = 0) {
    super.piece(geo, x, y, z, w, h, d, color, pitch, roll);
    if (this.flat) return;
    const far = (this.reduced ??= new Rivets());
    far.flat = true;
    far.x = this.x;
    far.z = this.z;
    far.c = this.c;
    far.s = this.s;
    far.piece(distant.get(geo) ?? geo, x, y, z, w, h, d, color, pitch, roll);
  }
  plate(...args) {
    this.piece(round, ...args);
  }
  drum(x, y, z, r, h, col, pitch = 0, roll = 0) {
    this.piece(cylinder, x, y, z, r, h, r, col, pitch, roll);
  }
  taper(x, y, z, r, h, col, pitch = 0, roll = 0) {
    this.piece(outward, x, y, z, r, h, r, col, pitch, roll);
  }
  pipe(x, y, z, r, h, col, pitch = 0, roll = 0) {
    this.piece(pipe, x, y, z, r, h, r, col, pitch, roll);
  }
  spike(x, y, z, r, h, col, pitch = 0, roll = 0) {
    this.piece(spiked, x, y, z, r, h, r, col, pitch, roll);
  }
  bead(x, y, z, r, col) {
    this.piece(bead, x, y, z, r, r, r, col);
  }
  ring(x, y, z, r, col, pitch = 0) {
    this.piece(band, x, y, z, r, r, r, col, pitch);
  }
  disc(x, y, z, r, depth, col) {
    this.drum(x, y, z, r, depth, col, Math.PI / 2);
  }
  radial(n, fn, x = 0, z = 0) {
    for (let i = 0; i < n; i++) {
      this.basis(x, z, (tau * i) / n);
      fn(i);
    }
    this.basis(0, 0, 0);
  }
  face(n, x, y, z, r, w, h, d, col, start = 0) {
    for (let j = 0; j < n; j++) {
      const a = start + (j * tau) / n;
      this.box(x - Math.sin(a) * r, y + Math.cos(a) * r, z, w, h, d, col, 0, a);
    }
  }
  mapped(shadow) {
    const g = this.geometry();
    const { position: p, normal: n, uv } = g.attributes;
    if (shadow)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        // Dominant plane projected in bind space, never in the moving world.
        const nx = Math.abs(n.getX(i)),
          ny = Math.abs(n.getY(i)),
          nz = Math.abs(n.getZ(i));
        if (ny > nx && ny > nz) uv.setXY(i, 0.14 * x, 0.139 * z);
        else uv.setXY(i, 0.16 * (nx > nz ? z : x), 0.155 * y);
      }
    g.computeBoundingSphere();
    return g;
  }
  finish(material, shadow = true) {
    if (!this.indices.length) return null;
    const g = this.mapped(shadow);
    if (this.reduced && this.reduced.indices.length < this.indices.length * 0.81) {
      const pair = { high: g, low: this.reduced.mapped(shadow) };
      versions.set(g, pair);
      versions.set(pair.low, pair);
    }
    const m = new T.Mesh(g, material);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}
export function assemble(parent, mats, fill) {
  const a = new Rivets(),
    b = new Rivets();
  fill(a, b);
  const body = a.finish(mats.metal);
  const lamp = b.finish(mats.light, false);
  if (body) parent.add(body);
  if (lamp) parent.add(lamp);
  return { body, lamp };
}
