import * as T from 'three';
import { lampGlow } from '../city/lanterns.js';
import { Masonry } from '../district.js';
import { mulberry32 } from '../random.js';
import { Convex, boxPlanes, Capsule } from '../collision.js';

export const deckY = 26.7,
  postZ = -280;
const wood = 0x7c5037,
  oak = 0x59382a,
  cord = 0xd0a46b,
  navy = 0x213342,
  iron = 0x384350,
  gold = 0xc88939,
  leaf = 0x246962;
const tau = Math.PI * 2;

function meshFrom(scene, name, a, mat, shadow = true) {
  const mesh = new T.Mesh(a.geometry(), mat);
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Only the tower receives this shader. Fold its four identical corners into
// one quadrant, then use the nearest lantern on each level for light spill.
function postMaterial(w, wood) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: wood ? 0.84 : 0.425,
    metalness: wood ? 0 : 0.48,
  });
  m.customProgramCacheKey = () => (wood ? 'timber-grain' : 'brass-spill');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = w.lampPower;
    sh.uniforms.uWet = w.wet;
    sh.uniforms.uGrain = { value: w.textures.bark.map };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 timber, rawNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntimber=position; rawNormal=normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 timber,rawNormal;uniform float uGlow,uWet;uniform sampler2D uGrain;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${
          wood
            ? `
          vec3 n=abs(rawNormal);
          vec2 woodUV=n.y>.68?timber.zx:vec2(n.x>n.z?timber.z:timber.x,timber.y);
          float grain=texture2D(uGrain,woodUV*vec2(.987,.19)).r;
          diffuseColor.rgb*=(.61+min(.87,grain*2.73))*(1.-.14*uWet);
        `
            : ''
        }
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor*=(1.-.39*uWet);
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec2 offset=timber.xz+vec2(0.,280.);
        vec2 q=abs(offset);
        if(offset.x*offset.y<0.) q=q.yx;
        float tier=timber.y;
        vec3 d=vec3(q,tier)-(tier>22.37?vec3(6.624,6.717,28.345):tier>11.14?vec3(6.1,6.951,16.4):vec3(6.1,7.067,5.88));
        float radius2=dot(d,d);
        float candle=6.4/(1.+radius2*.75)*(1.-smoothstep(18.,49.,radius2));
        totalEmissiveRadiance+=uGlow*vec3(1.,.397,.099)*candle*(diffuseColor.rgb+vec3(.046));
      `,
      );
  };
  w.sunfield.receive(m);
  return m;
}

function standard(w) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const gold = '#ffcd72';
  const red = '#a72b1e';
  ctx.fillStyle = red;
  ctx.fillRect(0, 0, 256, 688);
  ctx.beginPath();
  ctx.moveTo(0, 675);
  ctx.lineTo(256, 675);
  ctx.lineTo(256, 760);
  ctx.lineTo(128, 687);
  ctx.lineTo(0, 760);
  ctx.fill();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 6;
  for (const k of [-1, 1]) {
    for (const n of [98, 116]) {
      ctx.beginPath();
      ctx.moveTo(128 + n * k, 0);
      ctx.lineTo(128 + n * k, 602 + (n - 96) * 3);
      ctx.lineTo(128, 545 + (n - 96) * 3);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#0b302f';
  ctx.fillRect(0, 0, 256, 122);
  ctx.fillStyle = gold;
  ctx.fillRect(0, 115, 256, 6);
  ctx.textAlign = 'center';
  ctx.font = 'bold 67px Georgia,serif';
  ctx.fillText('IV', 128, 82);
  ctx.save();
  ctx.translate(128, 303);
  for (let i = 0; i < 2; i++) {
    ctx.scale(-1, 1);
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      const y = j * 31;
      ctx.moveTo(8, 19 + y);
      ctx.lineTo(68 - j * 5, y - 54);
      ctx.lineTo(81 - j * 6, y - 99);
      ctx.lineTo(11, y - 22);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillRect(-4, -78, 8, 259);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-13, -13, 26, 26);
  ctx.restore();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({
    map: texture,
    side: T.DoubleSide,
    roughness: 0.93,
    alphaTest: 0.45,
    emissiveMap: texture,
    emissive: new T.Color(0.19, 0.123, 0.041),
  });
  mat.customProgramCacheKey = () => 'corps-streamer';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.clock = w.uniformsTime;
    sh.uniforms.squall = w.wet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float clock,squall;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float h=1.-uv.y;
      float phase=clock*2.14-h*6.+instanceMatrix[3].x;
      transformed.z+=.12*cos(uv.x*13.)+h*(.26+(.4+.28*squall)*sin(phase));
      transformed.x+=h*h*(.32+.325*sin(phase*.66));
      transformed.y+=h*h*.09*(1.+sin(phase*1.7));
    `,
      );
  };
  const cloth = new T.PlaneGeometry(2.14, 6.96, 9, 14);
  cloth.translate(0, -3.48, 0);
  const m = new T.InstancedMesh(cloth, mat, 4);
  const transform = new T.Matrix4();
  for (let i = 0; i < 4; i++) {
    const a = i * tau * 0.25;
    transform.makeRotationY(a).setPosition(Math.sin(a) * 7.37, 25.96, postZ + Math.cos(a) * 7.37);
    m.setMatrixAt(i, transform);
  }
  m.computeBoundingSphere();
  m.receiveShadow = true;
  m.name = 'Fourth Wing · four signal pennants';
  w.scene.add(m);
  return m;
}

