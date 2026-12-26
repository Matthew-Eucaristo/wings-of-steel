import test from 'node:test';
import assert from 'node:assert/strict';
import { FieldSchool, lessonPrompt } from '../src/fieldSchool.js';
import { AttackRun } from '../src/physics/orbit.ts';

function setup(style = 'blades') {
  const input = { pressed: () => false, actionPressed: () => false, action: () => false, mouse: {} };
  const player = {
    gas: 100,
    combatStyle: style,
    pistols: { ammo: 12 },
    blade: 100,
    run: new AttackRun(),
    lock: { alive: true },
  };
  const events = [];
  const school = Object.assign(Object.create(FieldSchool.prototype), {
    stage: 0,
    change: 0,
    exit: 0,
    time: 0,
    reelTime: 0,
    canRelease: false,
    g: {
      player,
      input,
      audio: { click: () => events.push('click') },
      story: { finishTutorial: (skip) => events.push(skip ? 'skip' : 'play') },
    },
    targets: [{ alive: true }, { alive: true }],
    reset: (roof) => events.push(roof ? 'roof' : 'hunt'),
    paint() {},
    coach() {},
  });
  return { school, input, player, events, run: player.run, prompt: () => lessonPrompt(school, player, input) };
}

test('the lesson uses actual blade windows and manual release, then offers a second swing', () => {
  const { player, input, school, run, prompt } = setup();
  assert.equal(prompt(), 'aim');
  player.lock = null;
  assert.equal(prompt(), 'locate');
  run.target = school.targets[0];
  assert.equal(prompt(), 'orbit');
  assert.equal(school.pace, 1);
  run.sweet = run.ready = true;
  assert.equal(prompt(), 'gold');
  assert.ok(school.pace < 0.3);
  run.reward(1, true);
  run.next = school.targets[1];
  input.action = (key) => key === 'orbit';
  run.lockedOut = true;
  assert.equal(prompt(), 'reset');
  input.action = () => false;
  assert.equal(prompt(), 'chain');
  player.gas = 2.5;
  assert.equal(prompt(), 'gas');
});

test('an empty magazine requests a reload and an open arc accepts automatic fire', () => {
  const { player, school, prompt } = setup('pistols');
  player.pistols.ammo = 0;
  assert.equal(prompt(), 'reload');
  player.pistols.ammo = 12;
  player.run.target = school.targets[0];
  player.run.ready = true;
  assert.equal(prompt(), 'gun');
  assert.ok(school.pace < 0.3);
});

test('both kills are required in either order, followed by a clean transition', () => {
  const { school, events } = setup();
  school.targets[1].alive = false;
  school.update(0.1);
  assert.equal(school.stage, 1);
  school.targets[0].alive = false;
  school.update(0.1);
  assert.ok(school.change > 0);
  school.update(1.55);
  assert.deepEqual(events, ['roof']);
});

for (const rate of [30, 60, 144])
  test('a tether needs sustained reeling and a deliberate airborne release at ' + rate + ' Hz', () => {
    const { school, input, player, events, prompt } = setup();
    school.stage = 2;
    player.hooked = true;
    player.reeling = true;
    player.speed = 29;
    input.mouse.r = true;
    const step = () => school.update(1 / rate);
    step();
    assert.equal(prompt(), 'reel');
    player.hooked = false;
    step();
    assert.equal(prompt(), 'cable');
    player.hooked = true;
    for (let i = 0; i < rate * 0.15; i++) step();
    assert.equal(prompt(), 'release');
    player.hooked = false;
    step();
    assert.equal(prompt(), 'cable', 'a broken cable should not finish the course');
    player.hooked = true;
    for (let i = 0; i < rate * 0.15; i++) step();
    player.hooked = input.mouse.r = false;
    step();
    assert.equal(prompt(), 'complete');
    assert.deepEqual(events, ['click']);
    school.update(1.4);
    assert.deepEqual(events, ['click', 'play']);
  });

test('the skip and retry actions never start a real attack or require a timer', () => {
  const { school, input, events } = setup();
  input.actionPressed = (k) => k === 'retryTrial';
  school.update(0.1);
  school.stage = 2;
  school.update(0.1);
  input.pressed = (k) => k === 'Enter';
  school.update(0.1);
  assert.deepEqual(events, ['hunt', 'roof', 'skip']);
});
