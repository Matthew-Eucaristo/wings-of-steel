// Solve in the sagittal plane of each hip. Local +Z points along travel,
// the bind pose aims both bones down -Y. Heights are in ten-metre rig units.
const upper = 2.45,
  lower = 2.35,
  sole = 0.348;
const pi = Math.PI,
  tau = pi * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;

export function strideFor(type) {
  switch (type) {
    case 'crawler':
      return 3.36;
    case 'sprinter':
      return 3.18;
    case 'abnormal':
      return 2.95;
    case 'tank':
      return 2.16;
    case 'founder':
      return 2.24;
    case 'beast':
      return 2.85;
    default:
      return 2.56;
  }
}

export function solveLeg(out, drop, reach, pitch, upperLength = upper, lowerLength = lower) {
  const r = clamp(
    Math.hypot(drop, reach),
    Math.abs(upperLength - lowerLength) + 0.001,
    upperLength + lowerLength - 0.001,
  );
  const angle = Math.acos(
    clamp(
      (r * r - upperLength * upperLength - lowerLength * lowerLength) / (2 * upperLength * lowerLength),
      -1,
      1,
    ),
  );
  out.thigh =
    -Math.atan2(reach, drop) -
    Math.atan2(lowerLength * Math.sin(angle), upperLength + lowerLength * Math.cos(angle));
  out.knee = angle;
  out.ankle = pitch - out.thigh - out.knee;
  return out;
}

// The heel stays planted for exactly one step of travel. On return, a
// Hermite curve matches ground speed at both ends. Toe pitch clears the sole.
export function plant(out, phase, stride, lift) {
  const f = (((phase % tau) + tau) % tau) / pi;
  const t = Math.max(0, f - 1);
  const arc = Math.sin(pi * t) ** 2;
  out.reach = stride * (f <= 1 ? 0.5 - f : -0.5 - t + t * t * (6 - 4 * t));
  out.height = sole + arc * lift;
  out.pitch = Math.sin(pi * 2 * t) * Math.min(0.52, lift * 0.58) * arc;
  return out;
}

export function gaitState(type) {
  return {
    stride: strideFor(type),
    quick: ['abnormal', 'crawler', 'sprinter'].includes(type),
    heavy: ['tank', 'armored', 'beast', 'founder', 'warhammer'].includes(type),
    weight: 0,
    speed: 0,
    step: 0,
    landed: -1,
    feet: [{}, {}],
  };
}

export function advanceGait(gait, phase, travel, dt) {
  gait.landed = -1;
  if (dt <= 0) return phase;
  const speed = clamp(travel / dt, 0, 21);
  const response = 1 - Math.exp(-dt * 12);
  gait.speed = mix(gait.speed, speed, response);
  gait.weight = mix(gait.weight, clamp(speed / 1.5, 0, 1), response);
  gait.step = gait.stride * gait.weight;
  if (travel < 0.00001 || gait.weight < 0.025) return phase;
  const newPhase = phase + pi * Math.min((speed * dt) / Math.max(gait.step, 0.9), 0.8);
  if (gait.weight > 0.24 && Math.floor(newPhase / pi) !== Math.floor(phase / pi))
    gait.landed = Math.floor(newPhase / pi) % 2;
  return newPhase;
}

export function poseLegs(t, phase, kneel, stoop, motionTime = t.game.elapsed) {
  const { gait: g, hips } = t;
  const stride = g.step;
  const w = g.weight;
  const maxLift = (g.quick ? 1.05 : g.heavy ? 0.4 : 0.61) * w;
  const airborne = t.state === 'leap' && t.leapAir;
  const crouch = t.state === 'leap' && !airborne ? Math.min(0, t.body.position.y / t.s) : 0;
  // Allow knee flexion before landing and at both extremes of the stride.
  const contactDrop = w * (0.092 + Math.max(0, g.stride - 2.5) * 0.12);
  const standing = 5.096 - 0.046 * w - contactDrop * Math.cos(phase) ** 2;
  hips.position.y =
    mix(standing, 2.54, kneel) - stoop * 1.53 + 0.028 * (1 - w) * Math.sin(motionTime * 1.7 + t.seed);
  hips.rotation.y = -Math.cos(phase) * 0.068 * w;
  const h = hips.position.y - 0.05 + crouch;
  for (let i = 0; i < 2; i++) {
    const leg = plant(g.feet[i], phase + pi * i, stride, maxLift);
    const sign = i === 0 ? -1 : 1;
    const hipZ = -sign * 0.5 * t.prop.girth * Math.sin(hips.rotation.y);
    let reach = mix(leg.reach - hipZ, -0.52 + sign * 0.55, kneel);
    let drop = h - leg.height;
    let pitch = leg.pitch;
    if (airborne) {
      reach = sign * 1.45 - 0.45;
      drop = sign < 0 ? 3.66 : 2.85;
      pitch = sign < 0 ? 0.92 : 0.32;
    }
    solveLeg(leg, drop, reach, pitch);
    t.thighs[i].rotation.set(leg.thigh, 0, -sign * 0.024);
    t.knees[i].rotation.x = leg.knee;
    t.ankles[i].rotation.set(leg.ankle, sign * 0.038, sign * 0.024);
  }
  if (g.landed !== -1 && !airborne && kneel < 0.1 && t.state !== 'emerge' && t.state !== 'leap')
    t.game.onTitanStep(t, g.landed);
}
