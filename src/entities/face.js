// Cross sections in millimetres, from the chin to the crown. The chin sits
// in front of the neck joint. The last column controls the width across the
// front of the cheek, independently of the outline in profile.
import * as T from 'three';

const sections = [
  [-7, 0.15, 44, 45, 0],
  [-5, 12, 25, 59, 1],
  [0, 22, 0, 69, 2],
  [6, 33, -29, 73, 3],
  [15, 47, -49, 75, 5],
  [26, 59, -63, 77, 7],
  [34, 66, -72, 80, 9],
  [40, 70, -77, 80.8, 10],
  [50, 76, -82, 82.9, 11],
  [64, 82, -87, 86, 12],
  [76, 86, -92, 89, 10],
  [90, 88, -95, 89, 7],
  [99, 89, -96, 89, 6],
  [110, 90, -97, 91, 7],
  [123, 90, -97, 92, 5],
  [139, 89, -95, 91, 4],
  [152, 86, -92, 86, 4],
  [168, 80, -86, 78, 4],
  [182, 68, -75, 66, 3],
  [195, 49, -55, 46, 2],
  [204, 26, -31, 24, 0],
  [208, 0.3, -3, -2, 0],
];
function section(y) {
  let i = 1;
  while (i < sections.length - 1 && sections[i][0] < y) i++;
  const a = sections[i - 1],
    b = sections[i],
    t = T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return {
    w: T.MathUtils.lerp(a[1], b[1], t),
    back: T.MathUtils.lerp(a[2], b[2], t),
    front: T.MathUtils.lerp(a[3], b[3], t),
    plane: T.MathUtils.lerp(a[4], b[4], t),
  };
}
const gauss = (x) => Math.exp(-x * x);
function profile(x, y, f, s) {
  const slope = (1 - f) * 0.5;
  let z = s.front + (s.back - s.front) * slope;
  if (f <= 0) return z;
  const side = Math.abs(x),
    u = side / s.w;
  z += s.plane * u * u * f;
  // Smooth bridge and tip, a shallow underside, upper lip, cheekbones,
  // inset orbits and a raised brow. All form part of the same surface.
  const bridge = (7.2 * gauss((y - 81) / 22) + 5.8 * gauss((y - 70) / 16)) * gauss(side / 9.3);
  const tip = 10.7 * gauss((y - 65) / 6.85) * gauss(side / 7.9);
  const wing = 5.2 * gauss((y - 61.6) / 4.1) * gauss((side - 7.8) / 4.1);
  const cheek = 3.8 * gauss((y - 73) / 15) * gauss((side - 42) / 24);
  const brow = 2.1 * gauss((y - 113) / 7) * gauss((side - 34) / 20);
  const socket = -3.2 * gauss((y - 94) / 11.5) * gauss((side - 36) / 19);
  const lip = 1.85 * gauss((y - 36) / 6.6) * gauss(x / 18);
  return z + Math.min(1, f * 3) * (bridge + tip + wing + cheek + brow + socket + lip);
}

export function front(x, y) {
  const s = section(y);
  return profile(x, y, Math.sqrt(Math.max(0, 1 - (x / s.w) ** 2)), s);
}

