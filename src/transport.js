// Fog transport and near-field ambient occlusion are both low-frequency
// signals. Evaluate them together, keeping the scene, GTAO, reflections,
// first-person gear, motion grading and anti-aliasing at output resolution.
export const fullscreen = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

const transport = /* glsl */ `
  #include <packing>
  varying vec2 vUv;
  uniform sampler2D tDepth, tSun;
  uniform bool horizonAO, reflections;
  uniform mat4 invProjection, viewToWorld, shadowMatrix;
  uniform vec3 sunDirection, fogTint, sunTint;
  uniform float density, ambient, windTime, forest;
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
  float occlusion(vec2 uv0, vec3 p, vec3 n, float seed) {
    float radius = clamp(-p.z * .062, .22, 3.3);
    vec2 scale = .5 * radius / (-p.z * vec2(invProjection[0][0],invProjection[1][1]));
    vec2 dir = vec2(cos(seed),sin(seed));
    float sum = 0.;
    for(int i=0;i<10;i++){
      dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
      vec2 uv = uv0 + scale * dir * (.09 + float(i)*.096);
      vec3 v = viewPos(clamp(uv,vec2(0.),vec2(1.))) - p;
      float dist = max(.001,length(v));
      sum += max(dot(n,v)/dist-.09,0.) * (1.-smoothstep(.08,1.,dist/radius));
    }
    return 1.-min(.56,sum*.22*ambient)*(1.-smoothstep(60.,180.,-p.z));
  }
  // Integrate a height-dependent extinction field along the camera
  // ray. Sample the existing directional shadow map for sun visibility.
  vec2 scatter(vec3 p, float jitter) {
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
    // Diffuse shafts hang below the canopy. Limit the extra extinction
    // to the foreground so an observer can still read the distant wall.
    float haze=forest*(1.-smoothstep(88.,308.,dist));
    float tau = density * dist * .1*(1.+haze*1.07);
    float transmittance = exp(-tau * optical);
    return vec2(transmittance,(.18+phase*1.45+forest*(.25+.65*phase))*(1.-exp(-tau*light)));
  }
  // RGB packs transmittance, light in-scattering and micro-occlusion.
  // Alpha is positive linear view depth in metres (not hardware depth).
  vec4 integrate(vec2 uv, vec3 p, vec3 n, float jitter) {
    vec2 air = vec2(1.,0.);
    if (volume && -p.z>1.) air=scatter(p,jitter);
    float ao = 1.;
    if (!horizonAO && ambient>0. && -p.z>.7 && -p.z<180. && dot(n,n)>1.e-14)
      ao=occlusion(uv,p,normalize(n),jitter*1.2);
    return vec4(air,ao,-p.z);
  }
`;

export const fieldShader = transport + /* glsl */ `
  void main() {
    vec2 size=vec2(textureSize(tDepth,0));
    vec2 uv=(floor(vUv*size)+.5)/size;
    vec3 p=viewPos(uv);
    vec3 n=vec3(0.);
    if(!horizonAO && ambient>0. && -p.z>.7 && -p.z<180.) {
      // One-sided differences on the near surface avoid assigning a cliff
      // normal to the last lit pixel beside a foreground silhouette.
      vec2 d=1./size;
      vec3 l=p-viewPos(uv-vec2(d.x,0.));
      vec3 r=viewPos(uv+vec2(d.x,0.))-p;
      vec3 down=p-viewPos(uv-vec2(0.,d.y));
      vec3 up=viewPos(uv+vec2(0.,d.y))-p;
      n=cross(abs(l.z)<abs(r.z)?l:r,abs(down.z)<abs(up.z)?down:up);
    }
    gl_FragColor=integrate(uv,p,n,dither());
  }
`;

export const compositeShader = transport + /* glsl */ `
  uniform sampler2D tDiffuse,tAmbient,tField;
  uniform bool reduced;
  uniform float focus;

  // Far-field circle of confusion, in physical pixels. Only the close
  // dialogue shots set a focus distance. The same depth image rejects
  // samples from the actor and letter, keeping the outline free of halos.
  vec3 defocus(vec3 color, float z){
    float coc = max(0.,1.-focus/z);
    if(coc<=.16)return color;
    vec2 size=vec2(textureSize(tDiffuse,0));
    vec2 extent=clamp((coc-.13)*size.y*.0128,.5,12.)/size;
    vec2 direction=vec2(1.,0.);
    mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);
    float weight=1.;
    for(int i=0;i<26;i++){
      direction=spin*direction;
      vec2 uv=vUv+direction*extent*sqrt((float(i)+.61)/26.);
      float sampleDepth=-viewPos(uv).z;
      float mask=smoothstep(.145,.48,1.-focus/sampleDepth);
      color+=clamp(texture2D(tDiffuse,uv).rgb,vec3(0.),vec3(9.))*mask;
      weight+=mask;
    }
    return color/weight;
  }

  vec4 upsample(vec3 p, vec3 n, float jitter) {
    ivec2 size=textureSize(tField,0);
    vec2 q = vUv*vec2(size)-.5;
    ivec2 ij = ivec2(floor(q));
    vec2 f=fract(q);
    vec4 sum=vec4(0.);
    float invTolerance=1./max(.075,-p.z*.052);
    for(int k=0;k<4;k++){
      ivec2 tap=ivec2(k%2,k/2);
      vec4 t=texelFetch(tField,clamp(ij+tap,ivec2(0),size-1),0);
      vec2 b=mix(1.-f,f,vec2(tap));
      float delta=abs(t.a+p.z)*invTolerance;
      float weight=b.x*b.y*max(0.,1.-delta*delta);
      sum+=vec4(t.rgb,1.)*weight;
    }
    // A thin cable or a figure against open sky may have no matching
    // neighbours. Recover this pixel directly instead of bleeding fog over it.
    if(sum.a<.014) return integrate(vUv,p,n,jitter);
    return vec4(sum.rgb/sum.a,-p.z);
  }
  // Ray march in camera space. Discard off-screen and missed rays:
  // the PBR sky reflection already in the scene is our fallback.
  vec2 projectUV(vec3 p) {
    // Include the asymmetric frustum when the world camera is jittered.
    return .5 - .5 * (p.xy/p.z+invProjection[3].xy)/vec2(invProjection[0][0],invProjection[1][1]);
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
    vec4 local = vec4(1.,0.,1.,-p.z);
    if (volume || (!horizonAO && ambient>0.)) {
      if(reduced) local=upsample(p,n,jitter);
      else local=integrate(vUv,p,n,jitter);
    }
    c *= local.b;
    if (horizonAO && -p.z>.7 && -p.z<180. && dot(n,n)>1.e-14) {
      float ao=texture2D(tAmbient,vUv).r;
      if(ao>=0. && ao<=1.) c *= mix(1.,ao,.8*ambient*(1.-smoothstep(70.,180.,-p.z)));
    }
    if(focus>0.)c=defocus(c,-p.z);
    else if(volume && -p.z>94. && -p.z<3000.)
      c=mix(c,distanceBlur(c,-p.z),smoothstep(94.,280.,-p.z));
    c = c*local.r + fogTint*(1.-local.r) + sunTint*local.g;
    // Wet material coverage has been consumed. Store view depth for reprojection.
    gl_FragColor = vec4(c,-p.z);
  }
`;
