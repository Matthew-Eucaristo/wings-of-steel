import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { marketPlan } from '../src/city/marketPlan.js';
import { StreetVisibility } from '../src/city/visibility.js';
import { Market } from '../src/city/market.js';
import { CollisionWorld } from '../src/collision.js';
import { resolveStructures } from '../src/navigation.js';
import { lampPositions } from '../src/city/lanterns.js';

const V = (...xyz) => new Vector3(...xyz);
function loadSquare() {
  const world = {
    col: new CollisionWorld(),
    chunks: [],
    debris: { sync() {} },
    shelter: { invalidate() {} },
    spawnChunk(...args) {
      const chunk = { args };
      this.chunks.push(chunk);
      return chunk;
    },
  };
  const stalls = marketPlan();
  for (const h of stalls) {
    h.matrix = new Matrix4().makeRotationY(h.yaw).setPosition(h.x, 0, h.z);
    for (const c of h.cols) world.col.add(c);
  }
  world.col.build();
  const market = Object.assign(Object.create(Market.prototype), { stalls, world });
  world.damageHouse = (...args) => market.damage(...args);
  return { market, world, col: world.col, stalls };
}

test('all counters have overhead clearance for a pistol round, with solid worktops and rain covers', () => {
  const { col, stalls } = loadSquare();
  const fwd = V(0, 0, -1);
  for (const h of stalls) {
    const local = (y) => V(0, y, 3.4).applyMatrix4(h.matrix);
    const ray = fwd.clone().transformDirection(h.matrix);
    assert.equal(col.raycast(local(0.75), ray, 5)?.collider, h.bench);
    assert.equal(col.raycast(local(1.82), ray, 5), null);
    assert.equal(col.raycast(local(2.92), ray, 5)?.collider, h.cols[1]);
    assert.ok(col.raycast(V(h.x, 5, h.z), V(0, -1, 0), 2)?.hookable);
  }
});

test('the entire south approach is wide enough for the wagon and both grapples', () => {
  const { col } = loadSquare();
  assert.equal(lampPositions.length, 34);
  for (let x = -5.8; x <= 5.8; x += 0.125) {
    for (const y of [0.39, 3]) assert.equal(col.raycast(V(x, y, 43), V(0, 0, 1), 322), null);
  }
});

test('two hits detach the stall once, and restarting recovers the original collision buckets', () => {
  const { market, world, stalls, col } = loadSquare();
  const invalid = [],
    broken = [];
  world.shelter.invalidate = (h) => invalid.push(h);
  world.gameRef = { onHouseCollapse: (h) => broken.push(h) };
  const h = stalls[0],
    initial = col.statics.length;
  for (let i = 0; i < 3; i++) {
    assert.equal(market.damage(h, h.bench.c, null, 24), false);
    assert.equal(market.damage(h, h.bench.c, null, 24), true);
    assert.equal(market.damage(h, h.bench.c, null, 24), false);
    assert.equal(world.chunks.length, (i + 1) * 8);
    assert.equal(broken.length, i + 1);
    assert.equal(col.statics.length, initial - h.cols.length);
    assert.ok(!col.nearby(h.bench.c, []).some((c) => c.house === h));
    assert.equal(market.reset(), true);
    col.build();
    assert.equal(market.reset(), false);
    assert.equal(h.hp, h.maxHp);
    assert.equal(col.statics.length, initial);
    assert.equal(invalid.length, (i + 1) * 2);
    assert.ok(col.nearby(h.bench.c, []).includes(h.bench));
  }
  world.gameRef.mode = 'network';
  market.blast(h.bench.c, 3, 200, null);
  assert.ok(!h.dead);
  world.gameRef.mode = 'campaign';
  market.blast(h.bench.c, 3, 200, null);
  assert.ok(h.dead);
});

test('a giant lands through canvas without getting stuck in the counter or destroying it from above', () => {
  const { stalls, world } = loadSquare();
  const h = stalls[0],
    pos = V(h.x, 10, h.z);
  const giant = { height: 14, alive: true, s: 1, root: { position: pos }, game: { world } };
  resolveStructures(giant, 1 / 60);
  assert.equal(h.dead, false);
  pos.y = 0;
  resolveStructures(giant, 1 / 60);
  assert.equal(h.dead, true);
  assert.ok(pos.equals(V(h.x, 0, h.z)));
});

test('street visibility follows a camera turn and retains off-screen casters until their shadows leave', () => {
  const street = new StreetVisibility(),
    camera = new PerspectiveCamera(60, 1, 0.1, 150);
  const sun = V(0.88, 0.4, 0).normalize(),
    back = V(0, 0, 12),
    front = V(0, 0, -12),
    off = V(11, 0, -12);
  street.prepare(camera, sun, true);
  assert.ok(street.visible(front, 1) && !street.visible(back, 1));
  assert.ok(!street.visible(off, 1) && street.visible(off, 1, 4.8));
  street.prepare(camera, sun, false);
  assert.equal(street.visible(off, 1, 4.8), false);
  camera.rotation.y = Math.PI;
  street.prepare(camera, sun, true);
  assert.ok(!street.visible(front, 1) && street.visible(back, 1));
});
