import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { prepareSurfaces } from '../src/boot/workshop.js';
import { packLight, unpackLight, WIDTH, HEIGHT } from '../src/materials/cubeUV.js';
import { LinkQueue, ShaderPrimer } from '../src/boot/primer.js';
import { BufferGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { flightTip } from '../src/boot/tip.js';
import { STORY_CHAPTERS } from '../src/progression.js';
import { DEFAULT_BINDS } from '../src/util.js';

function paintTest(task, lanes = 2) {
  const closed = [],
    trace = [],
    workers = [],
    installed = new Map(),
    frames = [],
    progress = [];
  const names = ['grass', 'stone', 'facade', 'geology', 'roof'];
  function open() {
    const worker = {
      postMessage(name) {
        trace.push(name);
        task(worker, name, (n) => worker.onmessage({ data: { name: n, result: 'worker.' + n } }));
      },
      terminate() {
        closed.push(worker);
      },
    };
    workers.push(worker);
    return worker;
  }
  const pool = prepareSurfaces(
    names,
    open,
    (name, part) => installed.set(name, part),
    (n, size) => progress.push([n, size]),
    lanes,
    45,
  );
  const complete = () =>
    pool.complete(
      (name) => 'local.' + name,
      () => frames.push(installed.size),
    );
  return { names, progress, trace, pool, complete, closed, workers, installed, frames };
}
test('parallel painting retires each lane once and preserves the name of a completed job', async () => {
  const p = paintTest((worker, name, done) => queueMicrotask(() => done(name)));
  assert.equal(await p.complete(), p.names.length);
  assert.deepEqual(p.trace, p.names);
  assert.equal(p.closed.length, 2);
  assert.equal(new Set(p.closed).size, 2);
  assert.equal(p.frames.length, 0);
  assert.deepEqual(
    p.progress,
    p.names.map((_, i) => [i + 1, p.names.length]),
  );
  for (const n of p.names) assert.equal(p.installed.get(n), 'worker.' + n);
});
test('fallback yields once per missing material if workers are unavailable or a post fails', async () => {
  for (const lanes of [0, 1, 2]) {
    const p = paintTest(() => {
      throw Error('blocked');
    }, lanes);
    assert.equal(await p.complete(), 0);
    assert.deepEqual(p.frames, [0, 1, 2, 3, 4]);
    assert.equal(p.closed.length, lanes);
    for (const n of p.names) assert.equal(p.installed.get(n), 'local.' + n);
  }
});
test('a blocked constructor and an empty preload are finite', async () => {
  const values = [];
  for (const batch of [[], ['rock']]) {
    const batcher = prepareSurfaces(
      batch,
      () => {
        throw Error('security policy');
      },
      (n, v) => values.push(v),
      () => {},
      1,
    );
    assert.equal(
      await batcher.complete(
        (name) => name,
        () => {},
      ),
      0,
    );
  }
  assert.deepEqual(values, ['rock']);
});
test('the main painter picks up malformed, stalled or dropped work once and ignores late replies', async () => {
  for (const kind of ['timeout', 'crash', 'messageerror', 'wrong', 'cancel']) {
    let late;
    const p = paintTest((worker, name, done) => {
      if (name !== 'stone') return queueMicrotask(() => done(name));
      late = () => done(name);
      if (kind === 'crash') worker.onerror({ preventDefault() {} });
      if (kind === 'messageerror') worker.onmessageerror();
      if (kind === 'wrong') done('roof');
    }, 1);
    if (kind === 'cancel') {
      await Promise.resolve();
      p.pool.stop();
    }
    assert.equal(await p.complete(), 1);
    late();
    p.pool.stop();
    assert.equal(p.closed.length, 1);
    assert.equal(p.installed.get('grass'), 'worker.grass');
    for (const n of p.names.slice(1)) assert.equal(p.installed.get(n), 'local.' + n);
    assert.equal(p.installed.size, 5);
    assert.deepEqual(p.frames, [1, 2, 3, 4]);
  }
});
test('the shipped cube contains finite half floats and round trips without a quantisation pass', () => {
  const compressed = readFileSync(new URL('../public/light/halvard-r170.bin', import.meta.url));
  const expanded = gunzipSync(compressed);
  const buffer = expanded.buffer.slice(expanded.byteOffset, expanded.byteOffset + expanded.length);
  const samples = unpackLight(buffer);
  assert.equal(samples.length, WIDTH * HEIGHT * 4);
  let max = 0,
    lit = 0;
  for (let i = 0; i < samples.length; i += 4) {
    max = Math.max(max, samples[i], samples[i + 1], samples[i + 2]);
    if (samples[i + 3] === 0x3c00) lit++;
  }
  assert.ok(max > 0x3c00);
  assert.ok(lit > samples.length / 16);
  assert.deepEqual(new Uint8Array(packLight(samples)), new Uint8Array(buffer));
});
test('row and channel deltas are little-endian, support negative differences and reject nonfinite samples', () => {
  const data = new Uint16Array(WIDTH * HEIGHT * 4);
  data[0] = 0x513c;
  data[4] = 0x5014;
  data[1] = 0x3020;
  data[WIDTH * 4] = 0x412b;
  const array = packLight(data);
  assert.deepEqual([...new Uint8Array(array, 0, 4)], [0x3c, 0x51, 0xd8, 0xfe]);
  assert.equal(new DataView(array).getUint16(WIDTH * HEIGHT * 2, true), 0x3020);
  assert.deepEqual(unpackLight(array), data);
  assert.throws(() => unpackLight(array.slice(0, 123)), RangeError);
  assert.throws(() => packLight(data.subarray(2)), RangeError);
  for (const n of [0x7c00, 0x7d01, 0xfc00]) {
    new DataView(array).setUint16(0, n, true);
    assert.throws(() => unpackLight(array), /Non-finite/);
  }
});
test('shader preparation respects visibility, shares each material and restores the previous target', () => {
  const scene = new Scene(),
    material = new MeshBasicMaterial(),
    geo = new BufferGeometry();
  const tree = new Mesh(geo, material);
  tree.add(new Mesh(geo, material));
  const hidden = new Mesh(geo, new MeshBasicMaterial());
  hidden.visible = false;
  scene.add(tree, hidden);
  let target = 7,
    attempts = 0;
  const g = {
    scene,
    post: { composer: { passes: [] } },
    cam: { camera: new PerspectiveCamera() },
    renderer: {
      setRenderTarget(t) {
        target = t;
      },
      getRenderTarget() {
        return target;
      },
      compile(list, camera, world) {
        attempts++;
        assert.equal(list.children.length, 1);
        assert.equal(list.children[0].material, material);
        assert.equal(list.children[0].children.length, 0);
        assert.equal(world, scene);
        assert.notEqual(target, 7);
      },
    },
  };
  const saved = globalThis.document;
  try {
    globalThis.document = { hidden: false };
    const batch = new ShaderPrimer(g);
    batch.step();
    batch.step();
    assert.ok(batch.done && !batch.fallback);
    assert.equal(attempts, 1);
    assert.equal(target, 7);
    assert.equal(tree.children.length, 1);
    g.renderer.compile = () => {
      throw Error('unsupported');
    };
    const failing = new ShaderPrimer(g);
    failing.step();
    assert.ok(failing.done && failing.fallback);
    assert.equal(target, 7);
  } finally {
    if (saved) globalThis.document = saved;
    else delete globalThis.document;
  }
});
test('link checks never reflect unfinished shaders and release deleted ones', () => {
  let ready = false;
  const compiled = [];
  const prog = (name, ok) => ({
    program: {},
    isReady: ok,
    getUniforms() {
      compiled.push(name);
    },
  });
  const pending = prog('fog', () => ready),
    deleted = prog('disposed', () => false);
  const links = new LinkQueue({ info: { programs: [pending, deleted, prog('final', () => true)] } });
  links.step();
  assert.equal(links.done, false);
  assert.deepEqual(compiled, ['final']);
  deleted.program = undefined;
  ready = true;
  links.step();
  assert.equal(links.done, true);
  assert.equal(links.fraction, 1);
  assert.deepEqual(compiled, ['final', 'fog']);
  const never = new LinkQueue({ info: { programs: [prog('unsupported', () => false)] } });
  never.until = 0;
  never.step();
  assert.equal(never.done, true);
});
test('flight tips follow campaign goals, custom bindings, weapons and input device', () => {
  const g = {
    input: { usingPad: false },
    mode: 'campaign',
    prefs: { language: 'id', binds: { ...DEFAULT_BINDS, orbit: 'KeyH', reel: 'KeyJ' } },
    player: { combatStyle: 'blades' },
  };
  for (const language of ['en', 'id']) {
    g.prefs.language = language;
    for (const usingPad of [false, true]) {
      g.input.usingPad = usingPad;
      const text = STORY_CHAPTERS.map((_, idx) => {
        g.chapterIdx = idx;
        return flightTip(g);
      });
      assert.equal(new Set(text).size, STORY_CHAPTERS.length);
      assert.ok(text.every((v) => v.length > 24 && !/undefined|—/.test(v)));
      assert.match(text[8], usingPad ? /L3.+ A / : / H .+ J /);
      g.chapterIdx = 2;
      g.player.combatStyle = 'pistols';
      assert.notEqual(text[2], flightTip(g));
      g.player.combatStyle = 'blades';
    }
  }
});
