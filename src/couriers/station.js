import * as T from 'three';
import { Masonry } from '../district.js';
import { glowSprite } from '../textures.js';
import { mulberry32 } from '../util.js';

const ink = '#202331',
  saffron = '#915224';
const families = [
  'Adair',
  'Alden',
  'Barlow',
  'Blythe',
  'Calder',
  'Callow',
  'Coates',
  'Dawes',
  'Elder',
  'Farley',
  'Ferris',
  'Gill',
  'Hale',
  'Harker',
  'Ives',
  'Keel',
  'Locke',
  'Marsh',
  'North',
  'Oakes',
  'Parr',
  'Pike',
  'Pryce',
  'Reed',
  'Rowan',
  'Shaw',
  'Thorn',
  'Trask',
  'Ward',
  'Wren',
];
const given = [
  'Nell',
  'Bea',
  'Rose',
  'Theo',
  'Ash',
  'Corin',
  'Ella',
  'Ed',
  'Lynn',
  'Wes',
  'Tess',
  'Seth',
  'Dara',
  'Bram',
  'Rin',
  'Sable',
  'Alma',
  'Merrick',
  'Orla',
  'Finn',
  'Hal',
  'Ollie',
  'Alin',
  'Mae',
  'May',
  'Hugh',
  'Annie',
  'Lena',
  'Perry',
  'Ilsa',
];
// Three pages with ten unique entries each. The same ink artwork is
// used in the wide shot and in the macro view of the wet list.
function pages() {
  const paper = document.createElement('canvas');
  paper.width = 1536;
  paper.height = 698;
  const ctx = paper.getContext('2d'),
    rng = mulberry32(84138);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(512 * i, 0);
    const g = ctx.createLinearGradient(0, 560, 512, 390);
    g.addColorStop(0, '#b7915d');
    g.addColorStop(0.08, '#edd5a3');
    g.addColorStop(0.7, '#f8e0b0');
    g.addColorStop(1, '#dabc84');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 698);
    ctx.strokeStyle = '#90644d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(19, 22, 474, 652);
    ctx.fillStyle = saffron;
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Georgia,serif';
    ctx.fillText('H A L V A R D     •     X I V', 256, 60);
    ctx.fillStyle = ink;
    ctx.font = 'bold 38px Georgia,serif';
    ctx.fillText('SOUTH GATE', 256, 107);
    ctx.fillStyle = saffron;
    ctx.font = '600 19px Georgia,serif';
    ctx.fillText('F A M I L I E S      /      ' + ['I', 'II', 'III'][i], 256, 137);
    ctx.strokeRect(42, 156, 428, 1);
    ctx.textAlign = 'left';
    for (let k = 0; k < 10; k++) {
      const j = i * 10 + k,
        y = 197 + 44 * k;
      ctx.fillStyle = '#504233';
      ctx.font = '18px Georgia,serif';
      ctx.fillText(String(j + 1).padStart(2, '0'), 47, y - 1);
      ctx.fillStyle = ink;
      ctx.font = 'italic 34px Georgia,serif';
      ctx.save();
      ctx.translate(101, y);
      ctx.rotate(rng() * 0.018 - 0.009);
      ctx.fillText(families[j] + ', ' + given[j], 0, 0);
      ctx.restore();
      ctx.strokeStyle = '#925f51';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(43, y + 10);
      ctx.lineTo(462, y + 10);
      ctx.stroke();
      ctx.strokeRect(438, y - 16, 16, 16);
    }
    ctx.fillStyle = saffron;
    ctx.font = 'italic 19px Georgia,serif';
    ctx.fillText('Gate watch    /    Book IV', 47, 647);
    ctx.strokeStyle = '#af3927';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(410, 639, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 20px serif';
    ctx.fillStyle = '#af3927';
    ctx.fillText('IV', 399, 645);
    for (let j = 0; j < 380; j++) {
      const x = 26 + rng() * 434,
        y = 167 + rng() * 454,
        r = 1 + 4 * rng() ** 3;
      ctx.fillStyle = 'rgba(82,65,30,.085)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let j = 0; j < 17; j++) {
      const x = 67 + 385 * rng(),
        y = 47 + 578 * rng();
      const stain = ctx.createRadialGradient(x, y, 0, x, y, rng() * 30 + 29);
      stain.addColorStop(0, '#84533b0d');
      stain.addColorStop(0.85, '#84533b24');
      stain.addColorStop(1, '#84533b00');
      ctx.fillStyle = stain;
      ctx.fillRect(x - 70, y - 70, 140, 140);
    }
    ctx.restore();
  }
  // Pull ink towards the bottom of a rain spot with fine capillary streaks.
  const pixels = ctx.getImageData(0, 0, 1536, 698);
  const raw = pixels.data;
  for (let y = 600; y > 176; y--)
    for (let x = 0; x < paper.width; x++) {
      const k = 4 * (y * paper.width + x);
      if (raw[k] > 115 || rng() > 0.104) continue;
      const l = 3 + Math.floor(22 * rng() ** 2);
      for (let j = 1; j <= l; j++) {
        const q = k + j * 4 * paper.width;
        for (let c = 0; c < 3; c++) raw[q + c] *= 1 - (1 - j / l) * 0.29;
      }
    }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.74, metalness: 0.04 });
  return Array.from({ length: 3 }, (_, i) => {
    const mesh = new T.PlaneGeometry(0.265, 0.363, 18, 15),
      p = mesh.attributes.position,
      u = mesh.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const v = u.getX(k),
        h = u.getY(k);
      p.setZ(k, 0.002 + 0.0018 * Math.sin(13 * v + h * 6) + 0.009 * Math.pow(2 * v - 1, 4) * (0.4 + h));
      u.setX(k, (v * 0.994 + 0.003 + i) / 3);
    }
    mesh.computeVertexNormals();
    const page = new T.Mesh(mesh, material);
    page.rotation.order = 'YXZ';
    page.rotation.set(-Math.PI / 2, [0.13, 0.02, -0.12][i], 0);
    page.position.set((i - 1) * 0.251, 0.954 + 0.004 * i, i === 1 ? -0.04 : 0.017);
    page.receiveShadow = true;
    return page;
  });
}

