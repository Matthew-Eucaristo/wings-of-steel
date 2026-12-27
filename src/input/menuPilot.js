import { PadSteps, maskOf, proximity } from './gamepad.ts';
import './pilot.css';

const panels = [
  ['settings', 'closesettings', '#settings-tabs button.active'],
  ['guide', 'closeguide', '#closeguide'],
  ['multiplayer', 'closemp', '#mp-launch'],
  ['storybook', 'closestory', '#story-tabs button.active'],
  ['deploy', 'closedeploy', '.sector-list:not(.hidden) button.selected'],
  ['customize', 'closecust', '#cust-tabs button.active'],
  ['atlas', 'atlas-close', '#atlas-resume'],
  ['win', 'winmenu', '.btns button:not(.hidden)'],
  ['dead', 'deadmenu', '.btns button:not(.hidden)'],
  ['paused', 'resume', '#resume'],
  ['title', null, 'nav button.active'],
];
const arrows = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const reverse = (d) => d === 'up' || d === 'left';
const vertical = (d) => d === 'up' || d === 'down';
const here = (id) => document.getElementById(id);
const available = (el) => el && !el.disabled && el.offsetWidth > 0 && el.offsetHeight > 0;
const focusable = 'button,input,select';
const controls = (root) => [...root.querySelectorAll(focusable)].filter(available);
const within = (root, el) => root.contains(el) && available(el) && el.matches(focusable);
const buttons = Object.fromEntries(panels.map(([id, back, first]) => [id, { id, back, first }]));

function surface() {
  for (const [id] of panels) if (!here(id).classList.contains('hidden')) return buttons[id];
  return null;
}

