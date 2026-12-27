import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { buildWavePlan, STORY_CHAPTERS } from '../src/progression.js';
import { rules, LEVELS, LEVEL_IDS, pump, fieldResupply, impactDamage } from '../src/campaign/rules.js';
import { deployment, safeGround, rallyPoint } from '../src/campaign/formation.js';
import { eyelets, findEye, climbVelocity } from '../src/campaign/climb.js';
import { overlook } from '../src/campaign/perch.js';
import { readSave } from '../src/preferences.js';
import { mulberry32 } from '../src/util.js';

const v = (...args) => new Vector3(...args);
function box(x, y, z, w, h, d) {
  return new Convex(v(x, y, z), 0, boxPlanes(w, h, d), Math.hypot(w, h, d));
}
const campaign = (difficulty) => ({ mode: 'campaign', prefs: { difficulty } });
const dummy = () => ({
  grounded: true,
  speed: 0,
  gas: 0,
  gasCylinders: 1,
  maxCylinders: 4,
  hurtAgo: 10,
  hp: 67,
  gasReload: 0,
  blade: 90,
  bladeSets: 0,
  classDef: { blades: 6 },
  maxSpears: 3,
  spears: 2,
});

test('each campaign difficulty persists without changing survival, lessons, multiplayer or trials', () => {
  const defaults = { difficulty: 'scout', appearance: {}, binds: {}, progress: {} };
  for (const difficulty of LEVEL_IDS) {
    const prefs = readSave(defaults, { difficulty });
    assert.equal(prefs.difficulty, difficulty);
    assert.equal(rules(campaign(difficulty)), LEVELS[difficulty]);
    for (const mode of ['training', 'network', 'endless']) {
      assert.equal(rules({ mode, prefs }), null);
      assert.equal(impactDamage({ mode, prefs }, 21.2), 21.2);
    }
    assert.equal(rules({ ...campaign(difficulty), story: { school: {} } }), null);
  }
  for (const invalid of [['cadet'], 'alpha', false, 'constructor', '__proto__', null, 1]) {
    assert.equal(readSave(defaults, { difficulty: invalid }).difficulty, 'scout');
  }
  assert.equal(rules(campaign('constructor')), LEVELS.scout);
  assert.equal(impactDamage(campaign('cadet'), 33), 18);
  assert.equal(impactDamage(campaign('scout'), 33), 33);
  assert.equal(impactDamage(campaign('veteran'), 33), 41);
  assert.equal(impactDamage(campaign('scout'), 42, true), 30);
});

test('the reserve pump works only on the last cylinder and stops at the pressure limit', () => {
  for (const [key, x] of Object.entries({
    grounded: false,
    gasCylinders: 2,
    speed: 24,
    grabbedBy: {},
    platform: {},
    dead: true,
    hurtAgo: 0.7,
    gasReload: 0.3,
    gasOn: true,
    hooked: true,
  })) {
    const player = { ...dummy(), [key]: x };
    pump(player, LEVELS.scout, 1);
    assert.equal(player.gas, 0, key);
  }
  for (const hz of [30, 60, 144])
    for (const level of Object.values(LEVELS)) {
      const p = dummy();
      for (let i = 0; i < 12 * hz; i++) pump(p, level, 1 / hz);
      assert.equal(p.gas, level.reserve);
      assert.equal(p.gasCylinders, 1);
      p.gas = 80;
      pump(p, level, 1 / hz);
      assert.equal(p.gas, 80);
    }
});

