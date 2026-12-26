// Query only the game view. The wardrobe, films, gallery and loading
// screens have different costs and should never lower the combat budget.
// No finish(), readback, or waiting for results on the render thread.
const stride = 5,
  limit = 4;
export class GpuTimer {
  constructor(gl) {
    this.gl = gl;
    this.restore();
  }
  restore() {
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.free = [];
    this.pending = [];
    this.open = null;
    this.reset();
  }
  lost() {
    // All query handles are invalid after a context loss.
    this.ext = this.open = null;
    this.pending.length = this.free.length = 0;
    this.reset();
  }
  reset() {
    this.generation = (this.generation ?? 0) + 1;
    this.samples = this.age = this.frame = this.mean = 0;
  }
  get seconds() {
    return this.samples >= 3 && this.age < 0.7 ? this.mean : null;
  }
  begin(dt) {
    const { ext, gl, pending, free } = this;
    if (!ext || this.open) return;
    this.age += dt;
    if (this.frame++ % stride) return;
    const first = pending[0];
    if (first) {
      // Test availability *before* touching the result. Only read the
      // disjoint flag once, since reading it also resets the flag.
      const available = gl.getQueryParameter(first.handle, gl.QUERY_RESULT_AVAILABLE);
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        this.reset();
        while (pending.length) free.push(pending.pop());
        return;
      }
      if (available) {
        const job = pending.shift();
        if (job.generation === this.generation) {
          const cost = gl.getQueryParameter(job.handle, gl.QUERY_RESULT) * 1e-9;
          if (cost > 0 && cost < 0.4) {
            this.mean += (cost - this.mean) * (this.samples ? 0.24 : 1);
            this.samples++;
            this.age = 0;
          }
        }
        free.push(job);
      }
    }
    if (pending.length >= limit) return;
    const item = free.pop() ?? { handle: gl.createQuery(), generation: 0 };
    if (!item.handle) return;
    item.generation = this.generation;
    this.open = item;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, item.handle);
  }
  end() {
    if (!this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }
  dispose() {
    this.end();
    for (const item of this.free) this.gl.deleteQuery(item.handle);
    for (const item of this.pending) this.gl.deleteQuery(item.handle);
    this.lost();
  }
}
