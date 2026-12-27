import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { CollisionWorld } from '../src/collision.js';
import { Masonry } from '../src/district.js';
import { timepiece, angles, dialFrame } from '../src/city/horology.js';
import { belfry } from '../src/city/belfry.js';
import { buildBelfry, CALL, Curfew } from '../src/city/curfew.js';

const v = (...args) => new Vector3(...args);
const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b);

test('all four clock faces keep time from one epoch, with the same right-handed local dial', () => {
  const watch = timepiece(Masonry),
    { mesh } = watch;
  const frame = new Masonry();
  dialFrame(frame);
  assert.equal(mesh.count, 12);
  assert.equal(mesh.instanceColor.count, 12);
  assert.ok(frame.positions.every(Number.isFinite));
  assert.ok(frame.indices.every((i) => i >= 0 && i < frame.positions.length / 3));
  const matrix = new Matrix4();
  for (const t of [0, 0.04, 1, 15, 30, 45, 312.666, 600, 3600, 86401]) {
    watch.set(t);
    const theta = angles(t);
    for (let face = 0; face < 4; face++)
      for (let h = 0; h < 3; h++) {
        mesh.getMatrixAt(face * 3 + h, matrix);
        const root = v().setFromMatrixPosition(matrix);
        const local = v(0, 1, 0)
          .transformDirection(matrix)
          .applyAxisAngle(v(0, 1, 0), (-face * Math.PI) / 2);
        near(local.x, -Math.sin(theta[h]));
        near(local.y, Math.cos(theta[h]));
        near(local.z, 0);
        near(root.y, 36);
        near(root.lengthSq() - 36 ** 2, (5.309 + h * 0.102) ** 2, 1e-4);
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++)
          assert.ok(
            mesh.boundingSphere.containsPoint(v().fromBufferAttribute(positions, i).applyMatrix4(matrix)),
          );
      }
    const rev = mesh.instanceMatrix.version;
    watch.set(t);
    assert.equal(mesh.instanceMatrix.version, rev);
  }
  near(angles(0)[0], (-Math.PI * (10 + 10 / 60)) / 6);
  near(angles(16)[2], (-Math.PI * 16) / 30);
  near(angles(16 - 1e-6)[2], angles(16)[2]);
  near(angles(3600)[1] - angles(0)[1], -Math.PI * 2);
  near(angles(43200)[0] - angles(0)[0], -Math.PI * 2);
});

test('both side lanes admit a harness in four directions, including at full flight speed', () => {
  const col = new CollisionWorld();
  const pieces = buildBelfry(col);
  col.build();
  for (const piece of pieces) for (const [x, y, z] of piece.planes) near(Math.hypot(x, y, z), 1);
  const probe = v(),
    normal = v(),
    nearby = [];
  for (let i = 0; i < 4; i++) {
    const yaw = i * Math.PI * 0.5,
      world = (x, y, z) => v(x, y, z).applyAxisAngle(v(0, 1, 0), yaw);
    const fly = world(0, 0, 1);
    const cast = (x, y) => col.raycast(world(x, y, -10), fly, 20);
    for (const s of [-1, 1]) {
      assert.equal(cast(3.01 * s, 45.77), null);
      assert.equal(cast(4.84 * s, 45.77).surface, 'stone');
      assert.equal(cast(4.84 * s, 45.77).collider.curfew, undefined);
      for (let j = 0; j < 50; j++)
        for (const h of [-0.5, 0.25]) {
          probe.copy(world(s * 3.01, 45.67 + h, -8 + j * (60 / 180)));
          col.nearby(probe, nearby);
          for (const solid of nearby) assert.equal(solid.sphere(probe, 0.42, normal), 0);
        }
    }
    const hit = cast(0, CALL.height);
    assert.ok(hit.collider.curfew && hit.hookable);
    assert.ok(hit.t > 8.4 && hit.t < 8.8);
    assert.equal(hit.surface, 'metal');
    assert.ok(hit.normal.dot(fly) < -0.94);
    assert.ok(!cast(0, 48.89).collider.curfew);
    assert.equal(cast(0, 49.6).surface, 'stone');
    assert.equal(cast(0, 43.1).surface, 'stone');
  }
});

