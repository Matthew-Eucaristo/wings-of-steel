import { geology } from './textures.js';
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { CITY, WATERWORKS, AIRYARD, SPIRE } from './field.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const tau = Math.PI * 2;

// A periodic spline wraps the strip across north. Coherent changes in
// profile give each valley a watershed instead of radial lines of noise.
function signal(random, count) {
  const keys = Float64Array.from({ length: count }, () => random() * 2 - 1);
  return (t) => {
    const q = (t - Math.floor(t)) * count,
      j = Math.floor(q),
      k = q - j;
    return lerp(keys[j % count], keys[(j + 1) % count], k * k * (3 - 2 * k));
  };
}

// Support function of the convex hull of all playable discs, plus room
// for combat overshoot, the railway and the neighbouring Aster foothills.
function limit(x, z) {
  return Math.max(...[CITY, AIRYARD, WATERWORKS, SPIRE].map((s) => s.radius + s.x * x + s.z * z));
}
export function ridge(layer) {
  const random = mulberry32(32027 + layer);
  const N = layer ? 536 : 624,
    H = layer ? 15 : 17;
  const pos = new Float32Array(N * H * 3),
    colors = new Float32Array(pos.length);
  const indices = new Uint16Array(N * (H - 1) * 6);
  const [valley, range, spur, spine, gully, chip, foot, shift] = [5, 13, 31, 52, 117, 248, 17, 7].map((n) =>
    signal(random, n),
  );
  const snow = new THREE.Color(0xfff5e6);
  const stone = new THREE.Color(layer ? 0x696c83 : 0x575668);
  const shale = new THREE.Color(layer ? 0x514f68 : 0x625754);
  const moss = new THREE.Color(layer ? 0x576675 : 0x414f42);
  const clearing = new THREE.Color(0x979556);
  const c = new THREE.Color();
  let k = 0;
  for (let i = 0; i < N; i++) {
    const t = i / N,
      a = t * tau,
      x = Math.sin(a),
      z = Math.cos(a);
    const base = layer ? 1280 + 110 * shift(t) : limit(x, z) + 116 + Math.max(0, x) * 70 + 29 * foot(t);
    const breadth = layer ? 970 : 545;
    // Central massif broken by two low saddles. Amplitude is independent
    // of the start radius to leave open views over the outlying districts.
    const rise = clamp(0.47 + valley(t) * 0.19 + range(t) * 0.24 + spur(t) * 0.097, 0.11, 1);
    const height = layer ? 220 + rise * 576 : 70 + rise * 213;
    for (let j = 0; j < H; j++) {
      const v = j / (H - 1);
      const q = t + (1 - v) * (0.011 * shift(t) + 0.009 * Math.sin(12 * tau * t + v * 4));
      const channel = 0.4 * spur(q) + 0.38 * spine(q) + 0.2 * gully(q) + 0.09 * chip(q);
      const border = Math.pow(1 - Math.abs(1 - v * 2), 0.74);
      const r = base + v * breadth + border * foot(t) * 28;
      const crest = 0.23 * spine(t) + 0.15 * gully(t) + 0.045 * chip(t);
      const flanks = v * (1 + 0.44 * channel + 0.19 * crest) + border * (0.32 * channel + 0.07 * foot(q));
      const y = j === 0 ? -22 : -14 + height * flanks + (random() - 0.5) * (layer ? 15 : 7);
      const n = (i * H + j) * 3;
      pos[n] = x * r;
      pos[n + 1] = y;
      pos[n + 2] = z * r;
      const field = smoothstep(foot(q) * 0.52 + channel * 1.7, -0.1, 0.87);
      c.copy(moss).lerp(clearing, field * 0.76);
      c.lerp(shale, smoothstep(y + channel * 45, 42, 124)).lerp(stone, smoothstep(y, 123, 261));
      const snowline = layer ? 377 : 254;
      c.lerp(snow, smoothstep(y - snowline + channel * 154 + random() * 65, -34, 47) * 0.9);
      c.multiplyScalar((0.72 + 0.12 * random()) * (1 + 0.47 * channel));
      c.toArray(colors, n);
      if (!j) continue;
      const l = i * H + j,
        m = ((i + 1) % N) * H + j;
      // The interval rises away from the viewer. Alternate diagonals to
      // avoid a comb of identical highlights on the dawn-facing slopes.
      if ((i + j) % 2) indices.set([l - 1, l, m, m, m - 1, l - 1], k);
      else indices.set([l - 1, l, m - 1, m - 1, l, m], k);
      k += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

// Only the two outer ridges use the extended haze range. The playable
// fields and local foothills retain the same visibility as the actors.
export function alpineMaterial(w) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false });
  mat.name = 'Slate, alpine meadow and snow';
  w.mtnHazeC = { value: new THREE.Color(0.48, 0.53, 0.62) };
  w.mtnHazeK = { value: 0.43 };
  w.mtnDetail = geology();
  mat.customProgramCacheKey = () => 'alpine-haze-v1';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uHazeC: w.mtnHazeC,
      uHazeK: w.mtnHazeK,
      uDetail: { value: w.mtnDetail },
      uWeather: w.overcast,
      uNight: w.moonlight,
      uRockSun: { value: w.sunDir },
      uWind: w.skyOffset,
      uValleyFog: { value: w.scene.fog.color },
    });
    const varying = 'varying vec3 vRangePos, vRangeNormal;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + varying).replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
     vRangePos=(modelMatrix*vec4(transformed,1.)).xyz;
     vRangeNormal=mat3(modelMatrix)*normal;`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
     ${varying}
     uniform vec3 uHazeC, uRockSun, uValleyFog;
     uniform float uHazeK, uWind, uNight, uWeather;
     uniform sampler2D uDetail;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec3 pRange=vRangePos;
     vec3 nRange=normalize(vRangeNormal);
     vec2 plane=pRange.xz;
     float altitude=pRange.y;
     // One projection over the valley floor, one over each cliff plane.
     vec3 wa=abs(nRange);wa*=wa;wa/=max(.001,wa.x+wa.y+wa.z);
     vec3 bed=texture2D(uDetail,plane/262.).rgb;
     vec2 slant=pRange.xz*vec2(.00257,.0036);
     vec2 fold=vec2(altitude*.0042+bed.z*.065,bed.y*.083);
     vec3 strata=bed*wa.y
       +texture2D(uDetail,slant.yy*vec2(.13,1.)+fold).rgb*wa.x
       +texture2D(uDetail,slant.xx*vec2(-.21,1.)+fold).rgb*wa.z;
     float frost=altitude+strata.r*140.+bed.g*98.+(nRange.y-.65)*240.;
     float snow=smoothstep(422.,470.,frost);
     float ridge=mix(1.,.39+1.04*strata.r+.38*strata.b,smoothstep(0.,44.,altitude));
     float strataShadow=.69+.52*smoothstep(.17,.76,strata.b);
     vec3 flint=mix(diffuseColor.rgb,vec3(.124,.105,.11),.57*(1.-smoothstep(.1,.84,nRange.y)));
     vec3 moraine=mix(flint,vec3(.055,.115,.074),.62*(1.-smoothstep(53.,124.,altitude+bed.g*36.)));
     diffuseColor.rgb=mix(moraine*strataShadow,diffuse*vec3(.84,.916,.98),snow);
     diffuseColor.rgb*=ridge;
     float cover=texture2D(uDetail,plane/1770.+vec2(uWind,.145)).g;
     diffuseColor.rgb*=mix(.53,1.16,smoothstep(.28,.62,cover));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
     vec3 trail=pRange-cameraPosition;
     float km=length(trail)*.001;
     float layers=smoothstep(.40,2.03,km);
     float low=1.-smoothstep(-10.,175.+103.*uWeather,altitude+31.*(bed.g-.5));
     float forwardGlow=pow(max(0.,dot(normalize(trail),uRockSun)),5.)*(1.-uNight)*(1.-uWeather);
     float scatter=clamp(uHazeK*(.48+layers*.87)+low*.32+.18*forwardGlow,.13,.905);
     vec3 haze=mix(uHazeC*vec3(.64,.74,.91),uValleyFog,low*.94);
     haze+=vec3(.42,.22,.082)*forwardGlow;
     outgoingLight=mix(outgoingLight*.87,haze,scatter);
     #include <opaque_fragment>`,
      );
  };
  return mat;
}

