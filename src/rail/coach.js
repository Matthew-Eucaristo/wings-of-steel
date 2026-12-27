import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOF } from './service.ts';
import { mulberry32 } from '../util.js';

// Painted lap seams and rivets live on a single mipmapped steel sheet.
// Only the rolled seams with a silhouette and the vent covers use geometry.
function enamel() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d'),
    rng = mulberry32(805);
  const metal = g.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [
    [0, '#172735'],
    [0.08, '#394756'],
    [0.33, '#5d6a74'],
    [0.52, '#657079'],
    [0.91, '#364656'],
    [1, '#172735'],
  ])
    metal.addColorStop(at, color);
  g.fillStyle = metal;
  g.fillRect(0, 0, c.width, c.height);
  function stroke(x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }
  for (let n = 0; n < 4900; n++) {
    const y = rng() * 512;
    stroke(
      rng() * 1024,
      y,
      3 + Math.pow(rng(), 4) * 141,
      0.7 + 1.7 * rng(),
      rng() > 0.5 ? '#e4ebff12' : '#2815140f',
    );
  }
  function rivet(x, y) {
    g.beginPath();
    g.arc(x, y + 1.6, 3.5, 0, Math.PI * 2);
    g.fillStyle = '#19252f';
    g.fill();
    g.beginPath();
    g.arc(x, y, 2.9, 0, Math.PI * 2);
    g.fillStyle = '#677481';
    g.fill();
    g.beginPath();
    g.arc(x + 0.4, y - 0.7, 1.51, 0, Math.PI * 2);
    g.fillStyle = '#b7b5aa';
    g.fill();
  }
  for (let x = 64; x < 1024; x += 128) {
    stroke(x - 7, 0, 15, 512, '#21253555');
    stroke(x, 0, 1.78, 512, '#172434');
    stroke(x + 2, 0, 2.8, 512, '#a9acac');
    for (let y = 20; y < 512; y += 32) rivet(x - 5, y);
  }
  for (const y of [30, 481]) {
    stroke(0, y - 8, 1024, 16, '#372f29');
    stroke(0, y - 7, 1024, 6, '#bb7723');
    stroke(0, y - 4, 1024, 1.9, '#edd084');
    for (let x = 20; x < 1024; x += 48) rivet(x, y + 4);
  }
  // Forward chevrons painted beside both roof walks.
  for (const y of [61, 451]) {
    for (let x = 95; x < 1024; x += 256) {
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(x + k * 13, y - 9);
        g.lineTo(x + k * 13 + 8, y);
        g.lineTo(x + k * 13, y + 9);
        g.lineWidth = 5;
        g.strokeStyle = '#f5d18ab5';
        g.stroke();
      }
    }
  }
  const img = g.getImageData(0, 0, 1024, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const a = (rng() - 0.5) * 18;
    for (let j = 0; j < 3; j++) img.data[i + j] += a;
  }
  g.putImageData(img, 0, 0);
  const sheet = new T.CanvasTexture(c);
  sheet.colorSpace = T.SRGBColorSpace;
  sheet.anisotropy = 8;
  return new T.MeshStandardMaterial({ map: sheet, roughness: 0.53, metalness: 0.46 });
}

const black = '#17212c',
  brass = '#d79844',
  trim = '#ffdf8d',
  bronze = '#88411e',
  steel = '#657284',
  iron = '#364050',
  red = '#981c13',
  dark = '#36263b';