test('supply never double counts a reload or duplicates a weapon past the class limit', () => {
  const p = dummy();
  p.gasReload = 0.55;
  fieldResupply(p, LEVELS.scout);
  assert.deepEqual(
    [p.hp, p.blade, p.bladeSets, p.spears, p.gas, p.gasCylinders, p.gasReload],
    [87, 100, 1, 3, 100, 2, 0],
  );
  fieldResupply(p, LEVELS.cadet);
  fieldResupply(p, LEVELS.cadet);
  assert.deepEqual([p.hp, p.bladeSets, p.spears, p.gasCylinders], [100, 5, 3, 4]);
  const gun = { ...dummy(), combatStyle: 'pistols', pistols: { reserveMags: 7, ammo: 2 } };
  fieldResupply(gun, LEVELS.cadet);
  assert.deepEqual(gun.pistols, { reserveMags: 8, ammo: 2 });
  assert.equal(gun.bladeSets, 0);
  const before = dummy();
  fieldResupply(before, LEVELS.veteran);
  assert.deepEqual(before, dummy());
});

test('all six ground operations scale pressure without removing a chapter boss or changing endless waves', () => {
  for (let i = 0; i < 6; i++) {
    const ch = STORY_CHAPTERS[i];
    for (let wave = 1; wave <= ch.waves; wave++) {
      const plans = Object.values(LEVELS).map((l) =>
        buildWavePlan('campaign', i, wave, ch.waves, mulberry32(38), l),
      );
      const [low, mid, high] = plans;
      assert.ok(low.types.length < mid.types.length && mid.types.length < high.types.length);
      assert.ok(low.groupGap > mid.groupGap && mid.groupGap > high.groupGap);
      for (const plan of plans) {
        assert.equal(plan.boss, (wave === ch.waves && ch.boss) || null);
        assert.ok(plan.aliveCap <= plan.types.length && plan.aliveCap >= 2);
        assert.ok(
          plan.types.every((type) => ['normal', 'abnormal', 'tank', 'sprinter', 'crawler'].includes(type)),
        );
      }
    }
  }
  const endless = (l) => buildWavePlan('endless', 5, 9, 3, mulberry32(3847), l);
  assert.deepEqual(endless(LEVELS.cadet), endless(LEVELS.veteran));
  assert.equal(endless().boss, 'warhammer');
});

function game(idx, player) {
  const col = new CollisionWorld();
  col.build();
  return {
    player: { pos: player },
    world: { col },
    titans: [],
    arena: STORY_CHAPTERS[idx].arena,
    chapterIdx: idx,
    wave: 1,
    wavePlan: { file: 0 },
    engineers: { activeConvoy: idx === 0, convoyPos: v(0, 0, 52) },
  };
}

test('approach is near the escort road and never overlaps an emerging file, wall, or player', () => {
  const g = game(0, v(-13, 30, 73)),
    rnd = mulberry32(14);
  const lead = deployment(g, null, false, rnd);
  assert.ok(safeGround(g, lead, false));
  assert.ok(lead.z > 180 && lead.z < 232 && Math.abs(lead.x) < 42);
  g.titans.push({ root: { position: lead.clone() }, alive: true });
  assert.equal(safeGround(g, lead, false), false);
  const second = deployment(g, lead, false, rnd);
  assert.ok(second.distanceTo(lead) >= 13 && second.distanceTo(lead) < 66);
  assert.ok(second.distanceTo(g.engineers.convoyPos) >= 134);
  g.world.col.add(box(second.x, 16, second.z, 5, 7, 5));
  g.world.col.build();
  assert.equal(safeGround(g, second, false), false);
  assert.equal(safeGround(g, v(0, 0, 60), false), false);
  g.engineers.convoyPos.z = 348;
  assert.ok(!safeGround(g, v(16, 0, 341), false));
  assert.ok(!safeGround(g, v(0, 0, 72), false));
});

