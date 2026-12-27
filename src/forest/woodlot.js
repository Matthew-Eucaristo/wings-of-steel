import { Mesh, BufferAttribute, DynamicDrawUsage } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Keep all vertices in GPU memory. A distant log can skip every other
// spoke and most rings without moving its base, cut face or terminal limb.
function reducedTube(g, base, output) {
  const { radialSegments: n, heightSegments: rows } = g.parameters;
  const step = n >= 20 ? 2 : n === 8 ? 2 : 1;
  const stride = n + 1;
  const height = rows > 3 ? Math.ceil(rows / 2) : 1;
  for (let y = 0; y < rows; y += height) {
    const dy = Math.min(rows - y, height) * stride;
    for (let i = 0; i < n; i += step) {
      const a = base + y * stride + i;
      const b = a + dy;
      output.push(a, b, a + step, b, b + step, a + step);
    }
  }
  // Preserve the cut across the summit. Roots and twigs taper into the
  // ground and needles, well inside the coarse silhouette.
  if (n >= 20) {
    const start = base + (rows + 1) * stride;
    for (let i = 0; i < n; i += step) output.push(start + n + i, start + n + i + step, start);
  }
}
export class Woodlot extends Mesh {
  constructor(trees, mat) {
    const parts = [],
      slices = [];
    let offset = 0,
      count = 0;
    for (const tree of trees) {
      const reduced = [];
      const start = count;
      for (const [mode, g] of tree.parts) {
        parts.push(g);
        if (mode === 'shaft' || mode === 'bough') reducedTube(g, offset, reduced);
        offset += g.attributes.position.count;
        count += g.index.count;
      }
      slices.push({ tree: tree.t, start, count: count - start, reduced, close: true });
    }
    const g = mergeGeometries(parts);
    super(g, mat);
    this.name = 'Redwoods · heartwood';
    this.castShadow = this.receiveShadow = true;
    this.all = g.index.array;
    this.slices = slices;
    g.setIndex(new BufferAttribute(this.all.slice(), 1).setUsage(DynamicDrawUsage));
    g.setDrawRange(0, count);
    g.computeBoundingSphere();
  }
  select(eye, range) {
    let changed = false;
    for (const s of this.slices) {
      const t = s.tree;
      const dx = t.x - eye.x,
        dz = t.z - eye.z;
      const dy = Math.max(0, eye.y - t.height);
      const limit = range + (s.close ? 11 : 0);
      const close = dx * dx + dy * dy + dz * dz < limit * limit;
      if (close !== s.close) {
        s.close = close;
        changed = true;
      }
    }
    if (!changed) return;
    let count = 0;
    const attr = this.geometry.index;
    for (const s of this.slices) {
      const list = s.close ? this.all.subarray(s.start, s.start + s.count) : s.reduced;
      attr.array.set(list, count);
      count += list.length;
    }
    this.geometry.setDrawRange(0, count);
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count);
    attr.needsUpdate = true;
  }
}
