function ramp(n, a, b) {
  const t = Math.max(0, Math.min(1, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Shared by the local atmosphere, fauna and environmental audio. This is
// a sector around the wall, narrower at street level than above the trees.
export function underCanopy(point) {
  const { x, y, z } = point;
  if (z > -53 || y > 128) return 0;
  const d = Math.hypot(x, z);
  return ramp(d, 179, 247) * (1 - ramp(d, 335, 402)) * ramp(-z / d, 0.28, 0.57) * (1 - ramp(y, 63, 128));
}

export function wildlifeVolume(canopy, rain, night, hush, combat) {
  return canopy * (1 - 0.87 * rain) * (1 - 0.94 * night) * (1 - 0.81 * hush) * (1 - 0.23 * combat);
}

// The first nearby step startles the birds. More steps extend the quiet
// period without snapping back to full volume between footfalls.
export function startle(distance, height) {
  return 1 - ramp(distance, 9 + height, 36 + height * 2.2);
}