test('the line approaches alternate guns and abandon destroyed posts', () => {
  const g = game(3, v(-20, 20, 258));
  const posts = [
    { hp: 100, pos: v(-34, 23, 336) },
    { hp: 100, pos: v(34, 23, 336) },
  ];
  g.engineers.batteries = { posts };
  const west = rallyPoint(g, 0, v()),
    east = rallyPoint(g, 1, v());
  assert.ok(west.x < 0 && east.x > 0);
  posts[0].hp = 0;
  assert.ok(rallyPoint(g, 0, v()).equals(east));
  assert.ok(!safeGround(g, v(36, 0, 336), false));
  for (let i = 0; i < 10; i++) {
    g.wavePlan.file = i;
    const pos = deployment(g, null, i === 0, mulberry32(137 + i));
    assert.ok(pos && safeGround(g, pos, i === 0));
    assert.ok(pos.z >= 200);
    g.titans.push({ root: { position: pos }, alive: true, isBoss: i === 0 });
  }
});

test('the ridge spawn leaves room around the pilot on a roof with a chimney', () => {
  const home = v(5, 21, -50),
    first = { h: 18, w: 12, x: -10, top: 24, z: 70, yaw: 0, cols: [box(-10, 23, 70, 0.62, 3, 0.62)] };
  const out = overlook([first], home);
  assert.equal(out.y, 25.2);
  assert.ok(Math.abs(out.x - first.x) > 2.38);
  assert.deepEqual(overlook([], home), home);
  assert.deepEqual(home, v(5, 21, -50));
});

test('four faces offer reachable brass anchors without shooting through a wall or magnetizing distant aim', () => {
  const target = v(0, 64, 0),
    anchors = eyelets(target),
    world = new CollisionWorld();
  assert.equal(anchors.length, 12);
  world.add(box(0, 28, 0, 6.5, 28, 6.5));
  world.add(box(0, 57, 0, 7.7, 1, 7.7));
  world.build();
  for (const n of [v(0, 0, 1), v(1, 0, 0), v(0, 0, -1), v(-1, 0, 0)]) {
    const from = n.clone().multiplyScalar(7).setY(41);
    const forward = target.clone().sub(from).normalize();
    const eye = findEye(anchors, from, from, from, forward, v(n.z, 0, -n.x), 1, world);
    assert.ok(eye && eye.point.dot(n) > 9 && eye.point.y < 56);
    assert.equal(findEye(anchors, from, from, from, forward.negate(), v(), 1, world), null);
    const far = n.clone().multiplyScalar(96).setY(22);
    assert.equal(findEye(anchors, far, far, far, target.clone().sub(far).normalize(), v(), 1, world), null);
  }
  const pos = v(0, 23, 33),
    dir = target.clone().sub(pos).normalize();
  world.add(box(0, 30, 20, 18, 34, 1));
  world.build();
  assert.equal(findEye(anchors, pos, pos, pos, dir, v(1, 0, 0), -1, world), null);
});
test('a cable kick clears the cornice using velocity without relocating the pilot', () => {
  const eye = eyelets(v(0, 64, 0))[1],
    pilot = v(0, 54, 7),
    velocity = v(0, 18, -5);
  assert.ok(!climbVelocity(eye, pilot, velocity, 27));
  assert.ok(velocity.z > 0);
  assert.deepEqual(pilot, v(0, 54, 7));
  pilot.z = 9;
  assert.ok(climbVelocity(eye, pilot, velocity, 27));
  assert.ok(velocity.y > 17 && velocity.z < 0);
  assert.deepEqual(pilot, v(0, 54, 9));
});

test('twin hooks on perpendicular faces release a corner before the two taut lines can jam', () => {
  const roof = v(98, 70, 648);
  const pilot = v(89.62, 60.19, 640.24);
  const speed = v(2, 0, 1);
  const pegs = eyelets(roof);
  const west = pegs.find((eye) => eye.normal.x === -1 && eye.point.z < 648);
  const south = pegs.find((eye) => eye.normal.z === -1 && eye.point.x < 98);
  for (const eye of [west, south]) {
    const vel = speed.clone();
    assert.ok(climbVelocity(eye, pilot, vel, 27));
    assert.ok(vel.y > 17);
    assert.deepEqual(pilot, v(89.62, 60.19, 640.24));
  }
});
