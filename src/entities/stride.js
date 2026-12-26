import { MathUtils } from 'three';
const { clamp, lerp, smoothstep, damp } = MathUtils;
const upper = 0.435,
  lower = 0.392,
  sole = 0.086,
  pelvisOffset = 0.1,
  center = 0.92;
const pi = Math.PI;

export function stepsPerSecond(speed) {
  if (speed < 0.02) return 0;
  const pace = 2.6 + smoothstep(speed, 1.1, 5) * 0.65;
  return Math.min(Math.min(speed / 0.68, pace) + Math.max(0, speed - 4) * 0.194, 5.65);
}

export function stepState() {
  const leg = () => ({ thigh: 0, knee: 0, ankle: 0, drop: 0, reach: 0, height: 0, pitch: 0 });
  return { phase: 0, weight: 0, speed: 0, offset: 0, arms: 0, contact: false, legs: [leg(), leg()] };
}

// Phase increases by one at each landing. During the planted interval, move
// the ankle back at the same rate as the pelvis advances in world space.
// The recovery curves match the velocity at both ends of the swing.
export function sampleFoot(leg, phase, stride, contact, lift, height) {
  const f = ((phase % 2) + 2) % 2,
    reach0 = contact * stride * 0.5;
  let reach = reach0 - f * stride,
    up = 0,
    pitch = 0;
  if (f > contact) {
    const t = (f - contact) / (2 - contact);
    const bend = Math.sin(pi * t);
    const arc = bend * bend;
    // Return forward while the knee rises. The push decays well before
    // mid-swing so sprinting never needs an unnaturally long leg.
    const push = (stride * (2 - contact) * Math.sin(2 * pi * t)) / (2 * pi);
    reach = -reach0 * Math.cos(pi * t) - push * Math.exp(-10 * arc);
    up = arc * lift + Math.min(0.14, lift * 0.4) * Math.sin(2 * pi * t) ** 2;
    pitch = arc * Math.sin(t * 2 * pi) * 0.72;
  }
  const drop = height - up;
  // Smoothly ease the end of the swing before extension reaches the knee
  // singularity. Stance remains linear because the stride is bounded there.
  const clearance = Math.sqrt(Math.max(0.0001, (upper + lower - 0.005) ** 2 - drop * drop));
  const hinge = 0.88 * clearance;
  if (Math.abs(reach) > hinge) {
    const range = clearance - hinge;
    reach = Math.sign(reach) * (hinge + range * Math.tanh((Math.abs(reach) - hinge) / range));
  }
  const r = clamp(Math.hypot(drop, reach), upper - lower + 0.001, upper + lower - 0.0001);
  const k = Math.acos(clamp((r * r - upper * upper - lower * lower) / (2 * upper * lower), -1, 1));
  const thigh = -Math.atan2(reach, drop) - Math.atan2(lower * Math.sin(k), upper + lower * Math.cos(k));
  leg.reach = reach;
  leg.height = up;
  leg.pitch = pitch;
  leg.drop = drop;
  leg.thigh = thigh;
  leg.knee = k;
  leg.ankle = pitch - thigh - k;
  return leg;
}

export function advanceStep(s, dt, speed, grounded, wall, landing = 0, sore = 0) {
  const rate = stepsPerSecond(speed);
  const walking = grounded && !wall && speed > 0.08;
  const previous = s.phase;
  s.phase = (s.phase + dt * (wall ? Math.max(rate, 3.25) : walking ? rate : 0)) % 2;
  s.contact = !!((walking || wall) && speed > 1.2 && Math.floor(previous) !== Math.floor(s.phase));
  s.weight = damp(s.weight, walking ? smoothstep(speed, 0, 1.65) : 0, 18, dt);
  s.speed = damp(s.speed, walking ? speed : 0, 16, dt);
  const move = s.weight;
  // No IK is blended into a sustained freefall or wall run. Keep the
  // last leg transforms until the next landing.
  if ((!grounded || wall) && move < 0.001) {
    s.arms = 0;
    return;
  }
  const v = Math.min(14.4, s.speed);
  const stride = v / Math.max(0.04, stepsPerSecond(v));
  const run = smoothstep(v, 1.6, 8);
  const arc = lerp(0.09, 0.354, run) * move;
  const contact = Math.min(1, 0.52 / Math.max(0.52, stride), lerp(1, 0.3, run));
  const period = s.phase % 1;
  const crouch = Math.sin(pi * (period - contact * 0.5)) ** 2;
  const stagger = landing * 0.24;
  const drop = lerp(0.825, 0.737 - 0.053 * run + crouch * (0.023 + 0.094 * run), move) - stagger;
  s.arms = move * Math.cos(pi * (s.phase + 0.12));
  s.offset = pelvisOffset + drop + sole - center;
  for (let i = 0; i < 2; i++) {
    const leg = s.legs[i];
    const favor = sore * (i ? 0.16 : 0.45);
    sampleFoot(leg, s.phase + i, stride * (1 - favor), contact, arc * (1 - favor), drop);
    if (move < 1) {
      // Fade reach to zero at rest so a stopped runner has two planted feet.
      const knee = Math.acos(clamp((drop * drop - upper * upper - lower * lower) / (2 * upper * lower), -1, 1));
      const thigh = -Math.atan2(lower * Math.sin(knee), upper + lower * Math.cos(knee));
      leg.thigh = lerp(thigh, leg.thigh, move);
      leg.knee = lerp(knee, leg.knee, move);
      leg.ankle = lerp(-thigh - knee, leg.ankle, move);
    }
  }
}
