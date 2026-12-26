import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { BeaconRun, SignalTowers } from '../src/signals.js';
import {
  isCosmeticUnlocked,
  isChapterUnlocked,
  defaultProgress,
  buildWavePlan,
  suggestedChapter,
  STORY_CHAPTERS,
} from '../src/progression.js';

test('existing campaign saves unlock the aqueduct epilogue and its three tower waves', () => {
  const old = defaultProgress();
  old.chaptersCleared = ['ch1', 'ch2', 'ch3', 'ch4'];
  assert.equal(isChapterUnlocked(old, 5), false);
  old.chaptersCleared.push('ch5');
  assert.equal(suggestedChapter(old), 5);
  const ch = STORY_CHAPTERS[5];
  assert.equal(ch.arena, 'aqueduct');
  assert.equal(ch.waves, new BeaconRun().points.length);
  const plan = buildWavePlan('campaign', 5, 3, ch.waves, () => 0.7);
  assert.equal(plan.boss, 'armored');
  assert.equal(buildWavePlan('campaign', 5, 1, ch.waves).boss, null);
  assert.ok(plan.aliveCap < plan.types.length);
  assert.equal(isCosmeticUnlocked(old, 'cloak:sunrise'), false);
  old.chaptersCleared.push(ch.id);
  assert.equal(isCosmeticUnlocked(old, 'cloak:sunrise'), true);
});

test('only one active beacon at a time and earlier waypoints cannot be farmed', () => {
  const r = new BeaconRun();
  assert.equal(r.goal, null);
  assert.equal(r.advance(r.points[0]), false);
  for (let i = 0; i < r.points.length; i++) {
    r.wave = i + 1;
    assert.ok(r.pending);
    assert.equal(r.advance(r.points[(i + 1) % 3]), false);
    assert.ok(r.advance(r.points[i]));
    assert.equal(r.lit, i + 1);
    assert.equal(r.advance(r.points[i]), false);
    assert.equal(r.goal, null);
    assert.equal(r.pending, false);
  }
  assert.ok(r.done);
  r.reset();
  assert.ok(!r.done && !r.tracking && !r.lit && !r.wave);
});

test('tower capture clips to the roof and preserves fast crossings from either side', () => {
  const passes = (a, b) => {
    const r = new BeaconRun();
    r.wave = 1;
    const start = r.goal.clone();
    assert.equal(r.advance(start.clone().add(new Vector3(...a))), false);
    return r.advance(start.add(new Vector3(...b)));
  };
  assert.ok(passes([-25, 0, 0], [25, 0, 0]));
  assert.ok(passes([-23, 9, 0], [28, -8, 0]));
  assert.ok(passes([28, -8, 0], [-23, 9, 0]));
  assert.ok(!passes([-25, -7, 0], [25, -7, 0]));
  assert.ok(!passes([-20, 0, 0], [2, -16, 0]));
  assert.ok(!passes([25, 13, 0], [-25, 13, 0]));
});

test('a full supply pulse staggers only vulnerable targets in the tower district', () => {
  const actors = [];
  const relay = new SignalTowers({ add: () => {} });
  const p = {
    pos: relay.points[0].clone(),
    gas: 3,
    gasReload: 0.2,
    gasCylinders: 1,
    maxCylinders: 3,
    spears: 0,
    maxSpears: 2,
    combatStyle: 'pistols',
    pistols: { reserveMags: 7 },
  };
  relay.wave = 1;
  const titans = ['normal', 'boss', 'dead', 'emerge', 'far'].map((kind, i) => ({
    root: {
      position: p.pos
        .clone()
        .setY(0)
        .add(new Vector3(i === 4 ? 96 : 42, 0, 0)),
    },
    alive: kind !== 'dead',
    state: kind,
    isBoss: kind === 'boss',
    stagger(d) {
      actors.push([kind, d]);
    },
  }));
  const noop = () => {};
  const game = {
    story: { allowWaves: () => true },
    elapsed: 0.6,
    player: p,
    titans,
    vfx: { impactRing: noop, sparks: noop },
    hud: { toast: noop, radio: noop },
    audio: {},
  };
  const prev = globalThis.document;
  globalThis.document = { getElementById: () => ({}) };
  try {
    relay.update(game);
    relay.update(game);
  } finally {
    if (prev) globalThis.document = prev;
    else delete globalThis.document;
  }
  assert.deepEqual(actors, [
    ['normal', 5.5],
    ['boss', 2.5],
  ]);
  assert.equal(p.gas, 100);
  assert.equal(p.gasReload, 0);
  assert.equal(p.gasCylinders, 2);
  assert.equal(p.spears, 1);
  assert.equal(p.pistols.reserveMags, 8);
  assert.ok(relay.lamps[0].beam.visible && !relay.lamps[0].marker.visible);
});
