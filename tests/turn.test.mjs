import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { WallTurn } from '../src/physics/wall-turn.ts';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const at = v(5.42, 15, 1.8),
  wall = v(1),
  gaze = v(-1);
function scene(deny = 0, lid = false) {
  const col = new CollisionWorld();
  const add = (x, y, z, a, b, c) => col.add(new Convex(v(x, y, z), 0, boxPlanes(a, b, c), Math.hypot(a, b, c)));
  add(0, 20, 0, 5, 20, 6);
  if (deny > 0) add(6, 15, 4, 2, 2, 0.16);
  if (deny > 1) add(6, 15, 0.3, 2, 2, 0.16);
  if (lid) add(7, 16.22, 0, 2, 0.28, 10);
  col.build();
  return col;
}
test('a deliberate twin winch into the same solid needs a stall, chooses its open end and spends its cooldown', () => {
  for (const hz of [30, 60, 90, 144, 240]) {
    const col = scene(),
      turn = new WallTurn(),
      baseline = at.clone();
    const frames = [];
    const vel = v();
    for (let j = 0; j < 3 * hz; j++)
      if (turn.step(1 / hz, col, at, vel, wall, gaze, true)) frames.push((j + 1) / hz);
    assert.equal(frames.length, 2);
    assert.ok(Math.abs(frames[0] - 0.44) < 1 / hz + 0.001);
    assert.ok(frames[1] - frames[0] > 1.66);
    assert.ok(turn.kick.x > 5 && turn.kick.z > 17 && turn.kick.y > 9);
    assert.deepEqual(baseline, at);
    assert.deepEqual(vel, v());
  }
});
test('the kick checks both sides and vertical headroom, staying put if boxed in', () => {
  for (const [blocked, roof] of [
    [1, false],
    [1, true],
    [2, false],
  ]) {
    const col = scene(blocked, roof),
      turn = new WallTurn();
    let count = 0;
    for (let j = 0; j < 80; j++) if (turn.step(1 / 60, col, at, v(), wall, gaze, true)) count++;
    if (blocked === 2) assert.equal(count, 0);
    else {
      assert.equal(count, 1);
      assert.ok(turn.kick.z < -17);
      assert.equal(turn.kick.y < 4, roof);
    }
  }
});
test('intent and real wall contact are required. Running, climbing or changing direction defers assistance', () => {
  for (const mode of ['released', 'sprint', 'climb', 'empty', 'side', 'jump', 'reset']) {
    const col = mode === 'empty' ? new CollisionWorld() : scene(),
      turn = new WallTurn();
    const a = at.clone();
    for (let j = 0; j < 120; j++) {
      if (mode === 'climb') a.y += 0.105;
      if (mode === 'sprint') a.z += 0.1;
      if (mode === 'jump') a.y += j % 20 < 10 ? 0.25 : -0.25;
      const held = mode !== 'released' && (mode !== 'reset' || j % 20);
      assert.equal(
        turn.step(
          1 / 60,
          col,
          a,
          v(0, 0, mode === 'sprint' ? 6 : 0),
          wall,
          mode === 'side' ? v(0, 0, 1) : gaze,
          held,
        ),
        false,
        mode,
      );
    }
  }
});
test('pinned boots push away along the roof only with space for the first step and the head', () => {
  for (const obstruction of ['clear', 'overhang', 'chimney']) {
    const col = new CollisionWorld(),
      turn = new WallTurn();
    if (obstruction !== 'clear') {
      const c = obstruction === 'overhang' ? v(5, 16.61, 2) : v(4.1, 16.3, 2);
      col.add(new Convex(c, 0, boxPlanes(0.24, 0.42, 1.2), 3));
    }
    col.build();
    let fired = 0;
    for (let j = 0; j < 120; j++) {
      if (turn.step(1 / 120, col, at, v(11, 3, 2), wall, gaze, true, true)) fired++;
    }
    assert.equal(fired, obstruction === 'clear' ? 1 : 0);
    if (fired) {
      assert.ok(turn.kick.y > 10);
      assert.ok(turn.kick.dot(gaze) > 10);
      assert.deepEqual(turn.wall, v(0, 1, 0));
    }
  }
});
