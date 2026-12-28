import * as T from 'three';
import { mulberry32 } from '../random.js';
import { wildflowers } from '../textures.js';
import { trackShader } from './tracks.js';

const TAU = 2 * Math.PI;
const rotation = new T.Matrix4(),
  scale = new T.Vector3(),
  position = new T.Vector3();
const mix = new T.Color();

// Data for one patch fits in a vec4. Keep the ground near the tracks
// open. More ferns grow in skirts at the bases of standing redwoods.
export function sow(trees, roads) {
  const rnd = mulberry32(76217);
  const values = [];
  function plant(x, z, size, kind) {
    const d = roads.distance(x, z);
    if (d < 1.85 || x * x + z * z > 366 * 366 || x * x + z * z < 221 * 221) return;
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.radius + 0.04) ** 2)) return;
    values.push({ x, z, size: size * (0.66 + 0.35 * Math.min(1, d - 1.85)), kind, angle: TAU * rnd() });
  }
  for (const { x: X, z: Z, radius } of trees) {
    for (let j = 0; j < 19; j++) {
      const a = rnd() * TAU;
      const r = radius + 0.3 + rnd() ** 2 * 10;
      const x = X + r * Math.cos(a),
        z = Z + r * Math.sin(a);
      const kind = j < 7 ? 0 : rnd() < 0.54 ? 1 : rnd() < 0.5 ? 2 : 3;
      const plants = kind === 0 ? 4 : 7;
      for (let k = 0; k < plants; k++) {
        const dx = rnd() * 5.8 - 2.9,
          dz = rnd() * 4.1 - 2.05;
        plant(
          x + dx,
          z + dz,
          (kind === 0 ? 0.64 : 0.4) + rnd() * (kind === 0 ? 1.25 : 0.87),
          k === 2 ? 1 : kind,
        );
      }
    }
    for (let j = 0; j < 19; j++) {
      const a = rnd() * TAU,
        r = radius + 4 + rnd() * 19;
      const x = X + r * Math.cos(a),
        z = Z + r * Math.sin(a);
      plant(x, z, 0.55 + 0.96 * rnd(), j % 4 === 1 ? 0 : 1);
    }
  }
  // Flowers colonise the shoulders of the road deep inside the belt.
  for (let i = 0; i < 237; i++) {
    const sign = i % 2 ? 1 : -1;
    const stop = roads.paths[0][Math.floor((0.22 + 0.56 * rnd()) * roads.paths[0].length)];
    const x = stop.x;
    const z = stop.z + sign * (3.64 + rnd() * 3.25);
    const kind = rnd() < 0.61 ? 1 : i % 4 < 2 ? 2 : 3;
    for (let j = 0; j < 5; j++) plant(x + rnd() * 4 - 2, z + rnd() * 3 - 1.5, 0.42 + rnd() * 0.58, kind);
  }
  return values;
}

function underbrush(w) {
  const m = new T.MeshLambertMaterial({
    map: wildflowers(),
    alphaTest: 0.31,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  m.customProgramCacheKey = () => 'duff-and-fern-1';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTracks = { value: w.tracks.texture };
    sh.uniforms.harness = { value: w.gameRef.player.pos };
    sh.uniforms.wave = w.uniformsTime;
    sh.uniforms.rain = w.wet;
    sh.uniforms.night = w.moonlight;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      uniform float wave, rain;
      ${trackShader}
      uniform vec3 harness;
      varying vec2 blade;
    `,
      )
      .replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 foot=instanceMatrix[3].xyz;
      float type=floor(instanceColor.b+.001);
      blade=vec2(uv.y,step(1.5,type));
      vMapUv=vec2(mod(type,2.),1.-floor(type*.5))*.5+uv*.5;
    `,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
      vColor=vec3(instanceColor.r,instanceColor.g,fract(instanceColor.b)*2.);
    `,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float gust=sin(wave*1.86+dot(foot.xz,vec2(.43,.18)))+.25*sin(4.3*wave+foot.z);
      float reach=1.-smoothstep(48.,96.,distance(foot,cameraPosition));
      // The first cell contains a single fern blade. The rest are clumps.
      float fern=1.-step(.5,type);
      float t=uv.y;
      transformed.z+=t*t*(fern*.84+.08)+t*t*(.063+.14*rain)*gust;
      transformed.y*=1.-.54*t*fern;
      float pressure=foot.z<0.?textureLod(uTracks,trackUV(foot.xz),0.).r:0.;
      vec3 delta=foot-harness;
      float pilot=1.-smoothstep(.49,2.4,length(delta));
      float fold=max(pressure,pilot);
      transformed.z+=fold*t*t*.24;
      transformed.y*=1.-.94*fold;
      transformed*=reach;
    `,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      uniform float night,rain;
      varying vec2 blade;
    `,
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
       if(vViewPosition.z<.56)discard;
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
       float tip=blade.x;
       float bell=blade.y*smoothstep(.26,.73,tip);
       diffuseColor.rgb*=(.25+.89*tip)*(.99-.18*rain);
       totalEmissiveRadiance+=diffuseColor.rgb*(.22+.29*tip+.24*bell)*mix(1.,.23,night);
    `,
      );
  };
  return m;
}

