import {
  CubeUVReflectionMapping,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
} from 'three';
import { asset } from '../assets.js';
import { WIDTH, HEIGHT, unpackLight } from './cubeUV.js';

// The lighting environment is the same unpainted sky at every launch.
// Only the sun, weather, reflections, and live colour/intensity vary.
// If the optional copy is missing, regenerate from the source shader.
export async function loadSkylight() {
  if (typeof DecompressionStream !== 'function') return null;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('bake-sky')) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4800);
  try {
    const res = await fetch(asset('light/halvard-r170.bin'), { signal: controller.signal });
    if (!res.ok || !res.body) return null;
    const pixels = unpackLight(
      await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    );
    const map = new DataTexture(pixels, WIDTH, HEIGHT, RGBAFormat, HalfFloatType);
    map.mapping = CubeUVReflectionMapping;
    map.name = 'Halvard · prefiltered sky';
    map.colorSpace = LinearSRGBColorSpace;
    map.minFilter = map.magFilter = LinearFilter;
    map.generateMipmaps = false;
    map.flipY = false;
    map.needsUpdate = true;
    return map;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
