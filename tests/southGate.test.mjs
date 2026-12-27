import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Scene, MeshBasicMaterial } from 'three';
import { SouthGate, firstContact } from '../src/city/southGate.js';
import { gateway } from '../src/district.js';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';

const V = Vector3;
const center = new V(-8, 58, 380);
const impulse = new V(56, -144, -91);

function make() {
  const door = new SouthGate(42, 58, 14, 380, new MeshBasicMaterial());
  gateway({ breachPlug: door, scene: new Scene(), standards: [] });
  door.reset(true);
  return door;
}
const frames = (door) => door.children.map((m) => m.instanceMatrix.array.slice());
test('south gate sweep catches a strike between frames, rejects parallel misses and reverse trajectories', () => {
  const door = make(),
    hit = new V();
  assert.equal(firstContact(new V(-9, 68, 390), new V(-6, 53, 373), 3.6, door.bounds, hit), true);
  assert.ok(hit.y === 58 && hit.z >= 380 && hit.z <= 394);
  assert.equal(firstContact(new V(-26, 63, 390), new V(-26, 32, 390), 3.6, door.bounds, hit), false);
  assert.equal(firstContact(new V(0, 63, 390), new V(0, 69, 390), 3.6, door.bounds, hit), false);
  assert.equal(firstContact(new V(0, 22, 390), new V(0, 22, 390), 3.6, door.bounds, hit), true);
});
test('south gate breaks once, then restores every masonry and trim transform even on immediate skip', () => {
  const door = make(),
    before = frames(door);
  assert.equal(before.length, 2);
  assert.ok(door.parts.length >= 350);
  for (const skip of [0, 0.001, 0.32, 1.25, 3.5]) {
    assert.ok(door.breakAt(center, impulse));
    assert.equal(door.breakAt(new V(), impulse), false);
    assert.deepEqual(door.origin, center);
    door.advance(skip);
    if (skip > 0.1) assert.notDeepEqual(frames(door), before);
    door.reset();
    assert.equal(door.breakAt(center, impulse), false);
    assert.equal(door.visible, false);
    assert.deepEqual(frames(door), before);
    door.reset(true);
  }
});
test('collapse reaches the same transforms at 24–144 Hz and preserves standing colliders', () => {
  const door = make(),
    col = new CollisionWorld();
  col.add(new Convex(new V(25, 29, 379), 0, boxPlanes(5, 29, 4), 58));
  col.build();
  let first;
  for (const hz of [24, 30, 60, 144]) {
    door.reset(true);
    door.breakAt(center, impulse);
    let hits = 0;
    for (let i = 0; i < hz * 3; i++) door.advance(1 / hz, col, () => hits++);
    assert.ok(hits > 20);
    for (const frame of frames(door)) assert.ok(frame.every(Number.isFinite));
    for (const b of door.parts) assert.ok(b.m.position.y >= 0);
    const snapshot = { data: frames(door), hits };
    if (first) assert.deepEqual(snapshot, first);
    else first = snapshot;
  }
});
