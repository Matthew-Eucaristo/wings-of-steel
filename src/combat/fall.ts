import { MathUtils, Object3D, Vector3 } from 'three';
import { blockAt } from '../ramparts.js';
import { exposed } from './ballistics.ts';
import { closestPointOnSegment } from '../util.js';

const clamp = MathUtils.clamp;
const normal = new Vector3(),
  contact = new Vector3(),
  delta = new Vector3(),
  scratch = new Vector3();
const closest = new Vector3(),
  push = new Vector3(),
  inward = new Vector3(),
  start = new Vector3();
const nearby = [];
const priority = new Set(['torso', 'head', 'leg', 'ankle']);
type Sample = {
  bone: Object3D;
  y: number;
  radius: number;
  mass: number;
  previous: Vector3;
  position: Vector3;
  side: number;
};

// A latched charge gives the struck body the projectile's impulse. Bystanders
// fall radially away from the blast, including when several die in one frame.
export function blastDirection(
  root: Vector3,
  blast: Vector3,
  incoming: Vector3 | null,
  direct: boolean,
  out: Vector3,
) {
  out.set(root.x - blast.x, 0, root.z - blast.z);
  if (incoming && (direct || out.lengthSq() < 0.04) && Math.hypot(incoming.x, incoming.z) > 0.001)
    out.set(incoming.x, 0, incoming.z);
  return out.normalize();
}

function jointLocation(q: Sample, out: Vector3) {
  return out.set(0, q.y, 0).applyMatrix4(q.bone.matrixWorld);
}