// Put more samples around the nose and eyes than under the hair. Duplicating
// the two vertices at the seam keeps the UV discontinuity behind the head.
export function sculptFace(light = false) {
  const pos = [],
    uv = [],
    colors = [],
    idx = [];
  const n = light ? 52 : 108;
  const rows = sections.map((s) => s[0]);
  for (let j = light ? 5 : 3; j <= 128; j += light ? 6 : 3) if (!rows.includes(j)) rows.push(j);
  for (const j of [58, 60, 62, 64, 65, 67]) if (!rows.includes(j)) rows.push(j);
  rows.sort((a, b) => a - b);
  for (let j = 0; j < rows.length; j++) {
    const y = rows[j],
      s = section(y);
    for (let k = 0; k <= n; k++) {
      const u = (k / n) * 2 - 1;
      const angle = Math.PI * (0.425 * u + 0.575 * u * u * u);
      const x = s.w * Math.sin(angle),
        f = Math.cos(angle),
        h = Math.abs(x);
      const z = profile(x, y, f, s);
      pos.push(x * 0.001, y * 0.001, z * 0.001);
      uv.push(k / n, (y + 7) / 215);
      const fade = Math.max(0, f);
      const cheek = gauss((y - 72) / 14) * gauss((h - 45) / 19);
      const eye = gauss((y - 93) / 18) * gauss((h - 36) / 24);
      const shadow = gauss((y - 108) / 9) * gauss((h - 37) / 25);
      const nose = gauss(h / 11) * gauss((y - 64) / 10);
      const nostril = gauss((h - 6.3) / 2.35) * gauss((y - 60) / 1.55);
      const lip = gauss(h / 15) * gauss((y - 36) / 6);
      const blush = (cheek * 0.44 + nose * 0.25 + eye * 0.15 + lip * 0.31) * fade;
      const under = gauss((y - 13) / 20) * gauss((z - 16) / 47);
      const shade =
        1 -
        0.28 * under -
        0.18 * (1 - fade) -
        fade * (0.16 * shadow + 0.088 * eye + 0.58 * nostril + 0.11 * gauss((y - 54) / 5) * gauss(h / 13));
      colors.push(shade * (1 + 0.08 * blush), shade * (1 - 0.8 * blush), shade * (1 - 0.57 * blush));
      if (j && k) {
        const d = j * (n + 1) + k,
          a = d - n - 2;
        idx.push(a, a + 1, d, d, d - 1, a);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, data, size] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Both eyes share a single curved patch, lit by the same lamps as the
// face. In its local UV space the pupil moves behind the lids. Closing
// the lids changes the aperture and lash, leaving the iris full size.
function patch() {
  const p = [],
    uv = [],
    idx = [];
  const n = 26,
    m = 17;
  for (const side of [-1, 1]) {
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = (i / n - 0.5) * 61,
          v = (j / m - 0.5) * 40;
        const x = side * 36 + u,
          y = 94 + v;
        const dome = 2.92 * Math.max(0, 1 - (u / 30) ** 2 - (v / 20) ** 2);
        const z = front(x, y) + 1.52 + dome;
        p.push(x * 0.001, y * 0.001, z * 0.001);
        uv.push(x, v);
        if (i && j) {
          const d = p.length / 3 - 1,
            a = d - n - 2;
          idx.push(a, a + 1, d, d, d - 1, a);
        }
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const eyeInk = /* glsl */ `
  vec2 e = vUv;
  float s = sign(e.x);
  float t = (abs(e.x)-36.)/23.5;
  float dome = max(0.,1.-t*t);
  float rounding = pow(dome,.72);
  float tilt = 1.65*t;
  float low = tilt - 8.85*rounding+max(0.,faceAct.w)*2.*dome;
  float high = low + 19.35*rounding*faceAct.z;
  float tail = 1.-smoothstep(.8,1.21,t);
  float thickness = (.73+1.82*rounding+.42*t)*tail;
  float aa = clamp(fwidth(e.y)*.52,.32,1.4);
  float lash = (1.-smoothstep(thickness-aa,thickness+aa,abs(e.y-high+1.)))*smoothstep(-1.08,-.32,t)*tail;
  float under = (1.-smoothstep(0.,1.+aa,abs(e.y-low)))*smoothstep(-.17,.86,t)*tail;
  float crease = .42*(1.-smoothstep(.08,.68+aa,abs(e.y-high-4.37)))*rounding;
  float edge = max(abs(t)-1.,max(low-e.y,e.y-high));
  float sclera = (1.-smoothstep(-aa,aa,edge))*step(abs(t),1.)*smoothstep(.01,.13,faceAct.z);
  float ink = max(crease,max(under,lash));
  float mask = max(ink,sclera);
  if(mask<.03)discard;
  vec2 pupil = e-vec2(34.15*s+faceAct.x,1.12+faceAct.y);
  float r=length(pupil);
  float fiber = 1.+.071*sin(atan(pupil.x,pupil.y)*23.+r*.22);
  vec3 jade=diffuseColor.rgb*(1.06-.081*pupil.y)*fiber;
  jade+=vec3(.14,.12,.045)*smoothstep(3.,10.,r)*clamp(-pupil.y*.12,0.,1.);
  vec3 dark=vec3(.016,.010,.019);
  vec3 deep=mix(dark,jade,smoothstep(4.36-aa,5.63+aa,r)*(1.-smoothstep(8.-aa,10.16+aa,r)));
  vec3 white=vec3(.964,.929,.887)*(1.-.28*pow(abs(t)*.94,4.));
  vec3 tone=mix(deep,white,smoothstep(10.38-aa,10.38+aa,r));
  float shine=(1.-smoothstep(1.38-aa,2.13+aa,length(pupil-vec2(-3.02,4.18))))+
     .59*(1.-smoothstep(.33,.91+aa,length(pupil-vec2(4.14,-4.99))));
  tone*= .65+.35*smoothstep(0.,6.,high-e.y);
  vec3 lineColor=mix(vec3(.16,.061,.05),dark,lash);
  diffuseColor=vec4(mix(tone,lineColor,min(1.,ink/max(.02,sclera))),mask);
  totalEmissiveRadiance+=vec3(1.,.97,.89)*shine*sclera*(1.-ink);
`;
function eyes(model, head, mk) {
  const mat = model.irisMat;
  const act = (model.eyes = new T.Vector4(0, 0, 1, 0));
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.roughness = 0.57;
  mat.metalness = 0;
  mat.transparent = true;
  mat.customProgramCacheKey = () => 'eyes-v1';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.faceAct = { value: act };
    sh.fragmentShader =
      'uniform vec4 faceAct;\n' + sh.fragmentShader.replace('#include <color_fragment>', eyeInk);
  };
  const mesh = mk((eyeShape ??= patch()).clone(), mat, head);
  mesh.castShadow = false;
}

// A narrow patch of the head carries the corners, upper lip, interior
// and lower lip. Sample the same profile as the face at every opening.
function mouth(model, head, mk) {
  const n = 24,
    bands = 13;
  const shades = [
    0xcd8065, 0x98564a, 0x732831, 0x320e17, 0x492026, 0x492026, 0x360f18, 0x250e18, 0x672229, 0x481a24,
    0x762d33, 0xc87560, 0xdc8669,
  ];
  const light = new T.Color(),
    color = [],
    idx = [];
  for (let j = 0; j < bands; j++)
    for (let i = 0; i <= n; i++) {
      light.setHex(shades[j]);
      light.toArray(color, color.length);
      if (i && j) {
        const d = j * (n + 1) + i,
          a = d - n - 2;
        idx.push(a, d, a + 1, a, d - 1, d);
      }
    }
  const tooth = new T.Color(0x492026),
    pearl = new T.Color(0xfff0dd),
    enamel = new T.Color();
  const g = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(color.length), 3);
  g.setAttribute('position', pos);
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 });
  model.ownedMats?.push(mat);
  const mesh = (model.mouthMesh = mk(g, mat, head));
  mesh.castShadow = false;
  let lastA, lastB, lastC;
  model.say = (open = 0, smile = 0, round = 0) => {
    open = T.MathUtils.clamp(open, 0, 1);
    smile = T.MathUtils.clamp(smile, -1, 1);
    round = T.MathUtils.clamp(round, 0, 1);
    if (open === lastA && smile === lastB && round === lastC) return;
    lastA = open;
    lastB = smile;
    lastC = round;
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * 2;
      const x = u * (17.4 + 4.6 * smile - 3.9 * round + 1.4 * open);
      const weight = Math.max(0.01, 1 - u * u);
      const edge = Math.sqrt(weight);
      const mid = 36.4 + smile * (5.9 * u * u - 1.44) - 2.08 * open * weight;
      const spread = (0.6 + 5.44 * open) * Math.pow(weight, 0.69 + round * 0.51);
      const bow = gauss((Math.abs(u) - 0.33) / 0.24);
      const reveal =
        T.MathUtils.smoothstep(open, 0.18, 0.66) *
        (1 - T.MathUtils.smoothstep(Math.abs(u), 0.5, 0.78)) *
        (1 - 0.63 * round);
      enamel.copy(tooth).lerp(pearl, 0.67 * reveal);
      for (let j = 0; j < bands; j++) {
        const row = (n + 1) * j + i;
        let delta = 0;
        if (j < 4)
          delta =
            spread + edge * (j === 0 ? 2.42 + 0.89 * bow : j === 1 ? 1.28 + 0.44 * bow : j === 2 ? 0.48 : 0);
        else if (j < 9) {
          delta = spread * (j === 4 ? 0.94 : j === 5 ? 0.68 : j === 6 ? 0.61 : j === 7 ? 0.03 : -0.72);
          if (j === 4 || j === 5) g.attributes.color.setXYZ(row, enamel.r, enamel.g, enamel.b);
        } else delta = -spread - edge * (j === 9 ? 0 : j === 10 ? 0.61 : j === 11 ? 1.9 : 2.67);
        const y = mid + delta;
        const z = front(x, y) + 0.66 + edge * (j === 0 || j === 12 ? 0.14 : j >= 3 && j <= 9 ? 0.65 : 1.21);
        pos.setXYZ((n + 1) * j + i, x * 0.001, y * 0.001, z * 0.001);
      }
    }
    g.attributes.color.needsUpdate = true;
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
  model.say();
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.036, 0.08), 0.032);
}

const blank = [];
let eyeShape;
export function face(model, head, mk) {
  const mat = model.skinMat.clone();
  mat.vertexColors = true;
  mat.color = model.skinMat.color;
  model.ownedMats?.push(mat);
  // Keep geometry ownership local, including WebGL disposal. Sampling
  // thousands of radial profiles is only necessary once per level of detail.
  const detail = Number(!model.lightweight);
  const template = (blank[detail] ??= sculptFace(model.lightweight));
  mk(template.clone(), mat, head);
  eyes(model, head, mk);
  mouth(model, head, mk);
}
