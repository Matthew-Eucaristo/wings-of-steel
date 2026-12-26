import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Vector3 } from 'three';
import { RigLibrary, fighterSpec } from '../src/entities/rigLibrary.js';
import { bakeRig } from '../src/entities/rigRecipe.js';
import { createRig } from '../src/entities/forge.js';

function hero(store, type = 'normal', seed, height = 12, tone) {
  const t = { type, seed: seed ?? 99115, s: height / 10, height };
  store.acquire(t, { seed, tone }, (color) => new MeshStandardMaterial({ color }));
  return t;
}

function transfer(spec) {
  const { recipe, transfer } = bakeRig(spec);
  const data = structuredClone(recipe, { transfer });
  assert.ok(transfer.length > 0 && transfer.every((b) => b.byteLength === 0));
  return { data };
}
function fakeWorker() {
  return {
    inbox: [],
    postMessage(spec) {
      this.inbox.push(spec);
    },
    terminate() {
      this.stopped = true;
    },
    finish() {
      this.onmessage(transfer(this.inbox.shift()));
    },
  };
}

test('queued rigs arrive over transferable buffers and keep an in-flight fighter alive', () => {
  const w = fakeWorker(),
    store = new RigLibrary();
  store.warm(() => w);
  store.warm(() => {
    throw new Error('duplicate loader');
  });
  assert.equal(w.inbox.length, 3);
  const spec = w.inbox[0];
  const onScreen = hero(store, spec.type, spec.seed);
  const existing = onScreen.rigEntry;
  while (w.inbox.length) w.finish();
  assert.ok(store.ready && w.stopped && !store.busy);
  assert.equal(store.prepared, store.entries.size - 1);
  assert.equal(store.entries.size, 21);
  assert.equal(store.misses, 1);
  const surfaces = new Set();
  store.collectSurfaces(surfaces);
  let bytes = 0;
  const buffers = new Set();
  for (const geo of surfaces) {
    for (const a of [geo.index, ...Object.values(geo.attributes)]) {
      if (!a || buffers.has(a.array.buffer)) continue;
      buffers.add(a.array.buffer);
      bytes += a.array.buffer.byteLength;
    }
  }
  assert.ok(bytes > 0 && bytes < 25 * 1024 * 1024);
  const same = hero(store, spec.type, spec.seed);
  assert.equal(same.rigEntry, existing);
  for (const [i, type] of ['normal', 'normal', 'sprinter', 'tank', 'abnormal'].entries()) {
    const foe = hero(store, type, 12749 + i);
    store.release(foe);
  }
  for (const type of [
    'normal',
    'sprinter',
    'abnormal',
    'tank',
    'crawler',
    'armored',
    'warhammer',
    'beast',
    'founder',
  ]) {
    const t = hero(store, type);
    const graph = new Set();
    t.root.traverse((o) => graph.add(o));
    for (const m of [t.distanceMesh, ...t.batches]) {
      assert.ok(m.skeleton.bones.every((o) => graph.has(o)));
      const slots = m.geometry.attributes.skinIndex;
      for (let i = 0; i < slots.count; i++)
        if (slots.getX(i) >= m.skeleton.bones.length) assert.fail('invalid bone');
    }
    store.release(t);
  }
  store.release(same);
  store.release(onScreen);
  assert.equal(store.misses, 1);
  assert.ok([...store.entries.values()].every((e) => !e.alive));
});

