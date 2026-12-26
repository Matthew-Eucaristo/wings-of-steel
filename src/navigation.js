import { Vector3 } from 'three';
// Ground planners live in world space. This grid is derived from the low
// collision footprints, including rotated houses and the aqueduct piers. It is
// shared by all attackers. A new route depends on the actor's clearance and
// whether that actor can break through a building.
import { sector } from './field.js';

const step = 2.5;
const maxRadius = 4.25;
const edge = 24;
const diagonal = Math.SQRT2;
const absolute = Math.abs;
const square = (x) => x * x;

function distance(c, x, z) {
  if (c.round) return Math.sqrt(square(x - c.x) + square(z - c.z)) - c.r;
  const dx = x - c.x,
    dz = z - c.z;
  const u = absolute(c.cos * dx - c.sin * dz) - c.w,
    v = absolute(c.sin * dx + c.cos * dz) - c.d;
  return u > 0 && v > 0 ? Math.sqrt(u * u + v * v) : Math.max(u, v);
}

// Only the ground footprint is used. Exclude upper storeys, arch decks,
// shingle faces and fixtures narrow enough to step over.
function footprint(c) {
  if (c.kind === 'cyl') {
    if (c.y0 > 0.6 || c.y1 < 2 || c.r < 0.44) return;
    return { x: c.x, z: c.z, r: c.r, round: true };
  }
  if (c.rampart || c.kind !== 'convex' || c.planes.length !== 6) return;
  const p = c.planes;
  if (c.c.y - p[3][3] > 0.6 || c.c.y + p[2][3] < 2 || p[3][1] !== -1 || p[2][1] !== 1) return;
  const w = p[0][3],
    d = p[4][3];
  if (w < 0.65 || d < 0.65) return;
  return { x: c.c.x, z: c.c.z, w, d, cos: c.cos, sin: c.sin, r: Math.sqrt(w * w + d * d), house: c.house };
}

