import { silhouette } from './silhouette.js';
import { Ward } from './ward.js';
import * as THREE from 'three';
import { Masonry } from '../district.js';
import { SPIRE } from '../field.js';
import { Convex, VCylinder, boxPlanes } from '../collision.js';
import { mulberry32 } from '../util.js';
import { applyProbes } from '../irradiance.js';
import { dialFace } from './dial.js';
import { terraces, towerDecks } from './layout.js';

const iron = 0x192539,
  stone = 0x8e8894,
  edge = 0xb8bac2,
  frost = 0xe4f1ff;
const copper = 0x267481,
  brass = 0xd59b4b,
  slate = 0x354561;
const circle = Math.PI * 2;

const oct = new THREE.CylinderGeometry(1, 1, 1, 8);
const lip = new THREE.CylinderGeometry(0.79, 1, 1, 8);
const needle = new THREE.ConeGeometry(1, 1, 8);
const bead = new THREE.SphereGeometry(1, 10, 6);

function steppedTower(world, masonry, glass, { x, z, yaw, deck: y }) {
  const a = masonry,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const block = (px, h, pz, w, dH, d, color, collider = false) => {
    a.box(px, h, pz, w, dH, d, color);
    if (collider) {
      const center = new THREE.Vector3(x + c * px + s * pz, h, z - s * px + c * pz);
      world.col.add(
        new Convex(center, yaw, boxPlanes(0.5 * w, 0.5 * dH, 0.5 * d), 0.5 * Math.hypot(w, dH, d), {
          surface: 'stone',
        }),
      );
    }
  };
  a.basis(x, z, yaw);
  glass.basis(x, z, yaw);
  block(0, y * 0.5, 0, 15, y, 16, stone, true);
  for (const k of [1, 0.43, 0.14]) {
    block(0, k * y - 1.55, 0, 16.32, 0.71, 16.65, iron);
    block(0, k * y - 1, 0, 16.6, 0.52, 16.9, edge);
  }
  // The projecting landing is wide enough for an oblique dive.
  block(0, y - 1.05, 5.5, 19, 1.87, 25, slate, true);
  block(0, y - 0.76, 5.5, 19.38, 0.34, 25.4, brass);
  block(0, y - 0.08, 5.5, 19.4, 0.16, 25.4, frost);
  for (const u of [-1, 1]) {
    const arch = u * 6.7;
    block(arch, (y - 2) * 0.5, 0, 2.04, y - 2, 18, edge);
    block(arch, (y - 2) * 0.5, 9.16, 1.17, y - 2, 0.45, slate);
    for (let k = 0; k < 5; k++)
      block(arch, y - 2.6 - 1.29 * k, 10.8 - k * 0.72, 1.76, 1.43, 9.7 - 1.56 * k, stone);
    // Lancet windows let the lit upper chamber show through.
    for (let i = 1; i <= 2; i++) {
      const mx = u * (1.46 + 1.97 * (i - 1));
      const level = (y - 22) * 0.5;
      block(mx, level + 1.7, 8.1, 1.6, y - 21, 0.32, iron);
      glass.box(mx, level + 1.7, 8.28, 1.09, y - 22, 0.1, i === 1 ? 0xffc36b : 0xff8937);
      for (let j = 0; j < 3; j++) block(mx, 2.57 + (j * (y - 22)) / 3, 8.36, 1.36, 0.39, 0.29, slate);
      block(mx, level + 1.67, 8.37, 0.13, y - 21, 0.28, iron);
    }
    const bx = 8.9 * u;
    for (const bz of [5, 16.8]) {
      block(bx, y + 1.22, bz, 1.14, 2.62, 1.15, edge, true);
      block(bx, y + 2.53, bz, 1.35, 0.42, 1.36, brass);
      glass.piece(bead, bx, y + 3.19, bz, 0.55, 0.76, 0.55, 0xffb545);
      a.piece(needle, bx, y + 4.62, bz, 0.59, 2.15, 0.59, iron);
    }
    for (const beam of [1.35, 0.47]) block(bx, y + beam, 11, 0.31, 0.25, 11.8, brass);
  }
  for (const scale of [5.87, 5.47, 5.1])
    a.piece(
      oct,
      0,
      y - 10,
      8.47 + (5.87 - scale),
      scale,
      1.1,
      scale,
      scale === 5.47 ? brass : iron,
      Math.PI / 2,
    );

  const X = x - 3.4 * s,
    Z = z - 3.4 * c;
  const taper = (low, high, base, top, mat) => {
    a.piece(
      top === 0 ? needle : base === top ? oct : lip,
      0,
      y + 0.5 * (low + high),
      0,
      base,
      high - low,
      base,
      mat,
    );
  };
  // Recurring octagonal towers with alternating glazed ribs.
  a.basis(X, Z, yaw + Math.PI / 8);
  taper(0, 14, 6.68, 6.68, slate);
  taper(0.08, 0.8, 7.53, 6, edge);
  taper(12.77, 14, 7.21, 6.1, edge);
  taper(14, 16.5, 7.6, 6.1, iron);
  taper(16.4, 17, 6.33, 6.33, frost);
  taper(17, 21, 5.92, 5.92, copper);
  taper(21, 22, 6.24, 5.1, brass);
  taper(22, 37, 5.47, 0, copper);
  taper(36, 40, 0.91, 0, iron);
  a.piece(bead, 0, y + 37, 0, 0.68, 0.68, 0.68, brass);
  world.col.add(new VCylinder(X, Z, 6.22, y, y + 21.5, { surface: 'stone' }));
  for (let k = 0; k < 4; k++) {
    const dy = 3.65,
      r = 4.74 - 1.23 * k;
    world.col.add(new VCylinder(X, Z, r, y + 21.5 + dy * k, y + 21.5 + dy * (k + 1), { surface: 'roof' }));
  }
  for (let k = 0; k < 8; k++) {
    const angle = yaw + (k * circle) / 8;
    a.basis(X, Z, angle);
    glass.basis(X, Z, angle);
    a.box(0, y + 6.63, 6.25, 3.26, 10.5, 0.2, iron);
    glass.box(0, y + 6.66, 6.38, 2.47, 9.1, 0.09, 0xffbf60);
    a.box(0, y + 6.63, 6.52, 0.3, 10.33, 0.32, slate);
    for (let j = 0; j < 3; j++) a.box(0, y + 3.58 + j * 3, 6.5, 2.85, 0.19, 0.21, slate);
    for (const sign of [-1, 1]) {
      a.box(sign * 0.69, y + 10.87, 6.55, 0.21, 2.36, 0.21, edge, 0, sign * 0.74);
      a.box(sign * 2.17, y + 6.48, 6.39, 0.41, 12.67, 0.65, stone);
    }
    a.piece(needle, 2.57, y + 18, 6.42, 0.97, 8.4, 0.97, copper);
    a.piece(bead, 2.57, y + 22, 6.42, 0.31, 0.31, 0.31, brass);
    a.box(0, y + 29.5, 2.54, 0.15, 15.86, 0.21, brass, -0.326);
  }
}

