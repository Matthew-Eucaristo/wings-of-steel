import * as T from 'three';
import { mulberry32 } from './util.js';

const tau = 2 * Math.PI;
const up = new T.Vector3(0, 1, 0);
const boughTints = ['#69935e', '#77a04d', '#629165', '#a7b753'].map((c) => new T.Color(c));

// Pull leaves away from the harness, but preserve the outer canopy. The
// sparser tunnel at the reticle extends far enough for the next latch.
// Keep the depth buffer intact and share a mask across overlapping layers.
function canopyMaterial(world) {
  const mat = new T.MeshLambertMaterial({
    map: world.textures.leaf,
    side: T.DoubleSide,
    shadowSide: T.DoubleSide,
    alphaTest: 0.32,
    forceSinglePass: true,
  });
  mat.customProgramCacheKey = () => 'needle-spray-1';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.gust = world.uniformsTime;
    sh.uniforms.storm = world.wet;
    sh.uniforms.lightRay = { value: world.sunDir };
    sh.uniforms.moon = world.moonlight;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float gust,storm;
        uniform vec3 lightRay;
        varying vec2 vNeedle;
    `,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 anchor=instanceMatrix[3].xyz;
        float w=gust*(1.38+storm*.85)+dot(anchor.xz,vec2(.16,.071));
        float swing=(.016+storm*.031)*uv.y;
        transformed.x+=swing*(sin(w)+.33*cos(2.83*w+2.4*uv.x));
        transformed.y+=swing*cos(w*1.4+uv.x);
        transformed.z+=swing*(.43+.61*sin(1.26*w));
        vec3 N=normalize(mat3(instanceMatrix)*normal);
        vNeedle=vec2(abs(dot(lightRay,N)),uv.y);
    `,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
       varying vec2 vNeedle;
       uniform float moon,storm;
       uniform vec3 lightRay;
    `,
      )
      .replace(
        '#include <alphatest_fragment>',
        `
       #include <alphatest_fragment>
       float depth=vViewPosition.z;
       if(depth<33.){
         float offset=length(vViewPosition.xy)/max(1.,depth);
         float tunnel=1.-smoothstep(.14,.68,offset);
         float start=5.7+12.5*tunnel;
         float vis=smoothstep(start,start+5.+7.5*tunnel,depth);
         if(vis<=.001)discard;
         float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
         if(grain>=vis)discard;
       }
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
       // The backs of the needles transmit warmer light at grazing angles.
       vec3 ray=normalize(mat3(viewMatrix)*lightRay);
       float sparkle=pow(max(0.,-dot(normalize(vViewPosition),ray)),7.);
       float back=(.23+.53*sparkle)*vNeedle.x;
       float edge=vNeedle.y;
       diffuseColor.rgb*=(.67+.44*edge)*(1.-storm*.19);
       totalEmissiveRadiance+=diffuseColor.rgb*((.075+edge*.05)+vec3(1.13,.86,.33)*back*(.5+.6*edge))*(1.-.82*moon)*(1.-.56*storm);
    `,
      );
  };
  return mat;
}

function spray() {
  // A shallow fold avoids edge-on gaps when looking straight up. The
  // normalized normals keep the two faces from forming a hard crease.
  const g = new T.PlaneGeometry(1, 1, 2, 1).translate(0, 0.5, 0);
  const { position: p, normal: n } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, Math.abs(p.getX(i)) * 0.24 + p.getY(i) * p.getY(i) * 0.18);
    const v = new T.Vector3(-p.getX(i) * 0.56, -0.21, 1).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export class Grove {
  constructor(world) {
    this.world = world;
    this.rng = mulberry32(19192);
    this.cells = new Map();
    this.batches = [];
  }
  crown({ center, size, dye, spin, high, bearing = 0, orchard }) {
    const rng = this.rng;
    const key = Math.floor(center.x / 84) + ':' + Math.floor(center.z / 84);
    if (!this.cells.has(key)) this.cells.set(key, []);
    const cell = this.cells.get(key);
    const tint = orchard || boughTints[dye];
    const pos = new T.Vector3(),
      axis = new T.Vector3(),
      across = new T.Vector3(),
      normal = new T.Vector3();
    const scale = new T.Vector3(),
      twist = new T.Quaternion();
    const r = size * (orchard ? 0.86 : high ? 1 : 0.74);
    const along = new T.Vector3(Math.sin(bearing), 0, Math.cos(bearing));
    for (let j = 0; j < 18; j++) {
      const layer = j >> 1;
      const outer = j < 6;
      const angle = spin + j * 2.4 + rng() * 0.48;
      const slope = outer
        ? 0.08 + 0.56 * rng() + (high ? 0.13 : 0)
        : j < 12
          ? 0.13 - rng() * 0.65
          : 0.5 + 0.99 * rng();
      const reach = outer ? 0.32 : 0.41 + rng() * 0.18;
      axis.set(Math.sin(angle), slope, Math.cos(angle)).normalize();
      pos.copy(center).addScaledVector(axis, r * (reach - 0.4));
      if (!high && !orchard) pos.addScaledVector(along, -r * 0.19);
      pos.y += (rng() - 0.55) * r * 0.34;
      across.crossVectors(up, axis).normalize();
      normal.crossVectors(across, axis).normalize();
      twist.setFromAxisAngle(axis, (j % 2 ? 1 : -1) * (0.16 + 1.46 * rng()));
      across.applyQuaternion(twist);
      normal.applyQuaternion(twist);
      const h = r * (outer ? 1.08 + rng() * 0.45 : 0.76 + rng() * 0.45);
      scale.set(h * (0.84 + rng() * 0.46), h, h);
      const m = new T.Matrix4().makeBasis(across, axis, normal).scale(scale).setPosition(pos);
      const k = (orchard ? 1.87 : 1) * (high ? 1.14 : 0.82) * (0.76 + 0.31 * rng() + slope * 0.39);
      cell.push({ layer, matrix: m, color: tint.clone().multiplyScalar(k) });
    }
  }
  build() {
    const mat = canopyMaterial(this.world),
      geo = spray();
    for (const cell of this.cells.values()) {
      cell.sort((a, b) => a.layer - b.layer);
      const mesh = new T.InstancedMesh(geo, mat, cell.length);
      mesh.name = 'Wind in the needles';
      cell.forEach((entry, i) => {
        mesh.setMatrixAt(i, entry.matrix);
        mesh.setColorAt(i, entry.color);
      });
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 1.3;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.world.scene.add(mesh);
      this.batches.push({ mesh, max: cell.length });
    }
    this.cells.clear();
  }
  update(eye, game) {
    const quality = game.quality;
    const enabled = game.prefs.foliage;
    const range = (this.world.viewRange || 1) * [0.58, 0.84, 1][quality];
    for (const { mesh, max } of this.batches) {
      const sphere = mesh.boundingSphere;
      const d = sphere.center.distanceTo(eye) - sphere.radius;
      // The first six sprays replace the old opaque shell and remain
      // part of the tree at every foliage setting and distance.
      const close = d < 42 * range;
      const layers =
        !enabled || d > 172 * range ? 3 : Math.min(close ? 9 : d < 86 * range ? 7 : 5, [4, 6, 9][quality]);
      mesh.count = (layers * max) / 9;
    }
  }
}
