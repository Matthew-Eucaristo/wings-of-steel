import { Vector3 } from 'three';
import { clearPassage } from '../physics/wingman.ts';
import { edgeRange } from './contact.ts';

const left = new Vector3(),
  right = new Vector3(),
  impact = new Vector3(),
  foot = new Vector3(),
  lateral = new Vector3();
const up = new Vector3(0, 1, 0);

// Keep the jobs distinct. Mira cuts a leg so the player can take the rear,
// Dax intercepts a throwing arm or breaks armour, Reno flies above the neck.
// No ally can finish an unmarked target or attack through a wall.
export function pickOpening(m, t, p, marked) {
  if (p.grabbedBy === t) return 'grip';
  if (marked && (t.hp <= 340 || t.legCut > 0)) return 'nape';
  if (m.idx === 1 && t.legCut <= 0 && t.type !== 'sprinter' && t.type !== 'crawler') return 'ankle';
  if (m.idx === 2 && t.state === 'throw' && t.armCut[1] <= 1.2) return 'arm';
  return 'nape';
}

export function trackOpening(m, t, part) {
  const to = m.strikePoint;
  m.side = 1;
  if (part === 'grip') {
    m.side = t.grabSide ? 1 : -1;
    return t.handPos(t.grabSide, to);
  }
  if (part === 'ankle') {
    t.ankles[0].getWorldPosition(left);
    t.ankles[1].getWorldPosition(right);
    // Commit to one ankle until the pass is over. Comparing distances
    // during every step makes the aim flick between crossing legs.
    if (m.legTarget !== t) {
      m.legTarget = t;
      m.legIndex = m.pos.distanceToSquared(left) < m.pos.distanceToSquared(right) ? 0 : 1;
    }
    m.side = m.legIndex ? 1 : -1;
    to.copy(m.legIndex ? right : left);
    to.y = Math.max(1.24, to.y + 0.18 * t.s);
    return to;
  }
  if (part === 'arm') return t.handPos(1, to);
  return to.copy(t.nape.c);
}

export function approachOpening(m, t, part, out) {
  const strike = trackOpening(m, t, part);
  const high = part === 'nape';
  const course = m.idx === 1 ? -1 : 1;
  const a = m.orbitPhase + 2.09 * m.idx;
  if (m.attackCD > 0.44 && part !== 'grip') {
    const distance = 11 + m.idx * 2.6;
    out.copy(t.nape.c);
    out.x += Math.cos(a) * distance;
    out.z += Math.sin(a) * distance;
    out.y = Math.max(4, out.y + (part === 'ankle' ? -1.2 : 3.1) + Math.sin(a * 1.4) * 2.84);
    return;
  }
  out.copy(strike);
  if (high) {
    const sin = Math.sin(t.heading),
      cos = Math.cos(t.heading);
    const dx = m.pos.x - strike.x,
      dz = m.pos.z - strike.z;
    const flank = dx * cos - dz * sin,
      front = dx * sin + dz * cos;
    // Pass outside the cheek before committing behind the head.
    if (front > 0.15 * t.s && Math.abs(flank) < 2.25 * t.s) {
      const side = (Math.abs(flank) > 0.4 ? Math.sign(flank) : course) * 3 * t.s;
      out.x += side * cos - sin * 1.15 * t.s;
      out.z -= side * sin + cos * 1.15 * t.s;
      out.y += 1.36;
    } else {
      out.x -= 0.94 * sin;
      out.z -= 0.94 * cos;
      out.y += 0.17;
    }
  } else if (part === 'ankle') {
    out.x += m.side * Math.cos(t.heading) * 0.61;
    out.z -= m.side * Math.sin(t.heading) * 0.61;
    out.y += 0.51;
  }
}
export function canConnect(col, m, t, part) {
  const at = m.strikePoint,
    d2 = at.distanceToSquared(m.pos);
  const r = part === 'grip' ? 2.86 : part === 'arm' || part === 'ankle' ? 2.31 : edgeRange(t.s) + 0.36;
  if (d2 > r * r) return false;
  if (part === 'nape') {
    const dot = (m.pos.x - at.x) * Math.sin(t.heading) + (m.pos.z - at.z) * Math.cos(t.heading);
    if (dot > 0.21 * t.s) return false;
  }
  return clearPassage(col, m.pos, at, 0.065);
}
export function windUp(m, t, part) {
  if (m.attackCD > 0.13 || m.slashT >= 0 || (m.contact.weight && Number.isFinite(m.contact.age))) return;
  if (m.strikePoint.distanceToSquared(m.pos) > 49) return;
  lateral.crossVectors(up, m.vel);
  m.slashSide = lateral.dot(foot.subVectors(m.strikePoint, m.pos)) < 0 ? -1 : 1;
  m.contact.start(m.strikePoint, m.slashSide, false);
  m.contact.approach(m.pos, { nape: { c: m.strikePoint }, s: t.s });
}

export function struckBy(col, m, t) {
  if (!t.alive || m.hitCd > 0) return false;
  const state = t.state;
  if (state !== 'swipe' && state !== 'slam' && state !== 'leap' && !t.lunge) return false;
  const threat = t.threatInfo();
  if (!threat?.active) return false;
  const s = t.s;
  if (threat.kind === 'swipe') {
    if (t.armCut[t.grabSide] > 1.2) return false;
    t.handPos(t.grabSide, impact);
    if (m.pos.distanceToSquared(impact) > (s * 1.71 + 0.66) ** 2) return false;
  } else if (threat.kind === 'slam') {
    const p = t.root.position;
    impact.set(p.x + Math.sin(t.heading) * 3.4 * s, p.y + 0.32, p.z + Math.cos(t.heading) * 3.4 * s);
    if (m.pos.y > p.y + 6.5 * s || m.pos.distanceToSquared(impact) > (s * 8.5) ** 2) return false;
  } else if (threat.kind === 'leap' || threat.kind === 'lunge') {
    t.chest.getWorldPosition(impact);
    if (m.pos.distanceToSquared(impact) > (2.1 * s + 1.25) ** 2) return false;
  } else return false;
  return clearPassage(col, m.pos, impact);
}
