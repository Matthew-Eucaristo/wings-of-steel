import { Vector3 } from 'three';
import { lanes } from './napeRun.js';
import { formatKey } from './util.js';

const $ = (id) => document.getElementById(id);

// The prompts follow the live cable and hit windows. A player who already
// knows the controls can clear the lesson without waiting for the radio.
export function lessonPrompt(school, player, input) {
  const { run } = player;
  if (school.complete) return 'complete';
  if (school.change > 0) return 'pair';
  if (player.gas < 3 || player.gasReload > 0) return 'gas';
  if (school.stage === 2) {
    if (!player.hooked) return 'cable';
    return school.canRelease ? 'release' : 'reel';
  }
  if (
    (player.combatStyle === 'pistols' && !player.pistols.ammo) ||
    (player.combatStyle !== 'pistols' && !player.blade)
  )
    return 'reload';
  if (run.target) {
    if (player.combatStyle === 'pistols' && run.ready) return 'gun';
    return run.sweet ? 'gold' : 'orbit';
  }
  if (player.execLungeT > 0) return 'cut';
  if (input.action('orbit') && run.lockedOut) return 'reset';
  if (run.next) return 'chain';
  if (!player.lock) return 'locate';
  return school.stage === 1 ? 'second' : 'aim';
}

function prompts(g, id, pad) {
  const pick = (en, ind) => (id ? ind : en);
  const key = (code) => '<kbd>' + code + '</kbd>';
  const bind = (act, btn) => key(pad ? btn : formatKey(g.prefs.binds[act]));
  const hook = bind('orbit', 'L3'),
    cut = key(pad ? 'X' : id ? 'KLIK KIRI' : 'LMB');
  const reel = bind('reel', 'A'),
    both = pad ? key('LT') + ' + ' + key('RT') : key(id ? 'KLIK KANAN' : 'RMB');
  const flank = pad ? key('LS') : bind('left') + ' / ' + bind('right');
  const gun = g.player.combatStyle === 'pistols';
  return {
    aim: pick(
      `Aim at the giant. Hold ${hook} to hook its neck.`,
      `Bidik raksasa. Tahan ${hook} untuk mengait lehernya.`,
    ),
    second: pick(
      `Hold ${hook} again to swing behind the second giant.`,
      `Tahan ${hook} lagi untuk mengitari raksasa kedua.`,
    ),
    locate: pick(
      'Follow the diamond. Face the giant to lock on.',
      'Ikuti penanda berlian. Hadap ke arah raksasa untuk membidik.',
    ),
    reset: pick(
      `Release ${hook}. Hold it again to catch a new line.`,
      `Lepas ${hook}. Tahan lagi untuk mengait ulang.`,
    ),
    orbit: gun
      ? pick(
          `Keep holding ${hook}. Hold ${cut} as you pass behind the neck.`,
          `Terus tahan ${hook}. Tahan ${cut} saat melintasi tengkuknya.`,
        )
      : pick(
          `Keep holding ${hook}. Click ${cut} on gold.`,
          `Terus tahan ${hook}. Tekan ${cut} saat tanda berubah emas.`,
        ),
    gold: pick(`${cut} Cut the nape now!`, `${cut} Tebas tengkuknya sekarang!`),
    gun: pick(`Hold ${cut} to shoot the nape!`, `Tahan ${cut} untuk menembak tengkuknya!`),
    cut: pick('Carry your momentum through the cut.', 'Terus melaju saat menebas.'),
    chain: pick(
      `Hold ${hook} again before landing. Choose a side with ${flank}.`,
      `Tahan lagi ${hook} sebelum mendarat. Pilih sisi dengan ${flank}.`,
    ),
    pair: pick('Two down. Next, launch from the rooftops.', 'Dua tumbang. Saatnya melesat dari atap.'),
    cable: pick(
      `Aim high. Hold ${both} to fire both cables.`,
      `Bidik ke atas. Tahan ${both} untuk menembakkan kedua kabel.`,
    ),
    reel: pick(
      `Keep the cable attached. Hold ${reel} to reel in.`,
      `Tahan kaitnya. Tahan ${reel} untuk menarik kabel.`,
    ),
    release: pick(
      'Release the cables and let your momentum carry you.',
      'Lepaskan kabel dan meluncur dengan sisa momentum.',
    ),
    complete: pick('Flight cleared. Your squad is ready.', 'Latihan selesai. Regumu sudah siap.'),
    reload: pick(
      `Press ${bind('reloadBlade', '↑')} to reload.`,
      `Tekan ${bind('reloadBlade', '↑')} untuk mengisi ulang.`,
    ),
    gas: pick(
      `Press ${bind('reloadGas', 'Y')} to replace the gas cylinder.`,
      `Tekan ${bind('reloadGas', 'Y')} untuk mengganti tabung gas.`,
    ),
  };
}