// Contact envelopes in the animated rig, in metres. Only a new death creates
// these buffers. Destroyed panels leave the grid before the next sample.
export class FallContacts {
  samples: Sample[] = [];
  hit = new Set();
  direction: Vector3;
  interrupted = new Set();
  braced = false;
  support = 0;
  constructor(t: any) {
    t.root.updateMatrixWorld(true);
    this.direction = new Vector3(Math.sin(t.fallDir), 0, Math.cos(t.fallDir));
    const add = (bone: Object3D, y: number, radius: number, mass: number, side = -1) => {
      const q = { bone, y, radius: radius * t.s, mass, side, previous: new Vector3(), position: new Vector3() };
      jointLocation(q, q.previous);
      this.samples.push(q);
    };
    add(t.head, 0.47 * t.prop.head, 0.84 * t.prop.head, 1.08);
    add(t.chest, -0.32, 1.08 * t.prop.girth, 1.18);
    add(t.spine, 1.05, 0.86 * t.prop.girth, 0.96);
    add(t.hips, 0, 0.91 * t.prop.girth, 0.89);
    for (let i = 0; i < 2; i++) {
      add(t.knees[i], 0, 0.42, 0.52);
      add(t.shoulders[i], -0.2, 0.6, 0.69);
      add(t.elbows[i], 0, 0.39, 0.45);
      if (t.armCut[i] <= 1.2) add(t.wrists[i], -0.4, 0.34, 0.31, i);
    }
  }
  private topple(t: any, q: Sample, speed: number) {
    const g = t.game;
    if (speed < 4 || !g.titans || g.mode === 'network' || q.mass < 0.8) return;
    for (const other of g.titans) {
      if (
        other === t ||
        !other.alive ||
        other.huntId != null ||
        other.exercise ||
        other.awaitDuel ||
        other.state === 'emerge' ||
        other.leapAir ||
        this.interrupted.has(other)
      )
        continue;
      const range = other.height + q.radius;
      if (q.position.distanceToSquared(other.root.position) > range * range) continue;
      for (const part of other.parts) {
        if (!priority.has(part.part)) continue;
        closestPointOnSegment(q.position, part.a, part.b, closest);
        if (closest.distanceToSquared(q.position) > (part.r + q.radius) ** 2) continue;
        if (!exposed(g.world.col, q.previous, closest) || !exposed(g.world.col, q.position, closest)) continue;
        const resistance = other.isBoss ? 0.6 : other.type === 'tank' ? 0.78 : 1;
        const seconds = clamp(1.6 + 0.032 * speed + (0.4 * t.s) / other.s, 2.15, 3.7) * resistance;
        other.guardT = 0;
        other.stagger(seconds);
        this.interrupted.add(other);
        g.onTopple?.(t, other, closest, seconds);
        break;
      }
    }
  }
  step(t: any, dt: number) {
    if (!(dt > 0)) return;
    const g = t.game,
      w = g.world;
    const rd = t.ragdoll;
    let depth = 0;
    // Start the next query just below the previous support plane. Testing
    // upright decks from inside would otherwise choose a side face.
    let floor = 0;
    this.support = Math.max(0, this.support - 8 * dt);
    t.body.position.y += this.support;
    push.setScalar(0);
    t.root.updateMatrixWorld(true);
    for (const q of this.samples) {
      if (q.side >= 0 && t.armCut[q.side] > 1.2) continue;
      jointLocation(q, q.position);
      delta.subVectors(q.position, q.previous);
      const travel = delta.length(),
        speed = travel / dt;
      const n = clamp(Math.ceil(travel / (q.radius * 0.77)), 1, 12);
      // The spatial grid is 40 m. Only static colliders are in these buckets.
      let blocked = false;
      w.col.nearby(q.position, nearby);
      for (const c of nearby) {
        if (c.house?.dead || c.rampart?.dead) continue;
        let penetration = 0;
        for (let i = 1; i <= n; i++) {
          scratch.lerpVectors(q.previous, q.position, i / n);
          penetration = c.sphere(scratch, q.radius, normal);
          if (penetration > 0) break;
        }
        if (penetration <= 0) continue;
        const approach = -normal.dot(delta) / dt;
        const owner = c.house || c.rampart;
        if (owner && !this.hit.has(owner) && approach >= 1.4 && !t.landed && g.mode !== 'network') {
          // A grazing arm can scar a facade. A direct hit from the core
          // transfers the rest of the weight only once, regardless of dt.
          contact.copy(scratch).addScaledVector(normal, penetration - q.radius);
          const hp = (52 + Math.min(39, approach) * 6.2) * q.mass * (0.6 + 0.38 * t.s);
          const previous = this.hitStrength.get(owner) || 0;
          if (hp > previous + 12) {
            this.hitStrength.set(owner, hp);
            const damage = hp - previous;
            if (q.mass >= 0.8 || hp >= owner.hp) this.hit.add(owner);
            if (c.house) w.damageHouse(owner, contact, this.direction, damage);
            else w.ramparts.strike(blockAt(c, contact), contact, damage * 0.85);
            if (owner.dead) continue;
          }
        }
        // A solid tower, pier or trunk can redirect the centre of mass.
        // Do not drag a whole body sideways on a loose finger or elbow.
        if (q.mass < 0.61 || (!owner && c.kind === 'cyl' && c.r < 0.55)) continue;
        penetration = c.sphere(q.position, q.radius, normal);
        if (!(penetration > 0)) continue;
        if (penetration > q.radius * 0.85) blocked = true;
        if (normal.y > 0.68) {
          floor = Math.max(floor, penetration / normal.y);
          continue;
        }
        const side = Math.hypot(normal.x, normal.z);
        if (side < 0.15 || penetration / side <= depth) continue;
        depth = penetration / side;
        push.set(normal.x / side, 0, normal.z / side);
        if (approach > 5 && !this.braced && !t.landed) {
          this.braced = true;
          contact.copy(q.position).addScaledVector(normal, penetration - q.radius);
          g.onBrace?.(t, contact);
          rd.angularSpeed *= 0.83;
        }
      }
      if (!blocked && !t.landed) this.topple(t, q, speed);
    }
    const movement = Math.min(depth, dt * t.s * 24);
    if (depth > 0) {
      const towards = push.dot(rd.hipVel);
      if (towards < 0) rd.hipVel.addScaledVector(push, -1.06 * towards);
      t.root.position.addScaledVector(push, movement);
    }
    this.support += floor;
    rd.restHeight += this.support;
    t.body.position.y += floor;
    // Include separation in the next origin. It is not an impact impulse.
    for (const q of this.samples) {
      q.previous.copy(q.position).addScaledVector(push, movement);
      q.previous.y += floor;
    }
  }
  private hitStrength = new Map<object, number>();
}

// The shock travels out from the fallen body. Trace the closest point on its
// centreline so standing behind intact cover also protects against the shove.
export function landingForce(
  col: any,
  feet: Vector3,
  head: Vector3,
  player: Vector3,
  scale: number,
  out: Vector3,
) {
  out.set(0, 0, 0);
  if (player.y > 4.5 * scale) return 0;
  start.copy(feet).setY(0.45);
  inward.copy(head).setY(0.45);
  scratch.copy(player).setY(0.45);
  closestPointOnSegment(scratch, start, inward, closest);
  const d = closest.distanceTo(scratch);
  if (d >= scale * 2.65 || !exposed(col, closest, player)) return 0;
  out
    .subVectors(scratch, closest)
    .setY(0.78 * scale)
    .normalize();
  return (1 - d / (scale * 2.65)) ** 0.58 * 15;
}
