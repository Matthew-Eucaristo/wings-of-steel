import { dossier, landscape, fieldName } from '../ops/sortie.js';
import { byId, paint } from '../ops/paint.js';
import { flightTip } from './tip.js';
import { maskOf } from '../input/gamepad.ts';
import { ShaderPrimer, LinkQueue } from './primer.js';
import './departure.css';

function curtain(g) {
  const local = g.prefs.language === 'id';
  const chapter = g.mode === 'campaign' && dossier(g.chapterIdx, g.prefs);
  const scene = document.createElement('section');
  scene.id = 'departure';
  scene.setAttribute('aria-labelledby', 'depart-heading');
  scene.innerHTML = `<div class="depart-info"><div class="depart-zone"></div>
  <h2 id="depart-heading"></h2><p></p></div>
  <footer><span role="status"><i></i><b></b></span><div class="depart-track"><div></div></div><span class="depart-back"><kbd></kbd></span></footer>`;
  const title = chapter
    ? chapter.heading + '  ·  ' + chapter.zone
    : g.mode === 'endless'
      ? local
        ? 'Pertahanan'
        : 'Endless defense'
      : local
        ? 'Latihan'
        : 'Training';
  scene.querySelector('.depart-zone').textContent = title;
  scene.querySelector('h2').textContent = chapter ? chapter.ch.title : fieldName(g, g.prefs.language);
  scene.querySelector('p').textContent = flightTip(g);
  scene.querySelector('kbd').textContent = g.input.usingPad ? 'B' : 'Esc';
  scene.querySelector('.depart-back').append(local ? 'Batal' : 'Cancel');
  paint(scene, chapter ? g.chapterIdx : landscape(g.arena));
  document.body.append(scene);
  return scene;
}

// This object owns the transition, not the game clock. No physics, AI,
// dialogue, replays or tutorial ticks until the opening frame is ready.
export class Departure {
  constructor(g, intro, tutorial) {
    this.g = g;
    this.intro = intro;
    this.tutorial = tutorial;
    this.paint = curtain(g);
    this.label = this.paint.querySelector('b');
    this.line = this.paint.querySelector('.depart-track div');
    this.progress(g.preparing ? 0 : 0.24, 'Preparing district', 'Menyiapkan distrik');
    this.phase = 'show';
    g.started = false;
    g.input.clear();
    g.audio.init();
    g.audio.dialogue.cancel();
    for (const panel of ['win', 'deploy', 'title', 'storybook']) byId(panel).classList.add('hidden');
  }
  progress(fraction, en, id) {
    if (en) {
      const text = this.g.prefs.language === 'id' ? id : en;
      if (this.label.textContent !== text) this.label.textContent = text;
    }
    this.line.style.transform = 'scaleX(' + fraction + ')';
  }
  interrupted() {
    const g = this.g,
      devices = g.input.devices;
    const cancel = maskOf(devices.get()) & ~devices.block & ((1 << 1) | (1 << 9));
    return cancel || (devices.disconnected && g.input.usingPad) || document.hidden;
  }
  step() {
    const g = this.g;
    if (this.interrupted()) return this.cancel();
    switch (this.phase) {
      case 'show':
        // Give the browser one paint before building dynamic districts.
        this.phase = 'build';
        return;
      case 'build':
        g.startSession(this.intro, this.tutorial);
        g.cam.update(0, 0);
        g.world.followShadow(g.story.active ? g.cam.camera.position : g.player.pos);
        g.world.update(0);
        this.primer = new ShaderPrimer(g);
        this.progress(0.25, 'Preparing light', 'Menyiapkan cahaya');
        this.phase = 'compile';
        return;
      case 'compile': {
        this.primer.step(true);
        const { count, items } = this.primer;
        this.progress(0.25 + (0.32 * count) / Math.max(1, count + items.length));
        if (!this.primer.done) return;
        this.links = new LinkQueue(g.renderer);
        this.phase = 'link';
        return;
      }
      case 'link':
        this.links.step();
        this.progress(0.57 + this.links.fraction * 0.32);
        if (!this.links.done) return;
        this.progress(0.9, 'Entering district', 'Memasuki distrik');
        this.phase = 'draw';
        return;
      case 'draw': {
        g.post.render(g.elapsed);
        const gl = g.renderer.getContext();
        this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        this.until = performance.now() + 5000;
        this.phase = 'open';
        this.progress(0.97);
        return;
      }
      case 'open': {
        const gl = g.renderer.getContext();
        if (
          this.fence &&
          performance.now() < this.until &&
          gl.clientWaitSync(this.fence, 0, 0) === gl.TIMEOUT_EXPIRED
        )
          return;
        this.release();
        g.syncPause();
        g.clock.getDelta();
        if (this.bell) {
          const source = g.audio.samples?.play('bell', null, this.bell);
          if (g.story.breachScene) g.story.breachScene.bell = source;
        }
        if (this.lineCue) {
          g.audio.dialogue.cancel();
          g.audio.dialogue.say(...this.lineCue);
        }
      }
    }
  }
  release() {
    const g = this.g;
    if (this.fence && !g.contextLost) g.renderer.getContext().deleteSync(this.fence);
    this.primer?.dispose();
    this.paint.remove();
    g.departure = null;
    g.input.clear();
  }
  cancel() {
    this.release();
    if (this.g.preparing) {
      this.g.unlock();
      byId('title').classList.remove('hidden');
    } else this.g.returnToMenu();
  }
}
