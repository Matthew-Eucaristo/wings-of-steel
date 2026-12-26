import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

// The loading hall occupies the same solid block as the launch deck. Keep
// relief shallow enough that a docked player can still run up either face.
function stationSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  const rnd = mulberry32(983);
  const brass = '#dba961',
    ink = '#16262d';
  function box(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function line(x, y, xx, yy, col, weight) {
    c.strokeStyle = col;
    c.lineWidth = weight;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.stroke();
  }
  function text(name, x, y, size, col, spacing = 0) {
    c.fillStyle = col;
    c.font = 'bold ' + size + 'px Georgia, "DejaVu Serif", serif';
    c.textAlign = 'center';
    c.letterSpacing = spacing + 'px';
    c.fillText(name, x, y);
  }
  function arch(x, y, r, h) {
    c.beginPath();
    c.moveTo(x - r, y + h);
    c.arc(x, y, r, Math.PI, 2 * Math.PI);
    c.lineTo(x + r, y + h);
    c.closePath();
  }
  box(0, 0, 2048, 1024, '#9a715c');
  for (let y = 0; y < 1024; y += 14)
    for (let x = -60 + ((y / 14) % 2) * 29; x < 2048; x += 58) {
      const t = rnd();
      box(x, y, 56, 12, 'rgb(' + (136 + t * 50) + ',' + (68 + t * 51) + ',' + (44 + t * 39) + ')');
      box(x, y, 56, 2, '#f7c5a62b');
    }
  const shadow = c.createLinearGradient(0, 0, 0, 1024);
  shadow.addColorStop(0, '#1c1215be');
  shadow.addColorStop(0.15, '#1c121507');
  shadow.addColorStop(0.67, '#1c121534');
  shadow.addColorStop(1, '#1c1215b0');
  box(0, 0, 2048, 1024, shadow);
  for (let i = 0; i < 9; i++) {
    const x = 1024 + (i - 4) * 236;
    const mid = i >= 3 && i <= 5;
    for (const [top, bottom] of [
      [175, 306],
      [510, 981],
    ]) {
      if (mid && top === 175) continue;
      const r = top === 175 ? 79 : 88;
      arch(x, top, r, bottom - top);
      c.lineWidth = 29;
      c.strokeStyle = '#442f2b';
      c.stroke();
      c.lineWidth = 19;
      c.strokeStyle = '#c59565';
      c.stroke();
      const pane = c.createLinearGradient(0, top - r, 0, bottom);
      pane.addColorStop(0, '#30414b');
      pane.addColorStop(0.42, '#a58557');
      pane.addColorStop(1, '#ffc574');
      c.fillStyle = pane;
      c.fill();
      c.save();
      c.clip();
      for (let xx = x - r; xx < x + r; xx += 28)
        for (let yy = top - r; yy < bottom; yy += 43) {
          box(xx, yy, 27, 42, rnd() > 0.45 ? '#ffdd9a32' : '#080e1938');
        }
      for (let j = 0; j < 10; j++) {
        const a = Math.PI * (j / 9);
        line(x, top, x + r * Math.cos(a), top - r * Math.sin(a), ink, 5);
      }
      for (let j = -2; j <= 2; j++) line(x + (j * r) / 3, top, x + (j * r) / 3, bottom, ink, j === 0 ? 8 : 4);
      for (let y = top; y <= bottom; y += 43) line(x - r, y, x + r, y, ink, 6);
      if (bottom > 500) {
        const y = mid ? 598 : 745;
        box(x - r, y, r * 2, bottom - y, mid ? '#28505b' : '#3e4544');
        for (let v = y; v < bottom; v += 17) {
          box(x - r, v, r * 2, 3, '#0d1b26b0');
          box(x - r, v + 3, r * 2, 2, '#eee2b443');
        }
        line(x, y, x, bottom, ink, 8);
        line(x - r, y, x + r, y, brass, 9);
        for (const k of [-1, 1]) line(x + k * 6, bottom, x + k * (r - 8), y + 11, ink, 6);
        if (mid) text('0' + (i - 2), x, 807, 54, '#e8c68c', 3);
      }
      c.restore();
      box(x - r - 11, bottom, 2 * r + 22, 12, '#d3ac7b');
      if (top > 300) box(x - 9, top - r - 20, 18, 28, '#efd1a1');
    }
  }
  // The brass emblem and lettering share the wall atlas, including grime.
  box(671, 62, 706, 246, '#201b1a');
  box(678, 68, 692, 234, brass);
  box(687, 77, 674, 216, ink);
  box(695, 85, 658, 199, brass);
  box(698, 88, 652, 193, '#23363d');
  text('ASTER', 1027, 210, 114, '#fee7a8', 13);
  text('A I R   T E R M I N A L', 1026, 259, 27, '#ffcc84', 5);
  for (const k of [-1, 1])
    for (let j = 0; j < 4; j++) {
      line(1024 + k * 245, 155 + j * 13, 1024 + k * (308 - j * 16), 135 + j * 19, brass, 7);
    }
  for (let i = 0; i < 630; i++) {
    const x = rnd() * 2048,
      y = rnd() * 1024;
    box(x, y, 0.6 + rnd() * 4, 2 + Math.pow(rnd(), 4) * 85, '#1e120e22');
  }
  box(0, 994, 2048, 30, '#382723');
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function loadingHall(stage, b, lamp) {
  const iron = '#26333b',
    pale = '#c59e71',
    green = '#335558',
    brick = '#874b36';
  const map = stationSign();
  const facade = new THREE.MeshStandardMaterial({ map, roughness: 0.76 });
  const faces = [];
  for (const sign of [-1, 1]) {
    const face = sign * 12 - 174;
    faces.push(
      new THREE.PlaneGeometry(51.98, 27.12)
        .rotateY(sign > 0 ? 0 : Math.PI)
        .translate(0, 13.56, face + sign * 0.025),
    );
    // Recessed freight bays, transom windows and sawtooth awnings.
    for (let i = -4; i <= 4; i++) {
      const x = 6 * i;
      b.box(x, 17.78, face + 0.24 * sign, 5.2, 0.31, 0.66, green, 'metal');
      for (const k of [-1, 1]) {
        b.box(x + k * 2.53, 12.78, face + 0.11 * sign, 0.22, 7.4, 0.32, pale);
        b.box(x + 2.26 * k, 7.05, face + 0.14 * sign, 0.17, 13.4, 0.36, iron, 'metal');
        b.box(x + 2.43 * k, 12.8, face + 0.23 * sign, 0.33, 0.43, 0.53, pale);
      }
      if (Math.abs(i) > 1) {
        b.box(x, 18.98, face + 0.12 * sign, 4.71, 0.23, 0.42, pale);
        b.box(x, 22.08, face + 0.11 * sign, 4.2, 0.17, 0.28, iron, 'metal');
      }
      b.box(x, 10.5, face + 0.24 * sign, 4.45, 0.18, 0.46, pale);
      if (Math.abs(i) <= 1) {
        b.box(x, 11.39, face + 0.18 * sign, 4.25, 1.03, 0.34, green, 'metal');
        for (let j = -4; j <= 4; j++)
          b.box(x + j * 0.46, 11.36, face + 0.37 * sign, 0.24, 0.71, 0.046, j % 2 === 0 ? iron : pale, 'metal');
      }
    }
    for (let i = -4; i <= 4; i++) {
      const x = i * 6;
      b.box(x, 17.28, face + 0.33 * sign, 2.76, 0.22, 0.4, '#ffc16a', 'light');
      for (const side of [-1, 1]) {
        b.bar(
          [x + side * 2.59, 18.72, face + 0.09 * sign],
          [x + side * 2.31, 17.63, face + 0.64 * sign],
          0.116,
          pale,
          'metal',
        );
      }
    }
    b.box(0, 26.31, face + 0.12 * sign, 52.1, 0.22, 0.44, pale);
    b.box(0, 1.2, -174 + sign * 12.15, 51.8, 0.38, 0.36, iron, 'metal');
    for (let k = 0; k < 6; k++) {
      const z = -174 + (k - 2.5) * 4;
      b.box(sign * 26.12, 13.4, z, 0.38, 26.9, 0.37, iron, 'metal');
      b.box(sign * 26.04, 19, z, 0.25, 15, 3.6, green);
      b.box(sign * 26.09, 11, z, 0.28, 20, 3.46, brick);
      if (k < 5) b.bar([26.26 * sign, 11, z], [26.26 * sign, 21, z + 4], 0.16, iron, 'metal');
      for (let j = 0; j < 3; j++) b.box(26.21 * sign, 14 + j * 5, z, 0.2, 1.67, 3.06, '#ffc06a', 'light');
    }
  }
  const skin = new THREE.Mesh(mergeGeometries(faces), facade);
  skin.name = 'Aster · Freight terminal';
  skin.receiveShadow = true;
  stage.add(skin);
  for (const f of faces) f.dispose();
  // Lamps catch the high windows of the shed even without a point light.
  facade.onBeforeCompile = (shader) => {
    shader.uniforms.uLamp = lamp;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLamp;')
      .replace(
        '#include <emissivemap_fragment>',
        `
     #include <emissivemap_fragment>
     float warm=smoothstep(.18,.53,diffuseColor.g)*smoothstep(.45,.84,diffuseColor.r);
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.4,.93,.48)*warm*uLamp;`,
      );
  };
  facade.customProgramCacheKey = () => 'terminal-light-v1';
}
