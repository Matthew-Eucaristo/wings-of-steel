import { menuPilot } from './input/menuPilot.js';
import { ui } from './locale/interface.js';
import {
  createElement,
  Swords,
  BookOpen,
  Shield,
  Users,
  Settings,
  Map,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
} from 'lucide';

const icon = (node) => {
  const el = createElement(node);
  el.setAttribute('aria-hidden', 'true');
  return el;
};

export function bindMenu(game) {
  const title = document.getElementById('title');
  const buttons = [...title.querySelectorAll('nav button')];
  const mark = (button) => {
    buttons.forEach((b) => b.classList.toggle('active', b === button));
  };
  buttons.forEach((b, i) => {
    b.prepend(icon([Swords, BookOpen, Shield, Users, Settings, Map][i]));
    b.onpointerenter = b.onfocus = () => {
      if (!b.classList.contains('active')) game.audio.samples?.menuSound(false);
      mark(b);
    };
  });
  const sound = document.getElementById('sound');
  const screen = document.getElementById('fullscreen');
  function label(el, name, glyph) {
    name = ui(game, name);
    if (el.title === name) return;
    el.setAttribute('aria-label', name);
    el.title = name;
    el.replaceChildren(icon(glyph));
  }
  const reflect = () => {
    label(
      sound,
      !game.audio.ctx || game.audio.muted ? 'Enable audio' : 'Mute audio',
      !game.audio.ctx || game.audio.muted ? VolumeX : Volume2,
    );
    label(
      screen,
      document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
      document.fullscreenElement ? Minimize : Maximize,
    );
  };
  sound.onclick = () => {
    const started = !!game.audio.ctx;
    game.audio.init();
    game.audio.muted = started && !game.audio.muted;
    game.audio.setVolume(game.prefs.volume);
    reflect();
  };
  screen.hidden = !document.fullscreenEnabled;
  screen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      screen.hidden = true;
    }
  };
  document.addEventListener('fullscreenchange', reflect);
  document.addEventListener('click', (event) => {
    reflect();
    const button = event.target.closest?.('button');
    if (button && button !== sound) game.audio.samples?.menuSound(true);
  });
  reflect();
  const ash = document.getElementById('ash');
  for (let i = 0; i < 56; i++) {
    const spark = document.createElement('i');
    const s = 1 + Math.random() * 2;
    spark.style.cssText = `left:${Math.random() * 95}%;top:${40 + Math.random() * 70}%;height:${s}px;width:${s * 0.6}px;animation-duration:${5 + Math.random() * 10}s;animation-delay:-${Math.random() * 15}s`;
    ash.append(spark);
  }
  game.menuInput = menuPilot(game);
}
