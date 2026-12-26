import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { Vector3 } from 'three';
import { createRelay } from '../server/relay.mjs';
import { validState, rayPeer, roomName, callsign } from '../src/net/protocol.js';

const pose = { type: 'state', p: [0, 22, 3], q: [0, 0, 0, 1], v: [0, 1, 0], h: null, sl: -1 };

async function relay(t) {
  const app = createRelay();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(app.close);
  return async function connect(name, mode = 'coop', room = 'HALVARD-1') {
    const ws = new WebSocket('ws://127.0.0.1:' + app.server.address().port);
    const send = (msg) => ws.send(JSON.stringify(msg));
    const queue = [];
    ws.on('message', (data) => queue.push(JSON.parse(data.toString())));
    const next = async (type) => {
      if (!queue.length) await once(ws, 'message', { signal: AbortSignal.timeout(3000) });
      const msg = queue.shift();
      assert.equal(msg.type, type);
      return msg;
    };
    await once(ws, 'open');
    send({
      type: 'join',
      id: 'ignored',
      callsign: name,
      room,
      mode,
      appearance: { jacketColor: '#111222', extra: 1 },
    });
    const { id } = await next('welcome');
    return { id, ws, queue, next, send };
  };
}

test('room codes, callsigns and poses have a bounded wire format', () => {
  assert.equal(roomName(' wing-2 '), 'WING-2');
  assert.equal(roomName('x y'), '');
  assert.equal(callsign(' <Sky & East> '), 'Sky  East');
  assert.equal(validState(pose), true);
  for (const bad of [{ h: [1] }, { p: [0, 1, Infinity] }, { q: [0, 0, 0, 0] }, { v: ['a', 1, 2] }, { sl: 4 }])
    assert.equal(validState({ ...pose, ...bad }), false);
});
test('a flying opponent in front of a wall can be hit along the ray, nearest first', () => {
  const peers = new Map([12, 6, 5].map((z) => [z, { ready: true, dead: z === 5, pos: new Vector3(0, 14, z) }]));
  const from = new Vector3(0, 14, 1),
    aim = new Vector3(0, 0, 1);
  assert.equal(rayPeer(peers, from, aim, 130).peer, peers.get(6));
  assert.equal(rayPeer(peers, from, aim, 3), null);
  assert.equal(rayPeer(peers, from, aim.negate(), 130), null);
});
test('late joiners receive a safe roster and latest poses in their mode and room', async (t) => {
  const join = await relay(t);
  const a = await join('<Mira>', 'pvp');
  a.send({ ...pose, id: 'wrong' });
  const b = await join('Dax', 'pvp');
  assert.notEqual(a.id, b.id);
  const profile = await b.next('join');
  assert.equal(profile.callsign, 'Mira');
  assert.deepEqual(profile.appearance, { jacketColor: '#111222' });
  assert.equal((await b.next('state')).id, a.id);
  assert.equal((await a.next('join')).id, b.id);
  const c = await join('Zed', 'coop');
  await c.next('hunt');
  const d = await join('Rue', 'pvp', 'other');
  a.ws.send('invalid JSON');
  a.send({ ...pose, p: null });
  a.send({ ...pose, p: [3, 4, 5] });
  assert.deepEqual((await b.next('state')).p, [3, 4, 5]);
  b.ws.close();
  assert.equal((await a.next('leave')).id, b.id);
  assert.deepEqual(c.queue, []);
  assert.deepEqual(d.queue, []);
});
test('duel impacts have a server-selected source, recipient and amount', async (t) => {
  const join = await relay(t);
  const a = await join('A', 'pvp'),
    b = await join('B', 'pvp');
  await a.next('join');
  await b.next('join');
  a.send(pose);
  b.send({ ...pose, p: [0, 22, 13] });
  await b.next('state');
  await a.next('state');
  a.send({ type: 'pvp-hit', id: b.id, target: b.id, weapon: 'pistol', dir: [0, 0, 1], dmg: 800 });
  const msg = await b.next('pvp-hit');
  assert.equal(msg.dmg, 26);
  assert.equal(msg.id, a.id);
  assert.equal(msg.target, b.id);
});
test('co-op shares armor and HP, rejects duel damage and skips obsolete round events', async (t) => {
  const join = await relay(t);
  const a = await join('Mira');
  const start = await a.next('hunt');
  assert.equal(start.targets[3].armor, 620);
  const b = await join('Dax');
  await a.next('join');
  await b.next('join');
  await b.next('hunt');
  a.send(pose);
  b.send(pose);
  await b.next('state');
  await a.next('state');
  const strike = { type: 'strike', target: 3, round: 1, dmg: 700 };
  a.send({ type: 'pvp-hit', target: b.id, weapon: 'blade', dir: [0, 0, 1] });
  a.send({ ...strike, part: 'hp' });
  a.send({ ...strike, part: 'armor', round: 2 });
  a.send({ ...strike, part: 'armor' });
  const changed = await a.next('hunt');
  assert.deepEqual(changed.targets[3], { armor: 0, hp: 680 });
  assert.deepEqual((await b.next('hunt')).targets, changed.targets);
  b.send({ ...strike, part: 'hp' });
  assert.equal((await a.next('hunt')).targets[3].hp, 408);
  b.send({ ...strike, part: 'hp' });
  assert.equal((await a.next('hunt')).targets[3].hp, 136);
  b.send({ ...strike, part: 'hp' });
  const dead = await a.next('hunt');
  assert.equal(dead.by, b.id);
  assert.equal(dead.targets[3].hp, 0);
  const c = await join('Kai');
  for (let i = 0; i < 2; i++) {
    await c.next('join');
    await c.next('state');
  }
  assert.deepEqual((await c.next('hunt')).targets, dead.targets);
});
