import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import {
  supportingAnchor,
  wallCatch,
  nearCable,
  probeLedge,
  vaultState,
  steerVault,
  vaultVelocity,
} from '../src/physics/vault.ts';

const forward = new Vector3(-1, 0, 0),
  outward = new Vector3(1, 0, 0);
const player = new Vector3(6.92, 54, 0);
const fixed = { state: 'attached', owner: null, target: new Vector3(6.5, 56, 0) };
function terrain() {
  const col = new CollisionWorld();
  for (const [y, w, h] of [
    [29, 13, 58],
    [57, 15.4, 2],
  ])
    col.add(new Convex(new Vector3(0, y, 0), 0, boxPlanes(w / 2, h / 2, w / 2), 36));
  col.build();
  return col;
}
test('ledge probes reject unreachable heights and ceilings, detect a cornice and clear it ballistically', () => {
  const col = terrain(),
    vault = vaultState();
  assert.equal(probeLedge(col, player, outward, 0.42, 2, vault), false);
  assert.equal(probeLedge(col, player, outward, 0.42, 5.1, vault), true);
  assert.ok(Math.abs(vault.lift - 4) < 1e-6);
  assert.ok(vault.edge > 8.12);
  const p = player.clone(),
    v = new Vector3(-1, 1, 3.5);
  vaultVelocity(v, vault.lift, 20.5, outward, true);
  const dt = 1 / 180;
  for (let i = 0; i < 166; i++) {
    v.y -= 20.5 * dt;
    steerVault(p, v, vault, dt, 20.5);
    assert.equal(v.z, 3.5);
    p.addScaledVector(v, dt);
    for (const c of col.statics) {
      for (const offset of [-0.5, 0.25]) {
        const d = c.sphere(p.clone().add(new Vector3(0, offset, 0)), 0.42, new Vector3());
        assert.ok(d < 0.002, 'capsule intersects solid deck by ' + d.toFixed(4));
      }
    }
  }
  assert.ok(p.y >= 58.91 && p.x < 6.5);
  col.add(new Convex(new Vector3(0, 59, 0), 0, boxPlanes(15, 0.55, 15), 23));
  col.build();
  assert.equal(probeLedge(col, player, outward, 0.42, 5.1, vault), false);
});

test('assistance needs a deliberate approach to a connected static grapple, unhooked crashes stay dangerous', () => {
  assert.equal(wallCatch([], player, forward, outward, 52), 0);
  assert.ok(wallCatch([fixed], player, forward, outward, 62) > 38);
  assert.ok(wallCatch([fixed], player, forward, outward, 110) < 58);
  assert.ok(nearCable([fixed], player));
  for (const cable of [
    { ...fixed, state: 'fly' },
    { ...fixed, owner: {} },
    { ...fixed, target: new Vector3(2, 0, 34) },
  ]) {
    assert.equal(wallCatch([cable], player, forward, outward, 49), 0);
    assert.ok(!nearCable([cable], player));
  }
  assert.equal(wallCatch([fixed], player, forward, new Vector3(0, 1, 0), 55), 0);
  assert.equal(wallCatch([fixed], player, outward, outward, 55), 0);
});

test('auto cycle keeps a short vertical lift until the player moves past it', () => {
  assert.equal(supportingAnchor(fixed, player, forward), true);
  assert.equal(supportingAnchor({ ...fixed, owner: {} }, player, forward), false);
  for (const target of [new Vector3(0, 52, 0), new Vector3(-5, 59, 2), new Vector3(10, 58, 0)])
    assert.equal(supportingAnchor({ ...fixed, target }, player, forward), false);
});
