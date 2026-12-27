import { FRAME_TARGETS } from './frameBudget.js';
import { ui } from './locale/interface.js';
export const defaults = {
  aa: 'fxaa',
  ao: 'ssao',
  airDetail: 'balanced',
  reflections: true,
  indirect: true,
  rooms: true,
  mist: true,
  shadows: true,
  bloom: true,
  cinemaFocus: true,
  grain: true,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  comfort: matchMedia('(prefers-reduced-motion: reduce)').matches,
  range: 1,
  foliage: true,
  dynamicScale: true,
  targetFPS: 60,
  scale: 1,
};
const options = [
  [
    'aa',
    'Anti-aliasing',
    [
      ['off', 'Off'],
      ['fxaa', 'FXAA'],
      ['smaa', 'SMAA'],
      ['taa', 'TAA'],
    ],
  ],
  [
    'range',
    'View distance',
    [
      [0.7, 'Near'],
      [1, 'Far'],
      [1.4, 'Panoramic'],
    ],
  ],
  [
    'scale',
    'Render scale',
    [
      [0.65, '65%'],
      [0.8, '80%'],
      [1, '100%'],
      [1.2, '120%'],
    ],
  ],
  ['dynamicScale', 'Adaptive resolution'],
  ['targetFPS', 'Adaptive target', FRAME_TARGETS.map((fps) => [fps, fps + ' FPS'])],
  ['shadows', 'Sun shadows'],
  [
    'ao',
    'Ambient occlusion',
    [
      ['off', 'Off'],
      ['ssao', 'SSAO'],
      ['gtao', 'GTAO'],
    ],
  ],
  ['indirect', 'Indirect light · probe grid'],
  ['rooms', 'Window interiors'],
  ['mist', 'Volumetric fog'],
  [
    'airDetail',
    'Fog & SSAO detail',
    [
      ['balanced', 'Balanced'],
      ['native', 'Native'],
    ],
  ],
  ['bloom', 'Bloom'],
  ['motion', 'Speed blur & lens effects'],
  ['reflections', 'Screen-space reflections'],
  ['comfort', 'Steady camera · fixed FOV'],
  ['cinemaFocus', 'Cutscene depth of field'],
  ['grain', 'Film grain'],
  ['foliage', 'Grass & particles'],
];

export function bindGraphics(game, save) {
  const box = document.getElementById('graphics-grid');
  const prefs = game.prefs;
  const inputs = options.map(([id, label, values]) => {
    const row = document.createElement('label');
    row.textContent = label;
    const input = document.createElement(values ? 'select' : 'input');
    if (values) {
      for (const [value, title] of values) input.add(new Option(title, value));
      if (!values.some(([value]) => prefs[id] === value)) prefs[id] = defaults[id];
    } else input.type = 'checkbox';
    input.id = 'gfx-' + id;
    input.onchange = () => {
      prefs[id] = !values ? input.checked : typeof defaults[id] === 'number' ? +input.value : input.value;
      game.setQuality(prefs.quality, false);
      sync();
      save(prefs);
    };
    row.append(input);
    box.append(row);
    return { id, input, label, row, values };
  });
  const sync = () => {
    for (const { id, input, label, row, values } of inputs) {
      row.firstChild.data = ui(game, label);
      if (values) values.forEach(([, title], index) => (input.options[index].text = ui(game, title)));
      if (values) input.value = prefs[id];
      else input.checked = prefs[id];
      input.disabled =
        (id === 'targetFPS' && !prefs.dynamicScale) ||
        (id === 'cinemaFocus' && (prefs.comfort || prefs.quality === 0)) ||
        (prefs.quality === 0 &&
          ['ao', 'airDetail', 'mist', 'reflections', 'rooms', 'indirect', 'shadows', 'bloom'].includes(id));
    }
    document.getElementById('quality-note').textContent = ui(
      game,
      prefs.quality === 0
        ? 'Low disables shadows, bloom, AO, reflections and fog. SMAA and TAA fall back to FXAA.'
        : prefs.dynamicScale
          ? 'Resolution adapts to the target FPS and your display during combat.'
          : 'Fixed resolution. Render scale is limited by your preset and display.',
    );
  };
  return sync;
}
