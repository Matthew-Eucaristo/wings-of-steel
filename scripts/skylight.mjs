import { gzipSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataUtils } from 'three';
import { WIDTH, HEIGHT, packLight, unpackLight } from '../src/materials/cubeUV.js';

// Only called by npm run bake-sky. GL readback deliberately never occurs
// during normal gameplay, including for the portable edition.
export async function bakeSkylight(run) {
  const count = await run(`(()=>{
   const g=window.game;
   g.frozen=true;
   const rt=g.world.envRT,r=g.renderer;
   if(!rt||rt.width!==${WIDTH}||rt.height!==${HEIGHT})throw Error('Expected live r170 environment');
   const gl=r.getContext(),prev=r.getRenderTarget();
   const raw=new Float32Array(rt.width*rt.height*4);
   try{
     r.setRenderTarget(rt);
     gl.readPixels(0,0,rt.width,rt.height,gl.RGBA,gl.FLOAT,raw);
     if(gl.getError()!==gl.NO_ERROR) throw Error('Half-float readback failed');
   }finally{r.setRenderTarget(prev)}
   window.__probe=raw;
   return raw.length;
 })()`);
  const pixels = new Uint16Array(count);
  let max = 0;
  for (let n = 0; n < count; n += 65536) {
    const chunk = await run('Array.from(__probe.subarray(' + n + ',' + (n + 65536) + '))');
    for (const [i, value] of chunk.entries()) {
      if (!Number.isFinite(value)) throw Error('Bad sky sample');
      max = Math.max(max, value);
      pixels[n + i] = DataUtils.toHalfFloat(value);
    }
  }
  if (max <= 1) throw Error('Missing sky highlights');
  const bytes = packLight(pixels);
  const restored = unpackLight(bytes);
  if (!pixels.every((v, i) => v === restored[i])) throw Error('Light map does not round-trip');
  const path = fileURLToPath(new URL('../public/light/halvard-r170.bin', import.meta.url));
  mkdirSync(dirname(path), { recursive: true });
  const archive = gzipSync(new Uint8Array(bytes), { level: 9 });
  writeFileSync(path, archive);
  console.log('Stored', count, 'half-float samples in', archive.length, 'bytes');
}
