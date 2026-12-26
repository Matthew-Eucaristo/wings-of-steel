import { Vector3 } from 'three';
import { Titan } from './titan.js';
import { animateEngineer } from './entities/crew.js';
import { STORY_CHAPTERS } from './progression.js';

const dialogue = [
  null,
  [
    ['Three couriers are trapped above the market.', 'couriers'],
    ['Pick them up. Fly them back to headquarters.', 'extract'],
  ],
  [
    ['The trees are shaking, but there’s no wind.', 'trees'],
    ['Watch for falling stone. Find the one throwing it.', 'stones'],
  ],
  [
    ['Two guns left. One on each side of the road.', 'crews'],
    ['Keep those crews alive until the last wave.', 'lastWave'],
  ],
  [
    ['The gate crew’s on its last load of timber.', 'timber'],
    ['Stay with the wagon. Get that gate shut.', 'lastLoad'],
  ],
];

const smooth = (t) => t * t * (3 - 2 * t);
const cameraMark = new Vector3();
const lookAt = new Vector3();

// Choreograph the real objective actors. Play begins only after the camera,
// speaker and any temporary performers have been released by Story.reset.
export function briefing(game, chapter) {
  const eng = game.engineers;
  const number = STORY_CHAPTERS[chapter].num;
  const [line, response] = dialogue[chapter];
  const captions = [
    [0.16, 3.75, 'CHAPTER ' + number + ' · ' + STORY_CHAPTERS[chapter].title.toUpperCase(), ...line],
    [4.13, 7.81, 'CPL. DAX', ...response],
  ];
  let creature;
  if (chapter === 2) {
    creature = new Titan(game, new Vector3(40, 0, -362), {
      height: 20,
      type: 'beast',
      seed: 9354,
      instant: true,
      passive: true,
    });
    creature.heading = creature.root.rotation.y = 0.36;
    creature.setState('wander');
    creature.body.position.y = 0;
  }
  let fired = false;
  function frame(t, dt) {
    if (eng.rescue) eng.rescue.position(game, t);
    if (eng.batteries) {
      eng.batteries.sync(t);
      const c = eng.cannons[1];
      if (t > 4.95 && !fired) {
        c.recoil = 0.79;
        fired = true;
        game.audio.cannonBoom(c.pos);
        const m = c.pos.clone();
        m.y += 1.1;
        m.z += 2.7;
        game.vfx.sparks(m, 22);
        game.vfx.dust(m, 1.2, 4);
      }
      c.recoil *= Math.exp(-6 * dt);
      c.barrel.position.z = -c.recoil;
      animateEngineer(c.gunner, dt, t, 0, false, false, c.recoil);
    }
    if (creature) {
      creature.root.position.z = -362 + t * 1.44;
      creature.animate(dt, 0.19, dt * 0.94);
      creature.updateHitboxes();
    }
    if (chapter === 4) {
      for (const worker of eng.squad) animateEngineer(worker, dt, t, 0, false, true);
    }
  }
  function camera(cam, t) {
    const first = t < 3.95;
    const k = smooth(Math.min(1, Math.max(0, (first ? t : t - 3.95) / 3.95)));
    let fov = 50;
    const eye = cameraMark,
      target = lookAt;
    if (chapter === 1) {
      const site = eng.rescue.sites[0].point;
      if (first) {
        eye.copy(site).add(target.set(6.3 - 4.7 * k, 1.95 - 0.61 * k, 2.12 - 3.43 * k));
        target.copy(site);
        target.y -= 0.54;
        fov = 42;
      } else {
        eye.set(30 - 16 * k, 41 - 13 * k, -92 + 14 * k);
        target.set(-2, 21 + k * 4, -54 + 16 * k);
        fov = 54;
      }
    } else if (chapter === 2) {
      if (first) {
        eye.set(-88 + 38 * k, 152 - 11 * k, -312 + 24 * k);
        target.set(30, 45, -177);
        fov = 59;
      } else {
        eye.set(48 - 2 * k, 6 + 10 * k, -340 - 1 * k);
        target.set(40, 14 + 4 * k, creature.root.position.z);
        fov = 56;
      }
    } else if (chapter === 3) {
      if (first) {
        eye.set(-31 + 44 * k, 42 + 9 * k, 282 + 9 * k);
        target.set(1, 25, 336);
        fov = 61;
      } else {
        eye.set(37.3 - 0.36 * k, 25.65 - 0.57 * k, 332.8 + 1.1 * k);
        target.set(33.7, 24.45, 336 + 1.2 * k);
        fov = 52;
      }
    } else if (first) {
      eye.set(7 - 1 * k, 4.5 - 2.3 * k, 55 + 1 * k);
      target.set(0.7, 1.96, 52.21);
      fov = 45;
    } else {
      eye.set(12 - 9 * k, 20 + 20 * k, 288 + 42 * k);
      target.set(0, 21 + 10 * k, 379);
      fov = 54;
    }
    cam.position.copy(eye);
    cam.lookAt(target);
    game.cam.fovOverride = fov;
  }
  return {
    captions,
    frame,
    camera,
    dispose() {
      creature?.dispose();
      if (chapter === 3) {
        const c = eng.cannons[1];
        c.recoil = 0;
        c.barrel.position.z = 0;
      }
    },
  };
}
