import { Vector3 } from 'three';

// Signed, unnormalised distance on the horizontal plane. The two ends
// of the trip cable are on opposite sides of the road.
function side(a, b, p) {
  return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
}

export function crosses(a, b, c, d) {
  const s = side(a, b, c),
    t = side(a, b, d);
  if (s === t || s * t > 0) return false;
  return side(c, d, a) * side(c, d, b) <= 0;
}

// Nearest branch to each survey mark. Resolve these from the same layout
// as the collision world so the cable ends sit on the actual limb.
export function hangingSite(trees, x, y, z, foot = false) {
  const target = new Vector3(x, y, z),
    test = new Vector3();
  const anchor = new Vector3();
  let min = Infinity,
    clearance = 0;
  for (const t of trees) {
    for (const arm of t.arms) {
      test.lerpVectors(arm.start, arm.end, foot ? 0.61 : 0.82);
      const d = test.distanceToSquared(target);
      if (d >= min) continue;
      min = d;
      anchor.copy(test);
      // Match the upper surface of the sloping capsule at this section.
      if (foot) clearance = 0.926 + (arm.width * 0.83) / Math.cos(Math.asin(arm.dir.y));
    }
  }
  anchor.y += clearance;
  return anchor;
}

const temp = new Vector3();
export class Ambush {
  constructor(trees, road) {
    this.anchors = [hangingSite(trees, -35.5, 52.6, -263.6), hangingSite(trees, 36.4, 38.9, -277.7)];
    this.perches = [hangingSite(trees, -50, 50, -275, true), hangingSite(trees, 58, 43, -292, true)];
    this.road = road;
    const nearest = (x, z) =>
      trees.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    const near = nearest(84, -256),
      far = nearest(92, -287);
    this.a = new Vector3(near.x, 1.84, near.z);
    this.b = new Vector3(far.x, 1.84, far.z);
    this.wheel = this.a.clone().addScaledVector(new Vector3(-0.78, 0, -0.63).normalize(), near.radius + 1.18);
    this.wheel.y = 11.65;
    this.post = new Vector3(0, 0, -280);
    this.spawn = new Vector3();
    this.last = new Vector3();
    this.target = new Vector3();
    this.goal = new Vector3();
    this.reset();
  }
  reset() {
    this.armed = false;
    this.sprung = false;
    this.passed = false;
    this.escaped = false;
    this.age = 0;
    this.index = this.road.findIndex((p) => p.x >= 170);
    this.end = this.road.findIndex((p) => p.x >= 14);
    this.toPoint(this.index, this.spawn);
    this.last.copy(this.spawn);
    this.toPoint(this.index - 5, this.target);
    this.direction = Math.atan2(this.target.x - this.spawn.x, this.target.z - this.spawn.z);
  }
  toPoint(i, out) {
    const p = this.road[i];
    return out.set(p.x, 0, p.z);
  }
  // Use the actual travelled sweep, independent of simulation step size.
  // A missed snare never leaves the fight waiting on a trigger behind us.
  advance(at) {
    if (this.passed || this.escaped) return false;
    const swept = crosses(this.a, this.b, this.last, at);
    this.last.copy(at);
    if (!swept && at.x > this.a.x - 6) return false;
    this.passed = true;
    this.sprung = swept && this.armed;
    return true;
  }
  // Aim at a point farther up the curved route. The normal Titan motor
  // still controls acceleration, contacts, turning, knee wounds and throws.
  steer(at) {
    while (this.index > this.end) {
      this.toPoint(this.index, temp);
      if (temp.x < at.x - 2.8 && temp.distanceToSquared(at) > 21) break;
      this.index--;
    }
    this.toPoint(Math.max(this.end, this.index - 4), this.target);
    if ((at.x < 22 && at.distanceToSquared(this.post) < 700) || this.age > 45) this.escaped = true;
    return this.target;
  }
}

export function finderPose(out, anchor, who, seconds, incident = 0) {
  const a = seconds * (who ? 1.17 : 0.98) + who;
  const length = who ? 9.8 + Math.min(9, incident * 0.56) : 16.25;
  const x = Math.sin(a) * length * 0.093;
  const z = Math.cos(a * 0.84) * 0.61;
  return out.set(
    anchor.x + x,
    anchor.y - Math.sqrt(Math.max(0, length * length - x * x - z * z)),
    anchor.z + z,
  );
}

// Gravity before the spare line goes taut, followed by a powered vault.
// Reach the height of the bough before crossing its plane. Settle on
// its actual upper surface with zero terminal velocity.
export const vaultTime = 2.85;
export function reserveFlight(out, from, landing, clock) {
  const fall = 0.39,
    u = Math.min(1, Math.max(0, (clock - fall) / (vaultTime - fall)));
  const d = Math.min(fall, clock);
  const glide = u * u * (3 - 2 * u);
  out.lerpVectors(from, landing, glide);
  const k = 1 - u;
  out.y -= d * (3 + 10 * d) * (1 - glide);
  out.y -= (3 + 20 * fall) * (vaultTime - fall) * u * k * k;
  out.y += u * u * k * k * 16 * (0.53 * (landing.y - from.y) + 5.9);
  // Arc around the tip of the support limb before returning to the perch.
  const curl = 16 * u * u * k * k;
  if (landing.x < from.x) {
    out.x -= 3.75 * curl;
    out.z += 8.7 * curl;
  } else {
    out.x += 0.53 * curl;
    out.z += 4.9 * curl;
  }
  return out;
}

// Full credit for either an ambush or a clean interception. A missed
// wire is recoverable with a strong aerial chain and a fast finish.
export function forestRank(stats, found, stopped) {
  const air = Math.max(0, (stats.bestAir || 1) - 1);
  const score =
    found * 28 +
    (stopped ? 16 : 0) +
    Math.min(20, air * 7) +
    Math.min(15, (stats.bestCombo || 0) * 3) +
    Math.max(0, 14 - Math.max(0, stats.time - 72) * 0.23) -
    Math.min(20, Math.max(0, stats.time - 145) * 0.13) -
    Math.min(20, (stats.restarts || 0) * 6);
  return score >= 96 ? 'S' : score >= 79 ? 'A' : score >= 58 ? 'B' : 'C';
}
