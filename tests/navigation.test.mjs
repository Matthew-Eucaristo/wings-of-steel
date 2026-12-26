import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Navigation, Chase, resolveStructures } from '../src/navigation.js';
import { CollisionWorld, boxPlanes, Convex, VCylinder } from '../src/collision.js';
function arena() {
  const col = new CollisionWorld();
  const wall = (x, z, w, d, yaw = 0) => {
    const c = col.add(
      new Convex(
        new Vector3(x, 5, z),
        yaw,
        boxPlanes(w * 0.5, 5, d * 0.5),
        Math.sqrt(100 + w * w + d * d) * 0.5,
      ),
    );
    return c;
  };
  return { col, wall };
}
test('search smooths a route around rotated structures without tunneling or diagonal corner cuts', () => {
  const w = arena();
  w.wall(0, 0, 12, 42, 0.55);
  w.wall(20, -17, 4, 23);
  w.col.add(new VCylinder(-19, 15, 5, 0, 22));
  const m = new Navigation(w, 'town');
  const a = m.cell(-45, 0),
    b = m.cell(45, 0);
  assert.ok(!m.clear(a, b, 2));
  const route = [];
  m.find(a, b, 2, 0, route);
  assert.equal(route.at(-1), b);
  assert.ok(route.length >= 2 && route.length < 10);
  let prev = a;
  for (const i of route) {
    assert.ok(m.clear(prev, i, 2));
    prev = i;
  }
  assert.ok(!m.walkable(-1, 1.5, 0));
});
test('narrow alleys fit runners, a tank can break a weak wall and all routes change on removal', () => {
  const w = arena();
  w.wall(0, 619, 4, 25);
  w.wall(0, 589, 4, 25);
  const c = w.wall(-25, 604, 6, 12);
  c.house = { top: 12, dead: false };
  const m = new Navigation(w, 'aqueduct');
  const a = m.cell(-10, 604),
    b = m.cell(10, 604);
  assert.ok(m.clear(a, b, 1.2));
  assert.ok(!m.clear(a, b, 3));
  const x = m.cell(-40, 604);
  assert.ok(!m.clear(x, a, 1, 11));
  assert.ok(m.clear(x, a, 1, 13));
  w.col.remove(c);
  m.rebuild();
  assert.ok(m.clear(x, a, 1, 0));
  const wp = m.nearest(new Vector3(4000, 0, 604), 3, 0);
  assert.ok(m.x(wp) < 176 && m.x(wp) > 165);
  const chase = new Chase();
  const h = chase.aim(m, new Vector3(-10, 0, 604), new Vector3(10, 0, 604), 0.016, {
    s: 1,
    height: 13,
    seed: 14,
    speed: 3,
  });
  assert.equal(h, Math.PI / 2);
});
test('pursuers cannot phase through a house or damage it while stationary, and can clear it with a charge', () => {
  const w = arena();
  const c = w.wall(0, 0, 8, 8);
  c.house = { top: 12, dead: false };
  w.col.build();
  let n = 0;
  w.damageHouse = (house) => {
    house.dead = true;
    return true;
  };
  const p = new Vector3(5, 0, 0);
  const t = {
    height: 15,
    s: 1.5,
    alive: true,
    heading: 0,
    root: { position: p },
    game: { world: w, onHouseDown: () => n++ },
    speed: 0,
  };
  assert.ok(resolveStructures(t, 0.05));
  assert.equal(n, 0);
  assert.ok(Math.abs(p.x - 5.8) < 0.00001);
  p.x = 5;
  t.speed = 5;
  assert.ok(!resolveStructures(t, 0.05));
  assert.equal(n, 1);
  assert.equal(p.x, 5);
});
