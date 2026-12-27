import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3, Quaternion } from 'three';
import { CollisionWorld, Convex, VCylinder, boxPlanes } from '../src/collision.js';
import { Wingman, clearPassage } from '../src/physics/wingman.ts';
import {
  approachOpening,
  canConnect,
  pickOpening,
  struckBy,
  trackOpening,
  windUp,
} from '../src/combat/formation.js';
import { CutPose } from '../src/combat/contact.ts';
import {
  closestCasualty,
  damageSquadMember,
  initSquadVitals,
  updateDownedMember,
  attachRescue,
} from '../src/combat/squadRescue.ts';

const v = (...a) => new Vector3(...a);
const sq = (x) => x * x;
function box(x, y, z, w, h, d, angle = 0) {
  return new Convex(v(x, y, z), angle, boxPlanes(w, h, d), Math.hypot(w, h, d));
}
const noop = () => {};
function scout(pos = v(0, 8, 0), idx = 1) {
  const m = {
    flight: new Wingman(idx),
    idx,
    name: 'Sgt. Mira',
    pos,
    vel: v(),
    quat: new Quaternion(),
    hasAnchor: false,
    anchor: v(),
    anchorT: 0,
    drawn: 0,
    contact: new CutPose(),
    attackCD: 0,
    slashT: -1,
    strikePoint: v(),
    model: { update: noop },
    trail: { hide: noop },
    cable: {
      hide() {
        this.shown = false;
      },
      set() {
        this.shown = true;
      },
      mat: {
        uniforms: {
          uTaut: {},
          uTravel: {},
          uPhase: {},
          uColor: { value: { setRGB: noop } },
          uColor2: { value: { setRGB: noop } },
        },
      },
    },
    cablePts: [v(), v(), v(), v()],
  };
  initSquadVitals(m);
  return m;
}
const pilot = (col = new CollisionWorld()) => {
  col.build();
  const radio = [],
    voices = [],
    effects = [];
  const g = {
    world: { col, playerSpawn: v(10, 19, 9) },
    player: { pos: v(0, 0.91, 0), vel: v(), dead: false },
    cannon: { mounted: null },
    cam: { camera: { position: v(0, 1, -4) }, forward: v(0, 0, 1) },
    input: { pulse: (k) => effects.push(k), action: () => false },
    prefs: { language: 'id', binds: { interact: 'KeyP' } },
    squad: { report: (key) => voices.push(key) },
    audio: { alarm: noop, hookFire: noop, hookHit: noop, reviveChime: noop },
    vfx: { signalFlare: noop, impactRing: noop },
    hud: { pop: noop, radio: (text) => radio.push(text) },
  };
  g.player.model = { gearPos: (side, out) => out.copy(g.player.pos) };
  return { g, radio, voices, effects };
};

test('formation hooks use the first solid surface, follow living necks and drop broken support', () => {
  const col = new CollisionWorld(),
    m = scout();
  const c = box(0, 8, 30, 8, 8, 5, 0.4),
    house = { dead: false, top: 16 };
  c.house = house;
  col.add(c);
  col.build();
  const t = { nape: { c: v(0, 10, 44) }, alive: true };
  m.flight.pick(col, m, t.nape.c, t);
  assert.equal(m.hasAnchor, true);
  assert.equal(m.anchorHouse, house);
  assert.equal(m.flight.target, null);
  assert.ok(clearPassage(col, m.pos, m.anchor));
  assert.ok(c.sphere(m.anchor, 0.1, v()) > 0.01);
  house.dead = true;
  col.remove(c);
  assert.equal(m.flight.live(col, m), false);
  m.flight.pick(col, m, t.nape.c, t);
  assert.equal(m.flight.target, t);
  t.nape.c.x += 6;
  assert.ok(m.flight.live(col, m));
  assert.ok(m.anchor.equals(t.nape.c));
  t.alive = false;
  assert.equal(m.flight.live(col, m), false);
  m.flight.release(m);
  assert.ok(!m.hasAnchor && !m.flight.target && !m.anchorHouse);
});

