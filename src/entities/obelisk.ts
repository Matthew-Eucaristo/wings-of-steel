import * as T from 'three';
import { FORGE, vertex } from '../combat/crystal.ts';

// Prismatic facets are split at each arris so the silhouette and the reflected
// light remain sharp even when the fighter is almost touching the surface.
function facets() {
  const pts: number[] = [],
    paint: number[] = [],
    uv: number[] = [];
  const p = new T.Vector3(),
    c = new T.Color();
  const add = (i: number, j: number, u: number, light: number) => {
    vertex(i, FORGE.height, j, p);
    pts.push(p.x, p.y, p.z);
    c.setHex(j === 0 ? 0x154265 : j === 1 ? 0x36b4ec : 0xffffdf).multiplyScalar(light);
    paint.push(c.r, c.g, c.b);
    uv.push(u, p.y / FORGE.height);
  };
  for (let i = 0; i < FORGE.facets; i++) {
    const l = 0.56 + 0.38 * Math.cos(i * 3.52);
    add(i, 0, 0, l);
    add(i + 1, 0, 1, l);
    add(i + 1, 1, 1, l);
    add(i, 0, 0, l);
    add(i + 1, 1, 1, l);
    add(i, 1, 0, l);
    add(i, 1, 0, l * 1.32);
    add(i + 1, 1, 1, l * 1.32);
    add(i, 2, 0.5, 1.3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(paint, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function frost() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.19 });
  material.customProgramCacheKey = () => 'glacial-spar-v2';
  material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec2 vFacet;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFacet=uv;');
    sh.fragmentShader =
      'varying vec2 vFacet;\n' +
      sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
   #include <emissivemap_fragment>
   vec2 st=vFacet;
   float flank=abs(st.x-.5)*2.;
   float edge=1.-smoothstep(.0,.061,abs(1.-flank-clamp((st.y-.68)*3.125,0.,1.)));
   // Angular, nested bands give each face a moving internal reflection
   // without a second scene render or a transparent depth sort.
   vec3 eye=normalize(vViewPosition);
   vec3 refr=refract(-eye,normalize(normal),.746);
   vec2 q=vec2(st.x+refr.x*.33,7.*st.y+refr.y*.6);
   float line=abs(fract(q.y*.93+abs(q.x-.32)*.73)-.5);
   float shard=abs(fract(q.y*1.71-abs(q.x-.81)*1.93)-.5);
   float fault=min(line,shard);
   float veil=.4+.56*smoothstep(.0,.38,fault);
   float cut=1.-smoothstep(.002,.009+min(.025,fwidth(fault)),fault);
   float grain=abs(fract(q.y*5.1+abs(q.x-.51)*3.46)-.5);
   vec3 frost=vec3(.026,.51,.93);
   float glint=pow(max(0.,dot(reflect(-eye,normal),normalize(vec3(-.4,.7,.38)))),14.);
   float depth=smoothstep(.015,.32,st.y);
   totalEmissiveRadiance += frost*(.062*veil+.052*grain+.16*cut)*depth;
   totalEmissiveRadiance += vec3(.88,.99,1.21)*glint*(.36+.39*veil);
   float pulse=abs(fract(st.y*4.+abs(st.x-.61)*.27)-.5);
   float rune=(1.-smoothstep(.018,.034,pulse))*(1.-smoothstep(.61,.66,st.y));
   float fresnel=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
   totalEmissiveRadiance += vec3(.029,.51,1.12)*(.029+.75*fresnel*fresnel+.92*edge+.24*rune)*(.25+.75*depth);
   totalEmissiveRadiance += vec3(1.21,.8,.34)*smoothstep(.86,.997,st.y);
   `,
      );
  };
  return material;
}

function rune() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uPhase: { value: 0 } },
    vertexShader: `varying vec2 vP;
     void main(){
       vP=uv*2.-1.;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `varying vec2 vP; uniform float uPhase;
     void main(){
       float d=length(vP);
       if(d>1.)discard;
       float f=clamp(uPhase,0.,1.);
       float a=atan(vP.y,vP.x);
       float k=abs(fract(a*1.909859+.5)-.5);
       float tri=(1.-smoothstep(.005,.029,k*.21+abs(d-.806)-.043))*step(.71,d);
       float ring=1.-smoothstep(.01,.031,abs(d-.895));
       float tick=(1.-smoothstep(.019,.066,abs(d-(1.-f)*.755-.088)));
       float cut=(1.-smoothstep(.01,.025,min(abs(vP.x),abs(vP.y))))*step(.52,d)*step(d,.775);
       float alpha=.23+.19*f+.79*ring+.86*tri+.8*tick+.5*cut;
       vec3 heat=mix(vec3(1.,.12,.033),vec3(1.4,.75,.093),smoothstep(.69,.97,f));
       vec3 c=heat*(.9+tick+tri+ring*.41)+vec3(.26,.48,1.)*cut;
       gl_FragColor=vec4(c,min(1.,alpha)*(1.-smoothstep(.94,1.,d)));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  });
}

const localAxis = new T.Vector3(0, 0, 1);
export class CrystalPool {
  slots: Array<ReturnType<CrystalPool['createSlot']>> = [];
  geo: T.BufferGeometry;
  glass: T.MeshStandardMaterial;
  disc: T.PlaneGeometry;
  scene: T.Scene;
  constructor(scene: T.Scene) {
    this.scene = scene;
  }
  private createSlot() {
    this.geo ??= facets();
    this.glass ??= frost();
    this.disc ??= new T.PlaneGeometry(FORGE.foot * 2.24, FORGE.foot * 2.24);
    const mesh = new T.Mesh(this.geo, this.glass),
      mark = new T.Mesh(this.disc, rune());
    mesh.visible = mark.visible = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'Forge · Anchor';
    mark.name = 'Forge · Danger';
    mark.renderOrder = 8;
    this.scene.add(mesh, mark);
    return { mesh, mark, busy: false };
  }
  reserve(count: number) {
    while (this.slots.length < count) this.slots.push(this.createSlot());
  }
  acquire(point: T.Vector3, normal: T.Vector3, height: number, yaw: number) {
    if (!this.slots.some((s) => !s.busy)) this.reserve(this.slots.length + 1);
    const slot = this.slots.find((s) => !s.busy);
    const { mesh, mark } = slot;
    slot.busy = true;
    mesh.scale.set(1, height / FORGE.height, 1);
    mesh.rotation.y = yaw;
    mesh.position.copy(point);
    mesh.visible = false;
    mark.position.copy(point).addScaledVector(normal, 0.082);
    mark.quaternion.setFromUnitVectors(localAxis, normal);
    mark.material.uniforms.uPhase.value = 0;
    mark.visible = true;
    return slot;
  }
  release(slot: CrystalPool['slots'][number]) {
    slot.mesh.visible = slot.mark.visible = slot.busy = false;
  }
}
