import * as T from 'three';
import { mulberry32 } from '../util.js';
import { applyProbes } from '../irradiance.js';

const tile = 512;
function surface() {
  const c = document.createElement('canvas');
  c.width = c.height = tile;
  return c.getContext('2d', { willReadFrequently: true });
}

function texture(pixels, srgb) {
  const tex = new T.DataTexture(new Uint8Array(pixels.buffer), tile, tile);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  tex.flipY = true;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Pack glass coverage into the color texture and relief in tangent space.
// Work from the original height samples so the mortar joins across the seam.
function finish(c, h, glass, random, gain) {
  const map = c.getImageData(0, 0, tile, tile).data;
  const height = h.getImageData(0, 0, tile, tile).data;
  const mask = glass?.getImageData(0, 0, tile, tile).data;
  const normal = new Uint8Array(map.length);
  const m = tile - 1;
  for (let y = 0; y < tile; y++) {
    const up = 4 * tile * ((y - 1) & m),
      down = 4 * tile * ((y + 1) & m),
      row = 4 * tile * y;
    let stain = 0;
    for (let x = 0; x < tile; x++) {
      const i = row + 4 * x;
      const nx = gain * (height[row + 4 * ((x - 1) & m)] - height[row + 4 * ((x + 1) & m)]);
      const ny = gain * (height[down + 4 * x] - height[up + 4 * x]);
      const inv = 127.5 / Math.hypot(1, nx, ny);
      normal[i] = 127.5 + nx * inv;
      normal[i + 1] = 127.5 + ny * inv;
      normal[i + 2] = 127.5 + inv;
      normal[i + 3] = 255;
      const variance = (random() - 0.5) * 19;
      stain = 0.87 * stain + (random() - 0.5) * 5;
      for (let j = 0; j < 3; j++) map[i + j] += variance + stain;
      map[i + 3] = mask?.[i] ?? 255;
    }
  }
  return { map: texture(map, true), normalMap: texture(normal, false) };
}
function block(c, x, y, w, d, ink) {
  c.fillStyle = ink;
  c.fillRect(x, y, w, d);
}
function arch(c, x, y, r, foot) {
  c.beginPath();
  c.moveTo(x - r, foot);
  c.arc(x, y, r, Math.PI, 2 * Math.PI);
  c.lineTo(x + r, foot);
  c.closePath();
}
function bay() {
  const c = surface(),
    h = surface(),
    glass = surface();
  const rng = mulberry32(73191);
  block(c, 0, 0, tile, tile, '#847366');
  block(h, 0, 0, tile, tile, '#787878');
  for (let j = 0; j < 32; j++) {
    for (let i = -1; i < 10; i++) {
      const x = (i + 0.5 * (j % 2)) * 51.2,
        y = j * 16;
      const v = 127 + rng() * 54;
      block(c, x + 1, y + 0.87, 49.2, 14.25, `rgb(${v} ${v * 0.514 + rng() * 19} ${v * 0.34 + rng() * 18})`);
      block(c, x + 1, y + 0.9, 49, 1.5, '#f6b78266');
      block(c, x + 1, y + 13, 49, 1.67, '#4a271898');
      const g = 171 + Math.floor(19 * rng());
      block(h, x + 1, y + 0.85, 49, 14.2, `rgb(${g} ${g} ${g})`);
    }
  }
  // The alternating stone voussoirs, iron lintel, deep sill and fanlight
  // repeat exactly once per architectural bay. No per-window geometry.
  for (const ctx of [c, h]) {
    const relief = ctx === h;
    if (!relief) {
      const grad = c.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, '#130e15ac');
      grad.addColorStop(0.13, '#261a1b11');
      grad.addColorStop(0.86, '#19141900');
      grad.addColorStop(1, '#271a1784');
      block(c, 0, 0, 512, 512, grad);
      for (let i = 0; i < 90; i++) {
        const x = rng() * 423 + 33;
        block(c, x, 414, 1 + rng() * 6, 17 + rng() * 83, '#151a1d22');
      }
    }
    arch(ctx, 256, 216, 183, 429);
    ctx.fillStyle = relief ? '#707070' : '#38242a';
    ctx.fill();
    for (let i = 0; i < 19; i++) {
      const angle = Math.PI + (i * Math.PI) / 19,
        end = angle + Math.PI / 19 - 0.012;
      const key = i === 9;
      ctx.beginPath();
      ctx.arc(256, 216, key ? 190 : 180, angle, end);
      ctx.arc(256, 216, 144, end, angle, true);
      ctx.closePath();
      ctx.fillStyle = relief ? (key ? '#fefefe' : '#e7e7e7') : key ? '#dcc5a1' : i % 3 ? '#ae8667' : '#bf9472';
      ctx.fill();
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        block(
          ctx,
          256 + side * 162 - 17,
          215 + 22 * i,
          34,
          20,
          relief ? '#e2e2e2' : i % 2 ? '#b18365' : '#966049',
        );
      }
      block(ctx, 256 + side * 162 - 23, 209, 46, 12, relief ? 'white' : '#ceb694');
    }
    arch(ctx, 256, 216, 145, 405);
    ctx.fillStyle = relief ? '#474747' : '#211e22';
    ctx.fill();
  }
  for (const ctx of [c, h, glass]) {
    const relief = ctx === h,
      mask = ctx === glass;
    ctx.save();
    arch(ctx, 256, 216, 132, 398);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, 90, 0, 403);
    grad.addColorStop(0, '#495c6b');
    grad.addColorStop(0.4, '#738da0');
    grad.addColorStop(1, '#35465a');
    block(ctx, 0, 0, 512, 512, mask ? 'white' : relief ? '#989898' : grad);
    if (ctx === c)
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < 6; i++) {
          block(c, 124 + i * 44, 84 + j * 45, 44, 45, rng() < 0.28 ? '#16212658' : '#fff0ca1c');
          block(c, 125 + i * 44, 86 + j * 45, 42, 3, '#dce3dd51');
        }
    const metal = mask ? 'black' : relief ? '#cccccc' : '#282b31';
    for (let i = 1; i < 6; i++) block(ctx, 124 + 44 * i - 2.5, 0, i === 3 ? 8 : 5, 421, metal);
    for (let j = 1; j < 7; j++) block(ctx, 0, 84 + j * 45 - 2.5, 512, j === 3 ? 10 : 5, metal);
    ctx.restore();
    if (!mask) {
      block(ctx, 53, 403, 406, 28, relief ? '#ececec' : '#9f7961');
      block(ctx, 48, 401, 416, 8, relief ? '#ffffff' : '#e4cb9f');
      block(ctx, 52, 430, 406, 10, relief ? '#5d5d5d' : '#432b24');
      block(ctx, 0, 492, 512, 20, relief ? '#dfdfdf' : '#885747');
      block(ctx, 0, 492, 512, 4, relief ? '#eeeeee' : '#ba9476');
    }
  }
  return finish(c, h, glass, rng, 0.0071);
}

