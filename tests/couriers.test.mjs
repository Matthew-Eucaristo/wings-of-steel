import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, MathUtils } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { LINE, RescueCable, canShoot, ShortSling } from '../src/couriers/cable.ts';
import { moveAircrew, clearPassage } from '../src/physics/wingman.ts';
import { RescueRun } from '../src/couriers/team.js';
import { holdLine, latch } from '../src/couriers/grip.js';
import { objective } from '../src/locale/mission.js';
import { courierUniform } from '../src/couriers/uniform.js';
import { traveler } from '../src/entities/crossing.js';
import { lines, voiceName } from '../src/dialogue.js';
import { wrapLoop } from '../src/mix.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const pilot = (x = 0, y = 30, z = 0) => ({ pos: v(x, y, z), vel: v(), dead: false, grabbedBy: null });
function street() {
  const col = new CollisionWorld();
  col.add(new Convex(v(0, 10, 0), 0, boxPlanes(6, 10, 6), 14, { surface: 'stone' }));
  col.build();
  return col;
}
const blocker = (col, x = 14) => {
  let stone = col.add(new Convex(v(x, 16, 0), 0.12, boxPlanes(0.6, 16, 12), 21));
  col.build();
  return stone;
};
test('the rescue line shares its 55m reach and sightline test with the HUD', () => {
  const p = pilot(45, 30),
    col = street(),
    point = v(0, 21.65);
  const camera = { position: p.pos.clone().add(v(2, 2, 0)) };
  const cam = { camera, forward: point.clone().sub(camera.position).normalize() };
  assert.ok(canShoot(col, p, cam, point));
  p.dead = true;
  assert.equal(canShoot(col, p, cam, point), false);
  p.dead = false;
  p.grabbedBy = {};
  assert.equal(canShoot(col, p, cam, point), false);
  p.grabbedBy = null;
  const wall = blocker(col);
  assert.equal(canShoot(col, p, cam, point), false);
  col.remove(wall);
  cam.forward.negate();
  assert.equal(canShoot(col, p, cam, point), false);
  cam.forward.negate();
  p.pos.set(LINE.reach, 21.65, 0);
  assert.ok(canShoot(col, p, cam, point));
  p.pos.x += 0.001;
  assert.equal(canShoot(col, p, cam, point), false);
  p.pos.set(7, 7, 0);
  assert.equal(canShoot(col, p, cam, point), false);
});

test('a real cable must arrive before any lift or catch. A snag stays in the street and permits a second shot', () => {
  const col = street(),
    p = pilot(40, 26),
    point = v(0, 21.65),
    r = new RescueCable();
  assert.ok(r.shoot(p, point));
  assert.ok(!r.shoot(p, point));
  for (let i = 0; i < 13; i++) r.tick(col, p, point, 1 / 60);
  assert.equal(r.state, 'fire');
  assert.equal(point.x, 0);
  let event = '';
  for (let i = 0; i < 21; i++) event = r.tick(col, p, point, 1 / 60) || event;
  assert.equal(event, 'latch');
  assert.ok(point.x > 6 && point.x < 19 && point.y > 22.1);
  const x = point.x,
    wall = blocker(col, 30);
  assert.equal(r.tick(col, p, point, 1 / 60), 'snap');
  assert.equal(r.state, 'drop');
  assert.equal(r.shoot(p, point), false);
  for (let i = 0; i < 182; i++) r.tick(col, p, point, 1 / 60);
  assert.ok(point.x > x && point.x < 30 && point.y > 1 && point.y < 1.7);
  col.remove(wall);
  assert.ok(r.shoot(p, point));
  assert.equal(r.state, 'catch');
  const events = [];
  for (let i = 0; i < 166; i++) {
    const e = r.tick(col, p, point, 1 / 60);
    if (e) events.push(e);
  }
  assert.deepEqual(events, ['latch', 'meet']);
  assert.equal(r.state, 'idle');
});
test('releasing before contact, excessive separation, cannons and a grab never award a phantom rescue', () => {
  for (const scenario of ['far', 'wall', 'mount', 'caught', 'dead']) {
    const p = pilot(40, 29),
      col = street(),
      r = new RescueCable(),
      point = v(0, 21.65);
    r.shoot(p, point);
    r.tick(col, p, point, 0.087);
    if (scenario === 'far') p.pos.x = LINE.limit + 2;
    if (scenario === 'wall') blocker(col);
    if (scenario === 'caught') p.grabbedBy = {};
    if (scenario === 'dead') p.dead = true;
    assert.equal(r.tick(col, p, point, 1 / 60, scenario === 'mount'), 'snap');
    assert.equal(r.state, 'idle');
    assert.deepEqual(point, v(0, 21.65));
  }
});
test('towing an airborne target converges on a moving harness at 30, 60 and 144 Hz', () => {
  const times = [];
  for (const hz of [30, 60, 144]) {
    const p = pilot(38, 34),
      col = street(),
      r = new RescueCable(),
      point = v(0, 21.65);
    p.vel.set(4, 1, 21);
    r.shoot(p, point);
    let elapsed = 0,
      latches = 0;
    for (let i = 0; i < hz * 4; i++) {
      const dt = 1 / hz;
      elapsed += dt;
      p.pos.addScaledVector(p.vel, dt);
      const event = r.tick(col, p, point, dt);
      assert.notEqual(event, 'snap');
      if (event === 'latch') latches++;
      if (event === 'meet') {
        times.push(elapsed);
        break;
      }
    }
    assert.equal(latches, 1);
    assert.ok(point.distanceTo(p.pos) < 3.4);
  }
  assert.equal(times.length, 3);
  assert.ok(Math.max(...times) - Math.min(...times) < 0.06);
});

