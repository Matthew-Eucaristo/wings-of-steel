import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLIGHT, Passage, SORTIES, flyLane, winchVelocity } from '../src/air/route.ts';
const v = (...a) => new Vector3(...a);
for (const hz of [24, 60, 144]) {
  test('flight berths, deck displacement and the interception lanes at ' + hz + ' Hz', () => {
    const r = new Passage(),
      deck = r.origin.clone(),
      p = v(),
      vel = v();
    assert.ok(!r.start(2));
    for (const [i, leg] of SORTIES.entries()) {
      assert.ok(r.start(i + 1));
      assert.equal(r.docked, false);
      if (i < 2) assert.equal(r.start(i + 2), false);
      for (let j = 0; j < (leg.seconds + 1) * hz; j++) {
        r.step(1 / hz);
        deck.add(r.delta);
        assert.ok(r.speed >= 0 && r.speed < 10);
        for (const spec of leg.escorts) {
          flyLane(p, vel, r, spec.side, spec.height, j / hz, 0.46, 14);
          assert.ok(Math.abs(p.x - r.origin.x) >= 36);
          assert.ok(vel.length() < 29);
          assert.ok(p.y > 116);
          assert.ok(Math.hypot(p.x - r.origin.x, p.z) < 220);
        }
      }
      assert.ok(r.docked);
      assert.ok(Math.abs(deck.z - leg.station) < 1e-5);
      assert.equal(r.origin.z, leg.station);
      assert.equal(r.speed, 0);
    }
    assert.equal(r.start(4), false);
  });
  test('the hoist converges on a moving pickup without teleporting at ' + hz + ' Hz', () => {
    const p = v(26, 0.92, -122),
      dest = v(0, FLIGHT.y, 0),
      vel = v(-18, -35, 15);
    let done = false;
    for (let j = 0; j < 7 * hz; j++) {
      dest.z += 7 / hz;
      done = winchVelocity(vel, p, dest, 1 / hz, 7);
      if (done) break;
      assert.ok(vel.length() < FLIGHT.towSpeed + 8);
      p.addScaledVector(vel, 1 / hz);
    }
    assert.ok(done && p.distanceTo(dest) < 3.3);
  });
}
test('the ship cannot be patched or advanced after a fatal breach', () => {
  const r = new Passage();
  r.start(1);
  assert.equal(r.hit(-4), false);
  assert.equal(r.hit(NaN), false);
  r.hit(42);
  r.repair(10);
  assert.equal(r.integrity, 68);
  assert.equal(r.rank(80, 4), 'A');
  r.hit(90);
  r.repair(66);
  r.step(2);
  assert.equal(r.integrity, 0);
  assert.equal(r.origin.z, FLIGHT.start);
  assert.equal(r.strikes, 2);
  assert.ok(!r.start(2));
});
