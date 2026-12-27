import * as THREE from 'three';
import { boxPlanes, Convex } from './collision.js';

// Curved curtain wall made of independent wedge-shaped piers. The two radial
// faces of a pier are shared exactly by its neighbours. One collider per pier,
// one indexed mesh for the entire ring, including the exposed fracture faces.
const TAU = Math.PI * 2;
const bands = 4;
const columnCount = 160;
const impact = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const surface = { inside: 0, outside: 1, left: 2, right: 3, top: 4 };
const sideFaceCount = 4;
const indicesPerFace = 6;

const merlonWidth = 2.6,
  merlonDepth = 1.8,
  merlonRise = 2.4;
const sampleNormal = new THREE.Vector3();

// The raised blocks live in the same broad-phase cell as their parent.
// A direct hit returns the individual block so a taut cable can slide around
// either corner. Lowering the top plane disables all three together.
class Parapet extends Convex {
  cap(pier, height) {
    this.crown = height;
    this.merlons = [];
    for (let j = -1; j <= 1; j++) {
      const tx = (j * pier.width) / 3;
      const radius = pier.outer - merlonDepth / 2;
      const center = new THREE.Vector3(
        this.cos * tx + this.sin * radius,
        height + merlonRise / 2,
        this.cos * radius - this.sin * tx,
      );
      const tooth = new Convex(
        center,
        pier.yaw,
        boxPlanes(merlonWidth / 2, merlonRise / 2, merlonDepth / 2),
        Math.hypot(merlonWidth, merlonDepth, merlonRise) / 2,
      );
      tooth.rampart = pier;
      this.merlons.push(tooth);
    }
  }
  raycast(o, d, maxT, out) {
    let hit = super.raycast(o, d, maxT, out);
    if (this.rampart.standing < bands) return hit;
    const endY = o.y + d.y * Math.min(maxT, out.t);
    if (Math.max(o.y, endY) < this.crown || Math.min(o.y, endY) > this.crown + merlonRise) return hit;
    for (const piece of this.merlons) if (piece.raycast(o, d, maxT, out)) hit = true;
    return hit;
  }
  sphere(point, r, normal) {
    let depth = super.sphere(point, r, normal);
    if (point.y + r <= this.crown || point.y - r >= this.crown + merlonRise || this.rampart.standing < bands)
      return depth;
    for (const piece of this.merlons) {
      const rise = piece.sphere(point, r, sampleNormal);
      // A merlon's underside is embedded in the walk. Resolving that
      // plane would push the boot down through the floor, then up on
      // the next pass. Let the walk raise it before resolving the side.
      if (rise > depth && sampleNormal.y >= 0) {
        normal.copy(sampleNormal);
        depth = rise;
      }
    }
    return depth;
  }
}

