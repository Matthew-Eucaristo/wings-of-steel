import * as T from 'three';
import { mulberry32 } from '../random.js';
import { underCanopy } from './canopy.js';

// World-space period, with zero opacity at the wrap and near the lens.
// The same small points catch the sun as pollen in daylight.
export function fireflies(w) {
  const rng = mulberry32(658931);
  const data = new Float32Array(1900 * 3);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 72;
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.BufferAttribute(data, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: w.uniformsTime, pixels: { value: 0 }, night: w.moonlight, brightness: { value: 0 } },
    vertexShader: `
      uniform float time,pixels,night,brightness;
      varying float opacity,glint;
      void main(){
        float seed=fract(dot(position,vec3(.913,.271,.143)));
        float t=time*(.53+.7*seed)+position.y;
        float cycle=pow(.5+.5*sin(t*1.56+position.x),3.);
        vec3 drift=vec3(.43*time+1.7*sin(.73*t),.81*cos(t)+.45*sin(t*.395),.2*time+1.01*sin(t));
        vec3 d=mod(position+drift-cameraPosition+36.,72.)-36.;
        vec3 q=cameraPosition+d;
        float dist=length(d);
        opacity=brightness*smoothstep(2.,5.,dist)*(1.-smoothstep(24.,36.,dist))*smoothstep(.02,1.15,q.y);
        opacity*=mix(.125+.185*cycle,(.038+.98*cycle)*(1.-smoothstep(8.,46.,q.y)),night);
        glint=seed;
        float diameter=(.025+seed*.054)*pixels*projectionMatrix[1].y/max(1.,dist);
        gl_PointSize=clamp(diameter*(1.+night*1.43),1.32,11.5);
        gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
      }
    `,
    fragmentShader: `
      varying float opacity,glint;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r2=dot(p,p);
        float a=(1.-smoothstep(.0,1.,r2))*.34+1.-smoothstep(.0,.136,r2);
        gl_FragColor=vec4(mix(vec3(1.,.65,.17),vec3(1.,1.,.39),glint),opacity*a);
      }
    `,
  });
  const points = new T.Points(geom, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.name = 'Pollen and fireflies';
  w.scene.add(points);
  return function update(eye, game) {
    const light = underCanopy(eye) * (1 - w.rainfall.value);
    points.visible = !!(game.prefs.foliage && !game.prefs.comfort && game.quality > 0 && light > 0.015);
    if (!points.visible) return;
    geom.setDrawRange(0, game.quality === 2 ? 1900 : 1190);
    mat.uniforms.pixels.value = w.renderer.domElement.height;
    mat.uniforms.brightness.value = light;
  };
}
