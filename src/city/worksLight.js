import * as T from 'three';
import { AIRYARD } from '../field.js';

// A two-channel, metre-spaced light and traffic pattern for the entire yard.
// Rebuilt only on changes to the plan, never once per frame. A single
// texture read replaces per-light loops and point shadows along the aisles.
const size = 512;
const center = size / 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
export class WorksLight {
  constructor() {
    this.dirty = false;
    this.tiles = [];
    this.data = new Uint8Array(size * size * 2);
    this.texture = new T.DataTexture(this.data, size, size, T.RGFormat, T.UnsignedByteType);
    this.texture.generateMipmaps = true;
    this.texture.minFilter = T.LinearMipmapLinearFilter;
    this.texture.magFilter = T.LinearFilter;
    this.texture.needsUpdate = true;
  }
  rebuild(sections) {
    this.tiles.length = 0;
    for (const section of sections) {
      for (const h of section.houses) {
        const r = Math.ceil(Math.hypot(h.w, h.d) * 0.5 + 11);
        const baseX = center + h.x - AIRYARD.x,
          baseZ = center + h.z - AIRYARD.z;
        const c = Math.cos(h.yaw),
          s = Math.sin(h.yaw);
        const light = [];
        for (let z = Math.max(0, Math.floor(baseZ - r)); z < Math.min(size, baseZ + r); z++) {
          for (let x = Math.max(0, Math.floor(baseX - r)); x < Math.min(size, baseX + r); x++) {
            const dx = x + 0.5 - baseX,
              dz = z + 0.5 - baseZ;
            const u = Math.abs(c * dx - s * dz),
              v = Math.abs(s * dx + c * dz);
            const a = u - h.w / 2,
              b = v - h.d / 2;
            if (a < -0.9 && b < -0.9) continue;
            const distance = Math.max(0, a, b);
            if (distance > 11) continue;
            const face = b >= a;
            const width = face ? h.w : h.d;
            const bays = Math.max(2, Math.round(width / 5.46));
            const bay = ((face ? u : v) / width) * bays + 0.5 * bays;
            const offset = ((bay - Math.floor(bay) - 0.5) * width) / bays;
            const apron = face ? clamp((5.8 + 0.04 * b - u) * 1.47) * clamp((10 - b) * 0.71) : 0;
            const pane =
              0.51 * Math.exp(-0.047 * distance * distance) * (0.44 + 0.56 * Math.exp(-0.42 * offset * offset));
            const door = face ? 1.15 * Math.exp(-0.048 * (u * u + (b - 1.89) ** 2)) : 0;
            let glow = (door + pane * (1 - 0.57 * apron)) * clamp(1.07 - 0.26 * Math.max(0, Math.min(a, b)));
            glow *= clamp(1 + Math.max(a, b));
            if (glow < 0.004 && apron < 0.004) continue;
            light.push(2 * (z * size + x), Math.round(184 * glow), Math.round(apron * 252));
          }
        }
        this.tiles.push({ house: h, stamp: new Uint32Array(light) });
      }
    }
    this.dirty = true;
    this.flush();
  }
  invalidate(h) {
    if (h.siding != null) this.dirty = true;
  }
  flush() {
    if (!this.dirty) return false;
    const data = this.data;
    data.fill(0);
    for (const { house, stamp } of this.tiles) {
      if (house.dead) continue;
      for (let i = 0; i < stamp.length; i += 3) {
        const j = stamp[i];
        data[j] = Math.min(255, data[j] + stamp[i + 1]);
        data[j + 1] = Math.max(data[j + 1], stamp[i + 2]);
      }
    }
    this.dirty = false;
    this.texture.needsUpdate = true;
    return true;
  }
}
export const paving = `
  vec2 sidingLight=vec2(0.);
  if(apron>.005){
    sidingLight=texture2D(uSiding,yard/512.+.5).rg;
    float walk=sidingLight.g;
    float roads=min(abs(mod(abs(yard.x)-26.,37.)-18.5),abs(yard.y));
    tm=max(tm,apron*(.88+walk*.12));
    float wear=clamp(.6+macro*.49-cob.r*.5,0.,1.);
    float breakUp=smoothstep(.122,.39,macro*.6+cob.r*.53);
    float aaW=.054+fwidth(roads);
    float stripe=(1.-smoothstep(.052,aaW+.17,abs(roads-4.5)))*step(abs(yard.x),178.);
    float middle=1.-smoothstep(.1,aaW+.19,roads);
    float gap=1.-smoothstep(1.61,1.83,abs(mod(yard.x+yard.y,6.)-3.));
    float paint=stripe+.56*middle*gap;
    float stripes=1.-smoothstep(.37,.48+aaW,abs(fract((abs(yard.x)+abs(yard.y))*.56)-.5)*2.);
    float edge=1.-smoothstep(.21,.4,abs(walk-.505));
    float laneFade=1.-smoothstep(77.,146.,length(vViewPosition));
    paint=mix(paint,stripes*1.19,edge);
    cb=mix(cb,cb*vec3(.66,.715,.76),apron*walk*wear);
    cb=mix(cb,vec3(.68,.389,.097),apron*clamp(paint,0.,1.)*breakUp*wear*laneFade);
  }
`;
export const spill = `
 totalEmissiveRadiance+=vec3(1.,.385,.102)*uLamp*sidingLight.r*
                        (diffuseColor.rgb*3.26+vec3(.109)+.231*puddles)*apron;
`;