export class Navigation {
  constructor(world, arena) {
    const zone = sector(arena);
    this.zone = zone;
    this.span = Math.ceil(zone.radius / step) * 2 + 1;
    this.half = (this.span - 1) / 2;
    this.length = this.span * this.span;
    this.fixed = new Float32Array(this.length);
    this.limit = new Float32Array(this.length);
    this.demolition = new Float32Array(this.length);
    this.cost = new Float32Array(this.length);
    this.score = new Float32Array(this.length);
    this.parent = new Int32Array(this.length);
    this.state = new Int32Array(this.length);
    this.queue = new Int32Array(this.length);
    this.queueAt = new Int32Array(this.length);
    this.route = new Int32Array(this.length);
    this.steps = [1, -1, this.span, -this.span, this.span + 1, this.span - 1, 1 - this.span, -this.span - 1];
    this.search = 0;
    this.revision = 0;
    this.terrain = world;
    this.rebuild();
  }
  x(i) {
    return this.zone.x + step * ((i % this.span) - this.half);
  }
  z(i) {
    return this.zone.z + step * (Math.floor(i / this.span) - this.half);
  }
  cell(x, z) {
    const a = Math.round((x - this.zone.x) / step) + this.half;
    const b = Math.round((z - this.zone.z) / step) + this.half;
    return a < 0 || b < 0 || a >= this.span || b >= this.span ? -1 : a + b * this.span;
  }
  rebuild() {
    this.revision++;
    this.dirty = false;
    this.demolition.fill(0);
    this.fixed.fill(20);
    this.limit.fill(20);
    const radius = this.zone.radius - edge;
    for (let i = 0; i < this.length; i++) {
      const dx = this.x(i) - this.zone.x,
        dz = this.z(i) - this.zone.z;
      if (dx * dx + dz * dz > radius * radius) this.fixed[i] = this.limit[i] = -99;
    }
    for (const col of this.terrain.col.statics) {
      const f = footprint(col);
      if (!f || f.house?.dead) continue;
      const center = this.cell(f.x, f.z);
      if (center < 0) continue;
      const extent = Math.ceil((f.r + maxRadius) / step);
      for (let v = -extent; v <= extent; v++)
        for (let u = -extent; u <= extent; u++) {
          const i = center + v * this.span + u;
          if (i < 0 || i >= this.length || this.fixed[i] < 0) continue;
          const d = distance(f, this.x(i), this.z(i));
          if (d > maxRadius) continue;
          this.limit[i] = Math.min(this.limit[i], d);
          if (f.house) {
            // A tall neighboring house must never be bypassed merely because
            // its expanded footprint overlaps a shorter one in this cell.
            this.demolition[i] = Math.max(this.demolition[i], f.house.top);
          } else this.fixed[i] = Math.min(this.fixed[i], d);
        }
    }
  }
  walkable(i, r, crush) {
    return (
      i >= 0 &&
      i < this.length &&
      this.fixed[i] >= r &&
      (this.limit[i] >= r || (crush > this.demolition[i] && this.demolition[i] > 0))
    );
  }
  nearest(pos, r, crush) {
    const x = pos.x - this.zone.x,
      z = pos.z - this.zone.z;
    // Targets may be high on the wall, not on a reachable cell.
    const f = Math.min(1, (this.zone.radius - edge) / Math.max(1, Math.sqrt(x * x + z * z)));
    const center = this.cell(this.zone.x + x * f, this.zone.z + z * f);
    let best = -1,
      dist = Infinity;
    for (let ring = 0; ring <= 14; ring++) {
      for (let v = -ring; v <= ring; v++) {
        for (let u = -ring; u <= ring; u++) {
          if (absolute(u) !== ring && absolute(v) !== ring) continue;
          const i = center + u + v * this.span;
          if (!this.walkable(i, r, crush)) continue;
          const d = square(this.x(i) - pos.x) + square(this.z(i) - pos.z);
          if (d < dist) {
            dist = d;
            best = i;
          }
        }
      }
      if (best !== -1) return best;
    }
    return -1;
  }
  // Supercover a segment, checking both cells if it passes over a corner.
  clear(start, end, r, crush = 0) {
    if (start < 0 || end < 0) return false;
    const dx = (end % this.span) - (start % this.span);
    const dz = Math.floor(end / this.span) - Math.floor(start / this.span);
    const nx = absolute(dx),
      nz = absolute(dz),
      u = Math.sign(dx),
      v = Math.sign(dz) * this.span;
    let i = start;
    for (let x = 0, z = 0; x < nx || z < nz;) {
      const q = (1 + 2 * x) * nz - (1 + 2 * z) * nx;
      if (q === 0) {
        if (!this.walkable(i + u, r, crush) || !this.walkable(i + v, r, crush)) return false;
        i += u + v;
        x++;
        z++;
      } else if (q < 0) {
        i += u;
        x++;
      } else {
        i += v;
        z++;
      }
      if (!this.walkable(i, r, crush)) return false;
    }
    return true;
  }
  // Indexed min heap. A better route decreases the old key in place, so the
  // frontier cannot grow past the fixed grid capacity.
  push(i) {
    let slot = this.state[i] === this.search ? this.queueAt[i] : this.count++;
    this.state[i] = this.search;
    while (slot > 0) {
      const up = (slot - 1) >> 1,
        other = this.queue[up];
      if (this.score[other] <= this.score[i]) break;
      this.queueAt[other] = slot;
      this.queue[slot] = other;
      slot = up;
    }
    this.queueAt[i] = slot;
    this.queue[slot] = i;
  }
  pop() {
    const head = this.queue[0],
      next = this.queue[--this.count];
    this.state[head] = -this.search;
    if (!this.count) return head;
    let slot = 0;
    while (true) {
      let child = slot * 2 + 1;
      if (child >= this.count) break;
      if (child + 1 < this.count && this.score[this.queue[child + 1]] < this.score[this.queue[child]]) child++;
      const v = this.queue[child];
      if (this.score[v] >= this.score[next]) break;
      this.queueAt[v] = slot;
      this.queue[slot] = v;
      slot = child;
    }
    this.queue[slot] = next;
    this.queueAt[next] = slot;
    return head;
  }
  find(start, end, r, crush, path) {
    path.length = 0;
    this.expanded = 0;
    if (start < 0 || end < 0) return;
    if (++this.search > 1e9) {
      this.state.fill(0);
      this.search = 1;
    }
    if (this.clear(start, end, r)) {
      path.push(end);
      return;
    }
    const tx = end % this.span,
      tz = Math.floor(end / this.span);
    this.count = 0;
    this.score[start] = 0;
    this.cost[start] = 0;
    this.parent[start] = -1;
    this.push(start);
    let best = start,
      bestH = Infinity;
    while (this.count && this.expanded < 7200) {
      const i = this.pop();
      this.expanded++;
      const dx = absolute((i % this.span) - tx),
        dz = absolute(Math.floor(i / this.span) - tz);
      const h = Math.max(dx, dz) + (diagonal - 1) * Math.min(dx, dz);
      if (h < bestH) {
        best = i;
        bestH = h;
      }
      if (i === end) break;
      for (let k = 0; k < 8; k++) {
        const node = i + this.steps[k];
        if (this.state[node] === -this.search || !this.walkable(node, r, crush)) continue;
        if (k >= 4) {
          const sx = this.steps[k] > 0 ? this.span : -this.span;
          if (!this.walkable(i + sx, r, crush) || !this.walkable(node - sx, r, crush)) continue;
        }
        const penalty = this.limit[node] < r ? 1.9 : this.limit[node] < r + 1 ? 1.12 : 1;
        const dist = this.cost[i] + (k >= 4 ? diagonal : 1) * penalty;
        if (this.state[node] === this.search && dist >= this.cost[node]) continue;
        const du = absolute((node % this.span) - tx),
          dv = absolute(Math.floor(node / this.span) - tz);
        const remain = Math.max(du, dv) + (diagonal - 1) * Math.min(du, dv);
        this.cost[node] = dist;
        this.parent[node] = i;
        this.score[node] = dist + remain * 1.09;
        this.push(node);
      }
    }
    let size = 0;
    for (let a = best; a !== start; a = this.parent[a]) this.route[size++] = a;
    // String-pull around corners without cutting through a short building
    // unless the original route deliberately chose to break it.
    for (let a = start, j = size - 1; j >= 0;) {
      let i = j;
      while (i > 0 && this.clear(a, this.route[i - 1], r)) i--;
      a = this.route[i];
      path.push(a);
      j = i - 1;
    }
  }
}