test('pilots clear a slanted roof, detour around a redwood and arrive at 24 through 144 Hz', () => {
  for (const hz of [24, 30, 60, 90, 144])
    for (const wood of [false, true]) {
      const col = new CollisionWorld(),
        m = scout(),
        goal = v(0, 7, 75);
      const block = wood ? new VCylinder(0, 24, 5.5, 0, 91) : box(0, 9, 24, 24, 9, 6, 0.27);
      col.add(block);
      col.build();
      let peak = 0,
        side = 0;
      for (let i = 0; i < hz * 5; i++) {
        m.flight.advance(col, m, goal, null, 39, 1 / hz);
        peak = Math.max(peak, m.pos.y);
        side = Math.max(side, Math.abs(m.pos.x));
        assert.ok(block.sphere(m.pos, 0.37, v()) < 0.01);
        if (m.hasAnchor) assert.ok(clearPassage(col, m.pos, m.anchor), 'cable lost its sight line');
      }
      assert.ok(m.pos.distanceTo(goal) < 1, [hz, wood, m.pos.toArray(), peak, side].join(' '));
      assert.ok(wood ? side > 5.48 && peak < 27 : peak > 18);
    }
});

test('a fast dive stops at the walk, even on a thin upper floor', () => {
  const col = new CollisionWorld(),
    m = scout();
  col.add(box(2, 10, 3, 13, 0.075, 6, 0.7));
  col.build();
  m.pos.set(2, 14, 3);
  m.vel.set(0, -120, 0);
  assert.ok(m.flight.move(col, m.pos, m.vel, 0.075, 0.91));
  assert.ok(Math.abs(m.pos.y - (10.075 + 0.91)) < 0.005);
  assert.equal(m.vel.y, 0);
});

test('Reno comes around the head, Mira chooses one ankle, Dax interrupts a windup, all free a grabbed pilot', () => {
  const m = scout(),
    t = {
      alive: true,
      heading: 0,
      hp: 300,
      legCut: 0,
      armCut: [0, 0],
      s: 1.3,
      nape: { c: v(0, 13, 1) },
      state: 'chase',
      ankles: [-1, 1].map((x) => ({ getWorldPosition: (out) => out.set(x, 1, 0) })),
      handPos: (i, out) => out.set(i ? 2 : -2, 11, 3),
      grabSide: 0,
    };
  const p = {},
    col = new CollisionWorld();
  m.pos.set(-2.2, 2.1, -1);
  assert.equal(pickOpening(m, t, p, false), 'ankle');
  trackOpening(m, t, 'ankle');
  assert.equal(m.side, -1);
  assert.equal(m.strikePoint.x, -1);
  m.pos.set(0.12, 2, 0);
  trackOpening(m, t, 'ankle');
  assert.equal(m.side, -1);
  assert.ok(canConnect(col, m, t, 'ankle'));
  windUp(m, t, 'ankle');
  assert.ok(m.contact.point.equals(m.strikePoint) && m.contact.weight > 0.9);
  assert.equal(pickOpening(m, t, p, true), 'nape');
  m.idx = 2;
  t.state = 'throw';
  assert.equal(pickOpening(m, t, p, false), 'arm');
  m.idx = 0;
  const out = v();
  m.pos.set(0, 13, 2);
  approachOpening(m, t, 'nape', out);
  assert.ok(Math.abs(out.x) > 2 && out.z < 1);
  assert.equal(canConnect(col, m, t, 'nape'), false);
  m.pos.z = -1;
  assert.ok(canConnect(col, m, t, 'nape'));
  col.add(box(0, 12, 0, 3, 7, 0.12));
  col.build();
  assert.equal(canConnect(col, m, t, 'nape'), false);
  p.grabbedBy = t;
  for (m.idx = 0; m.idx < 3; m.idx++) assert.equal(pickOpening(m, t, p, true), 'grip');
  trackOpening(m, t, 'grip');
  assert.equal(m.side, -1);
  assert.deepEqual(m.strikePoint.toArray(), [-2, 11, 3]);
});

