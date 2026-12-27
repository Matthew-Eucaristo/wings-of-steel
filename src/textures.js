import * as THREE from 'three';
import { wildflowerAtlas } from './materials/woodland.js';
import * as recipes from './materials/recipe.js';

const cache = new Map();

function createTexture(layer) {
  const { srgb, repeat, anisotropy } = layer;
  let canvas = layer.canvas;
  if (!canvas) {
    // Retain a normal, CPU-backed canvas for later WebGL context restores.
    canvas = document.createElement('canvas');
    canvas.width = layer.pixels.width;
    canvas.height = layer.pixels.height;
    canvas.getContext('2d', { willReadFrequently: true }).putImageData(layer.pixels, 0, 0);
  }
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// A worker and a synchronous fallback may finish the same surface. Never
// replace a texture that is already owned by live materials in the world.
export function installSurface(name, data) {
  if (!cache.has(name)) {
    const texture = data.map
      ? { map: createTexture(data.map), normalMap: createTexture(data.normalMap) }
      : createTexture(data);
    cache.set(name, texture);
  }
  return cache.get(name);
}
function cached(name, recipe, ...args) {
  return cache.get(name) ?? installSurface(name, recipe(...args));
}

export function facadeTextures() {
  return cached('facade', recipes.facadeTextures);
}
export function roofTextures() {
  return cached('roof', recipes.roofTextures);
}
export function cobbleTextures() {
  return cached('cobble', recipes.cobbleTextures);
}
export function grassTextures() {
  return cached('grass', recipes.grassTextures);
}
export function stoneWallTextures() {
  return cached('stone', recipes.stoneWallTextures);
}
export function duffTextures() {
  return cached('duff', recipes.duffTextures);
}
export function barkTextures() {
  return cached('bark', recipes.barkTextures);
}
export function skinTextures() {
  return cached('skin', recipes.skinTextures);
}
export function wildflowers() {
  return cached('wildflower', wildflowerAtlas);
}
export function leafTextures() {
  return cached('leaf', recipes.leafTextures);
}
export function capeTexture(style = 'survey', crest = 'survey') {
  return cached('cape-' + style + '-' + crest, recipes.capeTexture, style, crest);
}
export function smokeSprite() {
  return cached('smoke', recipes.smokeSprite);
}
export function glowSprite() {
  return cached('glow', recipes.glowSprite);
}
export function cloudSprite(seed = 1) {
  return cached('cloud-' + seed, recipes.cloudSprite, seed);
}
export function metalTexture() {
  return cached('metal', recipes.metalTexture);
}
export function geology() {
  return cached('geology', recipes.geology);
}