function stoneUV(geo) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const side = Math.abs(n.getY(i)) < 0.64;
    uv.setXY(i, side ? (x * n.getZ(i) - z * n.getX(i)) * 0.148 : x * 0.16, side ? y * 0.171 : z * 0.16);
  }
  return geo;
}

function zinc(world) {
  // An unbroken layer of powder collects on upward faces. Preserve the
  // hand-laid roof tile normals underneath for the edge of each drift.
  const material = world.townMats.roofs.clone();
  material.customProgramCacheKey = () => 'carillon-zinc';
  material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 vCover;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCover=vec3(position.xz,normal.y);',
      );
    sh.fragmentShader =
      'varying vec3 vCover;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float dust=.59+.17*sin(vCover.x*.59)*cos(vCover.y*.47)+.17*sin(.96*vCover.y+.4*vCover.x);
      dust+=.054*cos(vCover.x*1.76+vCover.y*1.96)+.13*sin(vCover.y*.082-.24*vCover.x);
      float drift=smoothstep(.196,.69,vCover.z*dust+diffuseColor.b*.39);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.83,.97)*(.58+diffuseColor.b*.37),drift);
    `,
      );
  };
  applyProbes(material, world.shelter.probes);
  world.sunfield.receive(material);
  return material;
}

function townRoof(world, h, flat, index) {
  const a = new Masonry(h.x, h.z, h.yaw);
  a.bands = [];
  const eaves = h.h,
    w = h.w,
    d = h.d;
  // Zinc over flashing, slate chimneys and a short crown rail. Everything
  // here belongs to the destructible owner and follows its index spans.
  if (!flat) {
    a.box(0, h.top + 0.13, 0, w + 1.29, 0.24, 0.5, frost);
    for (const sign of [-1, 1]) {
      a.box(0, eaves - 0.42, d * 0.5 * sign, w + 1.4, 0.28, 0.71, iron);
      a.box(0, eaves - 0.22, d * 0.5 * sign, w + 1.36, 0.12, 0.69, frost);
    }
  } else {
    for (const sign of [-1, 1]) {
      a.box(0, eaves + 1.13, (d * 0.5 - 0.3) * sign, w, 0.16, 0.69, frost);
      a.box((w * 0.5 - 0.3) * sign, eaves + 1.13, 0, 0.69, 0.16, d, frost);
    }
  }
  const sign = index % 2 ? 1 : -1;
  const capX = w * 0.344 * sign,
    capZ = flat ? -d * 0.269 : 0;
  const full = flat ? 3.8 : 2.76;
  a.box(capX, h.top + full / 2 - 0.64, capZ, 1.42, full + 1.44, 1.72, slate);
  a.box(capX, h.top + full, capZ, 1.68, 0.37, 2, iron);
  a.box(capX, h.top + full + 0.19, capZ, 1.69, 0.09, 2.04, frost);
  const c = Math.cos(h.yaw),
    s = Math.sin(h.yaw);
  const center = new THREE.Vector3(
    h.x + c * capX + s * capZ,
    h.top + full / 2 - 0.64,
    h.z - s * capX + c * capZ,
  );
  const column = world.col.add(
    new Convex(center, h.yaw, boxPlanes(0.78, 0.5 * full + 0.87, 0.94), full + 1.7, { surface: 'stone' }),
  );
  column.house = h;
  h.cols.push(column);
  for (let k = 1; k < h.h / 7 - 1; k++)
    for (const side of [-1, 1]) {
      const z = side * (d / 2 + 0.17),
        level = k * 6.4 + 1.02;
      a.box(0, level, z, w + 0.66, 0.26, 0.51, slate);
      if (index % 3 === k % 3) {
        a.box(0, level + 0.18, z, w + 0.94, 0.18, 0.59, edge);
        for (const x of [-1, 0, 1]) a.box(w * 0.37 * x, level - 0.43, z, 0.47, 0.85, 0.67, slate);
      }
    }
  silhouette(world, a, h, index, flat);
  h.lists.trim.push(a.geometry());
}

export class Spires {
  constructor(world) {
    const group = (this.group = new THREE.Group());
    world.scene.add(group);
    group.name = 'Carillon';
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    const glass = new Masonry(),
      stonework = new Masonry();
    const clocks = new THREE.InstancedMesh(
      new THREE.CircleGeometry(4.91, 48),
      new THREE.MeshBasicMaterial({ map: dialFace(), color: new THREE.Color(1.84, 1.44, 1.07) }),
      8,
    );
    for (const t of towerDecks) {
      steppedTower(world, stonework, glass, t);
      const m = new THREE.Matrix4().makeRotationY(t.yaw);
      m.setPosition(t.x + 9.87 * Math.sin(t.yaw), t.deck - 10, t.z + 9.87 * Math.cos(t.yaw));
      clocks.setMatrixAt(t.id, m);
    }
    clocks.computeBoundingSphere();
    const mesh = new THREE.Mesh(stoneUV(stonework.geometry()), world.townMats.stones);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh, new THREE.Mesh(glass.geometry(), lit), clocks);
    this.ward = new Ward(world, group);
    this.spawn = new THREE.Vector3(SPIRE.x, 47.24, -81.84);
    for (const k of [0, 4]) {
      const t = towerDecks[k];
      world.addDepot(
        new THREE.Vector3(t.x - 6, t.deck, t.z + (k ? -1 : 1) * 8.43),
        k ? 'UPPER KEEP' : 'SOUTH CLOCK',
      );
      group.add(world.depots.at(-1).group);
    }
    const rng = mulberry32(3793);
    const start = world.houseSections.length;
    world.houseSections.push({ houses: [], meshes: [] });
    const bricks = [0xe2dcca, 0x8ca6b9, 0xc5b19c, 0x8893ad, 0xb98f77].map((c) => new THREE.Color(c));
    const roofs = [0x577187, 0x283d52, 0x367380, 0xae583c, 0x313850].map((c) => new THREE.Color(c));
    let index = 0;
    for (const { x, z, yaw, w, d, h, flat, material: i } of terraces()) {
      world.addBuilding(x, z, yaw, w, d, h, {
        flat,
        rh: 6 + rng() * 6,
        plaster: bricks[i],
        roofC: roofs[i],
        random: rng,
      });
      townRoof(world, world.houses.at(-1), flat, index++);
    }
    this.sections = world.houseSections.slice(start);
    this.materials = { ...world.townMats, roofs: zinc(world) };
    for (const sec of this.sections) world.compileDistrict(sec, group, this.materials);
  }
  update(eye, game) {
    this.ward.update(eye, game);
  }
}
