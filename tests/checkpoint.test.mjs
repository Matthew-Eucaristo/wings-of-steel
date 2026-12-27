import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { available, checkpoint, claimKills } from '../src/campaign/checkpoint.js';
import { rewindBuilding, terrainState } from '../src/campaign/terrain.js';
import { Service } from '../src/rail/service.ts';
import { Passage } from '../src/air/route.ts';

function setup() {
  return {
    mode: 'campaign',
    started: true,
    net: { active: false },
    story: { school: null },
    arena: 'town',
    chapterIdx: 0,
    prefs: { difficulty: 'scout' },
    wave: 1,
    maxWave: 3,
    kills: 5,
    squadKills: 3,
    stats: { time: 25, bestCombo: 4 },
    player: {
      dead: false,
      mods: { thrustBonus: 1.32 },
      gas: 84,
      bladeSets: 4,
      pistols: { ammo: 10, maxAmmo: 16 },
    },
    engineers: { convoyPos: new Vector3(0, 0, 114), convoyHP: 87, districtHP: 96, sealProgress: 0.16 },
    world: { houses: [], ramparts: { changed: new Set() }, market: { stalls: [] } },
  };
}

test('a checkpoint exists only between phases in the current mission and difficulty', () => {
  for (const update of [
    { mode: 'endless' },
    { mode: 'network' },
    { mode: 'training' },
    { wave: 0 },
    { wave: 3 },
    { won: true },
    { story: { school: {} } },
    { net: { active: true } },
  ]) {
    const g = Object.assign(setup(), update);
    assert.equal(checkpoint(g), null);
  }
  const g = setup();
  g.checkpoint = checkpoint(g);
  assert.ok(available(g));
  for (const update of [
    { started: false },
    { won: true },
    { chapterIdx: 2 },
    { mode: 'training' },
    { arena: 'forest' },
    { prefs: { difficulty: 'cadet' } },
  ]) {
    assert.ok(!available({ ...g, ...update }));
  }
});
test('advancing combat never changes the roster, supplies, gun upgrades or stats at phase entry', () => {
  const g = setup();
  const plan = { types: ['normal', 'sprinter'], leader: {}, file: 4 };
  const c = checkpoint(g, plan);
  plan.types.shift();
  g.player.mods.thrustBonus *= 2;
  g.stats.time += 24;
  g.player.pistols.ammo = 1;
  g.player.bladeSets = 1;
  assert.deepEqual(c.plan, { types: ['normal', 'sprinter'], leader: null, file: 0 });
  assert.equal(c.mods.thrustBonus, 1.32);
  assert.equal(c.stats.time, 25);
  assert.equal(c.supply.bladeSets, 4);
  assert.equal(c.pistols.ammo, 10);
  assert.equal(c.pistols.maxAmmo, 16);
  assert.equal(c.phase, 2);
});
test('crossings save only at a station and never reissue a spent repair', () => {
  for (const railMode of [true, false]) {
    const g = setup(),
      path = railMode ? new Service() : new Passage();
    const r = (g.engineers.dispatch = {
      path,
      railMode,
      signals: { posts: [{ travel: 1 }, { travel: 0 }, { travel: 0 }] },
    });
    path.start(1);
    path.hit(32);
    assert.equal(checkpoint(g), null);
    for (let i = 0; i < 4000 && !path.docked; i++) path.step(1 / 60, false, true, 0);
    if (railMode) path.signal();
    const { route } = checkpoint(g);
    assert.equal(route.state.phase, 1);
    path.start(2);
    path.hit(25);
    r.signals.posts[0].travel = 0;
    assert.equal(route.state.integrity, railMode ? 82 : 68);
    const fresh = railMode ? new Service() : new Passage();
    Object.assign(fresh, route.state);
    if (!railMode) fresh.origin.z = route.station;
    assert.ok(fresh.docked);
    if (railMode) {
      assert.deepEqual(route.wheels, [1, 0, 0]);
      assert.equal(fresh.signal(), 0);
    }
    assert.ok(fresh.start(2));
    assert.equal(fresh.phase, 2);
  }
});
test('a rewind cannot count kills already banked at defeat or after continuing into endless', () => {
  const g = setup(),
    at = g.kills;
  g.kills += 3;
  assert.equal(claimKills(g), 8);
  assert.equal(claimKills(g), 0);
  g.kills = g.countedKills = at;
  assert.equal(claimKills(g), 0);
  g.kills += 2;
  assert.equal(claimKills(g), 2);
  g.mode = 'endless';
  g.kills += 7;
  assert.equal(claimKills(g), 7);
  assert.equal(claimKills(g), 0);
});
test('a district restoration changes only the affected solids, once per collapse', () => {
  const g = setup(),
    w = g.world,
    refs = new Set([1, 2, 3, 4]),
    dirty = [];
  w.col = { add: (c) => refs.add(c), remove: (c) => refs.delete(c) };
  w.shelter = { invalidate: (h) => dirty.push(h) };
  const a = { hp: 35, maxHp: 92, dead: false, ob: { dead: false }, cols: [1, 2] };
  const b = { hp: 0, maxHp: 36, dead: true, cols: [3, 4] };
  w.houses.push(a);
  w.market.stalls.push(b);
  const snapshot = terrainState(w);
  b.dead = false;
  a.dead = a.ob.dead = true;
  refs.delete(1);
  refs.delete(2);
  a.hp = 0;
  b.hp = 36;
  for (let i = 0; i < 2; i++) {
    assert.equal(rewindBuilding(a, w, snapshot), !i);
    assert.equal(rewindBuilding(b, w, snapshot), !i);
    assert.equal(a.hp, 35);
    assert.equal(b.hp, 0);
    assert.ok(!a.dead && a.damaged && !a.ob.dead && b.dead);
    assert.deepEqual([...refs], [1, 2]);
  }
  assert.deepEqual(dirty, [a, b]);
  rewindBuilding(a, w);
  rewindBuilding(b, w);
  assert.ok(!a.damaged && !b.dead);
  assert.equal(refs.size, 4);
});