const titles = {
  en: ['The first strike', 'Catch the next giant', 'Rooftop launch'],
  id: ['Serangan pertama', 'Sambar raksasa kedua', 'Meluncur dari atap'],
};
const warnings = {
  aim: 'aimHigh',
  second: 'holdLine',
  reset: 'tryAgain',
  orbit: 'waitGold',
  chain: 'catchNext',
  cable: 'twinCable',
  reel: 'reelIn',
  release: 'letGo',
};

export class FieldSchool {
  constructor(game, el) {
    this.g = game;
    this.el = el;
    this.pad = false;
    this.reset(false);
  }
  get guide() {
    const p = this.g.player;
    if (p.lock || p.run.target || p.run.next || this.change || this.complete) return null;
    return this.targets.find((t) => t.alive)?.nape.c;
  }
  // Longer reaction time for the first real opening, shorter for the second.
  // No auto strike, teleport to the weak spot, or changes to the weapon damage.
  get pace() {
    const p = this.g.player;
    if (this.stage === 2 || this.change || !p.run.target) return 1;
    if (p.run.sweet || (p.combatStyle === 'pistols' && p.run.ready)) return this.stage === 0 ? 0.21 : 0.36;
    return p.run.ready ? 0.69 : 1;
  }
  reset(rooftop) {
    const g = this.g,
      p = g.player,
      c = g.cam;
    g.clearTransientState();
    g.engineers.reset('school');
    g.squad.reset(false);
    this.stage = rooftop ? 2 : 0;
    this.time = this.change = this.exit = this.reelTime = 0;
    this.complete = this.canRelease = false;
    this.spoken = new Set();
    this.targets = [];
    this.last = '';
    if (!rooftop) {
      const lane = lanes[g.arena];
      p.pos.set(lane[0][0], 0.92, lane[0][1]);
      for (let i = 1; i <= 2; i++) {
        const [x, z] = lane[i],
          [prevX, prevZ] = lane[i - 1];
        const t = new g.TitanClass(g, new Vector3(x, 0, z), {
          type: 'normal',
          height: 12 + i * 2,
          passive: true,
          instant: true,
          seed: 12748 + i,
        });
        const yaw = Math.atan2(prevX - x, prevZ - z);
        t.exercise = { yaw, phase: i - 1 };
        t.heading = t.root.rotation.y = yaw;
        t.setState('wander');
        t.update(0.001);
        this.targets.push(t);
        g.titans.push(t);
      }
      const d = new Vector3().subVectors(this.targets[0].nape.c, p.pos);
      c.yaw = Math.atan2(d.x, d.z);
      c.pitch = Math.atan2(d.y - 0.55, Math.hypot(d.x, d.z));
    } else {
      // Two unobstructed canopy anchors, beyond the starting platform.
      if (g.arena === 'forest') c.yaw = 1.32;
      c.pitch = 0.21;
    }
    c.target.copy(p.pos);
    c.computeAxes();
    c.camera.position.copy(p.pos);
    c.camera.position.y += 0.55;
    c.camera.lookAt(c.camera.position.clone().add(c.forward));
    c.camera.updateMatrixWorld();
    this.el.classList.remove('hidden');
    this.paint(rooftop ? 'cable' : 'aim');
  }
  paint(prompt) {
    const g = this.g,
      el = this.el;
    const id =
      g.prefs.subtitles === 'id' || (g.prefs.subtitles === 'off' && navigator.language?.startsWith('id'));
    const lang = id ? 'id' : 'en';
    if (g.input.padActions.size || g.input.padSlash) this.pad = true;
    else if (g.input.keys.size || g.input.mouse.l || g.input.mouse.r || g.input.mouse.m) this.pad = false;
    const style = lang + this.pad + g.player.combatStyle;
    if (this.style !== style || this.binds !== g.prefs.binds) {
      this.style = style;
      this.binds = g.prefs.binds;
      this.labels = prompts(g, id, this.pad);
      this.last = '';
    }
    const token = prompt + this.stage;
    if (this.last === token) return;
    const step = this.stage;
    const next = step !== this.shown || !this.last;
    this.shown = step;
    this.last = token;
    const action = prompt === 'gold' || prompt === 'gun' || prompt === 'release';
    const retry = this.pad ? 'R3' : formatKey(g.prefs.binds.retryTrial);
    const skip = this.pad ? 'VIEW' : 'ENTER';
    el.lang = lang;
    el.classList.toggle('now', action);
    el.classList.toggle('done', this.complete || this.change > 0);
    if (next) {
      el.innerHTML = `<header><span>${id ? 'LATIHAN TERBANG' : 'FLIGHT SCHOOL'}</span><b>0${step + 1} / 03</b></header>
        <h3>${titles[lang][step]}</h3><p></p><div class="dots">${[0, 1, 2].map((i) => '<i class="' + (i < step ? 'd' : i === step ? 'c' : '') + '"></i>').join('')}</div>
        <footer><kbd>${retry}</kbd> ${id ? 'Ulangi' : 'Retry'} <kbd>${skip}</kbd> ${id ? 'Lewati' : 'Skip'}</footer>`;
      el.classList.remove('in');
      void el.offsetWidth;
      el.classList.add('in');
      $('wave').textContent = id ? 'LATIHAN LAPANGAN' : 'FIELD TRAINING';
      $('obj').textContent =
        step === 2
          ? id
            ? 'Terbang bebas'
            : 'Free flight'
          : id
            ? 'Sasaran ' + step + ' / 2'
            : 'Targets ' + step + ' / 2';
    }
    el.querySelector('p').innerHTML = this.labels[prompt];
  }
  coach(prompt) {
    const g = this.g,
      a = g.audio.dialogue;
    const gun = g.player.combatStyle === 'pistols';
    const cue =
      prompt === 'orbit' && gun
        ? 'fireNape'
        : prompt === 'pair' && g.player.run.best >= 2
          ? 'doubleCut'
          : prompt === 'gun' && !g.input.mouse.l
            ? 'loaded'
            : warnings[prompt];
    if (!cue || this.spoken.has(cue) || a.time < a.until || this.time < 0.25) return;
    a.say(cue, true);
    this.spoken.add(cue);
  }
  update(dt) {
    const g = this.g,
      p = g.player,
      i = g.input;
    if (i.pressed('Enter')) return g.story.finishTutorial(true);
    if (i.actionPressed('retryTrial')) return this.reset(this.stage === 2);
    this.time += dt;
    if (this.complete) {
      this.exit -= dt;
      if (this.exit <= 0) return g.story.finishTutorial(false);
    } else if (this.change > 0) {
      this.change -= dt;
      if (this.change <= 0) return this.reset(true);
    } else if (this.stage < 2) {
      const remaining = Number(this.targets[0].alive) + Number(this.targets[1].alive);
      if (!remaining) this.change = 1.5;
      else if (remaining === 1) this.stage = 1;
    } else {
      if (p.hooked && p.reeling) this.reelTime += dt;
      if (p.hooked) {
        this.canRelease = this.reelTime >= 0.12 && p.speed > 10;
      } else {
        const released = !i.action('hookL') && !i.action('hookR') && !i.mouse.r;
        if (this.canRelease && released && p.speed > 7 && !p.grounded) {
          this.complete = true;
          this.exit = 1.35;
          g.audio.click();
        }
        this.reelTime = 0;
        this.canRelease = false;
      }
    }
    const prompt = lessonPrompt(this, p, i);
    this.paint(prompt);
    this.coach(prompt);
  }
}
