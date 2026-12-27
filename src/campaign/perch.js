import { Vector3 } from 'three';

// Deploy from a ridge level with the escort. Keep a clear space around
// the harness and the camera, including chimney stacks on the short axis.
export function overlook(houses, fallback) {
  const roofs = houses.filter((h) => h.z > 54 && h.z < 86 && Math.abs(h.x) < 26).sort((a, b) => b.top - a.top);
  const head = new Vector3(),
    glance = new Vector3(),
    normal = new Vector3();
  for (const h of roofs) {
    const side = Math.sign(-h.x * Math.cos(h.yaw)) || 1;
    for (const factor of [0, 0.24, -0.24, 0.36, -0.36]) {
      const offset = h.w * factor * side;
      head.set(h.x + Math.cos(h.yaw) * offset, h.top + 1.2, h.z - Math.sin(h.yaw) * offset);
      glance.copy(head);
      glance.y += 0.36;
      glance.z -= 1.3;
      const stack = h.cols.some(
        (c) =>
          c.c.y >= h.h &&
          c.surface !== 'roof' &&
          (c.sphere(head, 1.84, normal) > 0 || c.sphere(glance, 1.63, normal) > 0),
      );
      if (!stack) return head;
    }
  }
  return fallback.clone();
}
