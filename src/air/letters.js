import * as T from 'three';
import { PlayerModel } from '../playerModel.js';
import { lines } from '../dialogue.js';
import { aviator } from './aviator.js';
import { jaw } from './mouth.js';

const v = (...a) => new T.Vector3(...a);
const { clamp, smootherstep, damp } = T.MathUtils;
const north = new T.Quaternion(),
  aim = v(),
  pos = v();
const intro = ['seats', 'sack', 'borrow'],
  ending = ['address', 'dearMa', 'nextTrain'];
const headings = [
  'VII  ·  THE LAST POST',
  'ASTER AIRYARD',
  'RHEA  ·  PILOT OF THE ORIEL',
  'ONE LETTER LEFT',
  'DEAR MA',
  'HOME',
];
const caption = (keys, origin) => {
  const names = keys === intro ? 0 : 3;
  return keys.map((key, i) => {
    const { start, duration } = lines.get(key);
    return [start - origin, start + duration - origin, headings[i + names], key];
  });
};

// The same postal mark appears on the cargo, the ribbon and the letter
// the instructor opens. Ink stays sharp at both cutscene shot distances.
export function stationery(open) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 672;
  const x = c.getContext('2d');
  const paper = x.createLinearGradient(0, 0, 940, 682);
  paper.addColorStop(0, '#efdfba');
  paper.addColorStop(0.51, '#fff6dd');
  paper.addColorStop(1, '#dab884');
  x.fillStyle = paper;
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 11500; i++) {
    x.fillStyle = i % 3 ? '#8d67320c' : '#54311410';
    x.fillRect((i * 1717.4723) % 1024, (i * 439.33) % 672, 2 + (i % 10), 1 + (i % 2));
  }
  x.lineWidth = 4;
  x.strokeStyle = '#936432';
  x.strokeRect(22, 22, 980, 628);
  x.lineWidth = 1.9;
  x.strokeRect(32, 32, 960, 608);
  x.fillStyle = '#754127';
  x.font = 'bold 25px Georgia, serif';
  x.fillText('H A L V A R D     /     A S T E R', 76, 89);
  x.strokeStyle = '#89321b';
  x.lineWidth = 6;
  x.save();
  x.translate(843, 131);
  x.rotate(-0.26);
  for (const r of [80, 66]) {
    x.beginPath();
    x.arc(0, 0, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.fillStyle = '#922c20';
  x.font = 'bold 31px Georgia,serif';
  x.fillText('XVII', -38, -4);
  x.font = 'bold 19px Georgia,serif';
  x.fillText('P O S T', -34, 28);
  for (let i = 0; i < 3; i++) {
    x.beginPath();
    x.moveTo(-62, -10 + i * 14);
    x.bezierCurveTo(-120, 31 + i * 14, -175, -52 + i * 14, -226, -16 + i * 14);
    x.stroke();
  }
  x.restore();
  x.font = 'italic 76px cursive,serif';
  x.fillStyle = '#233044';
  if (open) {
    x.fillText('Dear Ma,', 87, 239);
    x.font = 'italic 65px Georgia,serif';
    x.fillText('I saved you a seat', 155, 372);
    x.fillText('on the train.', 106, 472);
    x.strokeStyle = '#233044';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(572, 562);
    x.bezierCurveTo(600, 550, 661, 475, 618, 533);
    x.bezierCurveTo(552, 612, 709, 583, 756, 532);
    x.bezierCurveTo(765, 516, 641, 606, 870, 544);
    x.stroke();
  } else {
    x.font = 'italic 72px Georgia, serif';
    x.fillText('Rhea', 164, 322);
    x.font = 'italic 56px Georgia, serif';
    x.fillText('Aboard the Oriel', 196, 423);
    x.fillText('Aster Airyard', 218, 506);
    for (const y of [337, 441, 522]) {
      x.fillStyle = '#7136007c';
      x.fillRect(138, y, 648, 2);
    }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return new T.MeshStandardMaterial({ map: t, roughness: 0.91, side: T.DoubleSide });
}

export class Letters {
  constructor(g) {
    this.g = g;
    this.actor = new PlayerModel(g.scene, {
      hairStyle: 'bun',
      hairColor: '#cfd6de',
      scarfColor: '#d8a848',
      skinTone: '#e4bca0',
      jacketColor: '#596570',
      eyeColor: '#4c7e58',
      rigFinish: 'brasswing',
      capeStyle: 'royal',
      expression: 'confident',
      accessory: 'none',
      pantsTheme: 'charcoal',
    });
    this.costume = aviator(this.actor);
    this.actor.setVisible(false);
    this.rest = { showcase: true, vel: v(0.5, 0, -3.2), blade: 0, spears: 0 };
    this.note = new T.Mesh(new T.PlaneGeometry(0.34, 0.224), stationery(true));
    this.note.material.side = T.FrontSide;
    this.note.material.color.setScalar(0.68);
    const cover = new T.Mesh(this.note.geometry, stationery(false));
    cover.rotation.y = Math.PI;
    cover.material.side = T.FrontSide;
    this.note.add(cover);
    this.note.visible = false;
    this.actor.root.add(this.note);
    this.lip = new T.Mesh(new T.SphereGeometry(0.014, 12, 7), new T.MeshBasicMaterial({ color: '#50232c' }));
    this.lip.position.copy(this.actor.mouthMesh.position);
    this.lip.position.z += 0.0006;
    this.actor.mouthMesh.parent.add(this.lip);
  }
  begin(end) {
    const g = this.g,
      r = g.engineers.dispatch;
    this.end = end;
    this.offset = end ? 56 : 0;
    this.caps = caption(end ? ending : intro, this.offset);
    this.cuts = end ? [4.81, 10.23] : [4.23, 8.84];
    this.duration = end ? 14.83 : 13.56;
    this.ship = r.ship;
    this.actor.setVisible(true);
    this.actor.resetPose();
    this.actor.animTime = 0;
    this.actor.root.visible = true;
    this.actor.head.visible = true;
    this.note.visible = end;
    this.note.rotation.order = 'YXZ';
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    g.started = false;
    g.player.pos.copy(this.ship.deck);
    g.player.pos.y += 0.92;
    g.player.vel.setScalar(0);
    g.player.model.setVisible(false);
    this.gaze = this.open = 0;
    this.pose(0, 0.08);
  }
  stop() {
    this.actor.setVisible(false);
    this.note.visible = false;
    this.g.player.model.setVisible(true);
  }
  pose(t, dt) {
    const a = this.actor,
      p = this.ship.deck;
    const read = this.end;
    const local = read ? t + 56 : t;
    const looking = read ? 1 - smootherstep(t, 9.55, 12) : 1 - smootherstep(t, 7.3, 10.7);
    this.gaze = damp(this.gaze, looking, 5, dt);
    this.open = damp(this.open, jaw(local), 32, dt);
    pos.copy(p);
    pos.x += 1.69;
    pos.y += 0.953;
    pos.z -= 10.99;
    a.update(dt, pos, north, this.rest);
    a.spine.rotation.x = 0.13 * this.gaze + 0.05;
    a.head.rotation.y = -0.24 * this.gaze - 0.184 + 0.058 * Math.sin(t * 1.3);
    a.head.rotation.x = 0.37 * this.gaze - 0.089 + 0.022 * Math.cos(t * 2.71);
    a.head.rotation.z = 0.061 * Math.sin(0.88 * t) + 0.048 * (1 - this.gaze);
    const smile = read ? smootherstep(t, 9, 12.2) : 0;
    this.costume(t, this.gaze, smile);
    a.mouthMesh.scale.set(0.78 + 0.18 * smile + 0.19 * this.open, 1 + 0.8 * this.open + 1.8 * smile, 1);
    a.mouthMesh.rotation.x = 0.17 * smile;
    this.lip.scale.set(0.67 + 0.25 * this.open, 0.065 + 0.39 * this.open, 0.083);
    this.lip.visible = this.open > 0.12;
    const blink =
      (1 - Math.pow(Math.max(0, Math.cos(1.87 * t - 0.82)), 260) * 0.94) *
      (1 - 0.22 * smile - 0.11 * this.gaze);
    for (const eye of a.lids) eye.scale.y = blink;
    const lifted = read ? smootherstep(t, -0.14, 1.6) - 0.68 * smootherstep(t, 9.34, 11.24) : 0;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      a.blades[i].visible = false;
      a.firearms[i].visible = false;
      a.sh[i].rotation.set(
        read ? -0.78 - 0.36 * lifted : -0.11 - 0.12 * this.gaze,
        0.09 * side,
        side * (read ? -0.04 : 0.19),
      );
      a.el[i].rotation.set(read ? -1.35 : -0.34 - 0.18 * this.gaze, side * 0.09, 0.02 * side);
      a.hand[i].rotation.set(-0.16, 0.18 * side, 0.04);
    }
    a.root.updateMatrixWorld(true);
    if (read) {
      const left = a.hand[0].getWorldPosition(aim);
      const grip = a.hand[1].getWorldPosition(pos);
      this.note.position.copy(left).lerp(grip, 0.5);
      a.root.worldToLocal(this.note.position);
      this.note.position.y += 0.027;
      this.note.position.z += 0.022;
      this.note.rotation.set(-0.95 + 0.22 * lifted, Math.PI + 0.073, 0.045);
      this.note.scale.x = clamp(left.distanceTo(grip) / 0.34, 1, 1.5);
    }
    this.ship.prop.rotation.z += dt * 8;
  }
  camera(cam, t) {
    const g = this.g;
    const ship = this.ship.root.position;
    const shot = (x, y, z, u, h, w, fov) => {
      cam.position.set(x, y, z).add(ship);
      cam.lookAt(aim.set(u, h, w).add(ship));
      g.cam.fovOverride = fov;
    };
    if (!this.end) {
      if (t < 4.23) {
        const a = smootherstep(t, 0, 4.23);
        shot(68 - 25 * a, 36 - 10 * a, -58 + 37 * a, 6, 4, -2, 58);
      } else if (t < 8.84) {
        const a = smootherstep(t, 4.23, 8.84);
        shot(-1.55 + 0.96 * a, 18.32 - 0.19 * a, -5.96 - 0.15 * a, -0.23, 17.01, -6.64, 41);
      } else {
        const a = smootherstep(t, 8.84, 13.6);
        shot(0.23 + 0.99 * a, 17.3 + 0.088 * a, -3.35 - 0.65 * a, 1.62, 17.02, -5, 39);
      }
    } else if (t < 4.81) {
      const a = smootherstep(t, 0, 4.81);
      shot(2.93 - 0.47 * a, 17.23 + 0.09 * a, -3.34 - 0.37 * a, 1.68, 16.97, -4.92, 41);
    } else if (t < 10.23) {
      const a = smootherstep(t, 4.81, 10.23);
      const target = this.note.getWorldPosition(aim);
      cam.position.copy(target).add(pos.set(-0.284 + 0.056 * a, 0.5, -0.383 + 0.061 * a));
      target.y -= 0.046;
      cam.lookAt(target);
      g.cam.fovOverride = 42;
    } else {
      const a = smootherstep(t, 10.23, 14.84);
      shot(1.16 + 0.34 * a, 17.24 + 0.063 * a, -4.09 - 0.21 * a, 1.68, 17.067, -4.97, 42 + 0.96 * a);
    }
  }
}