function coachwork(parts) {
  const { box, cylinder, finish } = parts();
  for (const z of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      cylinder(i * 2.52, 1.26, z * 2.314, 0.431, 0.12, iron);
      cylinder(i * 2.52, 1.26, z * 2.405, 0.214, 0.128, bronze);
      cylinder(i * 2.52, 1.26, z * 2.491, 0.122, 0.089, brass);
      box(i * 2.52, 1.62, z * 2.405, 0.236, 0.69, 0.132, steel);
    }
    box(0, 1.88, z * 2.377, 13.1, 0.098, 0.16, steel);
    const side = z * 2.48;
    box(0, 6.15, side, 14.34, 0.116, 0.13, brass);
    box(0, 3.69, side, 14.34, 0.091, 0.095, trim);
    box(0, 2.82, side, 14.34, 0.061, 0.088, brass);
    // Mullions, sills and the folding brass bars in front of the windows.
    for (let i = -3; i <= 3; i++) {
      const x = i * 1.84;
      for (const s of [-1, 1]) box(x + s * 0.644, 4.94, z * 2.411, 0.086, 1.63, 0.11, black);
      box(x, 4.15, z * 2.452, 1.39, 0.14, 0.14, brass);
      box(x, 5.74, z * 2.436, 1.37, 0.143, 0.14, bronze);
      box(x, 5.4, z * 2.495, 1.31, 0.064, 0.068, iron);
      box(x - 0.12, 5.58, z * 2.415, 0.08, 0.26, 0.086, iron);
      box(x, 3.27, z * 2.384, 1.51, 0.62, 0.046, black);
      box(x, 3.31, z * 2.415, 1.44, 0.5, 0.046, bronze);
      box(x, 3.29, z * 2.465, 1.31, 0.39, 0.049, dark);
    }
    for (const i of [-1, 1]) {
      box(6.74 * i, 4.48, z * 2.45, 0.151, 3.76, 0.129, brass);
      box(6.47 * i, 4.62, z * 2.56, 0.096, 1.45, 0.1, trim);
      for (const j of [-1, 1]) box(6.47 * i, 4.62 + j * 0.68, z * 2.47, 0.135, 0.12, 0.25, bronze);
    }
    // Brass rail and short integrated handholds just beyond the foot path.
    box(0, 6.805, z * 2.356, 14.29, 0.082, 0.078, brass);
    box(0, 6.74, z * 2.155, 14.32, 0.055, 0.28, iron);
    for (let i = -4; i <= 4; i++) {
      box(i * 1.69, 6.8, z * 2.37, 0.092, 0.245, 0.104, bronze);
      cylinder(i * 1.69, 6.93, z * 2.37, 0.054, 0.04, trim, 'y');
    }
    for (let j = -3; j <= 3; j++) {
      box(j * 1.6775 + 0.84, ROOF + 0.026, z * 1.52, 0.056, 0.056, 1.016, steel);
    }
    for (const i of [-1, 1]) {
      const x = i * 5.02,
        y = ROOF;
      box(x, y + 0.038, z * 0.93, 1.45, 0.079, 1.06, black);
      box(x, y + 0.085, z * 0.93, 1.34, 0.084, 0.94, steel);
      box(x, y + 0.128, z * 0.93, 1.22, 0.037, 0.79, black);
      for (let k = -4; k <= 4; k++) box(x + k * 0.128, y + 0.145, z * 0.93, 0.068, 0.044, 0.8, iron, 0.29);
    }
  }
  for (const s of [-1, 1]) {
    box(7.125 * s, 4.14, 0, 0.25, 3.59, 1.78, black);
    box(7.26 * s, 4.12, 0, 0.12, 3.03, 1.54, bronze);
    box(7.34 * s, 4.63, 0, 0.079, 1.16, 1.13, steel);
    for (const z of [-1, 1]) box(s * 7.46, 2.3, z * 1.64, 0.74, 0.32, 0.39, black);
    box(s * 6.61, ROOF - 0.02, 0, 0.102, 0.109, 4.21, brass);
    box(s * 6.99, 6.85, 0, 0.59, 0.13, 4.38, iron);
    box(s * 7.28, 6.73, 0, 0.082, 0.056, 4.66, brass);
  }
  return finish();
}
function engineWork(parts) {
  const { box, cylinder, finish } = parts();
  for (const s of [-1, 1]) {
    cylinder(1.5, 4.83, s * 2, 0.115, 9.9, brass, 'x');
    cylinder(0.18, 3.92, s * 2.07, 0.225, 10, bronze, 'x');
    cylinder(1, 2.98, s * 1.92, 0.19, 9.2, steel, 'x');
    box(-4.78, 6.38, s * 2.381, 4.41, 0.11, 0.134, brass);
    box(-4.78, 4.35, s * 2.381, 4.68, 0.14, 0.144, brass);
    for (let i = 0; i < 4; i++) box(-6.69, 2.83 + i * 0.44, s * 2.52, 0.76, 0.081, 0.18, steel);
    for (const x of [-6.95, -5.77, -3.25, -2.53]) box(x, 4.58, s * 2.4, 0.086, 4.1, 0.148, bronze);
    box(-4.75, 7.25, s * 2.39, 5.51, 0.079, 0.114, trim);
    cylinder(-1.12, 6.35, s * 0.67, 0.13, 1.96, brass, 'y');
    cylinder(-1.12, 7.35, s * 0.67, 0.19, 0.13, trim, 'y');
    cylinder(4.34, 1.42, s * 2.53, 0.42, 2.72, black, 'x');
    cylinder(5.61, 1.42, s * 2.53, 0.51, 0.24, brass, 'x');
  }
  for (const x of [-2.2, 1.52, 4.32, 6.28]) {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      cylinder(x, 4.51 + Math.sin(a) * 2.012, Math.cos(a) * 2.012, 0.085, 0.22, bronze, 'x');
    }
  }
  for (let i = -6; i <= 6; i++) box(7.66, 1.58, 0.396 * i, 0.19, 1.72, 0.192, i % 2 === 0 ? red : black, 0.512);
  box(8.091, 0.884, 0, 0.22, 0.21, 5.26, brass);
  cylinder(6.73, 4.51, 0, 1.49, 0.19, brass, 'x');
  cylinder(6.86, 4.51, 0, 1.186, 0.12, black, 'x');
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    cylinder(6.89, 4.51 + Math.sin(a) * 1.38, Math.cos(a) * 1.38, 0.099, 0.12, black, 'x');
  }
  return finish();
}

