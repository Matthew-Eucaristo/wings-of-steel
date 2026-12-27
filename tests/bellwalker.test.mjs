import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { Siege, Escapement, LOCKS } from '../src/bell/siege.ts';
import { stance, hips, pose, chassis, march } from '../src/bell/gait.ts';
import { soar } from '../src/bell/soar.ts';
import { Hull } from '../src/bell/hull.js';
import { Wreckage } from '../src/bell/wreckage.js';
import { CollisionWorld } from '../src/collision.js';
import { COUNTER, reflect } from '../src/combat/counters.ts';
import { towerDecks, terraces } from '../src/bell/layout.js';
import { SPIRE } from '../src/field.js';
const close = (x, y, e = 1e-6) => assert.ok(Math.abs(x - y) < e, x + ' ≈ ' + y);
const v = (...a) => new Vector3(...a);
const blank = () => new Group();

test('both planted feet stay fixed in world space through the winding stride and kneel', () => {
  for (const side of [-1, 1]) {
    let foot = null;
    for (let k = -900; k <= 4430; k++) {
      const t = k / 60;
      const brace = 0.5 + 0.5 * Math.sin(4 * t),
        hit = Math.cos(0.53 * t) ** 2;
      const link = pose(stance(), t, side, 0, brace, hit);
      const p = hips(t, 0, brace, hit);
      const b = link.thigh + link.knee;
      const y = p - chassis.thigh * Math.cos(link.thigh) - chassis.shin * Math.cos(b);
      const z = march(t) - chassis.thigh * Math.sin(link.thigh) - chassis.shin * Math.sin(b);
      close(y, chassis.ankle + 4.58 * link.swing);
      close(z, march(t) + link.reach);
      close(link.pitch, b + link.ankle);
      if (link.swing < 1e-8) {
        if (foot !== null) close(z, foot);
        foot = z;
      } else foot = null;
      if (k % 33 === 0) {
        const folded = pose(stance(), t, side, 1, brace, hit);
        close(folded.reach, -13.5);
        close(folded.swing, 0);
        close(hips(t, 1, brace, hit), 22.6);
      }
    }
  }
});

test('Crown takes off continuously to both sides and its bank stays clear of all eight towers', () => {
  for (const hand of [-1, 1])
    for (const pressure of [-1, 0, 1]) {
      const origin = { x: 2.9, y: 83.2, z: -3.1 };
      const out = {};
      const dt = 1 / 144,
        p = v(),
        prev = v();
      for (let k = 0; k < 144 * 50; k++) {
        const t = k * dt;
        soar(out, t, hand, pressure, origin);
        p.set(-out.x, out.y, -out.z - march(t + 11));
        if (!k) {
          close(out.x, origin.x);
          close(out.y, origin.y);
          close(out.z, origin.z);
        } else assert.ok(p.distanceTo(prev) < 61 * dt);
        assert.ok(Math.hypot(out.x, out.z) < 40 && out.y >= 67 && out.y < 101);
        assert.ok([out.yaw, out.pitch, out.roll].every(Number.isFinite));
        for (const tower of towerDecks) assert.ok(Math.hypot(p.x + SPIRE.x - tower.x, p.z - tower.z) > 22);
        prev.copy(p);
      }
    }
});

test('the town leaves an open launch court and all eight stairways belong to different towers', () => {
  assert.equal(towerDecks.length, 8);
  assert.equal(new Set(towerDecks.map((t) => t.id)).size, 8);
  const lots = terraces();
  assert.deepEqual(terraces(), lots);
  assert.ok(lots.length >= 130);
  for (const t of towerDecks) close(Math.hypot(t.x - SPIRE.x, t.z), 96);
  for (const h of lots) assert.ok(Math.hypot(h.x - SPIRE.x, h.z) - h.d / 2 > 55);
});

