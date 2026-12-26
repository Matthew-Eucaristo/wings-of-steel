import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Group } from 'three';
import { GateDrive, Windlasses, armoredShutter } from '../src/winches.js';

const attached = (winch) => ({ state: 'attached', winch });
const camera = new Vector3(1, 22, 326);

test('the hook travels from the harness and cannot pull through a roof', () => {
  const drive = new GateDrive();
  const post = drive.posts[1];
  const aim = post.point.clone().sub(camera).normalize();
  const harness = new Vector3(1, 19, 326);
  let blocked = true;
  const world = {
    raycast(from, d, max, mode) {
      assert.equal(from, harness);
      assert.ok(d.distanceTo(post.point.clone().sub(from).normalize()) < 1e-5);
      assert.equal(mode.dynamics, false);
      assert.ok(max < from.distanceTo(post.point));
      return blocked;
    },
  };
  assert.equal(drive.acquire(harness, camera, aim, world, 175), null);
  blocked = false;
  assert.equal(drive.acquire(harness, camera, aim, world, 175), post);
  assert.equal(drive.acquire(harness, camera, aim, world, 13), null);
  assert.equal(drive.acquire(harness, camera, aim.negate(), world, 175), null);
});

test('reeling freezes when released and cannot double-count two cables or a stale target', () => {
  const d = new GateDrive();
  const [a, b] = d.posts;
  const pair = [attached(b), attached(b)];
  assert.equal(d.cap, 0.24);
  assert.equal(d.advance(0.5, pair, false), null);
  assert.equal(b.travel, 0);
  assert.equal(d.priority, b);
  assert.equal(d.advance(0.265, pair, true), null);
  assert.equal(b.travel, 0.5);
  d.advance(5, [{ state: 'flying', winch: b }, attached({ ...a })], true);
  assert.equal(b.travel, 0.5);
  assert.equal(d.link, null);
  assert.equal(d.advance(0.265, pair, true), b);
  assert.equal(d.advance(1, pair, true), null);
  assert.equal(d.cap, 0.64);
  assert.equal(d.priority, a);
  assert.equal(d.advance(1, [attached(a)], true), a);
  assert.equal(d.cap, 1);
  assert.ok(d.ready);
  assert.equal(d.goal, undefined);
  d.reset();
  assert.equal(d.cap, 0.24);
  assert.equal(d.posts[0].travel + d.posts[1].travel, 0);
  assert.equal(d.ready, false);
});

test('the travel ring counts whole wedges and the steel surface tops out on the collider', () => {
  const drive = new Windlasses(new Group());
  const post = drive.posts[0];
  drive.advance(0.265, [attached(post)], true);
  drive.pose(1);
  assert.equal(post.progress.geometry.drawRange.count, post.progress.geometry.index.count / 2);
  drive.advance(0.265, [attached(post)], true);
  drive.pose(1);
  assert.equal(post.ring.visible, false);
  assert.equal(post.progress.geometry.drawRange.count, post.progress.geometry.index.count);
  assert.equal(drive.posts[1].progress.geometry.drawRange.count, 0);
  const mesh = armoredShutter(42, 30, 14, 380);
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  assert.ok(max.y < 0.12 && min.y < -29.95 && Math.abs(max.z + min.z) < 0.001);
  assert.equal(mesh.position.z, 387);
});
