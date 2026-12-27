import { Vector3 } from 'three';

type Moving = { pos: Vector3; vel: Vector3 };
type Incoming = Moving & { r: number; returned: boolean };
type Fighter = Moving & {
  dead: boolean;
  combatStyle: string;
  grabbedBy: unknown;
  blade: number;
  slashT: number;
};

const offset = new Vector3();
const relative = new Vector3();
const gravity = 18;
export const COUNTER = Object.freeze({ reach: 4.1, arc: 0.33, start: 0.035, end: 0.55, speed: 74 });

/** Seconds until closest approach, or Infinity if the rock will miss.
 * Include gravity, and take the player's existing motion into account.
 */
export function approach(rock: Incoming, player: Moving) {
  if (rock.returned) return Infinity;
  relative.subVectors(rock.vel, player.vel);
  offset.subVectors(rock.pos, player.pos);
  const closing = -offset.dot(relative);
  if (closing <= 0) return Infinity;
  const t = closing / Math.max(1, relative.lengthSq());
  if (t > 1.05) return Infinity;
  offset.addScaledVector(relative, t);
  offset.y -= gravity * t * t * 0.5;
  return offset.lengthSq() < (rock.r + 3.1) ** 2 ? t : Infinity;
}

export function canCounter(player: Fighter, rock: Incoming, forward: Vector3) {
  if (
    player.dead ||
    player.grabbedBy ||
    player.combatStyle === 'pistols' ||
    player.blade <= 0 ||
    rock.returned
  )
    return false;
  offset.subVectors(rock.pos, player.pos);
  const d = offset.length();
  return (
    d > 0 &&
    d <= rock.r + COUNTER.reach &&
    forward.dot(offset) > d * COUNTER.arc &&
    offset.dot(relative.subVectors(rock.vel, player.vel)) < 0 &&
    player.slashT >= COUNTER.start &&
    player.slashT <= COUNTER.end
  );
}

/** Aim the return at the thrower's last visible weak point, or along the
 * reticle when the player has chosen a different direction. No homing.
 */
export function reflect(rock: Incoming, forward: Vector3, target?: Vector3, velocity?: Vector3) {
  rock.returned = true;
  if (target) {
    offset.subVectors(target, rock.pos);
    const d = offset.length();
    if (d > 0 && offset.dot(forward) > d * 0.53) {
      // Lead fast moving decks at the instant of contact. The projectile
      // never steers afterwards, even if the target reverses direction.
      let time = d / COUNTER.speed;
      for (let i = 0; i < 4; i++) {
        offset.subVectors(target, rock.pos);
        if (velocity) offset.addScaledVector(velocity, time);
        offset.y += 0.5 * gravity * time * time;
        time = offset.length() / COUNTER.speed;
      }
      rock.vel.copy(offset).normalize().multiplyScalar(COUNTER.speed);
      return;
    }
  }
  rock.vel.copy(forward).multiplyScalar(COUNTER.speed);
}