function focus(element) {
  if (!available(element)) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

function anchor(panel) {
  const root = here(panel.id);
  if (within(root, document.activeElement)) return document.activeElement;
  const initial = root.querySelector(panel.first);
  return available(initial) ? initial : controls(root)[0];
}

function cycle(items, index, sign) {
  if (index < 0) return items[0];
  return items[(index + sign + items.length) % items.length];
}

function adjust(current, sign) {
  if (current.matches('input[type=range],input[type=number]')) {
    if (sign > 0) current.stepUp();
    else current.stepDown();
    current.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (current.matches('select')) {
    const list = [...current.options].filter((o) => !o.disabled);
    const index = list.findIndex((o) => o.selected);
    const option = cycle(list, index, sign);
    if (!option) return false;
    current.value = option.value;
  } else return false;
  current.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

const selectOnFocus =
  '.sector-list button,#modes button,#story-tabs button,#settings-tabs button,#cust-tabs button,#weather-list button,#classes button,#trial-switch button,#difficulty button,[data-race]';
function seek(g, el) {
  if (!available(el)) return;
  focus(el);
  if (el.matches(selectOnFocus) && !el.classList.contains('selected') && !el.classList.contains('active'))
    el.click();
  else if (!el.closest('.main-nav')) g.audio.samples?.menuSound(false);
}

function navigate(g, panel, dir, byPad) {
  const root = here(panel.id);
  if (panel.id === 'guide' && vertical(dir)) {
    const doc = root.querySelector('.modal-card');
    doc.scrollBy({ top: (reverse(dir) ? -1 : 1) * doc.clientHeight * 0.42 });
    return;
  }
  const current = anchor(panel);
  if (!current) return;
  const sign = reverse(dir) ? -1 : 1,
    across = !vertical(dir);
  if (byPad && across && adjust(current, sign)) return;
  // Several sliders share a row. Left/right edits the value, so every
  // slider, select and toggle must also be reachable using just up/down.
  if (panel.id === 'settings' && !across) {
    const items = [
      root.querySelector(panel.first),
      ...controls(root.querySelector('.tab-pane.active')),
      here('closesettings'),
    ];
    const index = items.indexOf(current);
    if (index >= 0) return focus(cycle(items, index, sign));
  }
  const group = current.closest('nav,.sector-list,#story-tabs');
  if (group) {
    const along = group.id === 'story-tabs' ? across : !across;
    if (along) {
      const items = controls(group);
      seek(g, cycle(items, items.indexOf(current), sign));
      return;
    }
    if (group.classList.contains('sector-list')) {
      if (dir === 'left') return seek(g, root.querySelector('#modes .selected'));
      return seek(
        g,
        root.querySelector('#difficulty .selected:not(.hidden)')?.offsetWidth
          ? root.querySelector('#difficulty .selected')
          : root.querySelector('#weather-list .selected'),
      );
    }
    if (group.id === 'story-tabs')
      return focus(available(here('story-deploy')) ? here('story-deploy') : here('closestory'));
  }
  if (panel.id === 'title') {
    if (across && current.closest('nav')) return focus(here('switch-language'));
    if (current.closest('#utilities') && !across) return focus(root.querySelector('nav .active'));
  }
  if (panel.id === 'deploy') {
    if (current.closest('#modes') && dir === 'down') return focus(root.querySelector(panel.first));
    if (current.closest('#classes') && dir === 'down')
      return focus(available(here('start')) ? here('start') : here('closedeploy'));
    if (current === here('start') && dir === 'up' && available(root.querySelector('#classes .selected')))
      return focus(root.querySelector('#classes .selected'));
    if (current.closest('#deploy-opts,#weather-list') && dir === 'up')
      return focus(root.querySelector('#modes .active'));
  }
  let cost = Infinity,
    next = null;
  const origin = current.getBoundingClientRect();
  for (const el of controls(root)) {
    if (el === current) continue;
    const score = proximity(origin, el.getBoundingClientRect(), dir);
    if (score < cost) {
      cost = score;
      next = el;
    }
  }
  // A one-row pause menu may have no geometric neighbour along Y.
  if (!next && ['paused', 'win', 'dead', 'atlas'].includes(panel.id)) {
    const items = controls(root);
    next = cycle(items, items.indexOf(current), sign);
  }
  if (next) seek(g, next);
  else if (!within(root, document.activeElement)) focus(current);
}

function tabs(g, panel, sign) {
  const group = here(panel.id).querySelector('#modes,#story-tabs,#settings-tabs,#cust-tabs');
  if (!group) return;
  const items = controls(group);
  const next = cycle(
    items,
    items.findIndex((b) => b.classList.contains('active')),
    sign,
  );
  seek(g, next);
  if (panel.id === 'deploy') focus(here('deploy').querySelector(panel.first));
}

function confirm(g, panel, shortcut = false) {
  const current = anchor(panel);
  if (!current) return;
  const id = panel.id;
  // Tab moves focus without changing the chapter. Confirm the preview
  // before accepting a deployment so a different row can never launch.
  if (!shortcut && current.matches('.sector-list button:not(.selected),#story-tabs button:not(.selected)')) {
    current.click();
    return;
  }
  if (id === 'deploy' && (shortcut || current.matches('.sector-list button'))) {
    if (!here('start').disabled) here('start').click();
    else focus(current);
    return;
  }
  if (id === 'storybook' && (shortcut || current.closest('#story-tabs'))) {
    if (!here('story-deploy').disabled) here('story-deploy').click();
    else focus(current);
    return;
  }
  if (id === 'paused' && shortcut) return here('resume').click();
  if (id === 'title' && current.closest('nav')) {
    // Hover can move the gold highlight independently of keyboard focus.
    here('title').querySelector('nav .active').click();
    return;
  }
  if (current.matches('select')) return adjust(current, 1);
  if (current.matches('input[type=range]')) return;
  current.click();
}

// Modal hotkeys and gamepad events use the same DOM controls as a click.
// Pointer lock, rebinding, XR, the range and the replay own their own input.
export function menuPilot(g) {
  const steps = new PadSteps(),
    input = g.input;
  let last = null;
  const showPad = (enabled) => {
    input.usingPad = enabled;
  };
  const keyboard = (event) => {
    showPad(false);
    if (event?.isTrusted && g.audio.ctx?.state === 'suspended') g.audio.ctx.resume().catch(() => {});
  };
  addEventListener('pointerdown', keyboard);
  addEventListener('pointermove', (e) => {
    if (!g.locked && (e.movementX || e.movementY)) keyboard();
  });
  addEventListener('keydown', (e) => {
    keyboard(e);
    if (
      g.contextLost ||
      g.locked ||
      g.replay?.active ||
      g.drill?.active ||
      g.drill?.pending ||
      g.story?.active ||
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      input.rebinding
    )
      return;
    const panel = surface();
    if (!panel) return;
    const root = here(panel.id),
      active = document.activeElement;
    if (e.key === 'Escape' && panel.back) {
      if (!e.repeat) here(panel.back).click();
      e.preventDefault();
      return;
    }
    if (e.key === 'Tab') {
      const list = controls(root);
      if (list.length) {
        e.preventDefault();
        focus(cycle(list, list.indexOf(active), e.shiftKey ? -1 : 1));
      }
      return;
    }
    if (active.matches('select,input')) return;
    if (arrows[e.key]) {
      e.preventDefault();
      navigate(g, panel, arrows[e.key], false);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) confirm(g, panel);
    }
  });
  return (dt) => {
    if (g.drill?.session || g.drill?.pending || g.replay?.active || g.locked || g.story?.active) {
      last = null;
      return;
    }
    const pad = input.devices.get();
    if (!pad) {
      steps.next(0, 0, 0, dt, false);
      showPad(false);
      last = null;
      return;
    }
    const mask = maskOf(pad) & ~input.devices.block;
    const panel = g.drill?.active ? null : surface();
    const key = g.drill?.active ? 'range' : panel?.id;
    const ready = document.hasFocus() && !document.hidden;
    const dir = steps.next(mask, pad.axes[0], pad.axes[1], dt, ready && (last === key || key === 'title'));
    last = key;
    if (!ready) return;
    const hit = steps.edges;
    if (g.drill?.active) {
      if (dir || hit || Math.abs(pad.axes[2]) > 0.22 || Math.abs(pad.axes[3]) > 0.22) showPad(true);
      if (hit & (2 | 512)) g.drill.exit();
      else g.drill.control(pad, hit, dt);
      return;
    }
    if (panel?.id === 'atlas' && g.atlas.moveCursor(pad, dt)) showPad(true);
    if (!panel || (!dir && !hit)) return;
    showPad(true);
    if (input.rebinding) {
      if (hit & 2) input.rebinding('Escape');
      return;
    }
    input.controllerClick = true;
    try {
      if (hit & 2) {
        if (panel.back) here(panel.back).click();
      } else if (hit & 256 && panel.id === 'atlas') g.atlas.hide(g.atlas.autoResume);
      else if (hit & 4 && panel.id === 'atlas') g.atlas.markCursor();
      else if (hit & 8 && panel.id === 'atlas') g.atlas.clearPin();
      else if (hit & 512) confirm(g, panel, true);
      else if (hit & 1) confirm(g, panel);
      else if (hit & 16) tabs(g, panel, -1);
      else if (hit & 32) tabs(g, panel, 1);
      else if (dir) navigate(g, panel, dir, true);
    } finally {
      input.controllerClick = false;
    }
    if (
      g.locked ||
      g.story?.active ||
      g.drill?.active ||
      (g.started && here('paused').classList.contains('hidden'))
    )
      input.devices.releaseButtons();
    if (!g.locked && !g.story?.active && !g.drill?.active && !g.replay?.active) {
      const next = surface();
      if (next !== panel) {
        last = next?.id;
        if (next && next.id !== 'guide') focus(anchor(next));
        if (next?.id === 'guide') here('guide').querySelector('.modal-card').scrollTop = 0;
      }
    }
  };
}