function point(dx, y, dz, angle = 0) {
  return new T.Vector3(
    Math.cos(angle) * dx + Math.sin(angle) * dz,
    y,
    postZ + Math.cos(angle) * dz - Math.sin(angle) * dx,
  );
}

export function towerPlan() {
  const colliders = [];
  const box = (x, y, z, w, h, d, angle = 0, surface = 'wood') => {
    const m = new Convex(
      point(x, y, z, angle),
      angle,
      boxPlanes(w * 0.5, h * 0.5, d * 0.5),
      Math.hypot(w, h, d) * 0.5,
      { surface },
    );
    colliders.push(m);
    return m;
  };
  const deck = box(0, 26, 0, 14.34, 1.4, 14.34);
  const pylons = [],
    knees = [],
    rails = [];
  for (let i = 0; i < 4; i++) {
    const yaw = i * tau * 0.25;
    const leg = box(6.1, 12.7, 6.1, 1.07, 25.4, 1.07, yaw);
    const base = box(6.1, 1.36, 6.1, 1.86, 2.72, 1.86, yaw, 'stone');
    pylons.push({ leg, base, yaw });
    for (const sign of [-1, 1]) {
      // Leave the lower 15 metres, and all four launch lanes, open.
      const a = point(sign * 6.04, 15.06, 6.1, yaw);
      const b = point(sign * 1.15, 25.41, 6.1, yaw);
      const span = new Capsule(a, b, 0.38, { surface: 'wood' });
      knees.push({ span, sign, yaw });
      colliders.push(span);
      const beam = box(sign * 5.42, 27.65, 6.77, 2.74, 0.18, 0.26, yaw);
      rails.push(beam);
    }
  }
  return { deck, pylons, knees, rails, colliders };
}

