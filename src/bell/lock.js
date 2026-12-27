import { Group, Vector3 } from 'three';
import { Capsule } from '../collision.js';
import { Escapement, LOCKS } from './siege.ts';
import { bladeAccess, clearLine } from '../physics/orbit.ts';

const facing = new Vector3(),
  from = new Vector3(),
  lead = new Vector3();
const solid = { surface: 'metal', part: 'nape' };

// A single physical seal is addressable by the blade, bolt, pistols and
// each hand's cable. Its reference follows the host joint in world space.
export class Seal extends Escapement {
  root = new Group();
  isBoss = true;
  type = 'bell';
  state = 'chase';
  speed = 0;
  height = 15;
  s = 2.67;
  armCut = [0, 0];
  nape = { c: new Vector3(), r: 2.67 };
  heading = Math.PI;
  invulnerable = false;
  remove = false;
  velocity = new Vector3();
  runner = this;
  cinders = { gone: () => true };
  constructor(ride, index) {
    super(index, ride.path.pressure);
    this.bell = ride;
    this.game = ride.game;
    this.lock = ride.machine.locks[index];
    this.neck = this.lock.box;
    const part = new Capsule(from, from, 1.8, { ...solid, owner: this });
    part.ja = this.neck;
    this.parts = [part];
    this.sync(0);
  }
  get label() {
    const id = this.bell.id,
      name = LOCKS[this.index];
    return id ? 'Benteng · ' + name.local : 'Bellwalker · ' + name.label;
  }
  get invocation() {
    const path = this.bell.path;
    if (!path.attack) return null;
    return { clock: path.clock, windup: path.windup, banner: this.bell.warning };
  }
  get status() {
    if (this.flying) return this.bell.id ? 'MAHKOTA TERBANG' : 'CROWN IN FLIGHT';
    if (this.armor) {
      const n = Math.ceil(this.ratio * 100);
      return (this.bell.id ? 'PASAK · ' : 'PIN · ') + n + '%';
    }
    return this.bell.id ? 'TERBUKA · SERANG DARI BELAKANG' : 'OPEN · STRIKE FROM BEHIND';
  }
  sync(dt) {
    const matrix = this.neck.matrixWorld;
    const p = this.nape.c;
    const body = this.parts[0];
    from.copy(p);
    p.setFromMatrixPosition(matrix);
    if (dt > 0)
      this.velocity
        .subVectors(p, from)
        .divideScalar(dt)
        .clampLength(0, this.flying ? 54 : 23);
    else this.velocity.setScalar(0);
    this.root.position.copy(p).y -= 6;
    facing.set(0, 0, 1).transformDirection(matrix);
    this.heading = this.root.rotation.y = Math.atan2(facing.x, facing.z);
    this.root.updateMatrixWorld();
    this.speed = facing.dot(this.velocity);
    // The contact radius stays just inside the reach of a committed cut.
    body.a.set(0, -0.37, 0).applyMatrix4(matrix);
    body.b.set(0, 0.37, 0).applyMatrix4(matrix);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const pylon = this.bell.machine;
    pylon.opening[this.index] = this.ratio;
  }
  haul(dt) {
    const g = this.game,
      p = g.player;
    let hands = 0;
    if (this.armor > 0 && g.input.action('reel')) {
      for (const h of p.hooks) {
        if (
          h.state === 'attached' &&
          h.owner === this &&
          !h.path.count &&
          clearLine(g.world.col, p.pos, this.nape.c)
        )
          hands++;
      }
    }
    const began = !this.pulling;
    if (this.reel(hands, dt)) {
      this.bell.path.pins++;
      this.bell.feedback(this, 'armor-break', this.maxArmor, this.nape.c, 'wire');
    } else if (this.pulling && began) {
      g.audio.samples?.play('founder', this.nape.c, 1.1, 1.29, 15.08, 0.95);
    }
  }
  hit(part, amount, point, dir, side = 0, opts = {}) {
    if (part !== 'nape') return { result: 'deflect', dealt: 0 };
    const result = this.strike(amount, opts, bladeAccess(this, this.game.player.pos));
    if (!this.alive) this.remove = true;
    return result;
  }
  lift() {
    return 0;
  }
  // Launch off a perfect sever above the head instead of into the clock.
  vault(p, v, speed) {
    if (this.index === 2) return false;
    const next = this.bell.machine.locks[this.index + 1].box.getWorldPosition(lead);
    if (this.index === 1) next.y += 5;
    lead.sub(p).setY(0).normalize();
    const boost = Math.min(42, Math.max(24, speed));
    const exit = from.copy(p).addScaledVector(lead, boost * 0.41);
    exit.y += 7.86;
    if (!clearLine(this.game.world.col, p, exit)) return false;
    v.copy(lead).multiplyScalar(boost).y = 24.1;
    return true;
  }
  stagger() {
    this.bell.path.interrupt();
  }
  threatInfo() {
    return null;
  }
  update() {}
  selectDetail() {}
  dispose() {}
}