test('cable work scales with hands and simulation rate and cannot be credited twice', () => {
  for (let i = 0; i < 3; i++)
    for (const hz of [30, 60, 90, 144])
      for (const hands of [1, 2]) {
        const t = new Escapement(i);
        let fired = 0,
          steps = 0;
        assert.equal(t.reel(0, 1), false);
        while (t.armor > 0 && steps < 2 * hz) {
          if (t.reel(hands, 1 / hz)) fired++;
          steps++;
        }
        assert.equal(t.armor, 0);
        assert.equal(t.ratio, 1);
        assert.equal(t.reel(2, 1), false);
        assert.equal(fired, 1);
        const seconds = (i === 2 ? 1.38 : 1.07) * (hands === 2 ? 0.61 : 1);
        close(steps / hz, seconds, 1 / hz + 0.00001);
      }
});

test('direct sticks and returns eject the spindle but splash and grazing shots only score damage', () => {
  for (const opt of [{ explosive: true, direct: true }, { reflected: true }]) {
    const pin = new Escapement(1);
    assert.equal(pin.strike(1, opt, false).result, 'armor-break');
    assert.equal(pin.armor, 0);
    assert.equal(pin.strike(400, opt, true).result, 'deflect');
  }
  const shell = new Escapement(0);
  assert.equal(shell.strike(128, { explosive: true }, false).result, 'armor');
  assert.equal(shell.hp, LOCKS[0].hp);
  assert.equal(shell.strike(118, { pistol: true }, false).result, 'armor');
  assert.ok(shell.armor < shell.maxArmor && shell.armor > 0);
  shell.reel(2, 1);
  assert.equal(shell.strike(300, { pistol: true }, false).dealt, 0);
  assert.equal(shell.strike(300, { explosive: true }, false).dealt, 0);
  assert.equal(shell.strike(300, { pistol: true }, true).dealt, 300);
  shell.cooldown = 0;
  assert.equal(shell.strike(600, { heavy: true }, true).result, 'kill');
  assert.equal(shell.strike(100, {}, true).result, 'deflect');
});

test('a burst cannot skip the crown chase even after a pilot peppers it with pistol fire', () => {
  for (const pressure of [-1, 0, 1])
    for (const prior of [0, 116, 253, 467]) {
      const t = new Escapement(2, pressure);
      t.reel(2, 1);
      if (prior) t.strike(prior, { pistol: true }, true);
      t.cooldown = 0;
      assert.equal(t.strike(9999, { heavy: true }, true).result, 'nape');
      assert.equal(t.flying, true);
      assert.ok(t.alive && t.hp > 0 && t.hp <= t.napeHP * 0.51);
      t.cooldown = 0;
      assert.equal(t.strike(9999, { heavy: true }, true).result, 'kill');
      assert.equal(t.hp, 0);
    }
});

test('the clock commits each blow just once and a sever can still prevent the next toll', () => {
  const path = new Siege();
  assert.equal(path.start(0), false);
  assert.equal(path.start(2), false);
  assert.equal(path.start(1), true);
  assert.equal(path.start(1), false);
  const advance = (near) => {
    for (let i = 0; i < 480 && !path.attack; i++) path.tick(1 / 60, near);
    return path.attack;
  };
  assert.equal(advance(false), 'volley');
  path.interrupt();
  assert.equal(path.saved, 1);
  assert.equal(path.attack, null);
  assert.equal(advance(false), 'alarm');
  assert.equal(path.tick(path.windup - 0.005, false), null);
  assert.equal(path.tick(0.005, false), 'alarm');
  path.toll();
  assert.equal(path.tick(0.02, false), null);
  assert.equal(path.integrity, 84);
  assert.equal(advance(true), 'fist');
  path.clear();
  assert.equal(path.strikes, 1);
  assert.equal(path.saved, 2);
  assert.equal(path.tick(17, true), null);
  assert.equal(path.start(2), true);
  assert.equal(advance(true), 'alarm');
  path.clear();
  assert.equal(path.start(3), true);
  assert.equal(advance(false), 'volley');
  path.clear();
  assert.equal(path.start(4), false);
});

