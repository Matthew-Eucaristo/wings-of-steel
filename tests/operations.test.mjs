import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { BatteryLine, RescueRun, sweptPickup } from '../src/operations.js';

const V = (x, y, z) => new Vector3(x, y, z);
const site = (x, z) => ({ x, z, h: 22, top: 22.2, dead: false });
const courier = () => new RescueRun({ houses: [site(-90, -35), site(93, -30), site(-43, 88)] });

test('a flying pickup sweeps the whole segment but never reaches through a roof', () => {
  const p = V(0, 22.2, 0);
  assert.ok(sweptPickup(V(-14, 24, 0), V(12, 24, 0), p, 6));
  assert.ok(!sweptPickup(V(-14, 18, 0), V(12, 20, 0), p, 6));
  assert.ok(sweptPickup(V(0, 19, 1), V(0, 21, 1), p, 6));
  assert.ok(!sweptPickup(V(0, 19, 1), V(70, 21, 1), p, 6));
  assert.ok(!sweptPickup(V(6, 21, 6), V(6, 21, 6), p, 6));
});
test('the escort follows a collapsed rooftop, returning to HQ gates the next wave exactly once', () => {
  const run = courier();
  assert.ok(!run.pending && !run.done && !run.goal);
  for (let i = 0; i < 3; i++) {
    run.wave = i + 1;
    assert.equal(run.goal, run.sites[i].point);
    if (i === 1) {
      run.sites[i].home.dead = true;
      run.advance(run.home, 1);
      const early = run.goal.y;
      run.advance(run.home, 3);
      assert.ok(early > 4 && early < 22);
      assert.equal(run.goal.y, 1.65);
    }
    assert.equal(run.advance(run.goal, 0.1), 'board');
    assert.ok(run.carrying && run.pending);
    assert.equal(run.goal, run.home);
    assert.equal(run.advance(run.goal, 0.1), 'home');
    assert.equal(run.delivered, i + 1);
    assert.ok(!run.carrying && !run.pending);
    assert.equal(run.advance(run.home, 0.1), null);
  }
  run.wave = 4;
  assert.ok(run.done && !run.pending && !run.goal);
  run.reset();
  assert.equal(run.delivered, 0);
  assert.equal(run.sites[1].point.y, 22.2 + 1.65);
});

const guns = () => new BatteryLine([-1, 1].map((s) => ({ root: {}, pos: V(34 * s, 23, 336) })));
const attacker = (x) => ({ alive: true, state: 'chase', s: 1.6, root: { position: V(x, 0, 334) } });

test('a threatened gun draws attackers but a nearby defender can pull their attention', () => {
  const b = guns();
  const at = V(-18, 0, 333);
  assert.equal(b.attract(at, V(0, 0, 32)), b.posts[0].pos);
  assert.equal(b.attract(at, V(-21, 24, 333)), null);
  b.posts[0].hp = 0;
  assert.equal(b.attract(at, V(0, 0, 32)), b.posts[1].pos);
});
test('gun damage is time based, limited per site, and a surviving crew can be repaired', () => {
  for (const hz of [30, 60, 72, 120]) {
    const b = guns();
    const [west, east] = b.posts;
    const foes = Array.from({ length: 12 }, () => attacker(35));
    const advance = (seconds, pos) => {
      for (let j = 0; j < seconds * hz; j++) b.advance(1 / hz, foes, pos);
    };
    advance(2, west.pos);
    assert.ok(Math.abs(east.hp - 89.6) < 1e-6 && west.hp === 100);
    assert.equal(b.goal, east.pos);
    advance(2, east.pos);
    assert.ok(east.hp > 81.4 && east.hp < 81.5);
    for (const f of foes) f.state = 'kneel';
    advance(4, east.pos);
    assert.equal(east.hp, 100);
    for (const f of foes) f.state = 'chase';
    advance(21, west.pos);
    assert.ok(!east.hp && west.hp && !b.lost);
    assert.equal(b.goal, west.pos);
    for (const f of foes) f.root.position.x = -31;
    advance(24, east.pos);
    assert.ok(b.lost && !b.goal);
    b.reset();
    assert.ok(!b.lost && b.posts.every((p) => p.hp === 100));
  }
});
