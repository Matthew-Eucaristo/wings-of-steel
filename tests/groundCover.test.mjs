import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CylinderGeometry, Vector3 } from 'three';
import { mulberry32 } from '../src/random.js';
import { Woodlot } from '../src/forest/woodlot.js';
import { CollisionWorld } from '../src/collision.js';
import { towerPlan, deckY, postZ } from '../src/forest/outpost.js';
import { Tracks } from '../src/forest/tracks.js';
import { Trails } from '../src/forest/roads.js';
import { bladeDetail, sow } from '../src/forest/undergrowth.js';
import { plantRedwoods } from '../src/forest/layout.js';

test('two neighbouring trees switch resolution independently, retain the top and reuse the index buffer', () => {
  const tree = (x) => ({
    t: { x, z: -260, height: 85 },
    parts: [
      ['shaft', new CylinderGeometry(2, 4, 85, 24, 7).translate(x, 42.5, -260)],
      ['twig', new CylinderGeometry(0.1, 0.2, 6, 5).translate(x, 42, -260)],
      ['bough', new CylinderGeometry(0.4, 0.8, 18, 8).translate(x, 45, -260)],
    ],
  });
  const patch = new Woodlot([tree(10), tree(55)]);
  const g = patch.geometry,
    pos = g.attributes.position;
  const original = g.index.array;
  const rich = g.drawRange.count;
  const detailAt = (x) => patch.select(new Vector3(x, 65, -260), 66);
  detailAt(-120);
  const spare = g.drawRange.count;
  assert.ok(spare < rich * 0.28);
  let caps = 0;
  for (let i = 0; i < spare; i += 3) {
    const ids = original.slice(i, i + 3);
    assert.ok(ids.every((v) => v >= 0 && v < pos.count));
    if (!ids.every((v) => pos.getY(v) === 85)) continue;
    const [a, b, c] = Array.from(ids, (id) => new Vector3().fromBufferAttribute(pos, id));
    assert.ok(b.sub(a).cross(c.sub(a)).y > 0);
    caps++;
  }
  assert.equal(caps, 24);
  detailAt(-34);
  assert.equal(g.drawRange.count, (rich + spare) / 2);
  const revision = g.index.version;
  detailAt(-65);
  assert.equal(g.index.version, revision);
  detailAt(31);
  assert.equal(g.drawRange.count, rich);
  assert.equal(g.index.array, original);
  assert.deepEqual(g.index.array, patch.all);
  detailAt(186);
  assert.equal(g.drawRange.count, spare);
});

test('deterministic ground cover occupies the same glades without growing on the road or within trunks', () => {
  const trees = plantRedwoods(mulberry32(7539), [], 380);
  const roads = new Trails();
  roads.bake(trees);
  const samples = sow(trees, roads);
  assert.equal(trees.length, 70);
  assert.ok(samples.length > 5200);
  assert.deepEqual(sow(trees, roads), samples);
  const kinds = new Set();
  for (const { x, z, kind, size } of samples) {
    assert.ok(size > 0 && size < 2.5);
    assert.ok(roads.distance(x, z) >= 1.85);
    assert.ok(trees.every((t) => (x - t.x) ** 2 + (z - t.z) ** 2 >= t.radius ** 2));
    kinds.add(kind);
  }
  assert.equal(kinds.size, 4);
});

test('fern bends simplify at distance and remain stable near either threshold', () => {
  let k = 2;
  for (const [distance, expected] of [
    [0, 2],
    [15, 2],
    [18, 1],
    [13, 1],
    [39, 1],
    [46, 0],
    [37, 0],
    [32, 1],
    [13, 1],
    [11, 2],
  ]) {
    k = bladeDetail(distance, k);
    assert.equal(k, expected);
  }
});