test('shelter credit persists across a phase retry and cannot revive a fallen hill', () => {
  for (const level of [-1, 0, 1]) {
    const r = new Siege(level);
    assert.equal(r.shelter(1), 0);
    r.start(1);
    for (const i of [-1, 8, 1.3, NaN]) assert.equal(r.shelter(i), 0);
    r.toll();
    const lost = 100 - r.integrity;
    assert.equal(r.shelter(7), lost);
    assert.equal(r.integrity, 100);
    r.pins++;
    r.evades++;
    r.tick(1, true);
    r.clear();
    const cut = r.snapshot();
    const again = Object.assign(new Siege(level), cut.state);
    assert.equal(again.start(2), true);
    assert.equal(again.sheltered, 1);
    assert.equal(again.pins, 1);
    assert.equal(again.evades, 1);
    assert.equal(again.isSafe(7), true);
    again.toll();
    assert.equal(again.shelter(7), 0);
    assert.equal(again.shelter(0), lost);
    assert.equal(cut.state.shelters, 128);
    for (let i = 1; i < 7; i++) again.shelter(i);
    assert.equal(again.sheltered, 8);
    assert.equal(again.rank(31, 2), 'S');
    for (let i = 0; i < 9; i++) r.toll();
    assert.equal(r.shelter(4), 0);
    assert.equal(r.intact, false);
    assert.equal(r.start(2), false);
    assert.equal(r.rank(133, 0), 'C');
  }
});

test('parry leads a translating pin at launch and conserves the intended exit speed', () => {
  for (const s of [-1, 1]) {
    const rock = { pos: v(12, 34, -76), vel: v(7, -8, 45), r: 1.6, returned: false };
    const start = v(-10, 62, -8),
      speed = v(3 * s, -0.5, -2 * s);
    const forward = start.clone().sub(rock.pos).normalize();
    reflect(rock, forward, start, speed);
    assert.ok(rock.returned);
    close(rock.vel.length(), COUNTER.speed);
    const time = (start.z - rock.pos.z) / (rock.vel.z - speed.z);
    const landing = rock.pos.clone().addScaledVector(rock.vel, time);
    landing.y -= 9 * time * time;
    assert.ok(landing.distanceTo(start.addScaledVector(speed, time)) < 0.1);
  }
});

function carriage() {
  const scene = blank(),
    col = new CollisionWorld(),
    player = {
      grounded: true,
      pos: v(16, 2, 9),
      hooks: [],
      release(h) {
        h.joint = null;
      },
    };
  const noop = () => {};
  const game = {
    scene,
    player,
    world: { col, destroyNear: noop },
    audio: { fall: noop },
    cam: { shake: noop },
    vfx: { dust: noop, debris: noop, impactRing: noop, steam: noop },
  };
  const hips = blank(),
    head = blank(),
    torso = blank();
  scene.add(hips, torso, head);
  const locks = [0, 1, 2].map((i) => {
    const box = blank(),
      base = blank(),
      bolt = blank(),
      halo = blank(),
      petal = [blank(), blank()];
    scene.add(box);
    box.position.set(i * 20, 64, 0);
    box.add(base, bolt, ...petal);
    bolt.add(halo);
    return { box, base, bolt, petal, halo, tower: i < 2, index: i };
  });
  const machine = { game, root: scene, hips, torso, head, legs: [], arms: [], locks, fallen: [0, 0, 0] };
  scene.updateMatrixWorld(true);
  const hull = new Hull(machine);
  return { machine, game, hull };
}

