import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Scene, Matrix4 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import {
  FORGE,
  crystalHull,
  growHull,
  extension,
  vertex,
  eruptionHits,
  surfaceAt,
} from '../src/combat/crystal.ts';
import { ShifterAbilities } from '../src/entities/shifters.ts';
import { Fragments } from '../src/fragments.js';

const v = (...a) => new Vector3(...a),
  down = v(0, -1, 0);
const near = (x, y, e = 1e-6) => assert.ok(Math.abs(x - y) < e, `${x} vs ${y}`);
const noop = () => {};
const box = (center, ...dims) => new Convex(center, 0, boxPlanes(...dims), Math.hypot(...dims));

test('seven faces and the apex agree with a vertically scaled hull at every stage of growth', () => {
  const hull = crystalHull(15, 0.67);
  const col = new CollisionWorld();
  hull.c.set(1, 9, 7);
  col.addMoving(hull, {});
  for (const h of [0.02, 0.5, 7, 15.6]) {
    growHull(hull, h);
    const tip = col.raycast(v(1, 31, 7), down, 31);
    near(tip.point.y, 9 + h);
    assert.equal(tip.hookable, true);
    assert.equal(tip.surface, 'crystal');
    assert.equal(col.raycast(v(3, 8.73, 7), v(-1, 0, 0), 5), null);
    for (let i = 0; i < FORGE.facets; i++) {
      const a = vertex(i, h, 1, v()),
        b = vertex(i + 1, h, 1, v());
      const samples = [
        a.clone().lerp(b, 0.5),
        a
          .clone()
          .lerp(b, 0.5)
          .lerp(vertex(i, h, 2, v()), 0.57),
      ];
      for (const pt of samples) {
        const rel = hull.dirToWorld(pt, v()),
          dir = rel.clone().setY(0).normalize().negate();
        const target = rel.add(hull.c);
        const hit = col.raycast(target.clone().addScaledVector(dir, -3), dir, 6);
        near(hit.point.distanceTo(target), 0);
        near(hit.normal.length(), 1);
      }
    }
  }
  near(extension(-0.2), 0);
  near(extension(FORGE.rise / 2), 0.5);
  near(extension(1), 1);
});
test('eruption clips the entire movement segment including delayed catches, high dives and glancing misses', () => {
  const world = new CollisionWorld(),
    pos = v();
  const check = (from, to, lo, hi) => eruptionHits(world, pos, from, to, lo, hi);
  assert.ok(check(v(-5, 7, 0), v(5, 7, 0), 0, 9));
  assert.ok(check(v(-4, 7, 0), v(4, 7, 0), 0, 10));
  assert.ok(check(v(0, 22, 0), v(0, 5, 0), 4, 13));
  assert.ok(!check(v(-5, 8, 0), v(5, 8, 0), 0, 8));
  assert.ok(!check(v(0, -1, 0), v(1, -0.9, 0), 1, 8));
  assert.ok(!check(v(-35, 3, 2.901), v(48, 3, 2.901), 4, 9));
  assert.ok(check(v(-35, 3, 2.899), v(48, 3, 2.899), 4, 9));
});
test('a bridge protects the street, the street cannot hit through its deck, a roof can seed a spire', () => {
  const world = new CollisionWorld(),
    bridge = world.add(box(v(0, 6, 0), 4, 0.4, 6)),
    normal = v();
  world.build();
  const on = v(0, 7.33, 0);
  assert.equal(surfaceAt(world, on, normal), bridge);
  near(on.y, 6.4);
  near(normal.y, 1);
  const below = v(0, 0.92, 0);
  assert.equal(surfaceAt(world, below, normal), null);
  near(below.y, 0);
  const under = v(0, 3, 0),
    above = v(0.2, 7.32, 0);
  assert.ok(!eruptionHits(world, below, above, above, 0, 15));
  assert.ok(!eruptionHits(world, on, under, under, 0, 15));
  world.remove(bridge);
  assert.ok(eruptionHits(world, below, above, above, 0, 15));
});
function encounter(type = 'warhammer', mode = 'training') {
  const scene = new Scene(),
    col = new CollisionWorld(),
    hits = [],
    rocks = [],
    removed = [],
    events = [],
    audio = [];
  const p = {
    pos: v(0, 0.92, 0),
    vel: v(),
    invuln: 0,
    execLungeT: 0,
    gas: 100,
    gasReload: 0,
    dashCD: 0,
    dead: false,
    hooks: [],
    knockback(dir, speed, dmg) {
      hits.push([dir.clone(), speed, dmg]);
    },
    release(h) {
      removed.push(h);
      h.joint = null;
    },
  };
  const t = {
    type,
    alive: true,
    state: 'chase',
    root: { position: v(0, 0, -43) },
    s: 2,
    nape: { c: v(0, 17, -43) },
    heading: 0,
    armCut: [0, 0],
    hp: 580,
    armor: 100,
    guardT: 0,
    throwCD: 0,
    blind: 0,
    height: 20,
    handPos(i, out) {
      return out.set(2, 13, -40);
    },
    setState(state) {
      this.state = state;
    },
    aimArm: noop,
    stagger() {
      this.setState('kneel');
    },
    finishAttack(cd) {
      this.cooldown = cd;
      this.setState('chase');
    },
  };
  const game = {
    scene,
    cannon: { mounted: false },
    mode,
    world: { col, destroyNear: noop },
    arena: 'town',
    player: p,
    titans: [t],
    TitanClass: class {
      constructor(g, point, opts) {
        this.root = { position: point };
        this.type = opts.type;
        this.alive = true;
      }
    },
    vfx: { dust: noop, fragments: new Fragments(scene), impactRing: noop, steam: noop, sparks: noop },
    cam: { shake: noop },
    audio: {
      samples: {
        forgeCue(key) {
          audio.push(key);
          return {
            stop() {
              audio.push('stop');
            },
          };
        },
      },
      boulderThrow: noop,
    },
    spawnBoulder: (a, b, r, source, quiet) => rocks.push({ a: a.clone(), b: b.clone(), r, source, quiet }),
    hud: { pop: (p, s) => events.push(s), radio: (s) => events.push(s) },
  };
  const a = new ShifterAbilities(game);
  const step = (seconds, hz = 60) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) a.update(1 / hz);
  };
  return { a, p, t, hits, events, game, audio, removed, col, scene, rocks, step };
}
for (const hz of [30, 60, 144])
  test('forge at ' + hz + ' Hz gives a warning, one hit, four anchors and no residual colliders', () => {
    const { a, p, t, hits, col, step, game } = encounter();
    assert.ok(a.start(t, p, 43));
    assert.equal(a.start(t, p, 43), false);
    step(0.94, hz);
    assert.equal(a.spikes.length, 4);
    assert.equal(col.unbounded.length, 0);
    assert.equal(hits.length, 0);
    const first = a.spikes[0];
    assert.equal(a.forge.danger(), first);
    assert.ok(first.slot.mark.visible);
    assert.ok(!first.slot.mesh.visible);
    step(1.15, hz);
    assert.equal(hits.length, 1);
    assert.equal(col.unbounded.length, 4);
    assert.equal(t.state, 'chase');
    assert.equal(a.casts.length, 0);
    assert.equal(first.hull.platform, first.slot.mesh);
    assert.equal(first.slot.mark.visible, false);
    near(first.slot.mesh.scale.y * FORGE.height, first.height);
    assert.ok(first.slot.mesh.visible);
    col.build();
    step(5, hz);
    assert.equal(col.unbounded.length, 0);
    assert.equal(col.statics.length, 0);
    assert.equal(a.spikes.length, 0);
    assert.equal(a.forge.pool.slots.length, 4);
    assert.ok(a.forge.pool.slots.every((s) => !s.busy && !s.mark.visible && !s.mesh.visible));
    game.vfx.fragments.update(0, col);
    assert.equal(game.vfx.fragments.ice.mesh.count, 56);
    const m = new Matrix4();
    game.vfx.fragments.ice.mesh.getMatrixAt(53, m);
    assert.ok(m.elements.every(Number.isFinite));
    for (let i = 0; i < 150; i++) game.vfx.fragments.update(0.02, col);
    assert.equal(game.vfx.fragments.ice.mesh.count, 0);
  });
