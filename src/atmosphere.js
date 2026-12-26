import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Reuse the opaque depth from RenderPass. The composer swaps targets depending
// on enabled passes, so bind the actual read buffer only at render time.
export class AtmospherePass extends ShaderPass {
  constructor(camera, world) {
    super({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tSun: { value: null },
        tAmbient: { value: null },
        reflections: { value: false },
        horizonAO: { value: false },
        invProjection: { value: new THREE.Matrix4() },
        viewToWorld: { value: new THREE.Matrix4() },
        shadowMatrix: { value: new THREE.Matrix4() },
        sunDirection: { value: new THREE.Vector3() },
        fogTint: { value: new THREE.Color() },
        sunTint: { value: new THREE.Color() },
        density: { value: 0 },
        ambient: { value: 0 },
        shafts: { value: false },
        volume: { value: true },
        windTime: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        #include <packing>
        varying vec2 vUv;
        uniform sampler2D tDiffuse, tDepth, tSun, tAmbient;
        uniform bool horizonAO, reflections;
        uniform mat4 invProjection, viewToWorld, shadowMatrix;
        uniform vec3 sunDirection, fogTint, sunTint;
        uniform float density, ambient, windTime;
        uniform bool shafts, volume;
        float clean(float x) { return x >= 0.0 ? min(x,32.0) : 0.0; }
        vec3 viewPos(vec2 uv) {
          vec4 p = invProjection * vec4(vec3(uv,texture2D(tDepth,uv).r)*2.-1.,1.);
          return p.xyz / p.w;
        }
        float dither() {
          return fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        }
        // Spiral hemisphere estimate. Work in view metres so the search
        // radius stays stable through FOV changes. Reject unrelated layers.
        float occlusion(vec3 p, vec3 n, float seed) {
          float radius = clamp(-p.z * .062, .22, 3.3);
          vec2 scale = .5 * radius / (-p.z * vec2(invProjection[0][0],invProjection[1][1]));
          vec2 dir = vec2(cos(seed),sin(seed));
          float sum = 0.;
          for(int i=0;i<10;i++){
            dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
            vec2 uv = vUv + scale * dir * (.09 + float(i)*.096);
            vec3 v = viewPos(clamp(uv,vec2(0.),vec2(1.))) - p;
            float dist = max(.001,length(v));
            sum += max(dot(n,v)/dist-.09,0.) * (1.-smoothstep(.08,1.,dist/radius));
          }
          return 1.-min(.56,sum*.22*ambient)*(1.-smoothstep(60.,180.,-p.z));
        }
        // Ray march in camera space. Discard off-screen and missed rays:
        // the PBR sky reflection already in the scene is our fallback.
        vec2 projectUV(vec3 p) {
          return .5 - .5 * p.xy/(p.z * vec2(invProjection[0][0], invProjection[1][1]));
        }
        vec3 reflectWet(vec3 lit, vec3 p, float mask, float jitter) {
          vec3 world = (viewToWorld*vec4(p,1.)).xyz;
          bool water=mask>.69;
          if (!water && abs(world.y)>.11) return lit;
          vec3 up = vec3(viewToWorld[0].y,viewToWorld[1].y,viewToWorld[2].y);
          vec3 normal = up;
          if(water){
            vec2 phase=world.xz*vec2(2.2,1.8) + vec2(1.73,-1.36)*windTime;
            vec3 ripple=vec3(sin(phase.x+cos(phase.y)),0.,sin(phase.y+cos(phase.x)));
            normal=normalize(up+.023*(ripple*mat3(viewToWorld)));
          }
          vec3 ray=reflect(normalize(p),normal);
          float incidence=dot(ray,up);
          if(incidence<.025) return lit;
          vec3 start=p+normal*.055;
          float low=0.;
          for(int i=0;i<18;i++){
            float k=float(i)+.66+.28*jitter;
            float distanceAlong=.21*k+.23*k*k;
            vec3 q=start+distanceAlong*ray;
            if(q.z>=-.14) break;
            vec2 uv=projectUV(q);
            if(any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998)))) break;
            float diff=viewPos(uv).z-q.z;
            if(diff>0.) {
              // Refine the first intersection to keep railings and lamp posts crisp.
              float high=distanceAlong;
              for(int j=0;j<4;j++) {
                float mid=(low+high)*.5;
                vec3 probe=start+mid*ray;
                if(viewPos(projectUV(probe)).z > probe.z) high=mid;
                else low=mid;
              }
              q=start+high*ray;
              uv=projectUV(q);
              float thickness=viewPos(uv).z-q.z;
              if(thickness<0. || thickness>.33+high*.039) break;
              vec2 border=min(uv,1.-uv);
              float confidence=smoothstep(.004,.095,min(border.x,border.y));
              confidence*=1.-smoothstep(43.,76.,high);
              float fresnel=.18+.72*pow(1.-incidence,3.);
              float gain=water ? .24+.78*fresnel : 2.*mask*fresnel;
              gain*=1.-smoothstep(42.,92.,-p.z);
              vec3 bounce=min(texture2D(tDiffuse,uv).rgb,vec3(5.));
              return mix(lit,bounce,confidence*gain);
            }
            low=distanceAlong;
          }
          return lit;
        }
        // Integrate a height-dependent extinction field along the camera
        // ray. Sample the existing directional shadow map for sun visibility.
        vec3 scatter(vec3 color, vec3 p, float jitter) {
          float dist = min(length(p),540.);
          vec3 ray = mat3(viewToWorld)*normalize(p);
          vec3 eye = viewToWorld[3].xyz;
          float phase = pow(max(0.,dot(ray,sunDirection)),6.);
          float optical = 0., light = 0.;
          vec3 origin = (shadowMatrix*vec4(eye,1.)).xyz;
          vec3 stepShadow = mat3(shadowMatrix)*ray;
          for(int i=0;i<10;i++){
            float t = (float(i)+.3+.4*jitter)*dist*.1;
            vec3 q = eye + t * ray;
            float h = max(q.y + 3.*sin(q.x*.075+windTime*.24)*sin(q.z*.065),0.);
            float air = exp(-h*.031);
            float lit = .65;
            if(shafts){
              vec3 sc = origin + t*stepShadow;
              float edge = max(abs(sc.x-.5),abs(sc.y-.5));
              if(edge<.5 && sc.z>0. && sc.z<1.){
                float sunDepth = unpackRGBAToDepth(texture2D(tSun,sc.xy));
                lit = mix(step(sc.z-.0008,sunDepth),.65,smoothstep(.42,.5,edge));
              }
            }
            optical += air;
            light += lit * air;
          }
          float tau = density * dist * .1;
          float transmittance = exp(-tau * optical);
          return color*transmittance + fogTint*(1.-transmittance)
            + sunTint*(.18+phase*1.45)*(1.-exp(-tau*light));
        }
        // A small circle of confusion on distant geometry. Weight taps by
        // depth to keep foreground cables sharp against a hazy skyline.
        vec3 distanceBlur(vec3 c, float z) {
          float spread = smoothstep(94.,400.,z);
          vec2 r = (.65+1.06*spread)/vec2(textureSize(tDiffuse,0));
          float weight = 1.;
          for(int i=0;i<4;i++) {
            vec2 dir = vec2(i<2 ? 1. : -1., i%2==0 ? 1. : -1.);
            vec2 uv = vUv + dir * r;
            float d = -viewPos(uv).z;
            float w = .54*smoothstep(.72,.94,d/z);
            c += min(texture2D(tDiffuse,uv).rgb,vec3(6.))*w;
            weight += w;
          }
          return c/weight;
        }
        void main(){
          vec4 base = texture2D(tDiffuse,vUv);
          vec3 c=base.rgb;
          c = vec3(clean(c.r),clean(c.g),clean(c.b));
          vec3 p = viewPos(vUv);
          vec3 n = cross(dFdx(p),dFdy(p));
          float jitter = dither();
          if(reflections && base.a<.97 && -p.z>.7 && -p.z<92. && dot(n,n)>1.e-14){
            vec3 up=mat3(viewToWorld)*normalize(n);
            if(up.y>.91) c=reflectWet(c,p,1.-base.a,jitter);
          }
          if(ambient>0. && -p.z>.7 && -p.z<180. && dot(n,n)>1.e-14) {
            if (horizonAO) {
              float ao=texture2D(tAmbient,vUv).r;
              if(ao >= 0. && ao<=1.) c *= mix(1.,ao,.8*ambient*(1.-smoothstep(70.,180.,-p.z)));
            } else {
              c *= occlusion(p, normalize(n),jitter*1.2);
            }
          }
          if(volume && -p.z>94. && -p.z<3000.) {
            c = mix(c,distanceBlur(c,-p.z),smoothstep(94.,280.,-p.z));
          }
          if(volume && -p.z>1.) c = scatter(c,p,jitter);
          gl_FragColor = vec4(c,1.);
        }`,
    });
    this.camera = camera;
    this.world = world;
  }
  render(renderer, write, read, dt, mask) {
    const u = this.uniforms,
      w = this.world;
    const shadow = w.sun.shadow;
    u.tDepth.value = read.depthTexture;
    u.reflections.value = !!this.reflections && (w.wet.value > 0 || this.camera.position.z > 365);
    if (u.horizonAO.value) {
      // The optional pass is constructed only on first use. In r170 the
      // constructor requires an internal target. setGBuffer switches it to
      // the already populated world depth without drawing the scene again.
      if (!this.gtao) {
        this.gtao = new GTAOPass(
          w.scene,
          this.camera,
          read.width,
          read.height,
          undefined,
          { radius: 2.35, thickness: 1.12, distanceFallOff: 1, scale: 1.18, samples: 12 },
          { radius: 4, samples: 8, depthPhi: 1.4, normalPhi: 3.2 },
        );
        // Read the denoised texture directly here, prior to fog and bloom.
        this.gtao.output = GTAOPass.OUTPUT.Off;
        this.gtao.gtaoRenderTarget.depthBuffer = false;
        this.gtao.pdRenderTarget.depthBuffer = false;
      }
      const ao = this.gtao;
      if (ao.width !== read.width || ao.height !== read.height) ao.setSize(read.width, read.height);
      ao.setGBuffer(read.depthTexture);
      ao.render(renderer, write, read);
      u.tAmbient.value = ao.gtaoMap;
    } else {
      u.tAmbient.value = null;
    }
    u.invProjection.value.copy(this.camera.projectionMatrixInverse);
    u.viewToWorld.value.copy(this.camera.matrixWorld);
    u.shadowMatrix.value.copy(shadow.matrix);
    u.sunDirection.value.copy(w.sunDir);
    u.tSun.value = shadow.map?.texture ?? null;
    u.shafts.value = w.sun.castShadow && !!shadow.map;
    u.sunTint.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * 0.22);
    u.fogTint.value.copy(w.scene.fog.color).multiplyScalar(.88+.77*w.moonlight.value);
    u.density.value = w.scene.fog.density * (1.08+.68*w.overcast.value);
    u.windTime.value = w.time;
    super.render(renderer, write, read, dt, mask);
  }
}