// Keep the middle bend in rushing view and use a single textured plane
// in the distance. Hysteresis keeps the index topology stable on the edge.
export function bladeDetail(distance, past) {
  if (distance < (past === 2 ? 17 : 12)) return 2;
  if (distance < (past > 0 ? 43 : 36)) return 1;
  return 0;
}

// Stable instance order inside a patch keeps the same plants when the
// observer crosses a tile boundary. Only visible patches are submitted.
export class Undergrowth {
  constructor(w, trees, plants = null) {
    this.world = w;
    const cells = new Map();
    for (const p of plants ?? sow(trees, w.trails)) {
      if (!plants) w.trails.stamp(p.x, p.z, p.size * (p.kind === 0 ? 1.37 : 0.81), 0.83);
      const key = Math.floor(p.x / 37) + ':' + Math.floor(p.z / 39);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(p);
    }
    this.strips = [1, 2, 3].map((rows) => new T.PlaneGeometry(1, 1, 1, rows).translate(0, 0.5, 0));
    const geo = this.strips[2];
    const mat = underbrush(w);
    const rng = mulberry32(58791);
    this.cells = [];
    for (const patch of cells.values()) {
      const n = patch.reduce((n, p) => n + (p.kind === 0 ? 5 : 2), 0);
      const mesh = new T.InstancedMesh(geo, mat, n);
      mesh.name = plants ? 'Meadow flowers' : 'Forest floor · bracken and bellflowers';
      mesh.receiveShadow = true;
      let m = 0;
      for (const p of patch) {
        const fern = p.kind === 0;
        const count = fern ? 5 : 2;
        const shade = 0.79 + 0.33 * rng();
        for (let i = 0; i < count; i++) {
          const yaw = p.angle + (fern ? (TAU * i) / 5 : Math.PI * 0.5 * i) + rng() * 0.18;
          rotation.makeRotationY(yaw);
          const h = p.size * (fern ? 1.08 + 0.72 * rng() : 0.82 + 0.24 * rng());
          rotation.scale(scale.set(h * (fern ? 0.75 : 1.13), h, h));
          rotation.setPosition(position.set(p.x, -0.015, p.z));
          mesh.setMatrixAt(m, rotation);
          mesh.setColorAt(
            m++,
            mix.setRGB(shade * (0.89 + 0.27 * rng()), shade, p.kind + (0.47 + 0.19 * rng()) * shade),
          );
        }
      }
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 2;
      mesh.visible = false;
      w.scene.add(mesh);
      this.cells.push({ mesh, n, level: 2 });
    }
  }
  update(eye, game) {
    const w = this.world;
    const distance = [46, 69, 96][game.quality];
    for (const cell of this.cells) {
      const { mesh, n } = cell;
      const sphere = mesh.boundingSphere;
      const d = sphere.center.distanceTo(eye) - sphere.radius;
      mesh.visible = game.prefs.foliage && d < distance && w.street.volume.intersectsSphere(sphere);
      if (!mesh.visible) continue;
      const level = bladeDetail(d, cell.level);
      if (level !== cell.level) mesh.geometry = this.strips[(cell.level = level)];
      mesh.count = Math.ceil(n * (d < 22 ? 1 : d < 43 ? 0.73 : 0.44) * [0.42, 0.72, 1][game.quality]);
    }
  }
}
