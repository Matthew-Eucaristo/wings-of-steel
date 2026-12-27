import { DEFAULT_BINDS } from '../util.js';
import { Haptics } from './haptics.ts';
import { Devices, maskOf, thumb } from './gamepad.ts';

export class Input {
  constructor(canvas, game) {
    this.game = game;
    this.devices = new Devices();
    this.haptics = new Haptics();
    this.view = { x: 0, y: 0 };
    this.move = { x: 0, y: 0 };
    this.nextK = new Set();
    this.nextA = new Set();
    this.keys = new Set();
    this.edge = new Set();
    this.padKeys = new Set();
    this.padActions = new Set();
    this._usingPad = false;
    this.padEdge = new Set();
    this.rebinding = null;
    this.mouse = { l: false, r: false, lPressed: false, dx: 0, dy: 0 };
    addEventListener('keydown', (e) => {
      if (this.rebinding) {
        e.preventDefault();
        e.stopPropagation();
        this.rebinding(e.code);
        return;
      }
      if (!game.locked && !game.story?.active) return;
      if (['Space', 'Tab', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
      this.usingPad = false;
      if (!this.keys.has(e.code)) this.edge.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (!game.locked) return;
      this.usingPad = false;
      if (e.button === 1) {
        e.preventDefault();
        if (!this.mouse.m) this.mouse.mPressed = true;
        this.mouse.m = true;
      }
      if (e.button === 0) {
        this.buttonDown = this.mouse.l = true;
        this.mouse.lPressed = true;
      }
      if (e.button === 2) this.mouse.r = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.buttonDown = this.mouse.l = false;
      if (e.button === 1) this.mouse.m = false;
      if (e.button === 2) this.mouse.r = false;
    });
    addEventListener('contextmenu', (e) => {
      if (game.locked) e.preventDefault();
    });
    addEventListener('mousemove', (e) => {
      if (game.locked) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    });
  }
  get usingPad() {
    return this._usingPad;
  }
  set usingPad(value) {
    if (value === this._usingPad) return;
    this._usingPad = value;
    document.body.classList.toggle('console-input', value);
    const g = this.game;
    g.hud?.syncBindHints();
    if (g.replay?.ready) g.replay.ui.available(true, g);
    if (g.atlas?.open) g.atlas.legend();
  }
  pulse(cue) {
    if (this.usingPad && this.game.locked && this.game.prefs.rumble > 0) this.haptics.request(cue);
  }
  sendHaptics() {
    if (!this.haptics.queued) return;
    const motor = this.usingPad && !document.hidden ? this.devices.recent?.vibrationActuator : null;
    this.haptics.flush(motor, performance.now(), this.game.prefs.rumble);
  }
  clear() {
    this.haptics.stop();
    this.devices.releaseButtons();
    this.move.x = this.move.y = 0;
    this.keys.clear();
    this.padActions.clear();
    this.padKeys.clear();
    this.buttonDown = this.padSlash = this.mouse.l = this.mouse.m = this.mouse.r = false;
    this.endFrame();
  }
  pollGamepad(dt) {
    const dx = +this.key('ArrowRight') - +this.key('ArrowLeft');
    const dy = +this.key('ArrowDown') - +this.key('ArrowUp');
    this.mouse.dx += dx * 1060 * dt;
    this.mouse.dy += dy * 860 * dt;

    const p = this.devices.get();
    const game = this.game;
    if (
      this.devices.disconnected &&
      this.usingPad &&
      game.locked &&
      game.started &&
      !game.story.active &&
      !game.net.active
    ) {
      this.usingPad = false;
      game.unlock();
      return;
    }
    if (!p) {
      this.haptics.stop();
      this.usingPad = false;
      this.move.x = this.move.y = 0;
      if (!this.padActions.size && !this.padKeys.size && !this.padSlash) return;
    }
    // Reuse the two sets. A sub-step may run several times in one displayed frame.
    const nextK = this.nextK,
      nextA = this.nextA;
    nextK.clear();
    nextA.clear();
    const mask = maskOf(p) & ~this.devices.block;
    const g = this.game;
    if (p) {
      const axes = p.axes;
      const move = thumb(this.move, axes[0], axes[1], false, g.prefs.deadZone);
      const view = thumb(this.view, axes[2], axes[3], true, g.prefs.deadZone);
      // Digital gestures (wall vaults, dodges and flank hints) still have a
      // distinct threshold. Walking and aerial trim use the whole stick below.
      if (move.x < -0.24) nextA.add('left');
      if (move.x > 0.24) nextA.add('right');
      if (move.y < -0.24) nextA.add('forward');
      if (move.y > 0.24) nextA.add('back');
      if (mask & (1 << 6)) nextA.add('hookL');
      if (mask & (1 << 7)) nextA.add('hookR');
      if (mask & ((1 << 4) | (1 << 5))) nextA.add('boost');
      if (mask & (1 << 10)) nextA.add('orbit');
      if (mask & (1 << 11)) nextA.add(g.story.school || g.mode === 'training' ? 'retryTrial' : 'interact');
      if (mask & 1) nextA.add('reel');
      if (mask & 2) nextA.add('hookMode');
      if (mask & 8) nextA.add('reloadGas');
      if (mask & (1 << 12)) nextA.add('reloadBlade');
      if (mask & (1 << 9)) nextK.add('Escape');
      if (mask & (1 << 8)) {
        if (g.story.school || g.story.active) nextK.add('Enter');
        else if (g.mode === 'training' && g.engineers.trial?.kind) nextA.add('replay');
        else if (g.mode === 'training') nextA.add('pacer');
        else nextA.add('map');
      }
      if (g.pendingUpgrades) {
        // The same direction may spend a spear once the last perk closes.
        this.devices.block |= mask & 0xe000;
        if (mask & (1 << 14)) nextK.add('Digit1');
        if (mask & (1 << 13)) nextK.add('Digit2');
        if (mask & (1 << 15)) nextK.add('Digit3');
      } else {
        if (mask & (1 << 14)) nextA.add('viewToggle');
        if (mask & (1 << 13)) nextA.add('spear');
        if (mask & (1 << 15)) nextA.add('command');
      }
      this.mouse.dx += view.x * 1190 * dt;
      this.mouse.dy += view.y * 935 * dt;
      if (mask || move.x || move.y || view.x || view.y) this.usingPad = true;
      else if (this.keys.size || this.buttonDown || this.mouse.r || this.mouse.m) this.usingPad = false;
    }
    const slash = !!(mask & 4);
    if (slash && !this.padSlash) this.mouse.lPressed = true;
    this.mouse.l = !!this.buttonDown || slash;
    this.padSlash = slash;
    for (const k of nextK) if (!this.padKeys.has(k)) this.edge.add(k);
    for (const a of nextA) if (!this.padActions.has(a)) this.padEdge.add(a);
    this.nextK = this.padKeys;
    this.nextA = this.padActions;
    this.padKeys = nextK;
    this.padActions = nextA;
  }
  movementAxis(positive, negative, value) {
    const b = this.game.prefs.binds;
    const keyboard = Number(this.keys.has(b[positive])) - Number(this.keys.has(b[negative]));
    return keyboard || value;
  }
  key(c) {
    return this.keys.has(c) || this.padKeys.has(c);
  }
  pressed(c) {
    return this.edge.has(c);
  }
  action(name) {
    if (name === 'orbit' && this.mouse.m) return true;
    const code = this.game.prefs?.binds?.[name] || DEFAULT_BINDS[name];
    if (this.keys.has(code) || this.padActions.has(name)) return true;
    if (name === 'boost' && code === 'ShiftLeft' && this.keys.has('ShiftRight')) return true;
    return false;
  }
  actionPressed(name) {
    if (name === 'orbit' && this.mouse.mPressed) return true;
    const code = this.game.prefs?.binds?.[name] || DEFAULT_BINDS[name];
    if (this.edge.has(code) || this.padEdge.has(name)) return true;
    if (name === 'boost' && code === 'ShiftLeft' && this.edge.has('ShiftRight')) return true;
    return false;
  }
  endFrame() {
    this.edge.clear();
    this.padEdge.clear();
    this.mouse.lPressed = this.mouse.mPressed = false;
    this.mouse.dx = this.mouse.dy = 0;
  }
}