function crankGear(parts, material, engine) {
  const track = parts(),
    rods = parts();
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      track.cylinder(i * 2.52, 1.26, side * 2.33, 0.62, 0.1, bronze);
      track.cylinder(i * 2.52, 1.26, side * 2.4, 0.19, 0.16, brass);
      rods.cylinder(i * 2.52, 1.26, side * 2.71, 0.2, 0.23, black);
      rods.cylinder(i * 2.52, 1.26, side * 2.83, 0.126, 0.058, trim);
    }
    rods.box(0, 1.26, side * 2.72, 10.18, 0.141, 0.156, steel);
    rods.box(0, 1.29, side * 2.81, 10.15, 0.042, 0.032, trim);
  }
  const gear = new T.Mesh(track.finish(), material),
    link = new T.Mesh(rods.finish(), material);
  engine.add(gear, link);
  return (distance) => {
    link.position.set(0.43 * Math.cos(distance / 1.04), -0.43 * Math.sin(distance / 1.04), 0);
  };
}

// One shared, backlit contact sheet. At pursuit speed the panes are
// barely a few pixels high. Vary the occupants and blinds per coach
// without adding a rig for every passenger in the train.
function travellers() {
  const atlas = document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 512;
  const c = atlas.getContext('2d'),
    rng = mulberry32(655);
  const ink = '#473236',
    light = '#996043';
  for (let j = 0; j < 32; j++) {
    c.save();
    c.translate((j % 8) * 128, Math.floor(j / 8) * 128);
    c.beginPath();
    c.rect(0, 0, 128, 128);
    c.clip();
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#7c4936');
    g.addColorStop(0.18, '#f5c780');
    g.addColorStop(0.57, j % 3 ? '#ffeab7' : '#fcdba1');
    g.addColorStop(1, '#aa5532');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#db8638';
    c.fillRect(36, 21, 58, 3);
    c.fillStyle = '#fff6d5';
    c.fillRect(43, 24, 44, 4);
    const wide = j === 31;
    c.fillStyle = '#92513999';
    c.fillRect(6, 22, 17, 112);
    c.fillRect(25, 38, 2, 73);
    c.fillRect(106, 24, 9, 108);
    if (!wide) {
      c.fillStyle = light;
      c.beginPath();
      c.roundRect(10, 98, 42, 46, 9);
      c.roundRect(86, 96, 35, 52, 11);
      c.fill();
    }
    if (j % 4 !== 1) {
      c.save();
      c.translate(wide ? 87 : 45 + rng() * 39, wide ? 62 : 63 + 27 * rng());
      c.scale(wide ? 0.72 : j % 2 ? 1 : -1, 1);
      c.rotate(0.4 * rng() - 0.2);
      c.fillStyle = j % 3 === 0 ? ink : '#704539';
      c.beginPath();
      c.moveTo(-21, 72);
      c.quadraticCurveTo(-25, 22, -7, 17);
      c.lineTo(-8, 10);
      c.bezierCurveTo(-31, -23, 14, -34, 14, -4);
      c.lineTo(19, 3);
      c.lineTo(15, 5);
      c.lineTo(13, 14);
      c.lineTo(5, 14);
      c.lineTo(8, 20);
      c.quadraticCurveTo(21, 22, 25, 58);
      c.lineTo(34, 75);
      c.fill();
      if (wide || j % 4 === 0) {
        c.fillRect(-18, -16, 43, 8);
        c.fillRect(-15, -28, 29, 16);
        c.fillStyle = '#bd8050';
        c.fillRect(-14, -20, 27, 4);
      }
      c.restore();
    }
    if (!wide && j % 5 === 0) {
      const h = 38 + rng() * 52;
      c.fillStyle = '#ab6c45';
      c.fillRect(0, 0, 128, h);
      c.fillStyle = '#583739';
      c.fillRect(0, h, 128, 5);
    }
    c.fillStyle = '#f6d99827';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(48, 0);
    c.lineTo(102, 128);
    c.lineTo(80, 128);
    c.fill();
    c.restore();
  }
  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new T.MeshBasicMaterial({ map, color: new T.Color(1.19, 1.12, 1.06) });
  return (index) => {
    const panes = [];
    for (const s of [-1, 1])
      for (let j = -3; j <= 3; j++) {
        if (!index && j !== 0) continue;
        const pane = new T.PlaneGeometry(index ? 1.224 : 2.45, index ? 1.463 : 1.61);
        const slot = index ? (index * 11 + (s === 1 ? 7 : 0) + j) % 31 : 31;
        const uv = pane.attributes.uv;
        for (let n = 0; n < 4; n++) {
          uv.setXY(
            n,
            ((slot % 8) * 128 + 2 + uv.getX(n) * 124) / 1024,
            1 - (Math.floor(slot / 8) * 128 + 2 + (1 - uv.getY(n)) * 124) / 512,
          );
        }
        pane.rotateY(s < 0 ? Math.PI : 0);
        pane.translate(index ? j * 1.84 : -4.52, index ? 4.95 : 5.27, s * (index ? 2.451 : 2.427));
        panes.push(pane);
      }
    const g = mergeGeometries(panes);
    for (const pane of panes) pane.dispose();
    return new T.Mesh(g, mat);
  };
}