test('only a live attack in contact can hit a pilot, and solid cover blocks the shock', () => {
  const col = new CollisionWorld(),
    m = scout(v(1, 8, 0));
  const t = {
    alive: true,
    s: 1,
    heading: 0,
    state: 'swipe',
    armCut: [0, 0],
    grabSide: 0,
    handPos: (_, out) => out.set(1, 8, 1),
    root: { position: v() },
    threatInfo() {
      return { kind: this.state, active: this.active };
    },
  };
  assert.equal(struckBy(col, m, t), false);
  t.active = true;
  assert.ok(struckBy(col, m, t));
  m.pos.y += 5;
  assert.equal(struckBy(col, m, t), false);
  t.state = 'slam';
  m.pos.set(0, 2, 9);
  assert.ok(struckBy(col, m, t));
  col.add(box(0, 2, 6, 2.4, 2, 0.22));
  col.build();
  assert.equal(struckBy(col, m, t), false);
});

test('a roof casualty stays on top, preserves a remap and can be caught by a single tap from 46 metres', () => {
  for (const hz of [24, 60, 144, 240]) {
    const col = new CollisionWorld();
    col.add(box(0, 7, 46, 5, 7, 6));
    const { g, voices, effects, radio } = pilot(col);
    const m = scout(v(0, 21, 46), 2);
    g.player.pos.y = 15;
    g.cam.camera.position.y = 15;
    damageSquadMember(g, m, 110);
    assert.ok(m.pos.y === 21 && m.downed);
    assert.match(radio[0], /\[P\]/);
    assert.equal(voices[0], 'lineGone');
    for (let i = 0; i < 2 * hz; i++) updateDownedMember(g, m, 1 / hz);
    assert.ok(m.landed && Math.abs(m.pos.y - 14.91) < 0.01 && m.kneel > 0.998);
    assert.equal(closestCasualty(g, [m]), m);
    assert.ok(attachRescue(g, [m]));
    let shown = false,
      t = 0;
    while (t < 4 * hz && m.downed) {
      updateDownedMember(g, m, 1 / hz);
      shown ||= m.cable.shown;
      t++;
    }
    assert.ok(m.hp === 85 && !m.downed && m.hitCd === 3 && m.pos.distanceToSquared(g.player.pos) < sq(8.5));
    assert.ok(shown && !m.cable.shown && t / hz > 1.2 && t / hz < 2.5);
    assert.deepEqual(effects, ['latch', 'evade']);
    assert.deepEqual(voices, ['lineGone', 'daxUp']);
  }
});

test('the rescue line honors aim, mounted cannons, passing obstacles, the 68 m limit and timeout', () => {
  const { g } = pilot(),
    col = g.world.col;
  const side = scout(v(21, 0.91, 22)),
    m = scout(v(0, 0.91, 45));
  damageSquadMember(g, m, 100);
  damageSquadMember(g, side, 100);
  assert.equal(closestCasualty(g, [side]), null);
  g.cannon.mounted = {};
  assert.equal(attachRescue(g, [m]), false);
  g.cannon.mounted = null;
  assert.equal(closestCasualty(g, [side, m]), m);
  assert.ok(attachRescue(g, [side, m]));
  assert.ok(m.tether && !side.tether);
  const wall = col.add(box(0, 6, 20, 7, 6, 0.15));
  col.build();
  updateDownedMember(g, m, 0.016);
  assert.ok(!m.tether && !m.cable.shown);
  assert.equal(attachRescue(g, [m]), false);
  col.remove(wall);
  assert.ok(attachRescue(g, [m]));
  g.player.pos.z = -30;
  updateDownedMember(g, m, 0.016);
  assert.ok(!m.tether);
  m.bleedT = 0.02;
  updateDownedMember(g, m, 0.03);
  assert.equal(m.hp, 55);
  assert.ok(m.pos.equals(g.world.playerSpawn));
  assert.ok(!m.downed);
});

test('first aid by proximity works without keys but never across a narrow wall', () => {
  const { g } = pilot(),
    col = g.world.col,
    m = scout(v(0, 0.91, 6));
  damageSquadMember(g, m, 101);
  const wall = col.add(box(0, 3, 3, 6, 3, 0.12));
  col.build();
  for (let i = 0; i < 120; i++) updateDownedMember(g, m, 1 / 60);
  assert.equal(m.reviveProg, 0);
  col.remove(wall);
  for (let i = 0; i < 90 && m.downed; i++) updateDownedMember(g, m, 1 / 60);
  assert.ok(!m.downed && m.hp === 85 && !m.tether);
});
