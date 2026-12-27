// One deterministic four-minute front. All tracks use simulation time so a
// pause or a hit stop freezes both the sky and the water on the streets.
import { Color, MathUtils, Vector3 } from 'three';
const presets = {
  dusk: {
    elev: 19,
    az: 246,
    turb: 7,
    ray: 1.4,
    fogC: '#cdbca9',
    fogD: 0.00185,
    sunC: '#ffdbad',
    sunI: 4.05,
    hemiSky: '#bcd2ff',
    hemiGnd: '#6b5a44',
    hemiI: 0.55,
    envI: 0.55,
    exp: 1,
    mood: 0,
    lamp: 0.18,
    night: 0,
    storm: 0,
    haze: [0.48, 0.53, 0.62],
    hazeK: 0.43,
    tint: '#ffffff',
  },
  storm: {
    elev: 28,
    az: 165,
    turb: 14,
    ray: 0.45,
    fogC: '#7b8792',
    fogD: 0.0022,
    sunC: '#c8d6e6',
    sunI: 1.85,
    hemiSky: '#98adc0',
    hemiGnd: '#434a4c',
    hemiI: 0.72,
    envI: 0.48,
    exp: 0.94,
    mood: 0.65,
    lamp: 0.62,
    night: 0,
    storm: 1,
    haze: [0.52, 0.56, 0.6],
    hazeK: 0.62,
    tint: '#9aa2ac',
  },
  dawn: {
    elev: 7,
    az: 78,
    turb: 5.5,
    ray: 2,
    fogC: '#d6c4b8',
    fogD: 0.0017,
    sunC: '#ffbfa0',
    sunI: 2.9,
    hemiSky: '#d8c8e8',
    hemiGnd: '#5e5144',
    hemiI: 0.6,
    envI: 0.58,
    exp: 1.02,
    mood: 0.15,
    lamp: 0.18,
    night: 0,
    storm: 0,
    haze: [0.68, 0.54, 0.55],
    hazeK: 0.46,
    tint: '#ffe4d4',
  },
  aurora: {
    elev: 23,
    az: 225,
    turb: 2.8,
    ray: .68,
    fogC: '#6687a5',
    fogD: 0.00207,
    sunC: '#f0d8c8',
    sunI: 2.36,
    hemiSky: '#8daedc',
    hemiGnd: '#48415a',
    hemiI: .95,
    envI: .42,
    exp: 1.04,
    mood: .66,
    lamp: 1,
    night: .98,
    storm: 0,
    haze: [.112, .208, .294],
    hazeK: .6,
    tint: '#adc2dd',
  },
  moon: {
    elev: 34,
    az: 310,
    turb: 2,
    ray: 0.2,
    fogC: '#101a28',
    fogD: 0.0024,
    sunC: '#93b8e8',
    sunI: 1.1,
    hemiSky: '#2c4468',
    hemiGnd: '#141a24',
    hemiI: 0.5,
    envI: 0.22,
    exp: 0.88,
    mood: 0.95,
    lamp: 1,
    night: 1,
    storm: 0,
    haze: [0.019, 0.03, 0.052],
    hazeK: 0.64,
    tint: '#2e3c50',
  },
};
const colors = ['fogC', 'sunC', 'hemiSky', 'hemiGnd', 'haze', 'tint'];
const numbers = Object.keys(presets.dawn).filter((name) => !colors.includes(name) && name !== 'az');
for (const p of Object.values(presets)) {
  p.haze = new Color().fromArray(p.haze);
  for (const c of colors) if (c !== 'haze') p[c] = new Color(p[c]);
}

const timeline = [
  [0, 'dawn'],
  [18, 'dawn'],
  [50, 'storm'],
  [86, 'storm'],
  [122, 'dusk'],
  [153, 'dusk'],
  [181, 'moon'],
  [212, 'moon'],
  [240, 'dawn'],
];
export const PERIOD = 240;
const sm = MathUtils.smoothstep;
const tempDir = new Vector3(),
  origin = new Vector3(),
  vertical = new Vector3(0, 1, 0);

export function climateSample(preset, clock = 0, out = {}) {
  const t = ((clock % PERIOD) + PERIOD) % PERIOD;
  let a = presets[preset] || presets.dusk,
    b = a,
    blend = 0;
  if (preset === 'cycle') {
    let i = 1;
    while (t >= timeline[i][0]) ++i;
    const [start, from] = timeline[i - 1],
      [end, to] = timeline[i];
    a = presets[from];
    b = presets[to];
    blend = a === b ? 0 : sm(t, start, end);
  }
  for (const key of numbers) out[key] = MathUtils.lerp(a[key], b[key], blend);
  // Move through north at sunrise instead of jumping backwards over the sky.
  out.az = (a.az + (((b.az - a.az + 540) % 360) - 180) * blend + 360) % 360;
  for (const key of colors) (out[key] ??= new Color()).lerpColors(a[key], b[key], blend);
  out.rain = preset === 'cycle' ? sm(t, 32, 53) * (1 - sm(t, 82, 106)) : a.storm;
  out.wet = preset === 'cycle' ? sm(t, 36, 68) * (1 - sm(t, 94, 150)) : a.storm;
  return out;
}

export function illuminate(w, preset, elapsed) {
  const cfg = (w.climate = climateSample(preset, elapsed, w.climate));
  w.wet.value = cfg.wet;
  w.lampPower.value = cfg.lamp;
  w.rainfall.value = cfg.rain;
  w.overcast.value = cfg.storm;
  w.moonlight.value = cfg.night;
  w.winter.value = preset === 'aurora' ? 1 : 0;
  if (w.townMats) {
    w.townMats.roofs.roughness = 0.71 - 0.39 * cfg.wet;
    w.townMats.stones.roughness = 0.88 - 0.35 * cfg.wet;
  }
  const u = w.sky.material.uniforms;
  u.turbidity.value = cfg.turb;
  u.rayleigh.value = cfg.ray;
  w.sunDir.setFromSphericalCoords(1, MathUtils.degToRad(90 - cfg.elev), MathUtils.degToRad(cfg.az));
  u.sunPosition.value.copy(w.sunDir);
  w.lightMatrix.lookAt(origin, tempDir.copy(w.sunDir).negate(), vertical);
  w.invLightMatrix.copy(w.lightMatrix).invert();
  w.scene.fog.color.copy(cfg.fogC);
  w.baseFog = cfg.fogD;
  w.setViewRange(w.viewRange ?? 1);
  w.sun.color.copy(cfg.sunC);
  w.sun.intensity = w.baseSunI = cfg.sunI;
  w.hemi.color.copy(cfg.hemiSky);
  w.hemi.groundColor.copy(cfg.hemiGnd);
  w.hemi.intensity = cfg.hemiI;
  w.scene.environmentIntensity = cfg.envI;
  w.renderer.toneMappingExposure = cfg.exp;
  if (w.gameRef?.post?.u?.uMood) w.gameRef.post.u.uMood.value = cfg.mood;
  if (w.mtnHazeC) {
    w.mtnHazeC.value.copy(cfg.haze);
    w.mtnHazeK.value = cfg.hazeK;
    w.mtnMat?.color.copy(cfg.tint);
  }
}
