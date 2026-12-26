/** Keep the player capsule's travel below its radius in one collision step.
 * A second bound retains the original rope solver's 180 Hz tuning at low speeds. */
export function substeps(seconds: number, speed: number, radius: number) {
  return Math.min(24, Math.max(1, Math.ceil(seconds * Math.max(180, speed / radius) - 1e-8)));
}

/** The original tuning was evaluated at 1/180s. Integrate drag per second. */
export function airDrag(speed: number, dt: number) {
  return Math.exp(-dt * (speed * 0.00028 + Math.max(0, speed - 64) * 0.03));
}
