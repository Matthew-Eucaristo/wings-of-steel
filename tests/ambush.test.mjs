import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  forestRank,
  crosses,
  Ambush,
  hangingSite,
  finderPose,
  reserveFlight,
  vaultTime,
} from '../src/forest/pursuit.js';
import { Trails } from '../src/forest/roads.js';
import { mulberry32 } from '../src/random.js';
import { plantRedwoods } from '../src/forest/layout.js';
import { jaw } from '../src/forest/mouth.js';
import { lines } from '../src/dialogue.js';

const v = (x, y, z) => new Vector3(x, y, z);
const tiny = (a, epsilon = 1e-6) => assert.ok(Math.abs(a) < epsilon, String(a));
const landmarks = [v(-35.535, 52.5555, -263.6045), v(36.377, 38.9478, -277.6976)];
const perches = [v(-50.173, 52.00067, -275.21844), v(57.777, 44.7429, -291.943)];

test('a moving ankle meets the bounded wire exactly once, independent of direction or altitude', () => {
  const a = v(84, 1.84, -256),
    b = v(92, 1.84, -287);
  const from = v(175, 0.4, -226),
    to = v(30, 1, -306);
  for (const dir of [
    [a, b],
    [b, a],
  ]) {
    assert.ok(crosses(...dir, from, to));
    assert.ok(crosses(...dir, to, from));
    assert.ok(crosses(...dir, from, a));
    assert.ok(!crosses(...dir, from, from));
    assert.ok(!crosses(...dir, from, v(23, 0, -251)));
    assert.ok(!crosses(...dir, from, v(147, 0, -285)));
    assert.ok(!crosses(...dir, v(70, 12, -300), v(110, 0, -300)));
  }
});

test('an unarmed, late or missed wire never arrests the pursuit', () => {
  const trees = plantRedwoods(mulberry32(7539), [], 380);
  const roads = new Trails();
  roads.bake(trees);
  const path = new Ambush(trees, roads.paths[0]),
    mid = path.a.clone().lerp(path.b, 0.5);
  const before = mid.clone().add(v(7, 0, 0)),
    after = mid.clone().add(v(-7, 0, 0));
  for (const armed of [true, false]) {
    path.reset();
    path.armed = armed;
    path.last.copy(before);
    assert.ok(path.advance(after));
    assert.equal(path.sprung, armed);
    assert.ok(path.passed);
    assert.equal(path.advance(before), false);
    path.armed = true;
    assert.equal(path.sprung, armed);
  }
  path.reset();
  path.armed = true;
  path.last.set(120, 0, -130);
  path.advance(v(13, 0, -130));
  assert.ok(path.passed && !path.sprung);
  path.steer(path.post);
  assert.ok(path.escaped);
  path.reset();
  assert.ok(!path.passed && !path.armed && !path.escaped && !path.sprung);
  assert.ok(path.spawn.x >= 170);
  path.age = 46;
  path.steer(path.spawn);
  assert.ok(path.escaped);
});

test('the emergency line hangs at constant radius and pays out only for the second scout', () => {
  const p = v();
  for (let i = 0; i < 2; i++) {
    for (let t = 0; t < 33; t += 0.071) {
      finderPose(p, landmarks[i], i, t, t);
      tiny(p.distanceTo(landmarks[i]) - (i === 0 ? 16.25 : 9.8 + Math.min(t * 0.56, 9)));
    }
  }
  const start = v(-22, 45, -240),
    end = v(-35, 51, -251),
    width = 0.91,
    dir = end.clone().sub(start).normalize();
  const p0 = hangingSite([{ arms: [{ start, end, width, dir }] }], -27, 40, -229, true);
  const foot = p0.clone().add(v(0, -0.926, 0));
  tiny(foot.sub(start).cross(dir).length() - width * 0.83);
});

test('the reserve line catches a ballistic fall, clears the branch, then lands without teleporting', () => {
  const p = v(),
    prev = v(),
    start = v();
  for (const rate of [24, 60, 144]) {
    for (let j = 0; j < 49; j++) {
      for (let i = 0; i < 2; i++) {
        finderPose(start, landmarks[i], i, j * 0.63, j * 0.5);
        prev.copy(start);
        let min = Infinity,
          peak = -Infinity;
        for (let f = 0; f <= Math.ceil(rate * vaultTime); f++) {
          const t = f / rate;
          reserveFlight(p, start, perches[i], t);
          assert.ok(p.distanceTo(prev) * rate < 38);
          if (t <= 0.39) tiny(p.y - (start.y - 3 * t - 10 * t * t));
          min = Math.min(min, p.y);
          peak = Math.max(peak, p.y);
          prev.copy(p);
        }
        assert.ok(min >= 17 && min < start.y - 2.8);
        assert.ok(peak > perches[i].y + 3);
        tiny(p.distanceTo(perches[i]));
        reserveFlight(p, start, perches[i], vaultTime - 0.0001);
        tiny(p.distanceTo(perches[i]), 0.00001);
        reserveFlight(p, start, perches[i], 45);
        tiny(p.distanceTo(perches[i]));
      }
    }
  }
});

test('all eight canopy takes contain facial animation sampled at 24 Hz, bounded by silence', () => {
  for (const name of [
    'twoFlares',
    'snarled',
    'ifHear',
    'heardYou',
    'recall',
    'forgot',
    'answerIt',
    'leadWay',
  ]) {
    const { start, duration, track } = lines.get(name);
    assert.equal(track, 'lookout');
    const samples = Array.from({ length: Math.floor(24 * duration) }, (_, i) => jaw(start + i / 24));
    assert.ok(samples.every((x) => x >= 0 && x <= 1));
    assert.ok(Math.max(...samples) > 0.56, name);
    assert.ok(Math.min(...samples) < 0.38, name);
  }
  tiny(jaw(90));
  tiny(jaw(-0.3));
});

test('either route to the Hurler earns an ambush bonus and an excellent flight can make up a miss', () => {
  const flight = { time: 87, bestAir: 3, bestCombo: 4 };
  assert.equal(forestRank(flight, 2, true), 'S');
  assert.equal(forestRank(flight, 2, false), 'A');
  assert.equal(forestRank({ ...flight, time: 58, bestAir: 6, bestCombo: 5 }, 2, false), 'S');
  assert.equal(forestRank({ ...flight, restarts: 4 }, 2, true), 'A');
  assert.equal(forestRank({ time: 170 }, 2, true), 'B');
  assert.equal(forestRank({ time: 60 }, 0, false), 'C');
});
