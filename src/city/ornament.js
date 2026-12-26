import { Sphere, Vector3 } from 'three';

// Geometric detail without a second vertex buffer. Each shape is one
// contiguous set of indices in Masonry. Keep complete fittings, including
// all sides of an extruded shutter, as one unit at each level.
export function markPart(bands, start, end, x, y, z) {
  const a = Math.max(x, y, z),
    b = Math.min(x, y, z),
    breadth = x + y + z - a - b;
  const area = a * breadth;
  // Broad doors, chimney stacks, roof glazing and canopies form the skyline.
  // Medium details keep the window reveals and sills in the middle distance.
  const band = area >= 3.6 || (area > 1.58 && a > 4.3) ? 1 : area >= 0.285 || a > 3.7 ? 2 : 3;
  bands.push(start, end, band);
}

function pack(spans, original) {
  const order = new original.constructor(original.length);
  for (const span of spans) {
    let next = span.start;
    const cuts = span.bands;
    const offsets = (span.offsets = [next]);
    for (let level = 1; level <= 3; level++) {
      for (let i = 0; i < cuts.length; i += 3) {
        if (cuts[i + 2] !== level) continue;
        const sub = original.subarray(cuts[i], cuts[i + 1]);
        order.set(sub, next);
        next += sub.length;
      }
      offsets.push(next);
    }
    delete span.bands;
    const h = span.house;
    const top = h.top + 2;
    span.sphere = new Sphere(new Vector3(h.x, top / 2, h.z), Math.hypot(h.w, h.d, top) * 0.5 + 2.3);
    span.last = 0;
  }
  return order;
}

// A section contains at most eight buildings, or sixteen bits of detail.
// Only a transition or a collapse writes the index buffer. Never cull the
// solid shell here: the sun can still see an off-screen wall.
export function trimLevel(range, distance, last) {
  if (distance < range * 0.53 + (last === 3 ? 9 : 0)) return 3;
  if (distance < range * 0.91 + (last >= 2 ? 12 : 0)) return 2;
  if (distance < range * 1.56 + (last >= 1 ? 16 : 0)) return 1;
  return 0;
}
export function trimSelection(mesh, spans, original) {
  const g = mesh.geometry;
  const order = pack(spans, original);
  const full = (1 << (2 * spans.length)) - 1;
  let previous = -1;
  let wanted = full;
  function refresh() {
    let mask = wanted;
    for (let i = 0; i < spans.length; i++) if (spans[i].house.dead) mask &= ~(3 << (i * 2));
    if (mask === previous) return;
    previous = mask;
    mesh.visible = !!mask;
    let n = 0;
    for (let i = 0; i < spans.length; i++) {
      const level = (mask >> (2 * i)) & 3;
      if (!level) continue;
      const { start, offsets } = spans[i];
      const end = offsets[level];
      g.index.array.set(order.subarray(start, end), n);
      n += end - start;
    }
    g.setDrawRange(0, n);
    if (n) {
      g.index.clearUpdateRanges();
      g.index.addUpdateRange(0, n);
      g.index.needsUpdate = true;
    }
  }
  mesh.userData.rebuild = refresh;
  mesh.userData.select = (camera, range, volume) => {
    wanted = 0;
    for (let i = 0; i < spans.length; i++) {
      const h = spans[i],
        s = h.sphere;
      const d2 = s.center.distanceToSquared(camera);
      if (d2 > (range * 1.56 + 16 + s.radius) ** 2 || !volume.intersectsSphere(s)) continue;
      h.last = trimLevel(range, Math.sqrt(d2) - s.radius, h.last);
      wanted |= h.last << (i * 2);
    }
    refresh();
  };
}
