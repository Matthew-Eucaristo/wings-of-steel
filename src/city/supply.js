import * as T from 'three';
import { Masonry } from '../district.js';
import { capeTexture } from '../textures.js';

const bronze = 0xc59044,
  gold = 0xffd783,
  iron = 0x29343c,
  teal = 0x196562;
const steel = 0x889698,
  blue = 0x304761,
  leather = 0x60432b;
const timber = [0x97603c, 0x815538, 0xb07848, 0x996b4c];

// Five shipping boxes, replacement blades, six gas cylinders and a charged
// pressure gauge. Only the closest view needs straps, welds and valve wheels.
function stores(w) {
  const core = new Masonry(),
    detail = new Masonry();
  const cylinder = new T.CylinderGeometry(1, 1, 1, 12);
  const band = new T.TorusGeometry(1, 0.13, 5, 12);
  const head = new T.SphereGeometry(1, 10, 4);
  for (let i = 0; i < 5; i++) {
    const x = (i % 3) * 1.49 - 1.49,
      y = 0.55 + Math.floor(i / 3) * 1.095,
      z = i < 3 ? 0 : 0.1;
    core.box(x, y, z, 1.415, 1.08, 1, timber[i % 4]);
    for (const sign of [-1, 1]) {
      core.box(x, y + sign * 0.45, z, 1.426, 0.151, 1.071, leather);
      core.box(x + sign * 0.569, y, z, 0.118, 1.09, 1.111, iron);
      for (const k of [-1, 1]) {
        for (const b of [-1, 1])
          detail.box(x + sign * 0.569, y + b * 0.459, z + k * 0.566, 0.154, 0.128, 0.026, bronze);
      }
      detail.box(x + sign * 0.717, y, z, 0.04, 0.225, 0.48, iron);
      detail.box(x + sign * 0.74, y, z, 0.042, 0.078, 0.281, bronze);
    }
    for (const k of [-1, 1]) {
      detail.box(x, y, z + k * 0.532, 1.15, 0.127, 0.064, 0xa76e42, 0, k * 0.61);
      for (const b of [-1, 0, 1]) detail.box(x, y + b * 0.21, z + k * 0.507, 1.29, 0.013, 0.011, leather);
      core.box(x, y, z + k * 0.583, 0.57, 0.55, 0.051, i === 4 ? 0x93432e : teal);
      detail.box(x, y, z + k * 0.612, 0.34, 0.088, 0.022, 0xffdfa4);
      detail.box(x, y, z + k * 0.612, 0.092, 0.35, 0.021, 0xffdfa4);
    }
  }
  core.box(-0.55, 0.087, 1.12, 3.41, 0.174, 0.71, iron);
  for (let i = 0; i < 6; i++) {
    const x = -1.861 + 0.53 * i,
      z = 1.14;
    core.piece(cylinder, x, 0.738, z, 0.216, 1.17, 0.216, i % 2 ? steel : blue);
    detail.piece(head, x, 1.298, z, 0.21, 0.17, 0.21, steel);
    for (const y of [0.236, 0.439, 1.21]) {
      detail.piece(cylinder, x, y, z, 0.226, 0.077, 0.226, y === 0.439 ? gold : iron);
    }
    detail.piece(cylinder, x, 1.493, z, 0.078, 0.192, 0.078, bronze);
    detail.piece(band, x, 1.6, z, 0.131, 0.131, 0.131, 0xe24932, Math.PI / 2);
    core.box(x, 0.9, z + 0.212, 0.198, 0.235, 0.034, teal);
    detail.box(x, 0.908, z + 0.232, 0.115, 0.121, 0.025, gold, 0, 0.785);
  }
  for (const s of [-1, 1]) {
    core.box(-0.55, 0.715, 1.14 + s * 0.286, 3.42, 0.118, 0.06, iron);
    detail.box(-0.55, 0.716, 1.14 + s * 0.323, 3.44, 0.02, 0.018, gold);
    core.box(-0.55 + s * 1.636, 0.477, 1.14, 0.117, 0.741, 0.594, bronze);
  }
  core.box(1.744, 1.42, 0, 0.47, 0.67, 0.723, blue);
  for (let i = 0; i < 5; i++) {
    const x = 1.54 + i * 0.093;
    detail.box(x, 1.844, 0, 0.052, 0.62, 0.56, steel, 0, 0.06);
    detail.box(x, 2.139, 0, 0.043, 0.117, 0.564, 0xe0c697);
  }
  core.piece(cylinder, 2.5, 4.51, -0.5, 0.086, 9.02, 0.086, iron);
  for (const y of [0.2, 1.72, 6.7, 7.84, 8.92]) core.piece(cylinder, 2.5, y, -0.5, 0.141, 0.119, 0.141, bronze);
  core.piece(head, 2.5, 9.18, -0.5, 0.16, 0.2, 0.16, gold);
  detail.box(2.5, 0.171, -0.5, 0.49, 0.342, 0.49, iron);
  detail.box(2.5, 0.782, -0.5, 0.15, 0.08, 0.18, bronze);
  detail.piece(cylinder, -0.57, 0.803, 1.512, 0.267, 0.081, 0.267, bronze, Math.PI * 0.5);
  detail.piece(cylinder, -0.57, 0.803, 1.568, 0.216, 0.05, 0.216, 0xffeca3, Math.PI * 0.5);
  detail.box(-0.61, 0.873, 1.61, 0.023, 0.191, 0.02, iron, 0, 0.54);
  detail.box(-0.57, 0.793, 1.61, 0.063, 0.063, 0.023, 0xa33227);
  // A caged service light above the regulator, just over eye level.
  core.box(-0.55, 2.13, 0.72, 0.083, 0.13, 0.495, iron);
  core.box(-0.55, 2.111, 1.02, 0.334, 0.091, 0.302, bronze);
  core.box(-0.55, 1.987, 1.02, 0.227, 0.18, 0.198, 0xffeba5);
  core.box(-0.55, 1.88, 1.02, 0.29, 0.06, 0.241, iron);
  for (const s of [-1, 1]) detail.box(-0.55 + s * 0.099, 1.994, 1.123, 0.022, 0.22, 0.033, bronze);
  cylinder.dispose();
  head.dispose();
  band.dispose();
  const cloth = new T.PlaneGeometry(3.2, 2, 14, 6).translate(1.6, 0, 0);
  const rigid = core.geometry(),
    welds = detail.geometry();
  const all = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.28 });
  all.customProgramCacheKey = () => 'gas-service-light';
  all.onBeforeCompile = (sh) => {
    sh.uniforms.uService = w.lampPower;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float lit;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 d=position-vec3(-.55,1.95,1.15);
        lit=1.72/(.66+dot(d,d));
      `,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uService;varying float lit;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += (diffuseColor.rgb+.044)*lit*mix(vec3(.023),vec3(.81,.69,.34),uService);
      `,
      );
  };
  return { cloth, rigid, welds, all };
}
function pennant(time) {
  const m = new T.MeshStandardMaterial({ map: capeTexture(), side: T.DoubleSide, roughness: 0.9 });
  m.customProgramCacheKey = () => 'depot-flag-v2';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float k=position.x/3.2;
        float w=position.x*2.2-uTime*5.2+modelMatrix[3].x;
        transformed.z+=(.34*sin(w)+.09*sin(position.y*3.+w*1.3))*k;
        transformed.y+=(.13*sin(w*.57)+.04*cos(w*2.1)-.11)*k;
        transformed.x-=.079*sin(w*2.)*k;`,
      );
  };
  return m;
}

const beacon = (time) =>
  new T.ShaderMaterial({
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { uTime: time },
    vertexShader: `varying vec2 band;varying float dist;
    void main(){
      band=uv;
      vec4 mv=modelViewMatrix*vec4(position,1.);
      dist=-mv.z;
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader: `varying vec2 band;varying float dist;uniform float uTime;
    void main(){
      float k=1.-band.y;
      float a=k*k*(.29+.095*sin(3.*uTime+band.y*20.))*smoothstep(6.,32.,dist);
      gl_FragColor=vec4(vec3(.28,.99,.68)*a,a);
    }`,
  });
