import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { Swing, slingLaunch, driveSpeed, SLING } from '../src/physics/slingshot.ts';

test('constraint load and perfect window are independent of the solver rate', () => {
  let force;
  for (const rate of [60, 72, 90, 120, 144, 180, 240, 360]) {
    const u = new Swing();
    let time = 0,
      good = 0;
    for (let i = 1; i <= rate; i++) {
      u.step(1 / rate, 19, 40 ** 2, -1.5, 0.4, 8, 46 / rate, 18.7, -1);
      if (u.gold) {
        time ||= i / rate;
        good++;
      }
    }
    assert.ok(Math.abs(time - 0.1) < 0.02);
    assert.ok(Math.abs(good / rate - SLING.window) < 0.02);
    assert.ok(u.ready && u.gold === 0 && u.bank < 0);
    force ??= u.tension;
    assert.ok(Math.abs(force - u.tension) < 1e-8);
  }
});

test('radial pulls, a slow circle, downward arcs and collapsed anchors cannot open a release', () => {
  for (const [speed, radial, vy, up, length] of [
    [41, 40, 4, 0.2, 17],
    [12, 0, 5, 0.5, 5],
    [53, 0, -5, 0.5, 17],
    [47, 0, 2, -0.6, 24],
    [52, 0, 5, 0.15, 1],
  ]) {
    const u = new Swing();
    for (let i = 0; i < 180; i++) u.step(1 / 180, length, speed ** 2, radial, up, vy, 0.66, 24, 1);
    assert.ok(!u.ready && !u.gold);
  }
});

test('a break in the arc has brief input grace and a fresh curve can reopen the perfect window', () => {
  const u = new Swing();
  function advance(n, radial, rise = 6) {
    for (let i = 0; i < n; i++) u.step(0.005, 18, 49 ** 2, radial, 0.31, rise, 0.6, 24, 1);
  }
  advance(34, 0);
  assert.ok(u.ready && u.gold && u.bank > 0);
  advance(10, 48);
  assert.ok(u.ready);
  advance(15, 48);
  assert.equal(u.ready, false);
  advance(50, 48);
  advance(45, 0);
  assert.ok(u.ready && u.gold);
  advance(1, 0, -5);
  assert.ok(!u.ready && !u.gold);
  u.reset();
  assert.equal(u.bank + u.charge + u.tension + u.grace, 0);
});

test('release adds tangent speed and lift. Keeping boost held preserves overspeed', () => {
  for (const vx of [-53, 0, 18, 75]) {
    const v = new Vector3(vx, 8, 24);
    const dir = v.clone().normalize(),
      other = v.clone();
    const normal = slingLaunch(other, false);
    const perfect = slingLaunch(v, true);
    assert.ok(perfect > normal && normal > 0 && perfect < 14);
    assert.ok(v.y > other.y && v.clone().normalize().dot(dir) > 0.97);
    assert.ok(Math.abs(v.x / v.z - vx / 24) < 1e-8);
  }
  assert.equal(driveSpeed(76, 56, 4), 76);
  assert.equal(driveSpeed(55, 56, 4), 56);
  assert.equal(driveSpeed(25, 56, 4), 29);
});