// Heavy timber saddle with four open approaches. Every long diagonal and
// the solid upper rails use the same endpoints for meshes and grapples.
export class Outpost {
  constructor(w) {
    const plan = (this.plan = towerPlan());
    for (const col of plan.colliders) w.col.add(col);
    const timbers = new Masonry(),
      fittings = new Masonry(),
      light = new Masonry(),
      framing = new Masonry();
    const rng = mulberry32(8491);
    const drum = new T.CylinderGeometry(1, 1, 1, 12);
    const torus = new T.TorusGeometry(1, 0.12, 6, 16);
    const peak = new T.CylinderGeometry(0.18, 1, 1, 4);
    const mat = postMaterial(w, true);
    const trim = postMaterial(w, false);
    this.halo = lampGlow(w, 12, 0);
    this.halo.name = 'Fourth Wing · lamp halos';
    let lampCount = 0;
    const glass = new T.MeshBasicMaterial({ vertexColors: true });
    const parts = [timbers, fittings, light, framing];
    for (const b of parts) b.basis(0, postZ, 0);
    timbers.box(0, 25.93, 0, 14.25, 1.26, 14.25, oak);
    for (let i = 0; i < 32; i++) {
      const z = (i - 15.5) * 0.443;
      const at = -3.45 + rng() * 7.26;
      for (const [lo, hi] of [
        [-7.12, at],
        [at, 7.12],
      ]) {
        framing.box(
          (hi + lo) * 0.5,
          26.61,
          z,
          hi - lo - 0.019,
          0.18,
          0.426,
          [0x88543b, 0xa16a41, 0xad7854, 0x885d42, 0x946647][Math.floor(rng() * 5)],
        );
      }
    }
    for (let i = -3; i <= 3; i++) {
      timbers.box(i * 2, 25.16, 0, 0.43, 0.64, 14.57, wood);
      timbers.box(0, 24.78, i * 2, 14.57, 0.41, 0.58, oak);
    }
    for (const { yaw } of plan.pylons) {
      for (const b of parts) b.basis(0, postZ, yaw);
      const x = 6.1,
        z = 6.1;
      timbers.box(x, 13.98, z, 1.07, 22.84, 1.07, wood);
      timbers.box(x, 1.35, z, 1.86, 2.7, 1.86, 0x7c756a);
      for (const y of [0.37, 1.03, 1.66, 2.34]) {
        framing.box(
          x,
          y,
          z,
          1.93,
          0.582,
          1.93,
          [0x86887b, 0x948575, 0x90826e, 0x958975][Math.floor(rng() * 4)],
        );
      }
      timbers.box(x, 2.71, z, 2.08, 0.31, 2.08, 0xb7a486);
      timbers.box(x, 0.219, z, 2.16, 0.44, 2.16, 0x514742);
      for (const y of [3.17, 5.1, 13.6, 15.17, 22.03, 24.42]) {
        fittings.box(x, y, z, 1.19, 0.513, 1.19, iron);
        fittings.box(x, y, z, 1.207, 0.083, 1.207, gold);
        for (const side of [-1, 1])
          fittings.box(x + 0.4 * side, y, z + 0.637, 0.128, 0.128, 0.116, cord, 0, 0.785);
      }
      for (const d of [-0.31, 0.34]) framing.box(x + d, 13.6, z + 0.547, 0.044, 21, 0.03, oak);
      timbers.box(0, 26.06, 7.07, 14.63, 1.06, 0.325, navy);
      timbers.box(0, 25.55, 7.136, 14.8, 0.19, 0.4, leaf);
      fittings.box(0, 26.517, 7.134, 14.87, 0.158, 0.354, gold);
      fittings.box(0, 25.64, 7.361, 14.91, 0.062, 0.052, gold);
      for (let j = -3; j <= 3; j++) fittings.box(j * 2.08, 26.04, 7.255, 0.421, 0.731, 0.223, iron);
      for (const sign of [-1, 1]) {
        const a = sign * 5.42;
        timbers.box(a, 27.65, 6.77, 2.74, 0.18, 0.26, oak);
        framing.box(a, 27.755, 6.77, 2.77, 0.052, 0.21, cord);
        for (const t of [-1, 0, 1]) {
          const at = a + t * 1.253;
          timbers.box(at, 27.135, 6.77, 0.184, 1.21, 0.189, navy);
          fittings.box(at, 27.61, 6.77, 0.232, 0.174, 0.312, gold);
        }
        framing.box(a, 27.118, 6.77, 2.61, 0.056, 0.071, cord);
        fittings.box(sign * 1.16, 25.93, 7.397, 0.093, 0.413, 0.276, gold);
        // Cross-braces converge into a corbel below each streamer.
        const x0 = sign * 6.04,
          x1 = sign * 1.15,
          y0 = 15.06,
          y1 = 25.41;
        const L = Math.hypot(x1 - x0, y1 - y0),
          rot = Math.atan2(x0 - x1, y1 - y0);
        timbers.box((x0 + x1) * 0.5, (y0 + y1) * 0.5, 6.1, 0.73, L, 0.757, wood, 0, rot);
        for (const k of [0.13, 0.69, 0.915]) {
          const u = x0 + (x1 - x0) * k,
            v = y0 + (y1 - y0) * k;
          fittings.box(u, v, z, 0.789, 0.454, 0.819, iron, 0, rot);
          fittings.box(u, v, z + 0.43, 0.224, 0.229, 0.085, gold, 0, rot);
        }
        framing.box(sign * 4.35, 22.43, z - 0.14, 3.42, 0.22, 0.235, oak);
      }
      // Gas lanterns at the upper rail and on the ground approaches.
      for (const [u, v, off] of [
        [6.624, 28.345, 6.717],
        [6.1, 5.88, 7.067],
        [6.1, 16.4, 6.951],
      ]) {
        const x = u,
          y = v,
          z = off;
        this.halo.setMatrixAt(lampCount++, new T.Matrix4().setPosition(point(x, y, z, yaw)));
        fittings.box(x, y + 0.56, z, 0.96, 0.147, 0.96, navy);
        fittings.piece(peak, x, y + 0.84, z, 0.742, 0.49, 0.742, iron);
        fittings.box(x, y - 0.487, z, 0.828, 0.14, 0.838, iron);
        light.piece(drum, x, y + 0.033, z, 0.313, 0.933, 0.313, 0xffbc63);
        for (const i of [-1, 1]) {
          fittings.box(x + 0.319 * i, y, z, 0.058, 1.101, 0.057, navy);
          fittings.box(x, y, z + 0.314 * i, 0.061, 1.017, 0.06, navy);
        }
        if (v < 26) timbers.box(x, y + 0.561, 6.73, 0.249, 0.23, 1.57, wood);
      }
      // Blue-grey launch strips point toward the free edge of each deck.
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          framing.box(side * (1.2 + 0.42 * n), 26.722, 6.471, 0.188, 0.03, 0.902, n === 2 ? gold : cord);
        }
      }
      // Counterweight wheels sit below the floor, with the linkage protected by the cap.
      fittings.piece(torus, 3.86, 25.14, 7.289, 0.903, 0.903, 0.903, gold);
      fittings.piece(drum, 3.86, 25.14, 7.235, 0.742, 0.28, 0.742, navy, Math.PI * 0.5);
      fittings.piece(drum, 3.86, 25.14, 7.422, 0.289, 0.145, 0.289, gold, Math.PI * 0.5);
      for (let j = 0; j < 8; j++)
        fittings.box(3.86, 25.14, 7.422, 0.16, 1.773, 0.083, iron, 0, (j * Math.PI) / 4);
    }

    this.halo.computeBoundingSphere();
    this.halo.boundingSphere.radius += 4;
    this.halo.visible = false;
    w.scene.add(this.halo);
    this.lamps = meshFrom(w.scene, 'Fourth Wing · lamp housings', light, glass, false);
    this.frame = meshFrom(w.scene, 'Fourth Wing · overhead truss', timbers, mat);
    this.dais = meshFrom(w.scene, 'Fourth Wing · timber decking', framing, mat);
    this.hardware = meshFrom(w.scene, 'Fourth Wing · brasswork', fittings, trim);
    this.standard = standard(w);
    drum.dispose();
    peak.dispose();
    torus.dispose();
    w.addDepot(new T.Vector3(-3.5, deckY, postZ - 2), 'CANOPY OUTPOST');
    w.forestSpawn = new T.Vector3(3, deckY + 1.5, postZ + 2);
  }
  update(eye, w, range) {
    const x = eye.x,
      y = eye.y - 18,
      z = eye.z - postZ;
    const d = x * x + y * y + z * z;
    this.lamps.material.color.setRGB(1.15 + 1.71 * w.lampPower.value, 1 + 0.585 * w.lampPower.value, 0.94);
    this.halo.visible = w.lampPower.value > 0.24 && d < 40500;
    this.dais.visible = d < range * range * 2;
    this.hardware.visible = d < range * range * 3.62;
  }
}
