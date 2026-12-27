import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { animateEngineer, engineer, convoyPhase } from '../src/entities/crew.js';
import { steamCart } from '../src/entities/steamCart.js';
import { Flock } from '../src/city/flock.js';
import { belfry } from '../src/city/belfry.js';
import { Masonry } from '../src/district.js';

function worker(index) {
  const sign = index % 2 ? 1 : -1;
  return Object.assign(engineer(index), { ox: sign * (index > 1 ? 2.5 : 2.7), oz: index < 2 ? 1.8 : -2 });
}

test('convoy boots hold their contact in road coordinates, then clear it on the swing', () => {
  const boot = new Vector3();
  for (const speed of [3.8, 6.2, 7.936])
    for (const hz of [24, 60, 144]) {
      const actor = worker(0),
        wagon = new Group();
      wagon.add(actor.root);
      let contacts = 0,
        swing = 0;
      for (let i = 0; i < 2 * hz; i++) {
        const distance = (i / hz) * speed;
        wagon.position.z = distance;
        const phase = convoyPhase(distance);
        animateEngineer(actor, 1 / hz, i / hz, phase, false, false);
        if (i < hz) continue;
        for (let j = 0; j < 2; j++) {
          const leg = actor.stride[j];
          const foot = actor.feet[j];
          const p = foot.localToWorld(boot.set(0, -0.074, 0.059));
          if (leg.lift < 0.000001) {
            const cycle = Math.floor((phase / Math.PI + j) / 2);
            const ref = actor.oz + 0.059 + (2 * cycle - j + 0.175) * 1.43;
            assert.ok(Math.abs(p.z - ref) < 0.00005);
            assert.ok(Math.abs(p.y - 0.001) < 0.00001);
            contacts++;
          } else if (p.y > 0.33) swing++;
          for (const toe of [-0.07, 0.183]) assert.ok(foot.localToWorld(boot.set(0, -0.074, toe)).y > -0.0001);
        }
      }
      assert.ok(contacts > 1 && swing > 1);
    }
});

test('sappers board both sides, hold four distinct rail points and dismount into a work pose', () => {
  const cart = new Group();
  const chassis = steamCart();
  cart.add(chassis);
  assert.ok(chassis.geometry.attributes.position.array.every(Number.isFinite));
  const finger = new Vector3(),
    rail = new Vector3(),
    boot = new Vector3();
  for (let i = 0; i < 4; i++) {
    const f = worker(i);
    cart.add(f.root);
    const s = Math.sign(f.ox);
    for (let tick = 0; tick < 210; tick++) {
      const t = tick / 60;
      cart.position.set(0.2, 0, 17 * t);
      cart.rotation.y = Math.sin(t) * 0.21;
      animateEngineer(f, 1 / 60, t, t * 16, false, tick >= 120, 0, tick < 120);
      if (tick >= 60 && tick < 120) {
        const hand = f.forearms[1 - (i % 2)];
        cart.worldToLocal(hand.localToWorld(finger.set(0, -0.283, 0)));
        rail.set(s * 1.987, 1.927, Math.sign(f.oz) * 0.84 + 0.36);
        assert.ok(finger.distanceTo(rail) < 0.0001);
        for (const foot of f.feet) {
          cart.worldToLocal(foot.localToWorld(boot.set(0, -0.074, 0)));
          assert.ok(Math.abs(boot.y - 0.616) < 0.0001);
          assert.ok(Math.abs(boot.x) > 2 && Math.abs(boot.x) < 2.57 && Math.abs(boot.z) < 1.14);
        }
      }
    }
    assert.ok(f.work > 0.99 && f.ride < 0.0001);
    assert.ok(f.root.position.y < 0.001);
    assert.ok(Math.abs(f.root.position.z - (i < 2 ? 5.2 : 2.9)) < 0.01);
  }
});

test('the clock flock rewinds all three batches without changing a bird or wing index', () => {
  const flock = new Flock(),
    bell = belfry(Masonry);
  assert.equal(flock.children.length, 3);
  const pose = (t) => {
    flock.pose(t);
    bell.ring(t);
    return flock.children.map((c) => c.instanceMatrix.array.slice());
  };
  const first = pose(0),
    peak = pose(2.13);
  assert.notDeepEqual(peak, first);
  for (const batch of peak) assert.ok(batch.every(Number.isFinite));
  assert.deepEqual(pose(0), first);
  assert.deepEqual(pose(2.13), peak);
  bell.reset();
  assert.equal(bell.yoke.rotation.x, 0);
  assert.equal(bell.clapper.rotation.x, 0);
});
