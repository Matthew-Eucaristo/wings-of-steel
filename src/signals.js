import { School } from './sail/school.js';
import { fittings, eyelets, findEye } from './campaign/climb.js';
import { ui } from './locale/interface.js';
import { objective } from './locale/mission.js';
// The beacons belong to the aqueduct campaign. They have no update or draw
// cost in other missions. A pass across the roof is enough, even if the player
// has sufficient speed to cross the entire capture volume in one frame.
import * as THREE from 'three';
import { SIGNAL_ROOFS } from './field.js';
import { closestPointOnSegment } from './util.js';
import { Masonry } from './district.js';

const UP = new THREE.Vector3(0, 1, 0);
const crossing = new THREE.Vector3();
const contact = new THREE.Vector3();
const pulse = new THREE.Color();
// The ledge can be climbed diagonally, a little outside the tower corner.
const radius = 12.25;
export const towerNames = ['West', 'East', 'North'];
const captions = ['first', 'second', 'last'];

export class BeaconRun {
  constructor() {
    this.points = SIGNAL_ROOFS.map(([x, z, h]) => new THREE.Vector3(x, h + 6, z));
    this.last = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.lit = 0;
    this.tracking = false;
    this.wave = 0;
  }
  get done() {
    return this.lit === this.points.length;
  }
  get relay() {
    // The three wheels in one continuous glide form an optional shortcut.
    // It activates the east beacon early, never the enemy wave or the reward.
    return this.wave === 1 && this.lit === 1 && this.school?.canopy.open && this.school.trial.chain === 3;
  }
  get goal() {
    return this.wave > this.lit || this.relay ? this.points[this.lit] : null;
  }
  get name() {
    return towerNames[this.lit];
  }
  get objective() {
    const count = this.lit + ' / ' + this.points.length;
    if (this.done) return count + ' lit · Clear the bridge.';
    if (this.lit >= this.wave && this.wave > 0) return count + ' lit · Hold off the Titans.';
    return count + ' lit · Fly over the ' + this.name + ' tower to signal the refugees.';
  }
  get pending() {
    return this.lit < this.wave;
  }
  advance(pos) {
    const target = this.goal;
    if (!target) {
      this.tracking = false;
      return false;
    }
    if (!this.tracking) this.last.copy(pos);
    // Clip the flight segment to the air above the roof. Reaching the upper
    // wall from below cannot light a beacon through the stone deck.
    const floor = target.y - 6;
    const wasBelow = this.last.y < floor,
      below = pos.y < floor;
    if (!wasBelow || !below) {
      let a = this.last,
        b = pos;
      if (wasBelow !== below) {
        crossing.copy(this.last).lerp(pos, (floor - this.last.y) / (pos.y - this.last.y));
        if (below) b = crossing;
        else a = crossing;
      }
      closestPointOnSegment(target, a, b, contact);
      if (contact.distanceToSquared(target) <= radius * radius) {
        this.lit++;
        this.tracking = false;
        return true;
      }
    }
    this.last.copy(pos);
    this.tracking = true;
    return false;
  }
}

function towerFrame() {
  const pieces = new Masonry();
  const gold = 0xdb9b44,
    iron = 0x3c3731,
    rust = 0x9a3e26;
  for (let i = 0; i < 8; i++) {
    pieces.basis(0, 0, (i * Math.PI) / 4);
    pieces.box(0, 0.15, 1.28, 1.23, 0.3, 0.74, iron);
    pieces.box(0, 0.32, 1.55, 1.37, 0.11, 0.16, gold);
    pieces.box(0, 0.89, 1.19, 0.21, 1.33, 0.26, iron, -0.38);
    pieces.box(0, 1.55, 0.9, 0.88, 0.18, 0.45, gold);
    pieces.box(0, 1.94, 1.04, 0.83, 0.75, 0.14, rust, 0.4);
    pieces.box(0, 2.39, 1.24, 1.11, 0.18, 0.22, gold);
    pieces.box(0, 2.68, 1.34, 0.19, 0.84, 0.19, iron, 0.27);
    pieces.box(0, 3.09, 1.45, 0.19, 0.19, 0.19, gold, 0.27, Math.PI / 4);
    pieces.box(0, 0.066, 4.4, 0.24, 0.13, 2.6, gold);
    pieces.box(0, 0.066, 5.98, 0.46, 0.13, 0.46, gold, 0, 0);
  }
  return pieces.geometry();
}

