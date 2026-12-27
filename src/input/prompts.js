import { formatKey } from '../util.js';
import { guideKeys } from '../locale/controls.js';

const symbols = {
  hookL: 'LT',
  hookR: 'RT',
  reel: 'A',
  boost: 'LB',
  spear: '↓',
  reloadBlade: '↑',
  command: '→',
  viewToggle: '←',
  interact: 'R3',
  retryTrial: 'R3',
  pacer: 'VIEW',
  map: 'VIEW',
  replay: 'VIEW',
  hookMode: 'B',
  orbit: 'L3',
  reloadGas: 'Y',
  left: 'LS ←',
  right: 'LS →',
  forward: 'LS ↑',
  back: 'LS ↓',
  roll: 'A',
};
const combos = {
  'boost forward left back right': 'LB + LS',
  'boost left right': 'LB + LS ↔',
  'back boost': 'LS ↓ + LB',
  'orbit middle': 'L3',
  'left right': 'LS ↔',
};
export function buttonName(game, action) {
  const pad = game.input?.usingPad && symbols[action];
  return pad || formatKey(game.prefs.binds[action]);
}
export function fieldKey(sequence, key, id, pad) {
  if (sequence === 'twin') return pad ? 'LT + RT' : id ? 'Klik Kanan' : 'Right-Click';
  if (sequence === 'slash') return pad ? 'X' : id ? 'Klik Kiri' : 'Left-Click';
  return (pad && combos[sequence]) || guideKeys(sequence, key, id);
}
