import { Vector3 } from 'three';
import { reinforcementSite, sector } from '../field.js';
import { createRayHit } from '../collision.js';

// Resolve a file of two or three around one approach. One reinforcement per
// tick lets the rig cache warm up without spawning a pile of overlapping feet.
const probe = new Vector3(),
  dir = new Vector3(),
  normal = new Vector3(),
  near = [];
const sight = createRayHit();
const fixed = { dynamics: false };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (a, min, max) => Math.min(max, Math.max(min, a));

export function rallyPoint(game, serial, out) {
  const { engineers: e, wave, chapterIdx: chapter, player: p } = game;
  const side = (wave + serial) & 1 ? -1 : 1;
  switch (chapter) {
    case 0:
    case 4: {
      const pilot = e.convoyPos;
      // The first silhouette stays in the open south avenue. Later groups
      // advance on the wagon from the fields on either side of the gate.
      if (wave === 1 && serial === 0) return out.set(0, 0, Math.min(334, pilot.z + 140));
      const far = pilot.z > 195;
      const x = far ? 86 : 34;
      return out.set(x * side, 0, far ? clamp(pilot.z + 28, 238, 308) : Math.min(304, pilot.z + 141));
    }
    case 1: {
      const goal = e.rescue?.sites[wave - 1]?.point ?? e.rescue?.home ?? p.pos;
      return out.set(clamp(goal.x * 0.79 + side * 42, -136, 136), 0, clamp(goal.z + 65, -105, 130));
    }
    case 2:
      if (e.hunt) return e.hunt.rally(serial,wave,out);
      return out.set(clamp(p.pos.x * 0.65, -125, 125) + side * 58, 0, clamp(p.pos.z * 0.8, -242, -207));
    case 3: {
      const guns = e.batteries?.posts;
      const target =
        guns?.find((post) => post.hp > 0 && Math.sign(post.pos.x) === side) ??
        guns?.find((post) => post.hp > 0);
      return out.set((target?.pos.x ?? 0) * 2.8, 0, 280);
    }
    case 5: {
      const tower = e.signals?.points[wave - 1] ?? p.pos;
      return out.set(tower.x + side * 39, 0, tower.z + (tower.z < 604 ? 47 : -41));
    }
    default:
      return out.copy(p.pos).setY(0);
  }
}

export function safeGround(g, point, boss) {
  const zone = sector(g.arena);
  if (dist(zone, point) > zone.radius - 20 || dist(g.player.pos, point) < (boss ? 65 : 50)) return false;
  const wagon = g.engineers.activeConvoy && g.engineers.convoyPos;
  if (wagon && dist(wagon, point) < (wagon.z < 100 ? 134 : 65)) return false;
  if (g.engineers.batteries?.posts.some((post) => dist(point, post.pos) < 57)) return false;
  const radius = boss ? 5.5 : 3.7;
  if (g.titans.some((t) => t.alive && dist(t.root.position, point) < (t.isBoss || boss ? 18 : 13)))
    return false;
  const low = probe.copy(point).setY(radius + 0.2);
  g.world.col.nearby(low, near);
  for (const c of near) if (c.sphere(low, radius, normal) > 0) return false;
  low.y = boss ? 17 : 10.5;
  g.world.col.nearby(low, near);
  for (const c of near) if (c.sphere(low, radius, normal) > 0) return false;
  return true;
}

export function deployment(g, leader, boss, random = Math.random) {
  const p = g.player.pos,
    head = leader ?? new Vector3();
  if (!leader) rallyPoint(g, g.wavePlan.file, head);
  const start = random() * Math.PI * 2;
  let best = null,
    score = Infinity;
  // Prefer a clear opening from the player to the neck and a short flight
  // to the next target. The first few probes keep the group together.
  for (let i = 0; i < 25; i++) {
    const a = start + 2.399963 * i,
      r = i === 0 && !leader ? 0 : (leader ? 21 : 34) + i * (leader ? 3.4 : 4);
    const candidate = reinforcementSite(
      g.world,
      g.arena,
      new Vector3(head.x + Math.sin(a) * r, 0, head.z + Math.cos(a) * r),
      g.titans,
    );
    if (!safeGround(g, candidate, boss)) continue;
    const d = dir
      .subVectors(candidate, p)
      .setY((boss ? 19 : 11) - p.y)
      .length();
    const seen = !g.world.col.raycast(p, dir.normalize(), d - 1, fixed, sight);
    const value = dist(candidate, head) * 0.7 + Math.abs(d - (leader ? 79 : 86)) * 0.41 + (seen ? 0 : 24);
    if (value < score) {
      best = candidate;
      score = value;
    }
    if (score < 16 || (i > 7 && score < 52)) break;
  }
  return best;
}
