// Interior mapping. Cast one short ray from the pane into a room-sized box
// in the local tangent frame. No extra windows, cubemaps or interior meshes.
export function glaze(material, world) {
  const rooms = { value: true };
  world.windows = rooms;
  material.customProgramCacheKey = () => 'halvard-interiors-1';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uRooms = rooms;
    sh.uniforms.uGlassWet = world.wet;
    sh.uniforms.uLamps = world.lampPower;
    sh.uniforms.uSkyNight = world.moonlight;
    sh.vertexShader =
      'varying vec3 vBay;attribute float address;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBay=vec3(uv,address);');
    sh.fragmentShader =
      `
      varying vec3 vBay;
      uniform float uGlassWet,uLamps,uSkyNight;
      uniform bool uRooms;
      float roomHash(vec3 p) {
        p=fract(p*vec3(.149,.163,.233));
        p+=dot(p,p.yzx+19.17);
        return fract((p.x+p.y)*p.z);
      }
      float trimLine(float x,float scale) {
        return 1.-smoothstep(.014,.034,abs(fract(x*scale)-.5));
      }
      vec3 visit(vec3 d,vec2 frame,float key,out float mask) {
        vec2 xy=(frame-.5)*vec2(1.54,1.57)+.5;
        vec3 o=vec3(xy.x,xy.y,0.);
        vec3 ray=vec3(d.xy/max(.1,d.z),1.);
        // The opening covers only the middle of the back wall.
        vec2 toEdge=(step(0.,ray.xy)-xy)/mix(vec2(.00001),ray.xy,step(.00001,abs(ray.xy)));
        float depth=min(1.24,min(toEdge.x,toEdge.y));
        vec3 p=o+depth*ray;
        float isSide=step(toEdge.x,toEdge.y)*step(toEdge.x,1.2399);
        float isEnd=step(1.2399,depth);
        float horizontal=1.-isSide-isEnd;
        vec2 wall=vec2(mix(p.z,p.x,isEnd),p.y);
        vec3 paper=mix(vec3(.48,.215,.063),vec3(.34,.173,.093),key);
        float boards=trimLine(mix(p.x,p.z,isSide),6.);
        float edge=smoothstep(.0,.14,min(wall.x,abs(1.-wall.x)));
        float beam=step(.88,wall.y)+step(wall.y,.27);
        float light=.44+.48*exp(-6.*dot(wall-vec2(.5,.73),wall-vec2(.5,.73)));
        vec3 inside=paper*(light+.066*boards)*mix(.67,1.,edge)*mix(1.,.46,beam)*mix(1.,.74,isSide);
        if(horizontal>.5)inside=paper*(p.y>.5?.57:.23+.095*boards);
        if(isEnd>.5){
          vec2 pic=abs((p.xy-vec2(.52,.62))*vec2(1.,1.39));
          if(max(pic.x,pic.y)<.15)inside=vec3(.23,.091,.034);
          if(max(pic.x,pic.y)<.128)inside=vec3(.095,.092,.089)*(1.+.84*p.y);
        }
        vec2 nearWall=xy+.42*ray.xy;
        float cord=abs(nearWall.x-.5);
        if(cord<.005&&nearWall.y>.677)inside=vec3(.054,.026,.014);
        float shade=length((nearWall-vec2(.5,.65))*vec2(1.,1.42));
        if(shade<.065)inside=vec3(1.52,1.04,.41);
        // Secondary translucent curtain layer, tied differently by address.
        float hem=abs(xy.x-.5)+.055*sin(xy.y*4.9);
        float cloth=smoothstep(.097+key*.12,.133+key*.12,hem);
        float fold=.74+.22*sin((xy.x+xy.y*.11)*79.);
        inside=mix(inside,vec3(.48,.173,.058)*fold,cloth*.93);
        mask=cloth;
        return inside;
      }
    ` + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `
    #include <normal_fragment_maps>
    vec2 localPane=fract(vBay.xy*2.);
    vec2 frame=(localPane-vec2(.5,.4765625))/vec2(.3671875,.484375)+.5;
    vec2 quadrant=floor(fract(vBay.xy)*2.);
    vec2 ext=abs(frame-.5);
    float aa=clamp(fwidth(vBay.x)+fwidth(vBay.y),.0001,.045);
    float glass=(1.-smoothstep(.479-aa,.489+aa,max(ext.x,ext.y)))*
                smoothstep(.035-aa,.047+aa,ext.x)*smoothstep(.026-aa,.038+aa,ext.y);
    // One quarter of the texture contains solid bracing rather than panes.
    if(vBay.z<.0||quadrant.x+quadrant.y>1.9)glass=0.;
    float detail=uRooms ? 1.-smoothstep(46.,91.,length(vViewPosition)) : 0.;
    if(glass>.001){
      float key=roomHash(vec3(floor(vBay.xy*2.),vBay.z));
      vec3 room=vec3(.35,.155,.063);
      float curtain=.0;
      vec3 eye=normalize(vViewPosition);
      if(detail>.001){
        vec3 d=transpose(tbn)*eye;
        vec3 viewed=visit(vec3(-d.xy,d.z),frame,key,curtain);
        room=mix(room,viewed,detail);
      }
      float occupied=smoothstep(key-.036,key+.036,.065+.52*uLamps);
      float facing=clamp(dot(eye,normalize(vNormal)),0.,1.);
      float grazing=pow(1.-facing,3.);
      float pane=glass*(1.-.75*grazing);
      vec3 tint=mix(vec3(.049,.076,.107),vec3(.096,.075,.047),occupied);
      diffuseColor.rgb=mix(diffuseColor.rgb,tint,pane);
      normal=normalize(mix(normal,normalize(vNormal),glass*.92));
      roughnessFactor=mix(roughnessFactor,.22-.092*uGlassWet,glass);
      metalnessFactor=mix(metalnessFactor,.24+.3*grazing,glass);
      vec3 glow=room*(.134+uLamps*uLamps*2.04)*occupied;
      glow+=vec3(.085,.16,.23)*grazing*(1.-.8*uSkyNight);
      glow+=vec3(.011,.018,.037)*curtain;
      totalEmissiveRadiance=mix(totalEmissiveRadiance,glow,glass);
    }
    `,
      )
      .replace('#include <emissivemap_fragment>', '');
  };
}

export function address(geo, seed) {
  const value = new Float32Array(geo.attributes.position.count);
  if (seed < 0) value.fill(-1);
  else
    for (let i = 0; i < value.length; i++) {
      const side = Math.floor(i / 4);
      value[i] = side === 2 || side === 3 ? -1 : seed + side * 13;
    }
  // All faces have split vertices, so the key stays constant across each bay.
  geo.setAttribute('address', new geo.attributes.position.constructor(value, 1));
  return geo;
}