function aura() {
  return new THREE.ShaderMaterial({
    uniforms: { hue: { value: new THREE.Color(0xffb34d) }, clock: { value: 0 } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform vec3 hue;
      uniform float clock;
      varying vec2 v;
      void main(){
        float falloff=(1.-v.y)*(1.-v.y);
        float ray=pow(.5+.5*sin(6.283185*(v.x*11.+.12*clock+1.4*v.y)),4.);
        float band=pow(fract(v.y*2.-clock*.46),22.);
        gl_FragColor=vec4(hue*(.23+ray*.67+band*.6),falloff*.67);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

export class SignalTowers extends BeaconRun {
  constructor(scene) {
    super();
    const group = (this.group = new THREE.Group());
    group.name = 'The light we owe';
    this.school = new School(this);
    const frame = towerFrame();
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.68 });
    const band = new THREE.TorusGeometry(7.45, 0.085, 6, 72);
    const column = new THREE.CylinderGeometry(3, 0.85, 37, 24, 1, true);
    const core = new THREE.OctahedronGeometry(1.17, 1);
    const rack = fittings();
    this.lamps = this.points.map((pos, i) => {
      const mount = new THREE.Group();
      group.add(mount);
      mount.position.copy(pos).y -= 6;
      const basket = new THREE.Mesh(frame, metal);
      basket.castShadow = basket.receiveShadow = true;
      const beam = new THREE.Mesh(column, aura());
      beam.position.y = 20.5;
      const bright = new THREE.MeshBasicMaterial({ color: 0xffc963, toneMapped: false });
      const lamp = new THREE.Mesh(core, bright);
      lamp.position.y = 3.74;
      const marker = new THREE.Mesh(band, bright);
      marker.rotation.x = -Math.PI / 2;
      mount.add(basket, beam, lamp, marker, i ? rack.clone() : rack);
      return { beam, lamp, marker, eyes: eyelets(pos) };
    });
    scene.add(group);
    this.updateLights(0);
  }
  anchor(pos, from, camera, forward, right, side, col) {
    const row = this.lamps[this.lit];
    if (!row || !this.pending) return null;
    return findEye(row.eyes, pos, from, camera, forward, right, side, col);
  }

  updateLights(t) {
    for (let i = 0; i < this.lamps.length; i++) {
      const { beam, lamp, marker } = this.lamps[i];
      const lit = i < this.lit;
      const ready = i === this.lit && (i < Math.max(1, this.wave) || this.relay);
      beam.visible = lit || ready;
      lamp.visible = lit || ready;
      marker.visible = ready;
      if (!beam.visible) continue;
      const blink = 0.5 + 0.5 * Math.sin(t * 3.3);
      if (lit) pulse.setRGB(0.32, 1.76, 1.24);
      else pulse.setRGB(2.5, 0.99 + 0.34 * blink, 0.135);
      lamp.material.color.copy(pulse);
      lamp.rotation.y = t * 1.38;
      lamp.scale.set(1, 1.3 + blink * 0.4, 1);
      marker.position.y = 3.35 + blink * 2.1;
      marker.scale.setScalar(1 + blink * 0.11);
      beam.material.uniforms.hue.value.copy(pulse);
      beam.material.uniforms.clock.value = t;
    }
  }
  update(g) {
    this.updateLights(g.elapsed);
    const p = g.player;
    if ((!this.pending && !this.relay) || p.dead || p.grabbedBy || !g.story.allowWaves()) {
      this.tracking = false;
      return;
    }
    const bonus = this.relay;
    if (!this.advance(p.pos)) return;
    if (bonus) this.school.shortcut = true;
    const i = this.lit - 1;
    const pos = this.points[i];
    this.school?.tower();
    p.gas = 100;
    p.gasReload = 0;
    p.treat?.();
    p.gasCylinders = Math.min(p.maxCylinders, p.gasCylinders + 1);
    p.spears = Math.min(p.maxSpears, p.spears + 1);
    if (p.combatStyle === 'pistols') p.pistols.reserveMags = Math.min(8, p.pistols.reserveMags + 2);
    else p.bladeSets = Math.min(p.classDef.blades, p.bladeSets + 1);
    let down = 0;
    for (const enemy of g.titans) {
      if (!enemy.alive || enemy.state === 'emerge') continue;
      const at = enemy.root.position;
      if ((at.x - pos.x) ** 2 + (at.z - pos.z) ** 2 > 92 * 92) continue;
      enemy.stagger(enemy.isBoss ? 2.5 : 5.5);
      down++;
    }
    g.vfx.impactRing(pos, UP, 14, 0xffbd4e, 0.54);
    g.vfx.impactRing(pos, UP, 92, 0x4cfbc9, 1.32);
    g.vfx.sparks(pos, 36);
    g.audio.samples?.play('bell', null, 2.3);
    g.audio.dialogue?.say(captions[i], true);
    g.hud.toast(
      g.prefs?.language === 'id'
        ? 'MENARA ' +
            ui(g, towerNames[i]).toUpperCase() +
            ' MENYALA<br><span style="font-size:17px">Bekal terisi' +
            (down ? ' · ' + down + ' terhuyung' : '') +
            '</span>'
        : towerNames[i].toUpperCase() +
            ' LIT<br><span style="font-size:17px">Resupplied' +
            (down ? ' · ' + down + ' staggered' : '') +
            '</span>',
      2.3,
    );
    document.getElementById('obj').textContent = objective(g, this);
  }
}
