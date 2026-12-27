import { geology } from '../textures.js';
import { applyProbes } from '../irradiance.js';

// The blocks and their mortar repeat at metre scale. Runoff, mineral
// bands, copper and lichen share the crags' geology at two much larger
// world scales, independently of UV seams and of broken wall sections.
export function limestone(w) {
  const m = w.wallMaterial();
  m.normalScale.set(0.94, 0.94);
  m.customProgramCacheKey = () => 'halvard-lime-1';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWeatherRock = { value: geology() };
    sh.uniforms.uSoak = w.wet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAshlar;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vAshlar=(modelMatrix*vec4(transformed,1.)).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAshlar;
        uniform sampler2D uWeatherRock;
        uniform float uSoak;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 across=vAshlar.xz;
        float level=vAshlar.y;
        vec3 rock=texture2D(uWeatherRock,(across+vec2(.39,.84)*level)/124.).rgb;
        vec3 run=texture2D(uWeatherRock,across/17.+vec2(.29,-.16)*level/42.).rgb;
        // A slow wash at the foot, sharp vertical deposits below the coping.
        float ground=1.-smoothstep(1.,10.+rock.x*13.,level+run.y*7.-5.);
        float lime=1.-smoothstep(0.,1.,abs(level-23.)*.62);
        float edgeWet=1.-smoothstep(.0,6.,abs(level-48.3)+rock.b*1.76);
        float drip=smoothstep(.36,.74,run.g*.69+.31*rock.b);
        float staining=clamp(ground*.81+drip*(.24+.61*edgeWet+.21*rock.b),0.,1.);
        vec3 dryLime=vec3(.95,.91,.858)*(.72+rock.y*.54+.145*(rock.r-.51));
        vec3 patina=mix(vec3(.385,.35,.286),vec3(.29,.401,.283),smoothstep(.34,.61,run.g+rock.r*.215));
        float channel=smoothstep(.51,.83,run.r)*smoothstep(.265,.685,rock.g);
        float absorb=clamp(.32+.58*run.b+.25*drip,0.,1.)*uSoak;
        diffuseColor.rgb*=mix(dryLime,patina,staining)*(.97+.09*run.x-.28*channel-.11*lime)*(1.-absorb*.38);
        float contact=1.-smoothstep(.0,3.5,level);
        diffuseColor.rgb*=1.-.42*contact;
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(.93-.09*rock.g,.37,absorb);`,
      );
  };
  applyProbes(m, w.shelter.probes);
  w.sunfield.receive(m);
  return m;
}