function blockGeometry(pier, band, coords, uv, indices) {
  const { level, bottom, top } = band;
  const { inner, outer, slope, width, yaw } = pier;
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const a = inner * slope,
    b = outer * slope;
  const tl = [-a, top, inner],
    tr = [a, top, inner],
    bl = [-a, bottom, inner],
    br = [a, bottom, inner];
  const fl = [-b, top, outer],
    fr = [b, top, outer],
    ll = [-b, bottom, outer],
    lr = [b, bottom, outer];
  const rise = top - bottom,
    span = outer - inner;
  // Keep the texture continuous across courses. Duplicate vertices between
  // sides to keep the shader's tangent frame crisp on exposed stone.
  function face(p0, p1, p2, p3, w, h, offset = bottom) {
    const base = coords.length / 3;
    for (const [x, y, z] of [p0, p1, p2, p3]) coords.push(c * x + s * z, y, c * z - s * x);
    const v = offset / 8;
    uv.push(0, v, w / 8, v, 0, v + h / 8, w / 8, v + h / 8);
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  band.offset = indices.length;
  face(br, bl, tr, tl, 2 * a, rise);
  face(ll, lr, fl, fr, 2 * b, rise);
  face(bl, ll, tl, fl, span, rise);
  face(lr, br, fr, tr, span, rise);
  face(fl, fr, tl, tr, width, span, 0);
  // Three merlons per bay are added separately, in this same buffer.
  band.length = indices.length - band.offset;
  if (level !== bands - 1) return;
  for (let j = -1; j <= 1; j++) {
    const x = (j * width) / 3;
    const l = x - merlonWidth / 2,
      r = x + merlonWidth / 2,
      z = outer - merlonDepth,
      h = top + merlonRise;
    const A = [l, h, z],
      B = [r, h, z],
      C = [l, top, z],
      D = [r, top, z];
    const E = [l, h, outer],
      F = [r, h, outer],
      G = [l, top, outer],
      H = [r, top, outer];
    face(D, C, B, A, 2.6, 2.4, 0);
    face(G, H, E, F, 2.6, 2.4, 0);
    face(C, G, A, E, 1.8, 2.4, 0);
    face(H, D, F, B, 1.8, 2.4, 0);
    face(E, F, A, B, 2.6, 1.8, 0);
  }
  band.length = indices.length - band.offset;
}

function makePier(world, yaw, angle, index, R, T, H) {
  const cos = Math.cos(angle * 0.5),
    slope = Math.tan(angle * 0.5);
  const inner = cos * R,
    outer = cos * (R + T),
    mid = (inner + outer) * 0.5;
  const width = 2 * mid * slope,
    depth = outer - inner;
  const x = mid * Math.sin(yaw),
    z = mid * Math.cos(yaw);
  const pier = {
    x,
    z,
    yaw,
    inner,
    outer,
    width,
    depth,
    slope,
    index,
    standing: bands,
    blocks: [],
    top: H,
    dead: false,
  };
  const planes = boxPlanes(width / 2, H / 2, depth / 2);
  const unit = 1 / Math.hypot(1, slope);
  for (const side of [0, 1])
    planes[side] = [(side === 0 ? 1 : -1) * unit, 0, -slope * unit, mid * slope * unit];
  const collider = new Parapet(
    new THREE.Vector3(x, H * 0.5, z),
    yaw,
    planes,
    Math.hypot(H / 2, outer * slope, depth / 2),
    { surface: 'stone' },
  );
  collider.rampart = pier;
  collider.cap(pier, H);
  world.col.add(collider);
  pier.collider = collider;
  for (let level = 0; level < bands; level++) {
    const maxHp = level === 0 ? 365 : level === 3 ? 196 : 288;
    pier.blocks.push({
      x,
      z,
      yaw,
      w: width,
      d: depth,
      level,
      pier,
      bottom: (H * level) / bands,
      top: (H * (level + 1)) / bands,
      h: (H * (level + 1)) / bands,
      maxHp,
      hp: maxHp,
      dead: false,
    });
  }
  return pier;
}

export function blockAt(collider, point) {
  const pier = collider?.rampart;
  if (!pier || !pier.standing) return null;
  const level = clamp(Math.floor(point.y / pier.blocks[0].top), 0, pier.standing - 1);
  return pier.blocks[level];
}

export class Ramparts {
  constructor(world, material, radius, thickness, height, gap) {
    this.world = world;
    this.radius = radius;
    this.thickness = thickness;
    this.gap = gap;
    this.angle = (TAU - 2 * gap) / columnCount;
    this.piers = [];
    this.changed = new Set();
    const pos = [],
      uv = [],
      indices = [];
    for (let i = 0; i < columnCount; i++) {
      const yaw = gap + this.angle * (i + 0.5);
      const pier = makePier(world, yaw, this.angle, i, radius, thickness, height);
      this.piers.push(pier);
      for (const block of pier.blocks) blockGeometry(pier, block, pos, uv, indices);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.source = g.index.array.slice();
    g.index.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    world.scene.add(this.mesh);
    this.sync();
  }
  sync() {
    const g = this.mesh.geometry;
    let write = 0;
    const copy = (offset, size) => {
      g.index.array.set(this.source.subarray(offset, offset + size), write);
      write += size;
    };
    for (const pier of this.piers) {
      const i = pier.index;
      const l = this.piers[i - 1]?.standing || 0,
        r = this.piers[i + 1]?.standing || 0;
      for (let k = 0; k < pier.standing; k++) {
        const b = pier.blocks[k];
        copy(b.offset, 2 * indicesPerFace);
        if (k >= l) copy(b.offset + surface.left * indicesPerFace, indicesPerFace);
        if (k >= r) copy(b.offset + surface.right * indicesPerFace, indicesPerFace);
        if (k === pier.standing - 1)
          copy(b.offset + sideFaceCount * indicesPerFace, b.length - sideFaceCount * indicesPerFace);
      }
    }
    g.setDrawRange(0, write);
    g.index.clearUpdateRanges();
    if (write) g.index.addUpdateRange(0, write);
    g.index.needsUpdate = true;
  }
  strike(b, point, damage, defer = false) {
    if (!b || b.dead || !(damage > 0)) return false;
    const w = this.world,
      p = b.pier;
    this.changed.add(p);
    b.hp = Math.max(0, b.hp - damage);
    if (b.hp > 0) {
      w.marks.place(b, point.x, point.y, point.z);
      w.gameRef?.audio.structureCrack?.(point);
      return false;
    }
    for (let level = b.level; level < p.standing; level++) {
      const course = p.blocks[level];
      course.dead = true;
      course.hp = 0;
      w.marks.hide(course);
      w.gameRef?.onHouseCollapse?.(course);
      for (let k = 0; k < 8; k++) {
        const tx = (Math.random() - 0.5) * p.width;
        const tz = (Math.random() - 0.5) * p.depth;
        const yaw = p.yaw,
          co = Math.cos(yaw),
          si = Math.sin(yaw);
        const dx = tx * co + tz * si,
          dz = -tx * si + tz * co;
        w.spawnChunk(
          p.x + dx,
          course.bottom + 2 + Math.random() * (course.top - course.bottom - 4),
          p.z + dz,
          2.1 + Math.random() * 3.1,
          2.75 + Math.random() * 2.8,
          2 + Math.random() * 2.2,
          dx * 1.24,
          Math.random() * 5.5,
          dz * 1.24,
          Math.random() - 0.5,
          Math.random() - 0.5,
          Math.random() - 0.5,
          'stone',
          yaw,
        );
      }
    }
    p.standing = b.level;
    p.dead = !p.standing;
    p.top = b.bottom;
    p.collider.planes[2][3] = p.top - p.collider.c.y;
    if (p.dead) w.col.remove(p.collider);
    w.shelter.invalidate(p);
    impact.set(point.x, Math.max(point.y, b.bottom + 2.5), point.z);
    w.gameRef?.vfx.dust(impact, 9, 20);
    w.gameRef?.audio.buildingCollapse?.(impact);
    w.gameRef?.onDistrictDamage?.(1.5 * (bands - p.standing));
    if (!defer) this.sync();
    return true;
  }
  blast(point, r, force) {
    const d = Math.hypot(point.x, point.z);
    if (d < this.radius - r - 1 || d > this.radius + this.thickness + r + 1) return 0;
    let n = 0;
    for (const p of this.piers) {
      if (!p.standing || (p.x - point.x) ** 2 + (p.z - point.z) ** 2 > (p.width + r) ** 2) continue;
      const dx = point.x - p.x,
        dz = point.z - p.z;
      const lx = Math.abs(dx * p.collider.cos - dz * p.collider.sin),
        lz = dx * p.collider.sin + dz * p.collider.cos;
      const across = Math.max(0, lx - (p.width * 0.5 + lz * p.slope));
      const normal = Math.max(0, Math.abs(lz) - p.depth * 0.5);
      const delta = across * across + normal * normal;
      if (delta > r * r) continue;
      for (const block of p.blocks) {
        if (block.dead) break;
        const dy = Math.max(0, point.y - block.top, block.bottom - point.y);
        const distance = Math.sqrt(delta + dy * dy);
        if (distance >= r) continue;
        if (this.strike(block, point, force * (1 - (0.83 * distance) / r), true)) {
          n++;
          break;
        }
      }
    }
    if (n) this.sync();
    return n;
  }
  reset(damage = null) {
    if (!this.changed.size && !damage?.size) return false;
    let replaced = false;
    const touched = this.changed;
    this.changed = new Set();
    if (damage) for (const owner of damage.keys()) if (owner.pier) touched.add(owner.pier);
    for (const p of touched) {
      const before = p.dead;
      p.standing = 0;
      for (const b of p.blocks) {
        b.hp = damage?.get(b) ?? b.maxHp;
        b.dead = b.hp <= 0;
        if (b.hp < b.maxHp) this.changed.add(p);
        if (!b.dead) p.standing++;
      }
      p.dead = !p.standing;
      p.top = p.standing ? p.blocks[p.standing - 1].top : 0;
      p.collider.planes[2][3] = p.top - p.collider.c.y;
      if (p.dead !== before) {
        if (p.dead) this.world.col.remove(p.collider);
        else this.world.col.add(p.collider);
        replaced = true;
      }
      this.world.shelter.invalidate(p);
    }
    this.sync();
    return replaced;
  }
}

export function sealCollider(radius, width, depth, maxHeight) {
  const wall = new Convex(
    new THREE.Vector3(0, 0, radius + depth / 2),
    0,
    boxPlanes(width / 2, 0, depth * 0.46),
    Math.hypot(width / 2, maxHeight, depth * 0.46),
    { surface: 'stone' },
  );
  wall.movingTop = true;
  setSealHeight(wall, 0);
  return wall;
}
export function setSealHeight(wall, height) {
  wall.planes[2][3] = height > 0 ? height : -10;
}