// The mountain feet and treeline are in the middle distance. Extinction
// still responds to the actual view range and storm settings; the warmer
// foreground fog falls away where the material meets the elevated ridge.
export function foothillHaze(material, rock) {
  material.customProgramCacheKey = () => (rock ? 'valley-basalt-v1' : 'valley-wood-v1');
  material.onBeforeCompile = (sh) => {
    if (rock) {
      sh.uniforms.uRock = { value: geology() };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCrag;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCrag=transformed;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uRock; varying vec3 vCrag;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
         vec3 tRock=texture2D(uRock,(vCrag.xz+vCrag.y*vec2(.196,-.53))/115.).rgb;
         vec3 cuts=texture2D(uRock,vCrag.xz/43.).rgb;
         float forest=smoothstep(.32,.66,.64*tRock.g+.36*cuts.g);
         float erosion=.48+.43*tRock.r+.51*tRock.b+cuts.r*.21;
         float facet=smoothstep(.46,.91,abs(normalize(cross(dFdx(vCrag),dFdy(vCrag))).y));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.019,.061,.04),forest*facet*.86);
         diffuseColor.rgb*=erosion*mix(.73,1.18,facet);`,
        );
    }
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `
      #ifdef USE_FOG
      float airDepth=fogDensity*vFogDepth;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*vec3(.83,.91,1.04),
                           1.-exp(-.39*airDepth*airDepth));
      #endif`,
    );
  };
  return material;
}