test('the assembled skeleton, deformed vertices and nape agree with the procedural model', () => {
  const store = new RigLibrary();
  for (const [type, seed, height, tone] of [
    ['armored', 274, 20],
    ['crawler', 715, 8.8],
    ['normal', 88109, 90, '#7d4438'],
  ]) {
    const actor = hero(store, type, seed, height, tone);
    const draft = createRig(fighterSpec(type, seed, height > 50, tone));
    assert.deepEqual(actor.prop, draft.prop);
    assert.equal(actor.mat.color.getHex(), draft.mat.color.getHex());
    for (const t of [draft, actor]) {
      t.body.scale.setScalar(height / 10);
      t.root.position.set(21, 1, 3);
      t.root.rotation.y = 0.473;
      t.elbows[1].rotation.x = 0.83;
      t.spine.rotation.set(0.2, -0.25, 0.14);
      t.shoulders[0].rotation.z = 0.27;
      t.hands[1].fingers[1].hinge.rotation.x = -0.38;
      t.root.updateMatrixWorld(true);
    }
    for (const part of ['head', 'napeScar', 'chest', 'jaw', 'neck', 'hips']) {
      assert.ok(actor[part].matrixWorld.equals(draft[part].matrixWorld), part);
    }
    for (const [i, mesh] of [...actor.batches, actor.distanceMesh].entries()) {
      const source = draft.batches[i] ?? draft.distanceMesh;
      assert.equal(mesh.geometry.attributes.position.count, source.geometry.attributes.position.count);
      for (const j of [0, 13, mesh.geometry.attributes.position.count - 1]) {
        const a = mesh.getVertexPosition(j, new Vector3()).applyMatrix4(mesh.matrixWorld);
        const b = source.getVertexPosition(j, new Vector3()).applyMatrix4(source.matrixWorld);
        assert.ok(a.distanceTo(b) < 1e-5, 'mesh drift ' + type);
      }
    }
    store.release(actor);
  }
});

test('skin, limbs, blinking, wounds and LOD transitions belong to the individual', () => {
  const store = new RigLibrary(1);
  const a = hero(store, 'armored', 274, 19),
    b = hero(store, 'armored', 274, 22);
  const shared = b.batches[0].geometry;
  assert.equal(shared, a.batches[0].geometry);
  assert.notEqual(a.batches[0].skeleton, b.batches[0].skeleton);
  assert.notEqual(a.napePlateMesh, b.napePlateMesh);
  assert.notEqual(a.distanceMesh.material, b.distanceMesh.material);
  assert.notEqual(a.distanceMesh.boundingSphere.radius, b.distanceMesh.boundingSphere.radius);
  a.napePlateMesh.visible = false;
  a.elbows[0].scale.setScalar(0.08);
  a.eyes[0].lid.visible = !b.eyes[0].lid.visible;
  a.hands[1].fingers[0].base.rotation.x += 1;
  a.mat.emissive.set('red');
  assert.ok(b.napePlateMesh.visible);
  assert.equal(b.elbows[0].scale.x, 1);
  assert.notEqual(a.eyes[0].lid.visible, b.eyes[0].lid.visible);
  assert.notEqual(a.hands[1].fingers[0].base.rotation.x, b.hands[1].fingers[0].base.rotation.x);
  assert.equal(b.mat.emissive.getHex(), 0);
  let disposed = 0;
  shared.addEventListener('dispose', () => disposed++);
  store.release(a);
  store.release(a);
  const c = hero(store, 'tank', 63);
  assert.equal(store.entries.size, 2);
  assert.equal(disposed, 0);
  assert.equal(b.rigEntry.alive, 1);
  store.release(b);
  assert.equal(disposed, 1);
  assert.equal(store.entries.size, 1);
  store.release(c);
});
test('workers are optional when the browser restricts scripts or interrupts a load', () => {
  const w = fakeWorker();
  for (const open of [
    () => {
      throw Error('blocked');
    },
    () => w,
  ]) {
    const store = new RigLibrary();
    store.warm(open);
    if (store.busy) {
      let handled = false;
      w.onerror({
        preventDefault() {
          handled = true;
        },
      });
      assert.ok(w.stopped && handled);
      w.finish();
    }
    assert.ok(store.ready && !store.busy);
    assert.equal(store.entries.size, 0);
    const actor = hero(store, 'sprinter', 1234);
    assert.equal(actor.hands.length, 2);
    assert.ok(actor.distanceMesh);
    store.release(actor);
  }
});
