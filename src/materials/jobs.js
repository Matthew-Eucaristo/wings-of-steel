import { wildflowerAtlas } from './woodland.js';
import * as paint from './recipe.js';

// Fixed jobs only. One-off uniforms and personal insignia are made on demand.
export const jobs = new Map([
  ['facade', paint.facadeTextures],
  ['cobble', paint.cobbleTextures],
  ['roof', paint.roofTextures],
  ['grass', paint.grassTextures],
  ['bark', paint.barkTextures],
  ['duff', paint.duffTextures],
  ['stone', paint.stoneWallTextures],
  ['cape-survey-survey', paint.capeTexture],
  ['geology', paint.geology],
  ['leaf', paint.leafTextures],
  ['wildflower', wildflowerAtlas],
  ['skin', paint.skinTextures],
]);

export function paintJob(name) {
  const draw = jobs.get(name);
  if (!draw) throw new Error('Unknown material recipe');
  return draw();
}

export function rasterize(data) {
  const transfer = [];
  function read({ canvas, srgb, repeat, anisotropy }) {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    transfer.push(pixels.data.buffer);
    return { pixels, srgb, repeat, anisotropy };
  }
  const result = data.map ? { map: read(data.map), normalMap: read(data.normalMap) } : read(data);
  return { result, transfer };
}
