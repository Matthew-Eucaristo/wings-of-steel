// Local coordinates follow the face: positive Z is forward, +Y is up.
// The lip and tooth rows share a hinge. Only the soft tissue behind them
// stretches when the joint opens. All face details use three shared passes.
import * as THREE from 'three';
import { clamp, damp, mulberry32 } from '../util.js';

const accent = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.59 });
const fire = new THREE.MeshStandardMaterial({
  color: 0xffc463,
  emissive: 0xff610a,
  emissiveIntensity: 2.2,
  roughness: 0.21,
});
const ember = new THREE.MeshStandardMaterial({
  color: 0xff6f35,
  emissive: 0xff2105,
  emissiveIntensity: 2.55,
  roughness: 0.17,
});
const ink = 0x170d13,
  hollow = 0x241318,
  soot = 0x372226;
export const faceMaterials = {accent, fire, ember};
const tint = new THREE.Color();

function put(parent, geometry, material, x = 0, y = 0, z = 0) {
  if (typeof material === 'number') {
    const count = geometry.attributes.position.count;
    const rgb = new Float32Array(count * 3);
    tint.setHex(material);
    for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    material = accent;
  }
  const node = new THREE.Mesh(geometry, material);
  node.position.set(x, y, z);
  node.castShadow = node.receiveShadow = true;
  parent.add(node);
  return node;
}
function pivot(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function oval(parent, color, x, y, z, w, h, d) {
  const node = put(parent, new THREE.SphereGeometry(1, 12, 7), color, x, y, z);
  node.scale.set(w, h, d);
  return node;
}

// Vary the depth, width, chin angle and arch of each cross section separately.
// The seam is behind the ears, away from the camera and the moving lips.
function sculpt(rows, segments = 20) {
  const pos = [],
    uv = [],
    indices = [];
  const last = rows.length - 1;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const a = Math.PI * (u * 2 - 1);
    const s = Math.sin(a),
      f = Math.cos(a);
    for (let j = 0; j <= last; j++) {
      const [y, w, back, front, rise = 0, plane = 0] = rows[j];
      const z = back + (front - back) * (0.5 + 0.5 * f);
      pos.push(w * s, y + rise * (1 - f) * 0.5, z + plane * Math.max(0, f) * s * s);
      uv.push(u, j / last);
      if (i > 0 && j > 0) {
        const c = i * (last + 1) + j,
          a = c - last - 2;
        indices.push(a, c - 1, a + 1, c, a + 1, c - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function fangs(t, root, lower, rnd) {
  const parent = pivot(root);
  parent.name = lower ? 'Lower teeth' : 'Upper teeth';
  const bite = 0.93 + 0.14 * t.prop.grin;
  const count = lower ? 10 : 11;
  for (let i = 0; i < count; i++) {
    const u = i - (count - 1) / 2;
    const canine = Math.abs(u) === (lower ? 3.5 : 3);
    const angle = u * 0.154 * bite;
    const tip = canine ? 0.13 : 0.53;
    const h = (canine ? 0.156 : 0.096) * (0.93 + 0.18 * rnd()) * (lower ? 0.82 : 1);
    const w = 0.045 * bite * (canine ? 1.09 : 1);
    const pts = [
      [0.001, 0],
      [0.86, 0],
      [1, 0.4],
      [tip, 0.94],
      [0.001, 1],
    ];
    const geo = new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(w * r, h * y)),
      7,
    );
    const z = (lower ? 0.762 : 0.8) - 0.63 * (1 - Math.cos(angle));
    const y = (lower ? 0.055 : 0.254) + angle * angle * 0.065;
    const tooth = put(parent, geo, rnd() > 0.72 ? 0xb49375 : 0xd5bd94, Math.sin(angle) * 0.557, y, z);
    tooth.scale.z = 0.68;
    tooth.rotation.set((lower ? 0 : Math.PI) + 0.11, lower ? angle : -angle, (rnd() - 0.5) * 0.17);
  }
}

export function sculptFace(t) {
  const rnd = mulberry32(t.seed + 971);
  const root = pivot(t.head);
  root.scale.setScalar(t.prop.head);
  const skin = t.mat;
  put(
    root,
    sculpt(
      [
        [-0.07, 0.033, -0.26, 0.15, 0.13],
        [0.074, 0.463, -0.49, 0.52, 0.017],
        [0.182, 0.542, -0.628, 0.631, 0.03],
        [0.27, 0.554, -0.714, 0.771, 0.06, 0.044],
        [0.304, 0.575, -0.741, 0.798, 0.069, 0.027],
        [0.369, 0.638, -0.758, 0.744, 0.06, 0.014],
        [0.436, 0.682, -0.78, 0.713, 0.051, 0.13],
        [0.507, 0.666, -0.797, 0.682, 0.01, 0.095],
        [0.591, 0.644, -0.811, 0.612, 0.034, 0.037],
        [0.66, 0.663, -0.828, 0.688, 0.05, 0.05],
        [0.738, 0.686, -0.798, 0.802, 0.075, 0.065],
        [0.89, 0.72, -0.775, 0.76],
        [1.15, 0.661, -0.715, 0.683],
        [1.39, 0.47, -0.481, 0.461],
        [1.51, 0.008, -0.045, 0.02],
      ],
      28,
    ),
    skin,
  );

  // The tip of the ridged bridge sits above the gum line.
  put(
    root,
    sculpt(
      [
        [0.335, 0.023, 0.724, 0.796],
        [0.353, 0.095, 0.678, 0.836],
        [0.391, 0.119, 0.605, 0.874],
        [0.419, 0.087, 0.601, 0.899],
        [0.53, 0.066, 0.578, 0.81],
        [0.717, 0.124, 0.582, 0.78],
        [0.795, 0.02, 0.69, 0.75],
      ],
      12,
    ),
    skin,
  );
  t.eyes = [];
  for (const s of [-1, 1]) {
    const temple = pivot(root, s * 0.279, 0.592, 0.652);
    temple.rotation.order = 'YXZ';
    temple.rotation.set(0, s * 0.308, s * 0.246);
    oval(temple, ink, 0, 0, 0.009, 0.245, 0.135, 0.055);
    oval(temple, soot, 0.014 * s, -0.066, 0.044, 0.208, 0.042, 0.045);
    oval(temple, skin, 0, 0.12, 0.055, 0.296, 0.084, 0.087);
    oval(temple, skin, 0.069 * s, -0.145, 0.008, 0.218, 0.067, 0.058);
    oval(root, hollow, 0.069 * s, 0.367, 0.846, 0.033, 0.015, 0.014).rotation.z = s * 0.21;
    // Dark channels and a rim below the eye follow the cheek planes.
    for (let k = 0; k < 2; k++) {
      const mark = oval(
        root,
        k ? 0x5e342b : 0x72372e,
        s * (0.349 + 0.054 * k),
        0.416 + k * 0.012,
        0.687 - k * 0.018,
        0.012 - k * 0.005,
        0.112 - k * 0.028,
        0.014,
      );
      mark.rotation.set(0.048, -s * 0.17, -s * 0.54);
    }
    const lid = pivot(temple, 0, 0.009, 0.066);
    oval(lid, 0x85452a, 0, 0, 0, 0.171, 0.048, 0.021);
    oval(lid, 0xefab62, -0.012 * s, -0.003, 0.013, 0.136, 0.039, 0.018);
    const iris = pivot(lid, -0.035 * s, 0, 0.032);
    oval(
      iris,
      t.isBoss || t.type === 'abnormal' || t.type === 'tank' ? ember : fire,
      0,
      0,
      0,
      0.043,
      0.043,
      0.016,
    );
    oval(iris, ink, 0, 0, 0.012, 0.012, 0.036, 0.012);
    oval(iris, 0xfff2c9, -0.014, 0.015, 0.021, 0.009, 0.009, 0.005);
    t.eyes.push({ iris, lid, side: s });
  }
  t.jawY0 = 0.236;
  t.jawDrop = 0.102;
  t.jaw = pivot(root, 0, t.jawY0, 0);
  t.jaw.name = 'Mandible';
  const chin = pivot(t.jaw, 0, -t.jawY0, 0);
  put(
    chin,
    sculpt([
      [-0.306, 0.016, 0.378, 0.446, 0.024],
      [-0.254, 0.279, -0.149, 0.612, 0.266],
      [-0.177, 0.413, -0.26, 0.703, 0.295],
      [-0.073, 0.507, -0.312, 0.741, 0.231, 0.041],
      [0.011, 0.539, -0.352, 0.725, 0.211, 0.03],
      [0.055, 0.542, -0.351, 0.758, 0.19, 0.048],
      [0.086, 0.52, -0.302, 0.752, 0.172],
      [0.115, 0.414, -0.264, 0.6, 0.152],
      [0.13, 0.027, 0.002, 0.141, 0.17],
    ]),
    skin,
  );
  t.gullet = pivot(root, 0, 0.224, 0);
  put(
    t.gullet,
    sculpt([
      [-0.242, 0.018, 0.122, 0.363],
      [-0.202, 0.391, 0.045, 0.58],
      [-0.163, 0.441, 0.014, 0.663],
      [-0.069, 0.468, 0.043, 0.685],
      [0.019, 0.501, 0.029, 0.698],
      [0.062, 0.51, 0.076, 0.712],
      [0.082, 0.01, 0.117, 0.331],
    ]),
    ink,
  );
  oval(chin, 0x7b392f, 0, 0.11, 0.603, 0.307, 0.069, 0.129);
  for (const side of [-1, 1]) {
    oval(t.gullet, 0x3b171b, side * 0.357, -0.07, 0.485, 0.077, 0.132, 0.093);
  }
  oval(chin, 0x5c2521, 0, 0.063, 0.545, 0.462, 0.04, 0.208);
  fangs(t, root, false, rnd);
  fangs(t, chin, true, rnd);
  t.blinkT = 1.25 + rnd() * 3.26;
  t.blinkInterval = 2.5 + rnd() * 2;
  t.gape = 0;
}

export function setGape(t, amount) {
  t.gape = clamp(amount, 0, 1);
  t.jaw.position.y = t.jawY0 - t.gape * t.jawDrop;
  t.jaw.rotation.x = t.gape * 0.37;
  t.gullet.scale.y = 1 + t.gape * 1.89;
  t.gullet.rotation.x = 0.236 * t.gape;
}

export function poseFace(t, dt, yaw, pitch, breath) {
  const grab = t.state === 'grab' ? t.stateT : 0;
  const bite = clamp((grab - 2.48) / 0.86, 0, 1) * clamp((4.17 - grab) / 0.215, 0, 1);
  const threat = t.warnGlow || 0;
  const call = t.invocation?.kind === 'call' && t.state==='invoke' ? t.invocation : null;
  const cry = call ? clamp((call.clock - call.windup + .21) * 6,0,1) *
    clamp((call.windup + .56 - call.clock)*2.5,0,1) : 0;
  const open = Math.max(0.045 + 0.029 * breath, threat * (call?.29:.71), t.hitFlash * 0.56, cry);
  setGape(t, grab ? bite : damp(t.gape, open, 11, dt));
  t.head.rotation.x = t.headPitch - t.hitTilt * 0.6 - bite * 0.3 - cry * .21;
  t.blinkT -= dt;
  if (t.blinkT < -0.146) t.blinkT = t.blinkInterval;
  const blink = t.blinkT < 0 ? Math.sin((-t.blinkT * Math.PI) / 0.146) : 0;
  for (const { lid, iris, side } of t.eyes) {
    lid.scale.y = t.blind > 0 ? 0.01 : Math.max(0.012, 1 - 0.99 * blink + 0.36 * threat);
    iris.position.x = damp(
      iris.position.x,
      -0.035 * side + 0.066 * clamp((yaw - t.head.rotation.y) * 1.7, -1, 1),
      18,
      dt,
    );
    iris.position.y = damp(iris.position.y, 0.011 * clamp((t.headPitch - pitch) * 2, -1, 1), 16, dt);
  }
}