const yardMark = () => {
  const m = new Masonry();
  for (let i = 0; i < 4; i++) {
    m.basis(0, 0, i * Math.PI * 0.5);
    m.box(0, 0, 3.82, 1.23, 0.012, 0.055, 0x7dffb0);
    for (let k of [-1, 1]) {
      m.box(k * 0.262, 0, 3.32, 0.676, 0.016, 0.117, 0x97faba, 0, 0);
      m.box(k * 0.397, 0, 3.603, 0.316, 0.016, 0.043, 0xffe589);
    }
    m.box(0, 0, 3.32, 0.135, 0.018, 0.578, 0x97faba);
  }
  return m.geometry();
};

export function supplyDepot(w, pos, name) {
  const group = new T.Group();
  group.name = name;
  group.position.copy(pos);
  const kit = (w.stores ??= {
    ...stores(w),
    signal: pennant(w.uniformsTime),
    mark: yardMark(),
    light: new T.MeshBasicMaterial({ vertexColors: true }),
    beam: beacon(w.uniformsTime),
    beamGeo: new T.CylinderGeometry(0.92, 1.48, 54, 16, 1, true),
    rim: new T.RingGeometry(3.85, 3.947, 64),
    rimLight: new T.MeshBasicMaterial({
      color: 0x69ffb4,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  });
  const core = new T.Mesh(kit.rigid, kit.all);
  const welds = new T.Mesh(kit.welds, kit.all);
  core.castShadow = core.receiveShadow = welds.receiveShadow = true;
  const flag = new T.Mesh(kit.cloth, kit.signal);
  flag.position.set(2.5, 7.8, -0.5);
  const beam = new T.Mesh(kit.beamGeo, kit.beam);
  beam.position.set(0, 27, 0);
  const ring = new T.Mesh(kit.rim, kit.rimLight);
  const mark = new T.Mesh(kit.mark, kit.light);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.053;
  mark.position.y = 0.083;
  group.add(core, welds, beam, flag, ring, mark);
  w.scene.add(group);
  w.depots.push({ pos: pos.clone(), name, radius: 6.5, group, ring, welds, mark });
}