test('boarding respects rotation, collapsed hit boxes release a rider and a reset removes all solids', () => {
  const { hull, machine: m, game } = carriage();
  const p = game.player,
    joint = m.locks[0].box;
  hull.enable();
  const n = hull.parts.length;
  assert.equal(game.world.col.statics.length, n);
  p.platform = joint;
  p.hooks.push({ joint, owner: null });
  const start = joint.worldToLocal(p.pos.clone());
  hull.board(p);
  joint.position.z = 12;
  joint.rotation.y = 0.39;
  joint.updateMatrixWorld(true);
  hull.sync(p);
  close(p.pos.distanceTo(joint.localToWorld(start)), 0);
  m.locks[0].base.visible = false;
  hull.sync(p);
  assert.equal(p.platform, null);
  assert.equal(p.hooks[0].joint, null);
  assert.equal(game.world.col.statics.length, n - 2);
  m.locks[0].base.visible = true;
  hull.enable();
  hull.enable();
  assert.equal(game.world.col.unbounded.length, n);
  hull.close();
  hull.close();
  assert.equal(game.world.col.statics.length, 0);
  assert.equal(game.world.col.unbounded.length, 0);
});

test('released pieces inherit momentum and settle as hookable cover without leaking across restarts', () => {
  const r = carriage(),
    wreck = new Wreckage(r),
    col = r.game.world.col;
  const t = { index: 0, velocity: v(-7, 0, 1) };
  for (let j = 0; j < 4; j++) {
    wreck.eject(t);
    wreck.fracture(t);
    const { beam, pin } = wreck.pieces[0];
    assert.ok(pin.speed.x < 0 && beam.speed.x < 0);
    assert.equal(pin.body.children[0].visible, false);
    assert.equal(beam.source.visible, false);
    for (let k = 0; k < 350; k++) wreck.update(1 / 60);
    assert.equal(beam.settled, true);
    assert.equal(col.unbounded.length, 1);
    const from = beam.root.position.clone();
    from.y += 10;
    const ray = col.raycast(from, v(0, -1, 0), 20);
    assert.ok(ray.hookable);
    assert.equal(ray.collider.platform, beam.root);
    wreck.reset();
    assert.equal(col.unbounded.length, 0);
    assert.equal(beam.source.visible, true);
    assert.equal(beam.root.visible, false);
    assert.equal(pin.root.visible, false);
  }
});

test('the metalwork shares compact buffers and retains the curved profile for close passes', async () => {
  const { MeshBasicMaterial } = await import('three');
  const { Rivets, metalDetail } = await import('../src/bell/ironwork.js');
  const body = new Rivets();
  body.plate(0, 0, 0, 4, 3, 5, 0xa24b33);
  const m = body.finish(new MeshBasicMaterial());
  const high = m.geometry;
  const root = blank();
  root.position.set(300, 0, 120);
  root.add(m);
  root.updateMatrixWorld(true);
  const select = metalDetail(root);
  assert.ok(high.attributes.position.count < high.index.count);
  select(v(), 2);
  const low = m.geometry;
  assert.ok(low.index.count < high.index.count * 0.5);
  select(v(300, 0, 120), 2);
  assert.equal(m.geometry, high);
  select(v(300, 0, 255), 0);
  assert.equal(m.geometry, low);
  const copy = m.clone();
  copy.updateMatrixWorld(true);
  metalDetail(copy)(v(0, 0, 3), 2);
  assert.equal(copy.geometry, high);
  assert.equal(m.geometry, low);
});

test('the cirque clears the overshoot, eastern pass and aqueduct with roots below the snow line', async () => {
  const { cirque, seedSlopes } = await import('../src/bell/glacier.js');
  const { mulberry32 } = await import('../src/util.js');
  const { CITY, WATERWORKS } = await import('../src/field.js');
  const g = cirque(),
    slots = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= 0) continue;
    for (const q of [CITY, WATERWORKS, SPIRE])
      assert.ok(Math.hypot(p.getX(i) - q.x, p.getZ(i) - q.z) >= q.radius + (q === SPIRE ? 44 : 38));
  }
  seedSlopes(g, slots, mulberry32(137), 2980);
  assert.equal(slots.length, 2980);
  for (const [x, z, k, a, h] of slots) {
    assert.ok(h > 1 && h < 117 && k > 0 && Number.isFinite(a));
    assert.ok(Math.hypot(x - SPIRE.x, z - SPIRE.z) > SPIRE.radius + 44);
  }
});
