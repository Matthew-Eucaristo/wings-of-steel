import { stationery } from './letters.js';
import * as THREE from 'three';
import { buildAirship } from '../airship.js';
import { boxPlanes, Convex } from '../collision.js';
import { FLIGHT as F } from './route.ts';

const brass = '#d7a044',
  edge = '#f1d798',
  wood = '#934c2d',
  lacquer = '#992b2b',
  steel = '#303543',
  blue = '#244052';
const v = (...p) => new THREE.Vector3(...p);

// The post runner sails high above the moored ships. Her fittings are
// batched once, and all the solids share the frame used by the launchers.
export class Packet {
  constructor(yard) {
    const { world, batch } = yard;
    this.col = world.col;
    this.root = new THREE.Group();
    this.root.name = 'Post runner • Oriel';
    this.root.visible = false;
    yard.group.add(this.root);
    this.solids = [];
    const register = (c) => {
      c.local = c.c.clone();
      this.solids.push(c);
      return c;
    };
    this.prop = buildAirship(world, this.root, batch, [0, 0, 0, 0, F.scale, '#0f4658'], register);
    const b = batch(this.root),
      box = b.box;
    const body = (x, y, z, w, h, d, surface = 'wood') =>
      register(
        new Convex(v(x, y, z), 0, boxPlanes(w / 2, h / 2, d / 2), Math.hypot(w, h, d) * 0.51, { surface }),
      );
    const Y = F.deckHeight,
      z = F.deckCentre;
    // Continuous flight deck, with two open sides for takeoffs.
    body(0, Y - 0.53, z, 10.4, 1.06, 30);
    box(0, Y - 0.63, z, 10.4, 0.72, 30, steel, 'metal');
    for (let i = 0; i < 22; i++) {
      const x = (i - 10.5) * 0.463;
      let cursor = -8.99;
      for (let j = 0; j < 4; j++) {
        const end = j === 3 ? 20.99 : -1.25 + j * 7.5 + Math.sin(i * 47.1 + j) * 1.38;
        const tint = new THREE.Color(wood).multiplyScalar(
          0.79 + 0.33 * (0.5 + 0.5 * Math.sin(i * 6.81 + j * 67.1)),
        );
        box(x, Y - 0.14, (cursor + end) / 2, 0.45, 0.275, end - cursor - 0.024, tint);
        cursor = end;
      }
    }
    for (const k of [-1, 1]) {
      box(5.14 * k, Y - 0.18, z, 0.22, 0.4, 30.1, brass, 'metal');
      box(4.65 * k, Y + 0.014, z, 0.094, 0.022, 29.9, edge);
      for (let i = -8; i <= 20; i += 2) {
        box(4.89 * k, Y + 0.025, i, 0.27, 0.054, 0.87, i % 4 === 0 ? '#fca66a' : '#fdde91', 'light');
        if (i % 6 === 0) b.bar([k * 5, Y - 0.48, i], [k * 6, Y - 2.7, i], 0.18, brass, 'metal');
      }
      for (let i = 0; i < 3; i++)
        b.bar([k * 0.13, Y + 0.037, 11 + i * 2.55], [k * 2.8, Y + 0.034, 9 + i * 2.55], 0.057, edge);
      for (const i of [-8.8, -4.4, 19, 20.7]) {
        box(k * 5.08, Y + 0.52, i, 0.13, 1.04, 0.13, steel, 'metal');
        box(k * 5.08, Y + 1.08, i, 0.18, 0.15, 0.18, brass, 'metal');
      }
      for (const i of [-8.8, -4.4]) {
        const arm = [k * 22, Y + 3.6, i];
        b.bar([k * 3, Y + 0.04, i], arm, 0.17, steel, 'metal');
        b.bar([k * 3.52, Y - 1.49, i], arm, 0.16, brass, 'metal');
        b.bar([k * 3, Y + 0.04, i], [k * 14, Y + 1.77, i], 0.071, edge);
        for (let j = 0; j < 7; j++) {
          const dx = 3.6 + j * 2.55;
          b.bar(
            [k * dx, Y + (dx - 3) * 0.185, i],
            [k * (dx + 1.81), Y - 1.58 + (dx - 1.52) * 0.271, i],
            0.095,
            lacquer,
            'metal',
          );
        }
      }
      const xx = 22 * k;
      b.bar([xx, Y + 3.6, -8.8], [xx, Y + 3.6, -4.4], 0.29, steel, 'metal');
      for (let j = 0; j < 3; j++) {
        b.add(
          new THREE.TorusGeometry(0.89, 0.129, 7, 20).translate(xx, Y + 3.6, -7.45 + j * 0.85),
          j === 1 ? '#3eeefb' : brass,
          j === 1 ? 'light' : 'metal',
        );
        box(xx, Y + 4.62, -7.45 + j * 0.85, 0.4, 0.4, 0.39, '#5cfcf5', 'light');
      }
      // Rollers on the two aft nacelles turn the return line outboard
      // when the pilot falls directly underneath the envelope.
      b.bar([k * 14, -7, 10], [k * 18, -7, 10], 0.31, steel, 'metal');
      b.add(
        new THREE.TorusGeometry(0.81, 0.171, 7, 16).rotateY(Math.PI / 2).translate(k * 18, -7, 10),
        brass,
        'metal',
      );
      b.add(
        new THREE.TorusGeometry(0.58, 0.09, 5, 16).rotateY(Math.PI / 2).translate(k * 18, -7, 10),
        '#2af3ff',
        'light',
      );
      // Paired nacelles and their pressure lines run along the copper ribs.
      for (const i of [-1, 1]) {
        const cz = i * 12,
          ex = k * 14.3;
        b.add(
          new THREE.CylinderGeometry(1.44, 1.62, 8.6, 12).rotateX(Math.PI / 2).translate(ex, -7, cz),
          steel,
          'metal',
        );
        for (const dz of [-4.33, -3.93, -0.12, 3.62, 4.29])
          b.add(new THREE.TorusGeometry(1.6, 0.125, 5, 14).translate(ex, -7, cz + dz), brass, 'metal');
        b.add(
          new THREE.CircleGeometry(1.32, 18).rotateY(Math.PI).translate(ex, -7, cz - 4.39),
          '#fc7739',
          'light',
        );
        b.bar([k * 9, -12, cz - 3], [ex, -7, cz - 3], 0.27, brass, 'metal');
        b.bar([k * 11, -10, cz + 3], [ex, -7, cz + 3], 0.29, steel, 'metal');
      }
    }
    // The painted postmark, central pennon and brass ring share the deck.
    for (const rr of [2.85, 3.05])
      b.add(new THREE.TorusGeometry(rr, 0.047, 5, 48).rotateX(-Math.PI / 2).translate(0, Y + 0.025, z), edge);
    box(0, Y + 0.015, z, 3.68, 0.025, 2.4, blue);
    for (const k of [-1, 1]) {
      b.bar([k * 1.77, Y + 0.048, z - 1.09], [0, Y + 0.052, z + 0.21], 0.045, edge);
      b.bar([k * 1.77, Y + 0.048, z + 1.09], [k * 0.36, Y + 0.052, z - 0.07], 0.049, edge);
      for (let i = 0; i < 3; i++)
        box(k * (2.4 + i * 0.174), Y + 0.02, z + 0.53 - i * 0.44, 1.06, 0.029, 0.126, edge);
    }
    b.add(new THREE.CylinderGeometry(0.382, 0.38, 0.093, 14).translate(0, Y + 0.071, z + 0.2), lacquer);
    // Mail trunk with corner straps, latches and a leather shoulder bag.
    body(0, Y + 0.675, -6.73, 3.54, 1.35, 1.87);
    box(0, Y + 0.64, -6.73, 3.52, 1.28, 1.82, wood);
    box(0, Y + 1.22, -6.73, 3.58, 0.29, 1.92, blue);
    for (const k of [-1, 1]) {
      box(k * 1.21, Y + 0.68, -6.73, 0.17, 1.4, 1.98, brass, 'metal');
      box(k * 0.91, Y + 0.94, -5.758, 0.19, 0.42, 0.12, brass, 'metal');
      box(k * 0.91, Y + 0.94, -7.71, 0.19, 0.42, 0.12, brass, 'metal');
    }
    for (let j = 0; j < 4; j++) {
      const shade = ['#dcc496', '#fff2ce', '#e3c68a', '#f4e3bd'][j];
      b.add(
        new THREE.BoxGeometry(1.13, 0.045, 0.69)
          .rotateY(0.4 - j * 0.292)
          .translate(-0.56 + j * 0.09, Y + 1.39 + 0.049 * j, -6.74 + j * 0.05),
        shade,
      );
    }
    const mail = new THREE.Mesh(new THREE.PlaneGeometry(1.13, 0.69), stationery(false));
    mail.rotation.order = 'YXZ';
    mail.rotation.set(-Math.PI / 2, -0.476, 0);
    mail.position.set(-0.29, Y + 1.561, -6.59);
    this.root.add(mail);
    b.flush();
    this.deck = v();
    this.braces = [v(), v()];
    this.lower = [v(), v()];
    this.motors = [v(), v()];
    this.guns = [v(), v()];
  }
  place(at) {
    this.root.position.copy(at);
    this.root.updateMatrixWorld(true);
    for (const c of this.solids) c.c.copy(c.local).add(at);
    this.deck.set(0, F.deckHeight, F.deckCentre).add(at);
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      this.braces[i].set(k * 22, F.deckHeight + 3.6, -6.6).add(at);
      this.lower[i].set(k * 18, -7, 10).add(at);
      this.motors[i].set(k * 14.3, -7, -16.5).add(at);
      this.guns[i].set(k * 12.3, 7.3, 5).add(at);
    }
  }
  launch(at) {
    if (!this.root.visible) for (const c of this.solids) this.col.addMoving(c, this.root);
    this.root.visible = true;
    this.place(at);
  }
  berth() {
    this.root.visible = false;
    for (const c of this.solids) this.col.remove(c);
  }
}