function make() {
  const col = new CollisionWorld(),
    b = belfry(Masonry);
  const world = { col, belfry: b, towerClock: timepiece(Masonry), time: 87 };
  const notes = [],
    calls = [],
    spot = v(0, 45.2, -1.6);
  const game = (world.gameRef = {
    mode: 'campaign',
    started: true,
    story: { active: false },
    player: { pos: v(0, 2, -50) },
    titans: [],
    audio: {
      samples: {
        play: (name, pos) => {
          calls.push([name, pos]);
          return { stop: () => calls.push('stop') };
        },
      },
    },
    vfx: { sparks() {}, impactRing() {} },
    hud: {
      toast(label) {
        notes.push(label);
      },
    },
    prefs: { language: 'id' },
  });
  const add = (z, overrides = {}) => {
    const t = { alive: true, state: 'chase', root: { position: v(0, 0, z) }, chase: { due: 3 }, ...overrides };
    game.titans.push(t);
    return t;
  };
  const call = new Curfew(world);
  col.build();
  return { world, game, call, add, notes, calls, spot };
}

test('a peal recruits only current, uncommitted, local threats and never stacks two launchers', () => {
  const { game, call, add, notes, calls, spot } = make();
  const a = add(170),
    b = add(-CALL.range, { state: 'wander' });
  for (const props of [
    { isBoss: true },
    { passive: true },
    { alive: false },
    { state: 'grab' },
    { state: 'reach' },
    { state: 'swipe' },
    { state: 'leap' },
    { state: 'throw' },
    { state: 'kneel' },
    { state: 'emerge' },
    { huntId: 0 },
    { runner: {} },
    { flight: {} },
    { bell: {} },
    { exercise: {} },
  ])
    add(80, props);
  add(CALL.range + 0.1);
  add(-61);
  assert.equal(call.hint, 'PANCING RAKSASA');
  assert.equal(call.strike(spot), true);
  assert.equal(call.strike(spot), false);
  const late = add(32);
  assert.equal(call.listeners.size, 2);
  assert.equal(call.listeners.get(a).z, 12);
  near(call.listeners.get(b).z, -12);
  assert.equal(a.chase.due, 0);
  assert.equal(late.chase.due, 3);
  assert.deepEqual(notes, ['2 RAKSASA TERPANCING']);
  assert.deepEqual(calls, [['bell', spot]]);
  assert.equal(call.hint, 'LONCENG · 22 s');
  call.update(1);
  game.player.pos.copy(a.root.position);
  a.chase.due = 2;
  call.update(1);
  assert.equal(call.listeners.has(a), false);
  assert.equal(a.chase.due, 0);
  b.state = 'grab';
  call.update(0.01);
  assert.equal(call.listeners.size, 0);
  assert.equal(call.strike(spot), false);
});

test('rest, rewind and mode transitions discard the sound and restore the exact initial pose', () => {
  const { game, world, call, add, spot, calls } = make();
  const b = add(85);
  for (const mode of ['training', 'network']) {
    game.mode = mode;
    assert.equal(call.strike(spot), false);
  }
  game.mode = 'endless';
  game.story.active = true;
  assert.equal(call.strike(spot), false);
  game.story.active = false;
  game.story.school = {};
  assert.equal(call.strike(spot), false);
  game.story.school = null;
  assert.equal(call.strike(spot), true);
  const clapper = world.belfry.clapper.rotation;
  call.update(0.2);
  call.update(0.8);
  assert.ok(Math.abs(clapper.x) > 0.04);
  call.update(CALL.duration - 1.001);
  assert.equal(call.listeners.has(b), true);
  call.update(0.0011);
  assert.equal(call.listeners.size, 0);
  assert.equal(clapper.x, 0);
  assert.equal(call.strike(spot), false);
  call.update(CALL.cooldown - CALL.duration);
  assert.equal(call.strike(spot), true);
  const m = world.towerClock.mesh;
  const start = m.instanceMatrix.array.slice();
  world.time += 42;
  call.view(v(1900, 2, 2));
  assert.equal(m.visible, false);
  call.view(spot);
  assert.equal(m.visible, true);
  assert.notDeepEqual(m.instanceMatrix.array, start);
  call.reset();
  call.view(spot);
  assert.deepEqual(m.instanceMatrix.array, start);
  assert.equal(call.listeners.size, 0);
  assert.equal(clapper.x, 0);
  assert.equal(call.remaining, 0);
  assert.equal(calls.at(-1), 'stop');
});
