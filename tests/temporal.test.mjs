import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3, Vector4, HalfFloatType } from 'three';
import { sequence, TemporalPass } from '../src/temporal.js';

function newView() {
  const cam = new PerspectiveCamera(68, 1365 / 769, 0.07, 900);
  const aa = new TemporalPass(cam);
  aa.setSize(1365, 769);
  aa.configure(true);
  return [cam, aa];
}

test('the eight subpixel samples cover a pixel without a permanent shift in aim', () => {
  const [c, a] = newView();
  const P = c.projectionMatrix.clone(),
    I = c.projectionMatrixInverse.clone();
  assert.equal(sequence.length, 8);
  assert.equal(new Set(sequence.map((s) => s.join())).size, 8);
  const origin = new Vector3(-0.3, 1, -6).project(c);
  const sum = new Vector3();
  for (let i = 0; i < sequence.length; i++) {
    const [x, y] = sequence[i];
    a.begin(i / 60, 'tp');
    assert.equal(a.u.valid.value, i > 0);
    assert.ok(Math.abs(x) < 0.5 && Math.abs(y) < 0.5);
    const ray = new Vector3(-0.3, 1, -6).project(c);
    assert.ok(Math.abs(((origin.x - ray.x) * 1365) / 2 - x) < 1e-10);
    assert.ok(Math.abs(((origin.y - ray.y) * 769) / 2 - y) < 1e-10);
    assert.deepEqual(a.u.invProjection.value, I);
    sum.add(ray);
    a.finish(true);
    assert.deepEqual(c.projectionMatrix, P);
    assert.deepEqual(c.projectionMatrixInverse, I);
  }
  assert.equal(a.index, 0);
  assert.ok(sum.divideScalar(sequence.length).distanceTo(origin) < 1e-11);
  a.dispose();
});

test('view depth and camera motion return a stationary point to the previous unjittered pixel', () => {
  const [c, a] = newView();
  c.position.set(-3, 26, 40);
  c.lookAt(2, 31, 4);
  c.updateMatrixWorld();
  const landmark = new Vector3(2, 32, 10);
  const old = landmark.clone().project(c);
  const prevZ = -landmark.clone().applyMatrix4(c.matrixWorldInverse).z;
  a.begin(0.5, 'tp');
  a.finish(true);
  c.position.x += 1.7;
  c.rotation.y -= 0.07;
  c.fov += 2;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  const here = landmark.clone().project(c);
  const depth = -landmark.clone().applyMatrix4(c.matrixWorldInverse).z;
  a.begin(0.52, 'tp');
  const ray = new Vector4(here.x, here.y, -1, 1).applyMatrix4(a.u.invProjection.value);
  ray.multiplyScalar(-depth / ray.z);
  ray.w = 1;
  const clip = ray.applyMatrix4(a.u.currentToLast.value);
  assert.ok(Math.abs(clip.w - prevZ) < 1e-9);
  assert.ok(Math.abs(clip.x / clip.w - old.x) < 1e-9);
  assert.ok(Math.abs(clip.y / clip.w - old.y) < 1e-9);
  assert.equal(a.u.valid.value, true);
  a.finish(true);
  a.dispose();
});

test('cuts, interruptions and failed renders cannot leak old frames or jitter into gameplay', () => {
  const [c, a] = newView();
  let t = 0,
    mode = 'tp';
  for (const cut of [
    () => {
      mode = 'fp';
    },
    () => {
      mode = 'replay';
    },
    () => {
      t -= 0.6;
    },
    () => {
      t += 0.18;
    },
    () => {
      c.position.z += 10;
    },
    () => {
      c.rotation.x += 0.43;
    },
    () => {
      c.near = 0.14;
    },
    () => {
      c.fov += 7;
    },
    () => a.setSize(1364, 770),
    () => a.invalidate(),
  ]) {
    a.begin((t += 0.02), mode);
    a.finish(true);
    a.begin((t += 0.02), mode);
    assert.ok(a.u.valid.value);
    a.finish(true);
    cut();
    c.updateProjectionMatrix();
    a.begin((t += 0.02), mode);
    assert.equal(a.u.valid.value, false);
    a.finish(true);
  }
  const P = c.projectionMatrix.clone();
  a.begin((t += 0.02), mode);
  assert.ok(a.u.valid.value);
  a.finish(false);
  a.finish(true);
  assert.deepEqual(c.projectionMatrix, P);
  assert.equal(a.historyValid, false);
  assert.equal(a.index, 0);
  assert.equal(a.active, false);
  a.dispose();
});

test('resolution or preset change releases the old half-float history once, identical size keeps it', () => {
  const [, a] = newView();
  const order = [];
  const r = {
    setRenderTarget(write) {
      order.push(write);
    },
    render() {
      order.push('resolve');
    },
    copyFramebufferToTexture(texture) {
      order.push('copy');
      assert.equal(texture.type, HalfFloatType);
    },
  };
  const draw = (t) => {
    a.begin(t, 'fp');
    a.render(r, 'dst', { texture: 'hdr' });
    a.finish(true);
  };
  assert.equal(a.texture, null);
  draw(1);
  assert.deepEqual(order, ['dst', 'resolve', 'copy']);
  assert.equal(a.texture.image.width, 1365);
  assert.equal(a.texture.image.height, 769);
  let freed = 0;
  const h = a.texture;
  h.addEventListener('dispose', () => freed++);
  a.setSize(1365, 769);
  draw(1.02);
  assert.equal(a.texture, h);
  assert.equal(freed, 0);
  a.setSize(1024, 768);
  assert.equal(freed, 1);
  assert.equal(a.texture, null);
  draw(1.04);
  assert.equal(a.u.valid.value, false);
  a.configure(false);
  assert.equal(a.texture, null);
  assert.equal(a.u.history.value, null);
  a.dispose();
});
