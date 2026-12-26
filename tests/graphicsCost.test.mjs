import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GpuTimer } from '../src/gpuTimer.js';
import { FrameBudget } from '../src/frameBudget.js';
import { RadiancePyramid, bloomLayout } from '../src/bloom.js';

test('bloom uses a bounded pyramid, handles odd window sizes and never allocates a depth attachment', () => {
  assert.deepEqual(bloomLayout(1365, 769), [
    [683, 385],
    [342, 193],
    [171, 97],
    [86, 49],
    [43, 25],
  ]);
  const b = new RadiancePyramid();
  b.setSize(1, 1);
  assert.ok(b.targets.every((q) => q.width === 1 && q.height === 1));
  const pixels = (q) => q.width * q.height;
  for (const [x, y] of [
    [1365, 769],
    [3840, 2160],
    [900, 1440],
  ]) {
    b.setSize(x, y);
    assert.equal(b.targets.length, 9);
    assert.equal(b.down.length, b.up.length + 1);
    assert.ok(b.targets.every((q) => q.depthBuffer === false));
    const bytes = b.targets.reduce((a, r) => a + 8 * pixels(r), 0);
    assert.ok(bytes < x * y * 8 * 0.68);
  }
  b.dispose();
});
test('GPU timer is optional, nonblocking and invalidates old driver handles on loss', () => {
  const gl = {
    getExtension() {
      return null;
    },
  };
  const timer = new GpuTimer(gl);
  for (let i = 0; i < 10; i++) {
    timer.begin(0.016);
    timer.end();
  }
  assert.equal(timer.seconds, null);
  timer.lost();
  timer.restore();
  timer.dispose();
});
function fake() {
  let begins = 0,
    reads = 0,
    allocated = 0,
    disjoint = false,
    available = false,
    active = null,
    ns = 12e6;
  const deleted = [];
  const ext = { TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 };
  const gl = {
    QUERY_RESULT: 1,
    QUERY_RESULT_AVAILABLE: 2,
    getExtension(name) {
      assert.equal(name, 'EXT_disjoint_timer_query_webgl2');
      return ext;
    },
    createQuery() {
      return { id: ++allocated };
    },
    deleteQuery(h) {
      deleted.push(h.id);
    },
    beginQuery(t, h) {
      assert.equal(t, 3);
      assert.equal(active, null);
      begins++;
      active = h;
    },
    endQuery(t) {
      assert.equal(t, 3);
      assert.ok(active);
      active = null;
    },
    getParameter(k) {
      assert.equal(k, 4);
      return disjoint;
    },
    getQueryParameter(job, k) {
      if (k === 2) return available;
      assert.equal(k, 1);
      assert.ok(available);
      assert.ok(!disjoint);
      reads++;
      return ns;
    },
  };
  const t = new GpuTimer(gl);
  return {
    t,
    frame(n = 1) {
      for (let i = 0; i < n; i++) {
        t.begin(1 / 60);
        t.end();
      }
    },
    set(a, d = false, cost = 12e6) {
      available = a;
      disjoint = d;
      ns = cost;
    },
    get counts() {
      return { begins, reads, allocated, deleted };
    },
  };
}
test('a busy GPU caps query depth, disjoint samples and stale results never affect the next window', () => {
  const f = fake();
  f.frame(90);
  assert.equal(f.counts.allocated, 4);
  assert.equal(f.counts.begins, 4);
  assert.equal(f.counts.reads, 0);
  assert.equal(f.t.seconds, null);
  f.set(true, true);
  f.frame(2);
  assert.equal(f.t.seconds, null);
  assert.equal(f.counts.reads, 0);
  f.set(true);
  f.frame(22);
  assert.ok(Math.abs(f.t.seconds - 0.012) < 1e-7);
  f.set(false);
  f.frame(47);
  assert.equal(f.t.seconds, null);
  f.t.reset();
  f.set(true, false, 6e6);
  f.frame(5);
  assert.equal(f.t.seconds, null);
  f.frame(48);
  assert.ok(Math.abs(f.t.seconds - 0.006) < 1e-7);
  f.t.lost();
  assert.equal(f.t.seconds, null);
  f.t.restore();
  f.frame(24);
  f.t.dispose();
  assert.deepEqual(f.counts.deleted, [5]);
});
test('real display misses can prompt a downshift but CPU-bound frames protect pixel quality', () => {
  const run = (gpu, dt, start = 1) => {
    const budget = new FrameBudget();
    let scale = start;
    for (let i = 0; i < 800; i++) scale = budget.adjust(dt, 60, scale, gpu);
    return scale;
  };
  assert.equal(run(null, 1 / 35), 0.65);
  assert.equal(run(0.022, 1 / 35), 0.65);
  assert.equal(run(0.008, 1 / 35), 1);
  assert.equal(run(0.016, 1 / 60, 0.8), 0.8);
  assert.equal(run(0.014, 1 / 60, 0.8), 1);
  assert.equal(run(0.021, 1 / 60), 1);
});