test('directional prints leave the toe ahead of the heel, and recover in simulation time', () => {
  const at = new Vector3(6.25, 0.56, -270.75);
  const tracks = new Tracks();
  for (const hz of [24, 30, 60, 144, 240]) {
    tracks.reset();
    tracks.press(at, 2, 0, true);
    assert.equal(tracks.at(at.x, at.z), 1);
    assert.ok(tracks.at(at.x, at.z + 2) > 0.85);
    assert.equal(tracks.at(at.x, at.z - 2), 0);
    assert.equal(tracks.at(at.x + 2, at.z), 0);
    const active = tracks.count;
    tracks.press(at, 2, 0, true);
    assert.equal(tracks.count, active);
    tracks.update(0.025);
    const v = tracks.texture.version;
    tracks.update(0);
    assert.equal(tracks.texture.version, v);
    for (let i = 0; i < 4 * hz; i++) tracks.update(1 / hz);
    assert.equal(tracks.at(at.x, at.z), 135 / 255);
    for (let i = 0; i < 5 * hz; i++) tracks.update(1 / hz);
    assert.equal(tracks.count, 0);
    const quiet = tracks.texture.version;
    tracks.update(2);
    assert.equal(tracks.texture.version, quiet);
  }
  tracks.press(at, 2, Math.PI * 0.5, true);
  assert.ok(tracks.at(at.x + 2, at.z) > 0.85);
  assert.equal(tracks.at(at.x, at.z + 2), 0);
  tracks.press(at, 4);
  assert.ok(tracks.at(at.x, at.z + 2) > 0.8);
  tracks.reset();
  assert.equal(tracks.count, 0);
  assert.equal(tracks.at(at.x, at.z), 0);
  assert.ok(!tracks.press(new Vector3(0, 21, -280), 3));
  assert.ok(!tracks.press(new Vector3(0, 0.2, 280), 3));
  assert.ok(!tracks.press(new Vector3(0, 1, 0), 3));
  assert.equal(tracks.count, 0);
});

test('four open launch lanes, solid deck, hooked ceiling, inner trusses and ground bypasses', () => {
  const plan = towerPlan();
  const col = new CollisionWorld();
  for (const c of plan.colliders) col.add(c);
  col.build();
  const v = (x, y, z) => new Vector3(x, y, z);
  const vertical = col.raycast(v(1, 97, postZ - 3), v(0, -1, 0), 87);
  assert.equal(vertical.collider, plan.deck);
  assert.ok(Math.abs(vertical.point.y - deckY) < 1e-8);
  const up = col.raycast(v(0, 2, postZ), v(0, 1, 0), 30);
  assert.equal(up.collider, plan.deck);
  assert.ok(up.hookable);
  assert.equal(up.normal.y, -1);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI * 0.5;
    const fwd = v(Math.sin(angle), 0, Math.cos(angle)),
      right = v(Math.cos(angle), 0, -Math.sin(angle));
    for (const y of [1, 7, 14, 27.6]) {
      for (const dx of [-3.6, -1.5, 0, 1.5, 3.6]) {
        const from = v(0, y, postZ).addScaledVector(right, dx);
        assert.ok(!col.raycast(from, fwd, 10));
      }
    }
  }
  for (const { span, yaw } of plan.knees) {
    const center = span.a.clone().lerp(span.b, 0.5);
    const normal = v(Math.sin(yaw), 0, Math.cos(yaw));
    const hit = col.raycast(center.clone().addScaledVector(normal, 3), normal.negate(), 4);
    assert.equal(hit.collider, span);
    assert.ok(hit.hookable && hit.surface === 'wood');
    assert.ok(Math.abs(hit.t + span.r - 3) < 1e-6);
  }
});

test('the canopy fades at the edges and above the crowns, and nearby footfalls mask wildlife', async () => {
  const { underCanopy, wildlifeVolume, startle } = await import('../src/forest/canopy.js');
  const canopy = (x, y, z) => underCanopy(new Vector3(x, y, z));
  assert.equal(canopy(0, deckY, postZ), 1);
  for (const [x, y, z] of [
    [0, 0, 0],
    [0, 0, -450],
    [0, 0, -153],
    [315, 1, -57],
    [0, 155, postZ],
    [0, 25, 280],
  ]) {
    assert.equal(canopy(x, y, z), 0);
  }
  let previous = 1;
  for (let y = 63; y < 140; y += 0.1) {
    const current = canopy(30, y, postZ);
    assert.ok(current <= previous && previous - current < 0.01);
    previous = current;
  }
  assert.equal(startle(18, 20), 1);
  assert.equal(startle(140, 27), 0);
  assert.ok(startle(45, 23) > startle(45, 9));
  assert.equal(wildlifeVolume(1, 0, 0, 0, 0), 1);
  for (const rain of [0, 0.625, 1])
    for (const night of [0, 0.45, 1]) {
      const level = wildlifeVolume(1, rain, night, 0, 0);
      assert.ok(level > 0 && level <= 1);
      assert.ok(wildlifeVolume(1, rain, night, 1, 0) < level * 0.21);
      assert.ok(wildlifeVolume(1, rain, night, 0, 1) < level);
    }
  assert.equal(wildlifeVolume(0, 0, 0, 0, 0), 0);
});