test('sidestep spends one gas burst and does not mark another delayed spike evaded', () => {
  const { a, p, t, hits, step } = encounter();
  a.start(t, p, 43);
  const right = v(1, 0, 0);
  step(0.52);
  assert.ok(!a.forge.dodge(right, 1));
  step(0.46);
  assert.ok(a.forge.dodge(right, -1));
  assert.ok(!a.forge.dodge(right, 1));
  assert.equal(p.gas, 96);
  assert.ok(p.vel.x < -24 && p.vel.y > 5);
  assert.equal(a.spikes.filter((s) => s.evaded).length, 1);
  step(1.4);
  assert.equal(hits.length, 0);
});
test('moving anchor follows the growing face, firing at its tip severs the cable and releases its slot', () => {
  const { a, p, t, col, step, removed } = encounter();
  a.start(t, p, 43);
  step(1.21);
  const first = a.spikes[0],
    mesh = first.slot.mesh;
  const hit = col.raycast(v(0, 23, 0), down, 30);
  assert.equal(hit.collider, first.hull);
  const local = mesh.worldToLocal(hit.point.clone());
  const hook = { joint: mesh, tip: hit.point.clone() };
  p.hooks.push(hook);
  step(0.57);
  const now = mesh.localToWorld(local);
  near(now.y, first.height);
  assert.ok(now.y > hook.tip.y + 3);
  p.platform = mesh;
  p.grounded = true;
  assert.equal(a.forge.blast(now, 1), 1);
  assert.equal(removed[0], hook);
  assert.equal(p.platform, null);
  assert.ok(!p.grounded);
  assert.ok(!mesh.visible);
  assert.ok(!a.forge.fracture(first, now));
  a.clear();
  assert.equal(col.unbounded.length, 0);
  assert.ok(a.start(t, p, 43));
  assert.equal(a.spikes[0].slot.mesh, mesh);
});
test('blind, stagger, broken guard, severed arm or defeat cancel pending strikes without deleting committed pillars', () => {
  for (const cancel of [
    (t) => (t.blind = 1),
    (t) => (t.armCut[1] = 5),
    (t) => (t.state = 'kneel'),
    (t) => t.hp--,
    (t) => t.armor--,
    (t) => {
      t.state = 'dead';
      t.alive = false;
    },
  ]) {
    const { a, p, t, step, col, events, audio } = encounter();
    a.start(t, p, 42);
    step(0.58);
    cancel(t);
    step(1);
    assert.equal(a.spikes.length, 0);
    assert.equal(col.unbounded.length, 0);
    assert.equal(t.state, t.alive ? 'kneel' : 'dead');
    assert.equal(events.length, t.alive ? 1 : 0);
    assert.deepEqual(audio, ['wind', 'stop']);
  }
  const { a, p, t, step } = encounter();
  a.start(t, p, 42);
  step(1.13);
  t.blind = 2;
  step(0.45);
  assert.equal(a.spikes.length, 1);
  assert.equal(a.spikes[0].phase, 'solid');
});
test('the four rocks keep one lead point and a return address. Severing the arm stops the remaining shots', () => {
  const { a, p, t, step, rocks } = encounter('beast');
  p.vel.set(8, 0, 1);
  assert.equal(a.start(t, p, 22), false);
  assert.ok(a.start(t, p, 44));
  const target = t.invocation.target.clone();
  p.pos.x = 34;
  step(1.1);
  assert.equal(rocks.length, 0);
  step(0.11);
  assert.equal(rocks.length, 1);
  near(rocks[0].b.distanceTo(target), 0);
  step(0.7);
  assert.equal(rocks.length, 4);
  assert.ok(rocks.every((b) => b.source === t));
  assert.deepEqual(
    rocks.map((b) => b.quiet),
    [false, true, true, true],
  );
  assert.ok(rocks[1].b.x < target.x && rocks[2].b.x > target.x);
  const two = encounter('beast');
  two.a.start(two.t, two.p, 44);
  two.step(1.49);
  two.t.armCut[1] = 3;
  two.step(0.84);
  assert.equal(two.rocks.length, 2);
});
test('Sovereign duels stay one-on-one and reinforcements never exceed the active cap', () => {
  for (const [mode, n, expected] of [
    ['training', 1, 1],
    ['campaign', 1, 3],
    ['endless', 21, 22],
    ['campaign', 22, 22],
  ]) {
    const { a, game, t, p, step } = encounter('founder', mode);
    while (game.titans.length < n) game.titans.push(t);
    a.start(t, p, 42);
    step(2.5);
    assert.equal(game.titans.length, expected);
  }
});
test('a complete wall shields a player from the pressure wave', () => {
  for (const cover of [false, true]) {
    const { a, t, p, col, hits, step } = encounter('armored');
    p.pos.set(0, 9, -35);
    assert.ok(a.start(t, p, 8));
    if (cover) {
      col.add(box(v(0, 8, -39), 3, 8, 0.3));
      col.build();
    }
    step(1.22);
    assert.equal(hits.length, cover ? 0 : 1);
  }
});

test('the south gate call allows for a warning and rewards a real interruption only before release', () => {
  for (const before of [true, false]) {
    const { t, a, p, step, game } = encounter('founder', 'campaign');
    const casts = [],
      saves = [];
    game.engineers = {
      winches: {
        race: {
          warning: (cast) => {
            casts.push(cast);
          },
          silence: (cast) => saves.push(cast),
        },
      },
    };
    assert.ok(a.start(t, p, 51));
    assert.equal(casts.length, 1);
    const c = casts[0];
    assert.equal(c.caster, t);
    assert.ok(c.windup > 2.54);
    step(c.windup + (before ? -0.17 : 0.16));
    t.blind = 1;
    step(1);
    assert.equal(saves.length, Number(before));
    if (before) assert.equal(saves[0], c);
    assert.equal(game.titans.length, before ? 1 : 3);
    assert.equal(a.casts.length, 0);
  }
});