function coachNumbers() {
  const atlas = document.createElement('canvas');
  atlas.width = 512;
  atlas.height = 512;
  const g = atlas.getContext('2d');
  g.fillStyle = '#0d1f2d';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6; i++) {
    const x = (i % 2) * 256,
      y = Math.floor(i / 2) * 168;
    g.textAlign = 'center';
    g.fillStyle = g.strokeStyle = '#ffe3a4';
    g.lineWidth = 6;
    g.strokeRect(x + 7, y + 7, 242, 154);
    g.lineWidth = 2;
    g.strokeRect(x + 13, y + 13, 230, 142);
    g.font = 'bold 80px Georgia,serif';
    g.fillText('0' + (i + 1), x + 128, y + 95);
    g.font = 'bold 24px Georgia,serif';
    g.fillText('V A L L E Y', x + 128, y + 134);
  }
  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new T.MeshStandardMaterial({ map, roughness: 0.51, metalness: 0.24 });
  return (i) => {
    const board = new T.PlaneGeometry(0.96, 0.629);
    const uv = board.attributes.uv,
      x = ((i - 1) % 2) * 0.5,
      y = 1 - (Math.floor((i - 1) * 0.5) * 168) / 512;
    for (let k = 0; k < 4; k++) uv.setXY(k, x + uv.getX(k) * 0.5, y - ((1 - uv.getY(k)) * 168) / 512);
    const m = new T.Mesh(board, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.PI / 2;
    m.position.set(5.83, ROOF + 0.015, 0);
    return m;
  };
}

export class CarriageDetail {
  constructor(line, parts) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.54 });
    const carriage = coachwork(parts);
    const panel = new T.PlaneGeometry(13.42, 4.13).rotateX(-Math.PI / 2).translate(0, ROOF + 0.009, 0);
    const paint = enamel();
    const number = coachNumbers(),
      passengers = travellers();
    this.items = [];
    for (const [i, car] of line.segments.entries()) {
      const group = new T.Group();
      const detail = new T.Mesh(i ? carriage : engineWork(parts), mat);
      detail.receiveShadow = true;
      group.add(detail, passengers(i));
      if (i) {
        const surface = new T.Mesh(panel, paint);
        surface.receiveShadow = true;
        group.add(surface, number(i));
      } else this.animate = crankGear(parts, mat, group);
      car.add(group);
      this.items.push(group);
    }
  }
  show(active) {
    for (const g of this.items) g.visible = active;
  }
}
