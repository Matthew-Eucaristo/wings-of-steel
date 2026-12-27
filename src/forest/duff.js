export const floorFunctions = /* glsl */ `
  float groveFade(vec2 xz) {
    float radius=length(xz);
    return smoothstep(212.,238.,radius)*(1.-smoothstep(354.,376.,radius))*smoothstep(.30,.54,-xz.y/max(1.,radius));
  }
  uniform sampler2D uTrails;
  vec2 groundData(vec2 xz){
    vec2 uv=(xz-vec2(-312.,-388.))/vec2(624.,272.);
    vec2 raw=textureLod(uTrails,uv,0.).rg;
    return vec2((1.-raw.r)*(255./39.),raw.g);
  }
`;

export const redwoodFloor = /* glsl */ `
  float forest=groveFade(vWPos.xz);
  float wetPath=0.;
  vec3 duffNormal=vec3(0.,0.,1.);
  float pathBlend=0.;
  vec2 garden=vWPos.xz;
  vec2 dxForest=dFdx(garden),dyForest=dFdy(garden);
  if(forest>0.){
    vec2 tracks=groundData(garden);
    float track=tracks.x;
    float down=textureLod(uTracks,trackUV(garden),0.).r;
    vec2 warp=vec2(grassC.g,grassC2.g)-vec2(.3);
    float salt=clamp(.55+4.8*(grassC2.g-.17)+.6*(macro-.4),0.,1.);
    vec3 litter=textureGrad(uDuff,garden/4.8,dxForest/4.8,dyForest/4.8).rgb;
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec3 soil=textureGrad(uDuff,turn*garden/12.+warp*.28,turn*dxForest/12.,turn*dyForest/12.).rgb;
    float walk=1.-smoothstep(1.34,3.52,track+salt*.78-litter.r*.94);
    float footstep=1.-smoothstep(.12,.48,abs(track-.86)+litter.r*.76);
    vec3 mossColor=mix(vec3(.047,.129,.065),vec3(.24,.32,.061),salt);
    vec3 tuft=mix(g*.7,mossColor,.69)*(.96+.31*salt);
    pathBlend=forest*clamp(.73-.41*salt+.38*(.5-macro)+soil.g*.8+walk*.73,.11,1.);
    vec3 needles=(litter*.73+soil*.33)*(.78+.48*macro);
    vec3 mud=mix(needles,vec3(.30,.188,.084)*(.50+1.8*soil.r+.41*macro),walk*.7);
    mud*=1.-.36*footstep;
    g=mix(g,mix(tuft,mud,pathBlend),forest);
    g=mix(g,mud*vec3(.52,.41,.30),down*forest);
    g*=1.-.51*tracks.y;
    wetPath=uWet*max(walk,down)*forest*smoothstep(.14,.25,soil.r+.09*footstep+down*.1);
    duffNormal=textureGrad(uDuffNormal,garden/4.8,dxForest/4.8,dyForest/4.8).xyz*2.-1.;
  }
`;