export function lantern() {
  const lamp = new T.Group(),
    frame = new Masonry();
  const iron = 0x2c241f,
    gold = 0xd79d43;
  const cy = new T.CylinderGeometry(1, 1, 1, 32),
    cone = new T.ConeGeometry(1, 1, 24);
  const ring = new T.TorusGeometry(0.092, 0.006, 8, 32);
  for (const [h, r, t, c] of [
    [0.013, 0.109, 0.026, iron],
    [0.032, 0.1, 0.013, gold],
    [0.055, 0.092, 0.028, iron],
    [0.074, 0.097, 0.011, gold],
    [0.26, 0.097, 0.011, gold],
    [0.28, 0.089, 0.032, iron],
    [0.313, 0.079, 0.011, gold],
    [0.34, 0.04, 0.039, iron],
    [0.357, 0.048, 0.008, gold],
  ])
    frame.piece(cy, 0, h, 0, r, t, r, c);
  frame.piece(cone, 0, 0.32, 0, 0.101, 0.08, 0.101, iron);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3;
    frame.piece(cy, 0.084 * Math.sin(a), 0.166, 0.084 * Math.cos(a), 0.006, 0.209, 0.006, iron);
  }
  frame.piece(ring, 0, 0.32, 0, 1, 1, 1.36, gold);
  const solid = new T.Mesh(
    frame.geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.53, roughness: 0.31 }),
  );
  lamp.add(solid);
  cy.dispose();
  cone.dispose();
  ring.dispose();
  const core = new T.Mesh(
    new T.CylinderGeometry(0.078, 0.078, 0.181, 20),
    new T.MeshBasicMaterial({ color: new T.Color(5.2, 2.22, 0.38) }),
  );
  core.position.y = 0.167;
  lamp.add(core);
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: glowSprite(),
      color: 0xff9b3b,
      opacity: 0.62,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.position.y = 0.18;
  halo.scale.setScalar(0.91);
  lamp.add(halo);
  return { lamp, core, halo };
}

export function station(withPages = true) {
  const group = new T.Group(),
    wood = new Masonry(),
    rng = mulberry32(145);
  const walnut = 0x663e2f,
    bronze = 0xbc894b,
    slate = 0x172434;
  for (let i = 0; i < 7; i++) {
    wood.box(0, 0.895, (i - 3) * 0.104, 1.82, 0.084, 0.103, [0x936244, 0x795036, 0x704430, 0x865138][i % 4]);
    for (let k = 0; k < 22; k++) {
      wood.box(
        (rng() - 0.5) * 1.2,
        0.9372,
        (i - 3) * 0.104 + 0.098 * (rng() - 0.5),
        0.06 + 0.47 * rng(),
        0.0003,
        0.0008 + rng() * 0.0026,
        walnut,
      );
    }
  }
  for (const x of [-0.75, 0.75]) {
    for (const z of [-0.255, 0.255]) {
      wood.box(x, 0.423, z, 0.097, 0.86, 0.097, walnut);
      wood.box(x, 0.054, z, 0.121, 0.108, 0.121, slate);
      wood.box(x, 0.687, z, 0.115, 0.079, 0.123, bronze);
    }
    wood.box(x, 0.781, 0, 0.098, 0.173, 0.71, walnut);
    wood.box(x, 0.184, 0, 0.062, 0.09, 0.577, walnut);
    wood.box(x, 0.941, 0, 0.032, 0.008, 0.72, bronze);
  }
  wood.box(0, 0.2, 0, 1.49, 0.075, 0.09, walnut);
  wood.box(0, 0.943, 0, 0.88, 0.011, 0.536, 0x553027);
  wood.box(0, 0.948, 0, 0.851, 0.002, 0.51, bronze);
  wood.box(0, 0.95, 0, 0.844, 0.003, 0.503, 0x392932);
  const table = new T.Mesh(
    wood.geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 }),
  );
  table.castShadow = table.receiveShadow = true;
  group.add(table);
  const lamp = lantern();
  group.add(lamp.lamp);
  const folio = new T.Group();
  if (withPages) folio.add(...pages());
  folio.rotation.y = Math.PI;
  group.add(folio);
  return { group, folio, ...lamp };
}