function standingSeams() {
  const c = surface(),
    h = surface(),
    rng = mulberry32(275413);
  block(h, 0, 0, 512, 512, '#7d7d7d');
  for (let i = 0; i < 8; i++) {
    const x = 64 * i;
    const v = 178 + 38 * rng();
    block(c, x, 0, 64, 512, `rgb(${v} ${v + 5} ${v + 4})`);
    for (let j = 0; j < 55; j++)
      block(c, x + 3 + rng() * 56, rng() * 512 - 125, rng() * 3, 36 + rng() * 320, '#1029300a');
    for (let j = 0; j < 2; j++) {
      const y = j * 256 + 111 * (i % 2);
      block(c, x, y, 64, 6, '#605955');
      block(c, x, y + 4, 64, 3, '#c4bda8');
      block(h, x, y, 64, 6, '#ababab');
      for (const s of [8, 52]) block(c, x + s, y + 1, 4, 4, '#49382c');
    }
    block(c, x, 0, 3, 512, '#353535');
    block(c, x + 3, 0, 2, 512, '#faf7ed');
    block(h, x + 1, 0, 4, 512, '#cdcdcd');
  }
  return finish(c, h, null, rng, 0.0094);
}

export function worksMaterials(world) {
  const walls = new T.MeshStandardMaterial({ ...bay(), vertexColors: true, roughness: 0.83 });
  const roofs = new T.MeshStandardMaterial({
    ...standingSeams(),
    vertexColors: true,
    metalness: 0.58,
    roughness: 0.54,
  });
  const trim = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.39, roughness: 0.61 });
  const stones = world.townMats.stones;
  trim.customProgramCacheKey = () => 'foundry-enamel';
  trim.onBeforeCompile = (sh) => {
    sh.uniforms.uShift = world.lampPower;
    sh.fragmentShader =
      'uniform float uShift;\n' +
      sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      // Cream enamel plates and brass pick up the light over the shutters.
      float lettering=smoothstep(.155,.29,diffuseColor.b)*smoothstep(.28,.59,diffuseColor.r);
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.69,.39)*uShift*(.1+.64*lettering);
    `,
      );
  };
  walls.customProgramCacheKey = () => 'aster-bays-1';
  walls.onBeforeCompile = (sh) => {
    sh.uniforms.uShift = world.lampPower;
    sh.uniforms.uCondensation = world.wet;
    sh.uniforms.uDark = world.moonlight;
    sh.uniforms.uInteriors = world.windows;
    sh.vertexShader =
      'attribute float address;varying vec3 vWorkshop;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vWorkshop=vec3(uv,address);`,
      );
    sh.fragmentShader =
      `
      varying vec3 vWorkshop;
      uniform float uShift,uCondensation,uDark;
      uniform bool uInteriors;
      float shiftHash(vec3 p){
        p=fract(p*.1631);
        p+=dot(p,p.zxy+17.83);
        return fract((p.x+p.z)*p.y);
      }
    ` +
      sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      float windowMask=diffuseColor.a;
      diffuseColor.a=1.;
      if(windowMask>.008){
        vec2 pane=fract(vWorkshop.xy);
        vec3 id=vec3(floor(vWorkshop.xy),vWorkshop.z);
        float shift=shiftHash(id);
        vec3 eye=normalize(vViewPosition);
        vec3 local=transpose(tbn)*eye;
        float grazing=pow(1.-clamp(dot(normalize(vNormal),eye),0.,1.),3.);
        float lit=step(shift,.12+.53*uShift);
        vec3 hot=mix(vec3(1.16,.39,.106),vec3(1.49,.855,.356),shiftHash(id+13.));
        vec3 lumen=vec3(.084,.134,.17)*(.32+.63*pane.y)*(1.-uDark*.68);
        float beam=.95;
        float pendant=0.;
        float layer=1.-smoothstep(39.,104.,length(vViewPosition));
        if(uInteriors&&layer>.001){
          vec2 rp=pane-.41*local.xy/max(.12,local.z);
          float under=step(.25,rp.y);
          float truss=1.-.77*smoothstep(.437,.47,abs(fract(rp.x+id.z*.31)-.5));
          float cable=1.-smoothstep(.002,.01,abs(fract(rp.x)-.5));
          float occlude=mix(.39,1.,under)*truss;
          float bulb=length(fract(rp)-vec2(.5,.62));
          pendant=1.-smoothstep(.02,.075,bulb);
          beam=mix(beam,occlude*(1.-.64*cable*step(.62,fract(rp.y))),layer);
        }
        vec3 glow=lumen+hot*(.07+(.32+.42*shiftHash(id+.6))*uShift*uShift)*lit*beam*(.52+.72*pane.y+pendant*layer);
        totalEmissiveRadiance+=glow*windowMask*(1.-.64*grazing);
        normal=normalize(mix(normal,normalize(vNormal),windowMask*.98));
        roughnessFactor=mix(roughnessFactor,.245-.11*uCondensation,windowMask);
        metalnessFactor=mix(metalnessFactor,.37+.29*grazing,windowMask);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.079,.105),windowMask*.63);
      }`,
      );
  };
  for (const mat of [walls, roofs, trim]) {
    applyProbes(mat, world.shelter.probes);
    world.sunfield.receive(mat);
  }
  return { walls, roofs, trim, stones };
}
