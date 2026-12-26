import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as Point } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { pickCut, exposed, reachable, bodyLabel } from '../src/combat/precision.ts';

function rig() {
  const world = new CollisionWorld();
  world.build();
  const body = { alive: true, nape: { c: new Point(0, 12, 0), r: 1.7 }, armCut: [0, 0], parts: [] };
  const part = (x, side, part) => {
    const capsule = { a: new Point(x, 12, 0), b: new Point(x, 9, 0), r: 0.75, side, part, owner: body };
    body.parts.push(capsule);
    return capsule;
  };
  const arm = part(-4, -1, 'arm'),
    hand = part(4, 1, 'hand'),
    eye = part(0, 0, 'head');
  return { world, body, arm, hand, eye };
}

test('Smart aim protects the closest arm without stealing an orbit or an actual nape cut', () => {
  const { world, body, arm, hand, eye } = rig();
  const pick = (x, orbit = false) => pickCut(world, new Point(x, 9, -1.4), body, eye, false, orbit, 3.2);
  assert.equal(pick(-5.3), arm);
  assert.equal(pick(5.3), hand);
  assert.equal(pick(1), null);
  assert.equal(pick(-5.3, true), null);
  assert.equal(pick(-8), null);
  body.armCut[0] = 7.8;
  assert.equal(pick(-5.3), null);
});

test('Focus follows only the selected joint until contact, then checks cover, reach and limb state', () => {
  const { world, body, arm, hand, eye } = rig();
  const pos = new Point(-4, 10, -3.25),
    out = new Point();
  assert.equal(pickCut(world, pos, body, eye, true, false, 3.2), eye);
  assert.equal(pickCut(world, pos, body, null, true, false, 3.2), null);
  assert.equal(reachable(world, pos, eye, 3.2, out), false);
  assert.equal(reachable(world, pos, arm, 3.2, out), true);
  assert.ok(out.distanceTo(new Point(-4, 10, 0)) < 1e-7);
  const wall = world.add(new Convex(new Point(-4, 10, -2), 0, boxPlanes(1, 3, 0.3), 4));
  world.build();
  assert.equal(reachable(world, pos, arm, 3.2, out), false);
  world.remove(wall);
  assert.equal(reachable(world, pos, arm, 3.2, out), true);
  body.armCut[0] = 3;
  assert.equal(reachable(world, pos, arm, 3.2, out), false);
  assert.equal(bodyLabel(arm), 'DISABLED');
  assert.equal(bodyLabel(hand), 'R ARM');
  assert.equal(bodyLabel(eye), 'EYES');
  assert.equal(exposed({ part: 'torso', owner: body }), false);
  body.alive = false;
  assert.equal(bodyLabel(hand), '');
  assert.equal(pickCut(world, pos, body, hand, true, false, 3.2), null);
});