export class Chase {
  path = [];
  due = 0;
  goal = -1;
  revision = -1;
  cursor = 0;
  aim(nav, pos, target, dt, t) {
    const dx = target.x - pos.x,
      dz = target.z - pos.z;
    const direct = Math.atan2(dx, dz);
    const r = Math.min(4, t.s * 1.2 + 0.37);
    if (dx * dx + dz * dz < 64) return direct;
    const h = t.height * (t.type === 'armored' || t.type === 'tank' ? 1.45 : 1.05);
    this.due -= dt;
    if (this.due <= 0 || this.revision !== nav.revision) {
      const end = nav.nearest(target, r, 0);
      const start = nav.nearest(pos, r, h);
      if (end < 0 || start < 0) return direct;
      if (
        this.revision !== nav.revision ||
        this.cursor >= this.path.length ||
        end !== this.goal ||
        t.stuckT > 0.45
      ) {
        this.cursor = 0;
        nav.find(start, end, r, h, this.path);
        this.revision = nav.revision;
        this.goal = end;
      }
      this.due = 0.47 + 0.031 * (t.seed % 13);
    }
    while (this.cursor < this.path.length) {
      const i = this.path[this.cursor];
      const x = nav.x(i) - pos.x,
        z = nav.z(i) - pos.z;
      if (x * x + z * z > square(Math.max(2.6, t.speed * 0.26))) return Math.atan2(x, z);
      this.cursor++;
    }
    return direct;
  }
}

const nearby = [];
const normalMarket = new Vector3(),
  contact = new Vector3();
const push = { x: 0, y: 0, z: 0 };
// CollisionWorld stores rotated and destructible footprints in local buckets.
// Resolve in the horizontal plane so a low lintel cannot push a pursuer
// underground. A charge damages a breakable obstacle on contact, never after
// passing through it.
export function resolveStructures(t, dt, jumping = false) {
  const pos = t.root.position;
  const rad = 1.2 * t.s;
  const heavy = t.type === 'armored' || t.type === 'tank';
  const crush = t.height * (heavy ? 1.45 : 1.05);
  const world = t.game.world;
  const colliders = world.col.nearby(pos, nearby);
  let hit = false;
  for (const c of colliders) {
    if (c.house?.dead) continue;
    // A giant steps over the counter. Its weight breaks the frame on contact
    // without making the planner route around such a small obstacle.
    if (c.house?.market) {
      if (
        c === c.house.bench &&
        pos.y < 1.3 &&
        !t.passive &&
        t.alive &&
        c.sphere(contact.copy(pos).setY(0.59), rad, normalMarket) > 0
      ) {
        world.damageHouse(c.house, pos, null, 90);
      }
      continue;
    }
    const round = c.kind === 'cyl';
    if (round && (c.r < 0.44 || pos.y >= c.y1 || pos.y + t.height <= c.y0)) continue;
    if (
      !round &&
      (c.kind !== 'convex' ||
        c.planes.length !== 6 ||
        c.planes[3][1] !== -1 ||
        c.c.y - c.planes[3][3] > 0.6 ||
        c.c.y + c.planes[2][3] < Math.max(2, pos.y + 0.02))
    )
      continue;
    const dx = pos.x - (round ? c.x : c.c.x),
      dz = pos.z - (round ? c.z : c.c.z);
    const area = rad + (round ? c.r : c.radius);
    if (dx * dx + dz * dz >= area * area) continue;
    let nx, nz, amount;
    if (round) {
      const d = Math.sqrt(dx * dx + dz * dz);
      nx = d > 0.0001 ? dx / d : 1;
      nz = d > 0.0001 ? dz / d : 0;
      amount = area - d;
    } else {
      const x = c.cos * dx - c.sin * dz,
        z = c.sin * dx + c.cos * dz;
      const ox = rad + c.planes[0][3] - absolute(x);
      const oz = rad + c.planes[4][3] - absolute(z);
      if (ox <= 0 || oz <= 0) continue;
      const u = ox < oz ? (x < 0 ? -1 : 1) : 0;
      const v = ox < oz ? 0 : z < 0 ? -1 : 1;
      nx = c.cos * u + c.sin * v;
      nz = -c.sin * u + c.cos * v;
      amount = Math.min(ox, oz);
    }
    const house = c.house;
    if (house && house.top < crush && !t.passive && t.alive && (t.speed > 0.75 || jumping)) {
      push.x = Math.sin(t.heading);
      push.z = Math.cos(t.heading);
      if (world.damageHouse(house, pos, push, (heavy || t.lunge > 0 || jumping ? 220 : 85) * dt * 4)) {
        t.game.onHouseDown(house, pos);
        continue;
      }
    }
    hit = true;
    pos.x += nx * amount;
    pos.z += nz * amount;
  }
  return hit;
}