test('the short sling banks outside a turn, never needs the camera and settles onto the same trajectory at three rates', () => {
  const land = [];
  for (const hz of [30, 60, 144]) {
    const p = pilot(0, 27),
      col = street(),
      s = new ShortSling();
    p.vel.set(0, 0, 30);
    s.attach(p, v(0, 24, -2));
    let lean = 0;
    for (let i = 0; i < 3 * hz; i++) {
      const t = (i + 1) / hz;
      const theta = (MathUtils.smootherstep(t, 0.65, 1.63) * Math.PI) / 2;
      p.vel.set(30 * Math.sin(theta), 3 * Math.cos(t), 30 * Math.cos(theta));
      p.pos.addScaledVector(p.vel, 1 / hz);
      s.step(col, p, 1 / hz);
      lean = Math.max(lean, Math.abs(s.bank));
      assert.ok(s.body.distanceTo(p.pos) <= 3.121);
      assert.ok(s.body.y > 20 && Number.isFinite(s.vel.length()));
    }
    assert.ok(lean > 0.17);
    assert.ok(s.body.x < p.pos.x - 1.5);
    land.push(s.body.clone().sub(p.pos));
    s.reset();
    assert.equal(s.active, false);
  }
  assert.ok(land[0].distanceTo(land[2]) < 0.13);
});
test('sling catches and landings respect a roof and thin parapet even at high speed', () => {
  const col = street(),
    p = pilot(0, 20.93),
    s = new ShortSling();
  s.attach(p, v(0, 22, -1));
  for (let i = 0; i < 135; i++) s.step(col, p, 1 / 60);
  assert.ok(s.body.y >= 20.9099 && s.body.y < 21.08 && s.grounded);
  const wall = blocker(col, 10);
  const body = v(6, 25, 0),
    vel = v(150, 0, 0);
  moveAircrew(col, body, vel, 0.067, 0.91);
  assert.ok(body.x < 9 && Math.abs(vel.x) < 9);
  s.attach(p, v(0, 22, -1));
  p.pos.set(8.45, 25, 0);
  p.vel.set(0, 0, 0);
  s.body.set(12, 25, 0);
  s.last.copy(p.pos);
  s.step(col, p, 1 / 60);
  assert.ok(s.body.x < 9.1);
  assert.ok(clearPassage(col, p.pos, s.body));
  col.remove(wall);
});
test('aiming the normal pickup through a wall is rejected and a reset restores displaced addresses', () => {
  const houses = [
    [-92, -35],
    [94, -30],
    [-43, 88],
  ].map(([x, z]) => ({ x, z, h: 20, top: 20, dead: false }));
  const col = street(),
    world = { houses, col };
  const run = new RescueRun(world);
  run.wave = 1;
  const dest = run.goal.clone(),
    me = dest.clone().add(v(4, 0, 0));
  const block = col.add(new Convex(dest.clone().add(v(2, 0, 0)), 0, boxPlanes(0.68, 2, 8), 10));
  col.build();
  assert.equal(run.advance(me, 0.01), null);
  col.remove(block);
  run.cable.shoot({ pos: me }, dest);
  assert.equal(run.advance(me, 0.01), null);
  run.cable.state = 'lift';
  assert.equal(run.advance(me, 0.01), null);
  run.cable.release();
  assert.equal(run.advance(me, 0.01), 'board');
  assert.ok(run.carrying);
  run.catches = 1;
  run.farthest = 45;
  run.sites[0].point.add(v(5, 0, 4));
  run.reset();
  run.wave = 1;
  assert.deepEqual(run.goal, dest);
  assert.ok(!run.cable.engaged && !run.sling.active && !run.catches && !run.farthest);
});
test('the satchel details, harness ring and three scarves are part of one skinned draw per actor', () => {
  for (const index of [2, 3, 7]) {
    const actor = traveler(index, () => 0.5, null, courierUniform);
    let draws = 0;
    actor.root.traverse((o) => {
      if (o.isMesh) {
        draws++;
        assert.ok(o.isSkinnedMesh);
        assert.ok(o.geometry.index.count < 48000);
        for (const q of o.geometry.attributes.position.array) assert.ok(Number.isFinite(q));
      }
    });
    assert.equal(draws, 1);
  }
});
test('couriers keep both fists on the line through bank and yaw, and hold straps when pulled from behind', () => {
  for (const id of [2, 3, 7]) {
    const actor = traveler(id, () => 0.49, null, courierUniform);
    const { root, chest, hands } = actor;
    const handPoint = (i) => chest.worldToLocal(hands[i].localToWorld(v(0, -0.078, 0)));
    for (let yaw = -3; yaw <= 3; yaw += 0.3) {
      root.position.set(yaw * 138, 22.4, -71);
      root.rotation.set(0.25, yaw, 0.36 * Math.sin(yaw), 'YXZ');
      chest.rotation.x = 0.26;
      const axis = v(0.31 * Math.sin(yaw), 1, 0.85).normalize();
      const pilot = chest.localToWorld(latch.clone().addScaledVector(axis, 2.1));
      holdLine(actor, pilot, 1.5 + yaw);
      for (let i = 0; i < 2; i++) {
        const center = handPoint(i);
        const wanted = latch.clone().addScaledVector(axis, i ? 0.273 : 0.134);
        assert.ok(center.distanceTo(wanted) < 0.022);
      }
      const behind = chest.localToWorld(latch.clone().add(v(0, 0.8, -2.3)));
      holdLine(actor, behind, yaw);
      for (let i = 0; i < 2; i++)
        assert.ok(handPoint(i).distanceTo(v(i ? 0.115 : -0.115, 0.283, 0.159)) < 0.001);
    }
  }
});
test('the objective follows the actual rescue binding and the active input device', () => {
  const game = { prefs: { language: 'id', binds: { interact: 'KeyF' } }, input: { usingPad: false } };
  const op = { pending: true, carrying: false, name: 'June', delivered: 1 };
  assert.match(objective(game, op), /1\/3 aman.*June.*\[F\].*55 m/);
  game.input.usingPad = true;
  game.prefs.language = 'en';
  assert.match(objective(game, op), /1\/3 safe.*June.*\[R3\].*55 m/);
});
test('Veya names the three couriers in two languages and music loops at a matching bar', () => {
  for (const key of ['idOrrin', 'idJune', 'idKit', 'windowLamp']) {
    assert.equal(lines.get(key).track, 'ledger');
    assert.equal(voiceName(key, 'id'), 'VEYA');
    assert.ok(lines.get(key).start + lines.get(key).duration < 84.61);
  }
  const src = new Float32Array(8900);
  src.fill(0.35);
  const clip = wrapLoop('eaves', {
    getChannelData: () => src,
    numberOfChannels: 1,
    length: src.length,
    sampleRate: 100,
  });
  assert.deepEqual(clip, { start: 20.08, end: 60.08 });
  assert.ok(src.every((a) => a > 0.34 && a < 0.36));
});
