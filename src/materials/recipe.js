// Deterministic 2D material recipes. Neither Three.js nor the game scene
// is needed to rasterize a surface on a worker or on the fallback path.
import { mulberry32 } from '../random.js';

function makeCanvas(w, h = w) {
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  // Height, dirt and transport all read these surfaces back on the CPU.
  c.getContext('2d', { willReadFrequently: true });
  return c;
}
function smoothstep(x, a, b) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

class Noise {
  constructor(seed = 1, size = 256) {
    const r = mulberry32(seed);
    this.size = size;
    this.mask = size - 1;
    this.p = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) this.p[i] = r();
  }
  get(x, y, period) {
    const s = period && period < this.size ? period : this.size;
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = x - xi,
      yf = y - yi;
    const pow2 = (s & (s - 1)) === 0;
    const x0 = pow2 ? xi & (s - 1) : ((xi % s) + s) % s;
    const y0 = pow2 ? yi & (s - 1) : ((yi % s) + s) % s;
    const x1 = pow2 ? (x0 + 1) & (s - 1) : (x0 + 1) % s;
    const y1 = pow2 ? (y0 + 1) & (s - 1) : (y0 + 1) % s;
    const u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    const S = this.size,
      P = this.p;
    const r0 = y0 * S,
      r1 = y1 * S;
    const a = P[r0 + x0],
      b = P[r0 + x1],
      c = P[r1 + x0],
      d = P[r1 + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm(x, y, period = 8, oct = 4) {
    let f = 0,
      amp = 0.5,
      fr = 1,
      n = 0;
    for (let i = 0; i < oct; i++) {
      const p = period * fr;
      f += amp * this.get(x * p, y * p, p);
      n += amp;
      amp *= 0.5;
      fr *= 2;
    }
    return f / n;
  }
}

const noiseA = new Noise(7);
const noiseB = new Noise(13);

function layer(canvas, srgb = true, repeat = true) {
  return { canvas, srgb, repeat, anisotropy: 8 };
}

function heightToNormal(height, w, h, strength = 2) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const wm = w - 1,
    hm = h - 1;
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1) & hm) * w,
      yc = y * w,
      yp = ((y + 1) & hm) * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1) & wm,
        xp = (x + 1) & wm;
      let nx = (height[yc + xm] - height[yc + xp]) * strength;
      let ny = (height[yp + x] - height[ym + x]) * strength;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (yc + x) * 4;
      d[i] = (nx * inv * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      d[i + 2] = (inv * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return layer(c, false);
}

function readHeight(canvas) {
  const ctx = canvas.getContext('2d');
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const out = new Float32Array(canvas.width * canvas.height);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}

function grime(canvas, amount = 0.18, period = 6, seedNoise = noiseA, tint = [0, 0, 0]) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width,
    h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const iw = 1 / w,
    ih = 1 / h;
  for (let y = 0; y < h; y++) {
    const fy = y * ih;
    for (let x = 0; x < w; x++) {
      const n = seedNoise.fbm(x * iw, fy, period, 4);
      const k = 1 - amount + amount * 2 * n;
      const m = 1 - n;
      const i = (y * w + x) * 4;
      d[i] = Math.min(255, d[i] * k + tint[0] * m);
      d[i + 1] = Math.min(255, d[i + 1] * k + tint[1] * m);
      d[i + 2] = Math.min(255, d[i + 2] * k + tint[2] * m);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function addHeightNoise(height, w, h, amount, period, n = noiseB) {
  const iw = 1 / w,
    ih = 1 / h;
  for (let y = 0; y < h; y++) {
    const fy = y * ih,
      row = y * w;
    for (let x = 0; x < w; x++) height[row + x] += (n.fbm(x * iw, fy, period, 4) - 0.5) * amount;
  }
}

export function facadeTextures() {
  const W = 512,
    Hh = 512;
  const col = makeCanvas(W, Hh),
    hc = makeCanvas(W, Hh);
  const c = col.getContext('2d'),
    h = hc.getContext('2d');
  const r = mulberry32(42);
  c.fillStyle = '#efe7d6';
  c.fillRect(0, 0, W, Hh);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, W, Hh);
  const beam = '#72523f',
    beamH = '#d8d8d8';
  const both = (fn) => {
    fn(c, beam);
    fn(h, beamH);
  };
  for (let by = 0; by < 2; by++) {
    for (let bx = 0; bx < 2; bx++) {
      const x0 = bx * 256,
        y0 = by * 256;
      const ww = 94,
        wh = 124,
        wx = x0 + 128 - ww / 2,
        wy = y0 + 72;
      const plain = bx === 1 && by === 0;
      if (!plain) {
        c.fillStyle = r() < 0.5 ? '#3d4a35' : '#5a3a26';
        c.fillRect(wx - 30, wy - 4, 26, wh + 8);
        c.fillRect(wx + ww + 4, wy - 4, 26, wh + 8);
        h.fillStyle = '#a8a8a8';
        h.fillRect(wx - 30, wy - 4, 26, wh + 8);
        h.fillRect(wx + ww + 4, wy - 4, 26, wh + 8);
        for (let k = 0; k < 6; k++) {
          c.fillStyle = 'rgba(0,0,0,0.25)';
          c.fillRect(wx - 30, wy + k * 22, 26, 2);
          c.fillRect(wx + ww + 4, wy + k * 22, 26, 2);
        }
        c.fillStyle = '#d9cdb5';
        c.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
        h.fillStyle = '#b0b0b0';
        h.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
        const lit = r() < 0.35;
        const g = c.createLinearGradient(wx, wy, wx + ww, wy + wh);
        g.addColorStop(0, lit ? '#e8b060' : '#2c3640');
        g.addColorStop(0.5, lit ? '#b8743a' : '#151b22');
        g.addColorStop(1, lit ? '#7a4422' : '#3a4650');
        c.fillStyle = g;
        c.fillRect(wx, wy, ww, wh);
        h.fillStyle = '#202020';
        h.fillRect(wx, wy, ww, wh);
        c.fillStyle = '#3a2a1c';
        c.fillRect(wx + ww / 2 - 4, wy, 8, wh);
        c.fillRect(wx, wy + wh / 2 - 4, ww, 8);
        h.fillStyle = '#909090';
        h.fillRect(wx + ww / 2 - 4, wy, 8, wh);
        h.fillRect(wx, wy + wh / 2 - 4, ww, 8);
        c.fillStyle = '#6a4a30';
        c.fillRect(wx - 14, wy + wh + 6, ww + 28, 10);
        h.fillStyle = '#e0e0e0';
        h.fillRect(wx - 14, wy + wh + 6, ww + 28, 10);
        if (r() < 0.4) {
          c.fillStyle = '#5b3b25';
          c.fillRect(wx - 6, wy + wh + 16, ww + 12, 16);
          for (let k = 0; k < 9; k++) {
            c.fillStyle = ['#c0392b', '#e8c13a', '#d35d9c', '#5f8a3a'][Math.floor(r() * 4)];
            c.beginPath();
            c.arc(wx + 4 + k * 11, wy + wh + 14, 6, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      const brace = r();
      both((ctx, s) => {
        ctx.fillStyle = s;
        ctx.fillRect(x0, y0, 6, 256);
        ctx.fillRect(x0 + 250, y0, 6, 256);
        ctx.fillRect(x0, y0, 256, 8);
        ctx.fillRect(x0, y0 + 248, 256, 8);
        if (by === 1) ctx.fillRect(x0, y0 + 227, 256, 5);
        ctx.strokeStyle = s;
        ctx.lineWidth = 12;
        if (plain) {
          ctx.beginPath();
          ctx.moveTo(x0 + 10, y0 + 222);
          ctx.lineTo(x0 + 246, y0 + 12);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x0 + 10, y0 + 12);
          ctx.lineTo(x0 + 246, y0 + 222);
          ctx.stroke();
        }
        if (brace < 0.33) {
          ctx.beginPath();
          ctx.moveTo(x0 + 8, y0 + 228);
          ctx.lineTo(x0 + 44, y0 + 12);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x0 + 248, y0 + 228);
          ctx.lineTo(x0 + 212, y0 + 12);
          ctx.stroke();
        }
        if (brace < 0.15) {
          ctx.beginPath();
          ctx.moveTo(x0 + 8, y0 + 12);
          ctx.lineTo(x0 + 34, y0 + 60);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x0 + 248, y0 + 12);
          ctx.lineTo(x0 + 222, y0 + 60);
          ctx.stroke();
        }
      });
    }
  }
  grime(col, 0.16, 8, noiseA, [20, 14, 6]);
  for (let i = 0; i < 40; i++) {
    const x = r() * W,
      y = r() * Hh,
      l = 30 + r() * 120;
    const g = c.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, 'rgba(60,45,30,0.12)');
    g.addColorStop(1, 'rgba(60,45,30,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 4 + r() * 8, l);
  }
  const height = readHeight(hc);
  addHeightNoise(height, W, Hh, 0.25, 16);
  return { map: layer(col), normalMap: heightToNormal(height, W, Hh, 3) };
}

export function roofTextures() {
  const W = 512;
  const col = makeCanvas(W),
    hc = makeCanvas(W);
  const c = col.getContext('2d'),
    h = hc.getContext('2d');
  const r = mulberry32(5);
  c.fillStyle = '#555';
  c.fillRect(0, 0, W, W);
  h.fillStyle = '#000';
  h.fillRect(0, 0, W, W);
  const rows = 16,
    cols = 12;
  const th = W / rows,
    tw = W / cols;
  for (let ry = 0; ry < rows; ry++) {
    const off = (ry % 2) * tw * 0.5;
    for (let cx = -1; cx <= cols; cx++) {
      const x = cx * tw + off,
        y = ry * th;
      const b = 170 + r() * 70;
      const g = c.createLinearGradient(0, y, 0, y + th);
      g.addColorStop(0, `rgb(${b * 0.7},${b * 0.7},${b * 0.7})`);
      g.addColorStop(1, `rgb(${b},${b},${b})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + 1, y);
      c.lineTo(x + tw - 1, y);
      c.lineTo(x + tw - 1, y + th * 0.7);
      c.quadraticCurveTo(x + tw / 2, y + th * 1.15, x + 1, y + th * 0.7);
      c.closePath();
      c.fill();
      const hg = h.createLinearGradient(0, y, 0, y + th);
      hg.addColorStop(0, '#303030');
      hg.addColorStop(1, '#f0f0f0');
      h.fillStyle = hg;
      h.beginPath();
      h.moveTo(x + 1, y);
      h.lineTo(x + tw - 1, y);
      h.lineTo(x + tw - 1, y + th * 0.7);
      h.quadraticCurveTo(x + tw / 2, y + th * 1.15, x + 1, y + th * 0.7);
      h.closePath();
      h.fill();
    }
  }
  grime(col, 0.25, 8, noiseB, [10, 14, 4]);
  const height = readHeight(hc);
  return { map: layer(col), normalMap: heightToNormal(height, W, W, 4) };
}

export function cobbleTextures() {
  const W = 512;
  const col = makeCanvas(W),
    hc = makeCanvas(W);
  const c = col.getContext('2d'),
    h = hc.getContext('2d');
  const r = mulberry32(9);
  c.fillStyle = '#3d362d';
  c.fillRect(0, 0, W, W);
  h.fillStyle = '#000';
  h.fillRect(0, 0, W, W);
  // Cut staggered flagstones at shared joints. Wrap each border block so
  // both the albedo and the derived normal tile without a seam.
  const rows = 17,
    step = W / rows;
  for (let j = 0; j < rows; j++) {
    const count = 8 + Math.floor(r() * 5);
    const width = W / count,
      x0 = -r() * width;
    let start = x0;
    for (let i = 0; i < count; i++) {
      const end = x0 + width * (i + 1 + (i === count - 1 ? 0 : (r() - 0.5) * 0.48));
      const v = Math.floor(103 + 53 * r());
      const warm = r() * 15;
      const radius = 3 + 4 * r();
      const gray = Math.round(170 + 44 * r());
      for (const offset of [0, W]) {
        if (start + offset > W) continue;
        const x = start + offset + 1,
          y = j * step + 0.8;
        const w = end - start - 1.86,
          hgt = step - 1.53;
        const fill = (ctx, pad, color) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(x + pad, y + pad, w - 2 * pad, hgt - 2 * pad, radius);
          ctx.fill();
        };
        fill(c, 0, '#665e53');
        const gradient = c.createLinearGradient(x, y, x + w * 0.5, y + hgt);
        gradient.addColorStop(0, `rgb(${v + warm + 11},${v + 9},${v + 7 - warm})`);
        gradient.addColorStop(0.23, `rgb(${v + warm},${v},${v - warm})`);
        gradient.addColorStop(1, `rgb(${v + warm - 15},${v - 13},${v - 14 - warm})`);
        fill(c, 1, gradient);
        for (const pad of [0, 1, 2, 3]) {
          const t = Math.floor(gray * (0.55 + pad * 0.15));
          fill(h, pad, `rgb(${t},${t},${t})`);
        }
      }
      start = end;
    }
  }
  grime(col, 0.3, 4, noiseA, [12, 10, 4]);
  const height = readHeight(hc);
  addHeightNoise(height, W, W, 0.3, 32);
  return { map: layer(col), normalMap: heightToNormal(height, W, W, 2.5) };
}

export function grassTextures() {
  const W = 512;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  const img = c.createImageData(W, W);
  const height = new Float32Array(W * W);
  const iw = 1 / W;
  for (let y = 0; y < W; y++) {
    const fy = y * iw;
    for (let x = 0; x < W; x++) {
      const fx = x * iw;
      const n = noiseA.fbm(fx, fy, 4, 4);
      const m = noiseB.fbm(fx, fy, 32, 3);
      const i = (y * W + x) * 4;
      img.data[i] = 70 + n * 60 + m * 30;
      img.data[i + 1] = 95 + n * 55 + m * 25;
      img.data[i + 2] = 35 + n * 20;
      img.data[i + 3] = 255;
      height[y * W + x] = m;
    }
  }
  c.putImageData(img, 0, 0);
  const r = mulberry32(3);
  for (let i = 0; i < 6000; i++) {
    const x = r() * W,
      y = r() * W,
      l = 3 + r() * 7;
    c.strokeStyle = r() < 0.5 ? 'rgba(150,170,70,0.5)' : 'rgba(40,60,20,0.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 3, y - l);
    c.stroke();
  }
  return { map: layer(col), normalMap: heightToNormal(height, W, W, 1.5) };
}

// Split limestone. Every course tiles exactly, including the chipped
// edges. A single height field feeds both mineral shading and tangent
// normals, so the highlights move with the low sun and the mortar stays put.
export function stoneWallTextures() {
  const W = 512,
    rows = 8,
    rh = W / rows;
  const stone = makeCanvas(W),
    c = stone.getContext('2d');
  const raster = c.createImageData(W, W),
    pixels = raster.data;
  const height = new Float32Array(W * W);
  const roll = mulberry32(493);
  for (let j = 0; j < rows; j++) {
    const n = 3 + (j % 3 === 1 ? 0 : 1);
    let left = Math.floor(roll() * W);
    const end = left + W;
    for (let k = 0; k < n; k++) {
      const w = k === n - 1 ? end - left : Math.round(((end - left) / (n - k)) * (0.74 + roll() * 0.52));
      const value = 152 + roll() * 25,
        tone = roll(),
        pitch = (roll() - 0.5) * 0.34;
      const rise = 0.709 + roll() * 0.147;
      const seed = roll() * 244;
      for (let v = 0; v < rh; v++) {
        const y = j * rh + v;
        for (let u = 0; u < w; u++) {
          const x = (left + u) & (W - 1),
            idx = x + y * W;
          const grain = roll() - 0.5;
          const flake = noiseB.get(x * 0.25, y * 0.25, 128);
          const bed = noiseA.get(x * 0.125, y * 0.125, 64);
          const m = noiseB.get(x * 0.0625, y * 0.0625, 32);
          const a = noiseA.get(x * 0.03125, y * 0.03125, 16);
          const edgeU = Math.min(u + 0.5, w - 0.5 - u);
          const edgeV = Math.min(v + 0.5, rh - 0.5 - v);
          const chip = smoothstep(0.78 * flake + 0.22 * bed, 0.56, 0.86);
          const dist = Math.min(edgeU, edgeV) - Math.max(0, 6 - edgeU - edgeV) * 0.35 - 2.15 * chip;
          const edge = smoothstep(dist, 0.72, 4.98);
          const patina = 0.38 * bed + 0.37 * m + 0.25 * a;
          const lamina = noiseB.get(seed + u * 0.021, (v + 8 * m + u * pitch) * 0.15);
          const vein = smoothstep(lamina, 0.66, 0.9);
          const pit = smoothstep(0.68 * flake + 0.32 * m, 0.71, 0.924);
          const grit = grain * 8.7 + (bed - 0.5) * 12 + (flake - 0.5) * 9;
          const tint = value + grit + (patina - 0.5) * 40 + 12 * (lamina - 0.5) - 7 * vein - 24 * pit;
          const mortar = 77 + 20 * m + grit;
          const b = mortar + (tint - mortar) * edge;
          const i = idx * 4;
          pixels[i] = b + 6 * tone;
          pixels[i + 1] = b * (0.955 + 0.026 * a);
          pixels[i + 2] = b * (0.887 + 0.051 * a - 0.041 * tone);
          pixels[i + 3] = 255;
          height[idx] =
            0.234 +
            0.061 * bed +
            0.02 * grain +
            edge *
              (rise -
                0.241 +
                0.146 * (patina - 0.5) -
                0.098 * pit -
                0.047 * chip +
                0.027 * lamina +
                0.075 * flake);
        }
      }
      left += w;
    }
  }
  c.putImageData(raster, 0, 0);
  return { map: layer(stone), normalMap: heightToNormal(height, W, W, 1.72) };
}

// Mossy leaf litter with broken cedar needles in a periodic height field.
// Normal and albedo maps use the same strokes and wrap on all four sides.
export function duffTextures() {
  const w = 512,
    rnd = mulberry32(90114);
  const col = makeCanvas(w),
    c = col.getContext('2d');
  const img = c.createImageData(w, w),
    d = img.data,
    h = new Float32Array(w * w);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / w,
        i = x + y * w;
      const earth = noiseA.fbm(u, v, 8, 4);
      const stone = noiseB.fbm(u, v, 16, 3);
      const litter = stone * 36 + earth * 67 + rnd() * 26;
      const k = smoothstep(earth - 0.5 * stone, 0.45, 0.65);
      d[i * 4] = 49 + litter - k * 18;
      d[i * 4 + 1] = 21 + 0.86 * litter + k * 27;
      d[i * 4 + 2] = 11 + litter * 0.55;
      d[i * 4 + 3] = 255;
      h[i] = earth * 0.77 + stone * 0.3 + rnd() * 0.03;
    }
  function stamp(x, y, angle, len, wid, col, level) {
    const s = Math.sin(angle),
      t = Math.cos(angle);
    const X = x + len * s,
      Y = y + len * t;
    const lo = Math.floor(Math.min(x, X) - wid),
      hi = Math.ceil(Math.max(x, X) + wid);
    for (let j = Math.floor(Math.min(y, Y) - wid); j <= Math.ceil(Math.max(y, Y) + wid); j++)
      for (let k = lo; k <= hi; k++) {
        const f = ((k - x) * s + (j - y) * t) / len;
        if (f <= 0 || f >= 1) continue;
        const a = (k - x) * t - (j - y) * s;
        const l = wid * (0.27 + 3 * f * (1 - f));
        if (Math.abs(a) >= l) continue;
        const index = (j & 511) * w + (k & 511),
          light = 0.84 + (0.22 * a) / l + 0.11 * rnd();
        d[4 * index] = col[0] * light;
        d[4 * index + 1] = col[1] * light;
        d[4 * index + 2] = col[2] * light;
        h[index] += level * (1 - Math.abs(a) / l);
      }
  }
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * 512,
      y = rnd() * 512,
      a = rnd() * Math.PI * 2;
    if (i < 1180)
      stamp(
        x,
        y,
        a,
        3 + 8 * rnd(),
        1.2 + 3 * rnd(),
        [
          [91, 67, 47],
          [131, 117, 88],
          [95, 87, 72],
        ][i % 3],
        0.068,
      );
    else if (i < 1530)
      stamp(
        x,
        y,
        a,
        5 + 21 * rnd(),
        1.7 + 4 * rnd(),
        [
          [135, 67, 26],
          [124, 93, 51],
          [170, 111, 56],
          [212, 165, 61],
          [114, 132, 56],
        ][i % 5],
        0.072,
      );
    else
      stamp(
        x,
        y,
        a,
        8 + 17 * rnd(),
        0.6 + rnd(),
        [
          [79, 61, 31],
          [164, 105, 49],
          [129, 103, 58],
          [176, 126, 73],
        ][i % 4],
        0.061,
      );
  }
  c.putImageData(img, 0, 0);
  return { map: layer(col), normalMap: heightToNormal(h, w, w, 3.7) };
}

export function barkTextures() {
  const W = 512,
    H = 512;
  const col = makeCanvas(W, H);
  const c = col.getContext('2d');
  const img = c.createImageData(W, H);
  const height = new Float32Array(W * H);
  const rnd = mulberry32(1128);
  // Warp several ridged noise bands together. Each octave repeats in
  // both UV directions so the trunk can tile without horizontal seams.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W,
        v = y / H,
        i = (y * W + x) * 4;
      const warp = (noiseB.fbm(u, v, 6, 3) - 0.5) * 0.06;
      let a = u + warp,
        relief = 0;
      for (let k = 0; k < 4; k++) {
        const n = 4 << k;
        const iy = Math.floor(v * n),
          f = v * n - iy;
        const low = noiseA.get(a * n * 6, iy, n * 6);
        const high = noiseA.get(a * n * 6, (iy + 1) % n, n * 6);
        const band = low + (high - low) * f * f * (3 - 2 * f);
        const ridges = 1 - Math.pow(Math.abs(2 * band - 1), 0.46);
        relief += (0.45 + 0.65 * band - ridges * 0.75) * (0.48 / (1 << k));
        a += (band - 0.5) * 0.009;
      }
      const weathering = noiseB.fbm(u, v, 9, 4);
      const lichen = smoothstep(weathering + rnd() * 0.18, 0.75, 0.91);
      const value = relief * 0.8 + weathering * 0.26 + (rnd() - 0.5) * 0.17;
      img.data[i] = 52 + value * 115 + lichen * 8;
      img.data[i + 1] = 45 + value * 83 + lichen * 32;
      img.data[i + 2] = 36 + value * 63 + lichen * 9;
      img.data[i + 3] = 255;
      height[y * W + x] = relief * 0.83 + lichen * 0.12 + rnd() * 0.047;
    }
  }
  c.putImageData(img, 0, 0);
  return { map: layer(col), normalMap: heightToNormal(height, W, H, 4) };
}

export function skinTextures() {
  const W = 256;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  const img = c.createImageData(W, W);
  const height = new Float32Array(W * W);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const fx = x / W,
        fy = y / W;
      const n = noiseA.fbm(fx, fy, 8, 4);
      const m = noiseB.fbm(fx, fy, 28, 3);
      const striation = Math.sin(fx * Math.PI * 18 + n * 5.0) * 0.5 + 0.5;
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, 220 + n * 28 + striation * 12);
      img.data[i + 1] = Math.min(255, 198 + n * 28 - m * 16 + striation * 6);
      img.data[i + 2] = Math.min(255, 192 + n * 24 - m * 18 + striation * 4);
      img.data[i + 3] = 255;
      height[y * W + x] = n * 0.45 + m * 0.3 + striation * 0.25;
    }
  }
  c.putImageData(img, 0, 0);
  return { map: layer(col), normalMap: heightToNormal(height, W, W, 1.9) };
}

// A spray of secondary twigs with alternating pairs of lanceolate needles.
// Dark stalks carry the attachment all the way back to the branch. The gaps
// remain transparent so the same cutout also draws dappled shadows.
export function leafTextures() {
  const d = 768,
    canvas = makeCanvas(d),
    ctx = canvas.getContext('2d'),
    rnd = mulberry32(4163);
  ctx.lineCap = 'round';
  function branch(x, y, X, Y, w, v) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    ctx.lineWidth = w;
    ctx.strokeStyle = v;
    ctx.stroke();
  }
  function slip(x, y, angle, length, value) {
    const s = Math.sin(angle),
      c = Math.cos(angle);
    branch(x, y, x + s * length, y - c * length, 2.6, '#ad9962');
    const width = length * 0.25;
    for (let i = 0; i < 31; i++) {
      const f = rnd();
      const scale = 0.51 + rnd() * 0.66;
      const at = angle + (i % 2 ? 1 : -1) * (0.51 + 0.73 * rnd() - f * 0.3);
      const a = width * scale * (1 - 0.42 * f),
        b = a * 0.292;
      const X = x + length * s * f,
        Y = y - length * c * f;
      const h = at + 0.23 * rnd() - 0.11;
      const v = value * (0.63 + rnd() * 0.36 + 0.2 * f);
      ctx.fillStyle = 'rgb(' + Math.floor(0.97 * v) + ',' + Math.floor(v) + ',' + Math.floor(v * 0.76) + ')';
      ctx.beginPath();
      ctx.ellipse(X + a * Math.sin(h) * 0.68, Y - a * Math.cos(h) * 0.68, b, a, h, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  function frond(x, y, a, l, brightness) {
    const s = l * Math.sin(a),
      c = l * Math.cos(a);
    branch(x, y, x + s, y - c, 4.8, '#81734c');
    for (let i = 0; i < 16; i++) {
      const f = (i + rnd()) / 16;
      const h = a + (i % 2 ? 1 : -1) * (0.52 + rnd() * 0.67) * (1 - 0.36 * f);
      const k = (1 - 0.52 * f) * (0.36 + 0.42 * rnd());
      slip(x + f * s, y - f * c, h, l * k, brightness * (0.69 + 0.35 * rnd() + 0.2 * f));
    }
    slip(x + s, y - c, a, l * 0.39, brightness);
  }
  for (let i = 0; i < 14; i++) {
    const f = (i + 0.55) / 15;
    const x = 384 + 12 * Math.sin(f * 4),
      y = 762 - 481 * f;
    const angle = (i % 2 ? 1 : -1) * (1.55 - 1.14 * f + rnd() * 0.33);
    const k = 126 + 62 * rnd() + 22 * (1 - f);
    const reach = 80 + rnd() * 62;
    branch(x, y, x + reach * Math.sin(angle), y - reach * Math.cos(angle), 7, '#7c6748');
    frond(x + reach * Math.sin(angle), y - reach * Math.cos(angle), angle, k, 172 + 59 * f + rnd() * 36);
  }
  for (let i = 0; i < 15; i++) {
    const f = i / 15;
    branch(
      384 + 12 * Math.sin(f * 4),
      762 - 481 * f,
      384 + 12 * Math.sin((f + 1 / 15) * 4),
      762 - 481 * (f + 1 / 15),
      13 - 9 * f,
      '#8e7653',
    );
    if (i > 1 && i % 2 === 0)
      frond(
        384 + 12 * Math.sin(f * 4),
        762 - 481 * f,
        (i % 4 ? 1 : -1) * (0.14 + rnd() * 0.85),
        130 + 40 * rnd(),
        182 + 66 * f,
      );
  }
  return { ...layer(canvas, true, false), anisotropy: 2 };
}

export function capeTexture(style = 'survey', crest = 'survey') {
  const W = 384,
    H = 768;
  const col = makeCanvas(W, H),
    c = col.getContext('2d');
  const dye = {
    aurora: '#184654',
    sunrise: '#9f4c1a',
    survey: '#213d3b',
    obsidian: '#191b20',
    royal: '#263f64',
    ivory: '#e6d9b5',
    crimson: '#801c28',
  };
  const trim = style === 'ivory' ? '#694a2b' : '#d7a45e';
  const accent = style === 'ivory' ? '#3e5365' : crest === 'wings_gold' ? '#f4c66c' : '#f5e5c1';
  c.fillStyle = dye[style] || dye.survey;
  c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) {
    c.fillStyle = y % 4 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.03)';
    c.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 2) {
    c.fillStyle = 'rgba(0,0,0,.06)';
    c.fillRect(x, 0, 1, H);
  }
  c.strokeStyle = trim;
  for (const margin of [9, 18, 26]) {
    c.lineWidth = margin === 18 ? 3 : 1.25;
    c.strokeRect(margin, margin, W - 2 * margin, H - 2 * margin);
  }
  for (const y of [46, H - 46]) {
    for (let i = 0; i < 12; i++) {
      c.save();
      c.translate(38 + i * 28, y);
      c.rotate(Math.PI / 4);
      c.strokeRect(-5, -5, 10, 10);
      c.restore();
    }
  }
  c.save();
  c.translate(W / 2, H * 0.312);
  const line = (d, color = trim, width = 2) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  };
  const fill = (d, color = accent) => {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  };
  function circle(r) {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.stroke();
  }
  c.strokeStyle = trim;
  c.lineWidth = 2;
  circle(85);
  circle(94);
  for (let i = 0; i < 32; i++) {
    c.rotate(Math.PI / 16);
    if (i % 4 === 0) fill('M0 -119L5 -99H-5Z', trim);
    else line('M0 -98V-105');
  }
  function blade() {
    fill(
      'M0 -74 L7 -60 L4 -10 L25 -15 L17 -4 L6 2 L5 51 L0 77 L-5 51 L-6 2 L-17 -4 L-25 -15 L-4 -10 L-7 -60 Z',
    );
    line('M0 -53V-18M0 6V54', trim, 1.8);
  }
  if (crest === 'vanguard') {
    c.rotate(0.59);
    blade();
    c.rotate(-1.18);
    blade();
  } else if (crest === 'garrison') {
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      fill('M0 -6L-18 -44L0 -72L18 -44Z', i % 2 ? accent : trim);
    }
  } else {
    blade();
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      for (let i = 0; i < 4; i++) {
        const y = -2 + 14 * i,
          x = 146 - 24 * i;
        fill(
          'M14 ' +
            y +
            ' Q30 ' +
            (y - 29) +
            ' ' +
            x +
            ' ' +
            (y - 30) +
            ' Q' +
            (x - 16) +
            ' ' +
            (y - 13) +
            ' ' +
            (x - 42) +
            ' ' +
            (y - 15) +
            ' Q37 ' +
            (y - 15) +
            ' 14 ' +
            y,
          i === 3 ? trim : accent,
        );
      }
      c.restore();
    }
  }
  c.restore();
  if (style === 'aurora') {
    // Eight clock towers embroidered below a curtain of polar lights.
    c.save();
    c.translate(W / 2, H - 87);
    for (let i = 0; i < 143; i++) {
      const phase = (i * Math.PI * 2) / 143;
      const h = 26 * Math.sin(phase) + 11 * Math.cos(phase * 2.1);
      const top = -127 + h + 12 * Math.sin(i * 0.56);
      const x = i * 2 - 142;
      const fade = c.createLinearGradient(0, top, 0, -68 + h);
      fade.addColorStop(0, 'rgba(159,146,255,0)');
      fade.addColorStop(0.66, '#288eab');
      fade.addColorStop(1, '#7efad0');
      c.fillStyle = fade;
      c.fillRect(x, top, 1.54, -68 + h - top);
    }
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate((i - 3.5) * 36, 14 - 18 * Math.cos((i * Math.PI * 3) / 7));
      fill('M-9 0V-31H-12L-6 -42L0 -64L6 -42L12 -31H9V0Z', trim);
      line('M-6 -29H6M-5 -17H5M0 -30V-15', accent, 3);
      c.restore();
    }
    c.restore();
  }
  if (style === 'sunrise') {
    // Three lights and the arch of the aqueduct are stitched into the hem.
    c.save();
    c.translate(W / 2, H - 102);
    for (const s of [-1, 0, 1]) {
      const rise = s === 0 ? 56 : 0;
      c.save();
      c.translate(s * 96, -rise);
      fill(
        'M0 -89 Q2 -66 14 -55 Q31 -34 1 -18 Q-25 -26 -15 -48 Q-6 -61 -5 -69 Q-2 -54 0 -49 Q8 -64 0 -89Z',
        trim,
      );
      fill('M-21 -12H21L12 0H-12Z');
      line('M-25 -16H25M-13 4H13M-8 10H8', trim, 3);
      c.restore();
    }
    line('M-154 24Q0 -126 154 24M-154 34Q0 -116 154 34', trim, 3);
    c.restore();
  }
  grime(col, 0.12, 4, noiseA);
  return layer(col, true, false);
}

export function smokeSprite() {
  const W = 128;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  const img = c.createImageData(W, W);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x / W - 0.5,
        dy = y / W - 0.5;
      const d = Math.sqrt(dx * dx + dy * dy) * 2;
      const n = noiseA.fbm(x / W, y / W, 4, 4);
      let a = Math.max(0, 1 - d);
      a = Math.pow(a, 1.2) * (0.55 + n * 0.9);
      a = Math.min(1, Math.max(0, a * 1.1 - 0.05));
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * (0.82 + n * 0.18);
      img.data[i + 3] = a * 255;
    }
  }
  c.putImageData(img, 0, 0);
  return layer(col, true, false);
}

export function glowSprite() {
  const W = 64;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, W);
  return layer(col, true, false);
}

export function cloudSprite(seed = 1) {
  const W = 256;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  const img = c.createImageData(W, W);
  const nz = new Noise(seed * 31 + 3);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x / W - 0.5) * 2,
        dy = (y / W - 0.55) * 3.2;
      const d = Math.sqrt(dx * dx + dy * dy);
      const n = nz.fbm(x / W, y / W, 4, 5);
      let a = Math.max(0, (1 - d) * 1.6 + (n - 0.5) * 1.6);
      a = Math.min(1, a);
      const shade = 0.7 + 0.3 * (1 - y / W) + (n - 0.5) * 0.2;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * Math.min(1, shade);
      img.data[i + 3] = a * a * 255;
    }
  }
  c.putImageData(img, 0, 0);
  return layer(col, true, false);
}

export function metalTexture() {
  const W = 128;
  const col = makeCanvas(W);
  const c = col.getContext('2d');
  c.fillStyle = '#9aa0a6';
  c.fillRect(0, 0, W, W);
  const r = mulberry32(91);
  for (let i = 0; i < W; i++) {
    c.fillStyle = `rgba(255,255,255,${r() * 0.08})`;
    c.fillRect(0, i, W, 1);
  }
  return layer(col);
}

// Red stores folded rock, green stores patches of scrub and clouds, and
// blue marks eroded channels. Slopes control projection and snow coverage.
export function geology() {
  const W = 256,
    c = makeCanvas(W),
    ctx = c.getContext('2d');
  const raster = ctx.createImageData(W, W);
  for (let z = 0; z < W; z++)
    for (let x = 0; x < W; x++) {
      const u = x / W,
        v = z / W,
        i = 4 * (z * W + x);
      const land = noiseB.fbm(u, v, 4, 5);
      const warp = noiseA.fbm(u, v, 3, 4);
      const a = u + warp * 0.16,
        b = v + land * 0.11;
      const ridge = 2 * Math.abs(noiseB.fbm(a, b, 7, 5) - 0.5);
      const seam = 2 * Math.abs(noiseA.fbm(a, b, 10, 5) - 0.5);
      raster.data[i] = 255 * Math.pow(ridge, 0.51);
      raster.data[i + 1] = 255 * land;
      raster.data[i + 2] = 255 * Math.pow(seam, 0.62);
      raster.data[i + 3] = 255;
    }
  ctx.putImageData(raster, 0, 0);
  const t = layer(c, false);
  t.anisotropy = 2;
  return t;
}
