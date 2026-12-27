import * as THREE from 'three';

const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const tau = Math.PI * 2;

// Face plates use a shared texture. The hinges and winding teeth are separate
// solids on the carriage, so even the nearest approach keeps its parallax.
export function dialFace(warden = false) {
  const side = warden ? 1024 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.scale(side / 512, side / 512);
  ctx.translate(256, 256);
  const ink = warden ? '#ffe7ab' : '#1a2836';
  const grad = ctx.createRadialGradient(-14, -36, 43, 0, 0, 254);
  grad.addColorStop(0, warden ? '#fff7c0' : '#c79352');
  grad.addColorStop(0.35, warden ? '#af4516' : '#fff3c6');
  grad.addColorStop(0.72, warden ? '#501e0b' : '#ffdea0');
  grad.addColorStop(1, warden ? '#241623' : '#8f5618');
  ctx.fillStyle = grad;
  ctx.fillRect(-256, -256, 512, 512);
  ctx.strokeStyle = ctx.fillStyle = ink;
  const ring = (r, w) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.stroke();
  };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [radius, width] of [
    [245, 6],
    [222, 3.8],
    [215, 1.5],
    [146, 2.3],
    [139, 4.8],
    [94, 2.8],
    [87, 1.4],
    [60, 2.2],
    [33, 8],
  ])
    ring(radius, width);
  ctx.font = 'bold 48px "Times New Roman", serif';
  for (let i = 0; i < 120; i++) {
    if (i % 10 === 0) {
      ctx.fillText(roman[i / 10], 0, -177, 77);
      ctx.fillRect(-4, -246, 8, 24);
    }
    if (i % 5 === 0) ctx.fillRect(-1.5, -244, 3, 18);
    if (i % 2 === 0) {
      ctx.fillRect(-0.9, -242, 1.8, 12);
      ctx.fillRect(-1.5, -138, 3, 9);
    }
    if (i % 15 === 0) {
      ctx.beginPath();
      ctx.moveTo(0, -51);
      ctx.bezierCurveTo(-23, -85, -24, -110, 0, -130);
      ctx.bezierCurveTo(24, -110, 23, -85, 0, -51);
      ctx.stroke();
      ctx.fillRect(-1.5, -128, 3, 76);
    }
    ctx.rotate(tau / 120);
  }
  if (!warden) {
    const hand = (angle, h, w) => {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillRect(-w / 2, -h + 13, w, h + 46);
      ctx.beginPath();
      ctx.moveTo(0, -h - 8);
      ctx.lineTo(11, -h + 29);
      ctx.lineTo(0, -h + 51);
      ctx.lineTo(-11, -h + 29);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    hand((tau * 8.76) / 12, 141, 13);
    hand(tau * 0.776, 206, 9);
    ring(12, 24);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
