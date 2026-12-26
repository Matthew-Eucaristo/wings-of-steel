import * as THREE from 'three';
import { Convex, boxPlanes } from './collision.js';

// The silhouette and the tetherable body use the very same set of rings.
// Each conic strip has one outward plane per panel, including the nose.
const profile = [
  [-49, 0],
  [-46, 4.4],
  [-40, 8.8],
  [-31, 12.5],
  [-20, 15],
  [-7, 16.2],
  [9, 16.4],
  [21, 15.7],
  [31, 14],
  [39, 11.2],
  [44, 8.2],
  [47, 4.4],
  [48, 0],
];
const panels = 24;
const arc = (Math.PI * 2) / panels;
const hem = Math.cos(arc / 2);

export function envelope(scale, paint) {
  const positions = [],
    normals = [],
    uv = [],
    colors = [],
    indices = [],
    planes = [];
  const linen = new THREE.Color('#e2cca6'),
    white = new THREE.Color('#fff3d3'),
    dark = new THREE.Color(paint);
  const tmp = new THREE.Color();
  for (let j = 1; j < profile.length; j++) {
    const [z, r] = profile[j - 1],
      [z1, r1] = profile[j];
    const slope = (r1 - r) / (z1 - z);
    for (let i = 0; i < panels; i++) {
      const a = (i + 0.5) * arc;
      const len = Math.hypot(1, slope * hem);
      planes.push([
        Math.cos(a) / len,
        Math.sin(a) / len,
        (-slope * hem) / len,
        ((r - z * slope) * hem * scale) / len,
      ]);
      const side = Math.sin(a),
        stripe = Math.abs(side) < 0.28;
      const first = positions.length / 3;
      for (let k = 0; k < 4; k++) {
        const at = (i + (k === 1 || k === 2 ? 1 : 0)) * arc;
        const [h, t] = k < 2 ? [z, r] : [z1, r1];
        uv.push((h + 49) / 97, at / (Math.PI * 2));
        positions.push(t * Math.cos(at) * scale, t * Math.sin(at) * scale, h * scale);
        const theta = THREE.MathUtils.lerp(at, a, 0.48);
        const n = Math.hypot(1, slope);
        normals.push(Math.cos(theta) / n, Math.sin(theta) / n, -slope / n);
        const main =
          stripe || side < -0.76 || j <= 2 || j >= 11 || j === 5
            ? dark
            : j === 4 || j === 6 || side > 0.78
              ? white
              : linen;
        tmp.copy(main).multiplyScalar(1 - (i % 2) * 0.093 - (k % 2) * 0.036);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [key, list] of [
    ['position', positions],
    ['normal', normals],
    ['color', colors],
  ])
    geometry.setAttribute(key, new THREE.Float32BufferAttribute(list, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return { geometry, planes };
}

export function buildAirship(world, group, batch, mooring, movable = null) {
  const [cx, cy, cz, yaw, s, paint] = mooring;
  const hull = new THREE.Group();
  group.add(hull);
  hull.position.set(cx, cy, cz);
  hull.rotation.y = yaw;
  const b = batch(hull);
  const { geometry, planes } = envelope(1, paint);
  b.add(geometry, null, 'cloth');
  const origin = new THREE.Vector3(cx, cy, cz);
  const solid = (body) => movable ? movable(body) : world.col.add(body);
  const col = solid(new Convex(origin, yaw, planes, 51 * s, { surface: 'wood' }));
  // Uniform scale affects plane offsets, not their unit normals.
  for (const plane of planes) plane[3] *= s;
  col.airship = true;
  hull.scale.setScalar(s);
  const brass = '#d3a658',
    metal = '#393743',
    cord = '#635449',
    deck = '#784330';
  const box = (x, y, z, w, h, d, color, mat) => b.box(x, y, z, w, h, d, color, mat);
  for (let i = 1; i < profile.length - 1; i++) {
    const [z, r] = profile[i];
    b.add(
      new THREE.TorusGeometry(r + 0.05, i === 4 || i === 5 ? 0.32 : 0.17, 5, panels).translate(0, 0, z),
      brass,
      'metal',
    );
    if (i !== 5 && i !== 7 && i !== 9) continue;
    for (const k of [-1, 1]) {
      const l = i === 5 ? -10 : i === 7 ? 0 : 11;
      b.bar([k * (r + 0.1), 0, z], [k * 3.7, -19, l], 0.11, cord);
      b.bar([k * r * 0.716, -r * 0.706, z], [k * 3.7, -19, l], 0.12, cord);
      b.bar([k * r * 0.865, -r * 0.51, z], [k * 3.7, -19, l + 3], 0.08, metal);
    }
  }
  for (let i = 0; i < panels; i += 2) {
    const a = i * arc;
    for (let j = 1; j < profile.length - 2; j++) {
      const [z, r] = profile[j],
        [v, t] = profile[j + 1];
      b.bar(
        [Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08), z],
        [Math.cos(a) * (t + 0.08), Math.sin(a) * (t + 0.08), v],
        0.068,
        cord,
      );
    }
  }
  // The stabilizers have swept leading edges and gilt rails.
  for (let i = 0; i < 4; i++) {
    const az = (i * Math.PI) / 2;
    const fin = new THREE.Shape();
    fin.moveTo(4, -46);
    fin.lineTo(23, -48);
    fin.lineTo(22, -42);
    fin.lineTo(11, -27);
    fin.closePath();
    b.add(
      new THREE.ExtrudeGeometry(fin, { depth: 0.76, bevelEnabled: false })
        .translate(0, 0, -0.38)
        .rotateX(Math.PI / 2)
        .rotateZ(az),
      paint,
    );
    const pt = (r, z) => [Math.cos(az) * r, Math.sin(az) * r, z];
    for (const [r, z, t, v] of [
      [23, -48, 22, -42],
      [22, -42, 11, -27],
      [4, -46, 23, -48],
      [5, -43, 21, -45],
      [8, -40, 19, -42],
    ])
      b.bar(pt(r, z), pt(t, v), 0.22, brass, 'metal');
  }
  // Hanging observation deck, brass ribs, glazing and navigation lamps.
  box(0, -21, 1, 7.4, 4, 27, deck);
  box(0, -19.1, 1, 8.3, 0.7, 28.2, metal, 'metal');
  box(0, -22.4, 1, 8.1, 0.43, 27.6, brass, 'metal');
  box(0, -23, 1, 5.8, 1.1, 24, metal, 'metal');
  box(0, -20.6, 14.56, 6, 0.94, 0.2, '#ffc778', 'light');
  for (const k of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      box(k * 3.73, -20.6, 1 + i * 2.27, 0.2, 1.36, 1.53, '#ffc778', 'light');
      box(k * 3.82, -21, 2 + i * 2.27, 0.27, 3.5, 0.22, brass, 'metal');
    }
    box(k * 4, -18.53, 13, 0.67, 0.76, 0.69, '#ff6931', 'light');
  }
  const deckCenter = new THREE.Vector3(0, -21, 1)
    .multiplyScalar(s)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    .add(origin);
  solid(new Convex(deckCenter, yaw, boxPlanes(4 * s, 2.28 * s, 14 * s), 15 * s, { surface: 'wood' }));
  for (const [z, r] of [
    [48, 1.7],
    [-49, 1.8],
  ])
    b.add(new THREE.SphereGeometry(r, 10, 7).translate(0, 0, z), brass, 'metal');

  const prop = new THREE.Group();
  prop.position.set(0, 0, -51);
  hull.add(prop);
  const blades = batch(prop);
  for (let i = 0; i < 4; i++)
    blades.add(
      new THREE.BoxGeometry(1.35, 8.8, 0.55)
        .rotateY(0.48)
        .translate(0, 4.6, 0)
        .rotateZ((i * Math.PI) / 2),
      deck,
    );
  blades.add(new THREE.SphereGeometry(1.52, 8, 6), brass);
  blades.flush();
  b.flush();
  return prop;
}

// A single unlit canvas supplies the weave, weathered seams and insignia of
// every balloon. Diffuse shading and specular response stay in the PBR pass.
export function sailcloth(random) {
  const sheet = document.createElement('canvas');
  sheet.width = 2048;
  sheet.height = 1024;
  const ctx = sheet.getContext('2d');
  const { width: w, height: h } = sheet;
  const image = ctx.createImageData(w, h);
  const cache = new Float32Array(w);
  for (let x = 0; x < w; x++) cache[x] = (random() - 0.5) * 6 + Math.sin(x * Math.PI * 0.5) * 3;
  for (let y = 0; y < h; y++) {
    const channel = ((y * panels) / h) % 1;
    const thread = Math.sin(y * Math.PI * 0.5) * 3 + (random() - 0.5) * 4;
    const crease = Math.pow(Math.abs(2 * channel - 1), 4);
    const shift = y * (w * 4);
    for (let x = 0; x < w; x++) {
      const i = shift + 4 * x;
      const val = 246 - 55 * crease + cache[x] + thread + (random() - 0.5) * 13;
      image.data[i] = val;
      image.data[i + 1] = val - 2;
      image.data[i + 2] = val - 5;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Sagged vertical seams and darkened rain streaks below the rigging.
  for (const [z] of profile) {
    const x = ((z + 49) * w) / 97;
    let g = ctx.createLinearGradient(x - 42, 0, x + 34, 0);
    g.addColorStop(0, '#47312400');
    g.addColorStop(0.56, '#381c126d');
    g.addColorStop(1, '#26191100');
    ctx.fillStyle = g;
    ctx.fillRect(x - 42, 0, 76, h);
    for (let y = 0; y < h; y += 6) {
      ctx.fillStyle = '#65443370';
      ctx.fillRect(x - 9, y, 2, 3);
      ctx.fillRect(x + 9, y, 2, 3);
    }
  }
  for (let i = 0; i < panels; i++) {
    const y = (i * h) / panels;
    ctx.fillStyle = '#4c3025aa';
    ctx.fillRect(0, y - 1.5, w, 3);
    ctx.fillStyle = '#fff9d2af';
    ctx.fillRect(0, y + 1.5, w, 2);
  }
  for (let i = 0; i < 660; i++) {
    const y = [0, 512, 1024][i % 3];
    ctx.fillStyle = 'rgba(49,22,9,' + (0.025 + random() * 0.06) + ')';
    ctx.fillRect(random() * w, y, random() * 4 + 1, (y === 512 ? 1 : -1) * random() * 218);
  }
  // Symmetric, direction-independent brass lozenge and layered feather emblem.
  for (const y of [0, 512, 1024]) {
    ctx.save();
    ctx.translate(1050, y);
    ctx.scale(1, 0.47);
    ctx.strokeStyle = '#3a312b';
    ctx.fillStyle = '#463335';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 133, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 116, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffe2a4';
    for (let j = 0; j < 2; j++) {
      ctx.scale(-1, 1);
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(19, -42 + k * 27);
        ctx.lineTo(112 - 21 * k, -72 + k * 33);
        ctx.lineTo(94 - 21 * k, -51 + k * 33);
        ctx.lineTo(19, -25 + k * 27);
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.moveTo(0, -100);
    ctx.lineTo(17, -7);
    ctx.lineTo(0, 102);
    ctx.lineTo(-17, -7);
    ctx.fill();
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
