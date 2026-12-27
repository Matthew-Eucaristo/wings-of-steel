import * as T from 'three';
import { glowSprite } from '../textures.js';
import { Rivets, brass, brassDark, steel, night, gild } from './ironwork.js';

// Reuse the thrown-rock slot and the same swept collision, impact and
// deflection rules. The fins, coal and afterglow live under that slot so
// releasing the round to the pool also hides every visual attachment.
export class Ordnance {
  constructor(mats) {
    this.mats = mats;
    const shell = new Rivets();
    const core = new T.SphereGeometry(0.84, 16, 10);
    shell.piece(core, 0, 0, 0, 1, 1, 1, night);
    for (const side of [-1, 1]) {
      const y = 0.5 * side;
      shell.ring(0, y, 0, 0.773, brass, Math.PI / 2);
      shell.drum(0, y, 0, 0.786, 0.24, steel);
      shell.drum(0, y * 1.56, 0, 0.51, 0.1, gild);
    }
    for (let i = 0; i < 6; i++) {
      shell.basis(0, 0, (i * Math.PI) / 3);
      shell.plate(0, 0, 0.86, 0.23, 1.11, 0.29, brassDark);
      shell.box(0, 0, 0.99, 0.12, 1.03, 0.11, brass);
    }
    this.body = shell.finish(mats.metal).geometry;
    const charge = new Rivets();
    charge.drum(0, 0, 0, 0.904, 0.57, 0xffffff);
    for (const y of [-1, 1]) charge.bead(0, y * 0.71, 0, 0.33, 0xffffff);
    this.core = charge.geometry();
    this.halo = glowSprite();
  }
  arm(round) {
    const m = round.m;
    m.geometry = this.body;
    m.material = this.mats.metal;
    if (!round.shell) {
      const halo = new T.Sprite(
        new T.SpriteMaterial({
          map: this.halo,
          depthWrite: false,
          opacity: 0.62,
          blending: T.AdditiveBlending,
          transparent: true,
        }),
      );
      halo.scale.set(5.81, 5.81, 1);
      const light = new T.Mesh(this.core, new T.MeshBasicMaterial());
      light.add(halo);
      m.add(light);
      round.shell = { light, halo };
    }
    round.shell.light.visible = true;
    this.color(round, false);
  }
  color(round, friendly) {
    const { light, halo } = round.shell;
    if (friendly) light.material.color.setRGB(0.21, 2.96, 4.55);
    else light.material.color.setRGB(5.9, 0.53, 0.076);
    halo.material.color.set(friendly ? 0x35e7ff : 0xff4721);
  }
}
