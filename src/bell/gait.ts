import { MathUtils } from 'three';

// Metres, positive Z towards the pilot at the original deployment.
// The stance clock is independent of the camera and of the frame rate.
export const chassis = Object.freeze({
  thigh: 17.8,
  shin: 16.8,
  ankle: 3.28,
  strideSeconds: 2.05,
  pelvis: 35.1,
  hipSpan: 7.34,
  armSpan: 17.25,
  yoke: 20.5,
  bellOffset: 26,
  towerHeight: 16.3,
  reach: 21.3,
});
export function stance() {
  return { ankle: 0, knee: 0, thigh: 0, extension: 0, reach: 0, swing: 0, pitch: 0, step: -1 };
}

const pi = Math.PI;
const { clamp, lerp } = MathUtils;
const { thigh: a, shin: b, ankle, strideSeconds: beat } = chassis;
export function march(t: number) {
  return 29 * Math.sin(0.147 * t - 0.28) + 3;
}
export function hips(t: number, kneel = 0, brace = 0, hit = 0) {
  const beatAngle = (t / beat) * pi;
  return lerp(chassis.pelvis - 0.84 * Math.cos(beatAngle) ** 2 - 2.8 * brace - 1.3 * hit, 22.6, kneel);
}

export function pose(
  link: ReturnType<typeof stance>,
  t: number,
  side: number,
  kneel = 0,
  brace = 0,
  hit = 0,
) {
  // Heel-to-toe over fixed anchors. Sample the winding road at the middle
  // of each contact, so a reversal never forces a stride through its pivot.
  const u = t / beat + (side === 1 ? 1 : 0);
  const f = u - 2 * Math.floor(u / 2);
  const k = t - f * beat;
  const lift = Math.max(0, f - 1);
  const arc = Math.sin(pi * lift) ** 2;
  const before = march(k + 0.5 * beat),
    after = march(k + 2.5 * beat);
  const foot = lerp(before, after, lift * lift * (3 - 2 * lift));
  const depth = lerp(foot - march(t), -13.5, kneel);
  const y = ankle + (1 - kneel) * arc * 4.58;
  const drop = hips(t, kneel, brace, hit) - y;
  const len = clamp(Math.hypot(drop, depth), a - b + 0.01, a + b - 0.01);
  link.step = Math.floor(u / 2);
  link.swing = arc * (1 - kneel);
  link.knee = Math.acos(clamp((len * len - a * a - b * b) / (2 * a * b), -1, 1));
  link.thigh = -Math.atan2(depth, drop) - Math.atan2(b * Math.sin(link.knee), a + b * Math.cos(link.knee));
  link.pitch = link.swing * 0.26 * Math.sin(2 * pi * lift) * Math.sign(after - before);
  link.ankle = link.pitch - link.thigh - link.knee;
  link.reach = depth;
  link.extension = len;
  return link;
}
