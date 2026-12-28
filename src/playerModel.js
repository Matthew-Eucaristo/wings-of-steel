import { manGun } from './bastion/operator.js';
import { fitAccessories } from './entities/accessories.js';
import { StrikeIK } from './combat/contact.ts';
import { assembleUniform, recolorUniform, ridingBoot, ridingCoat, sleeve } from './entities/tailor.js';
import { advanceStep, stepState } from './entities/stride.js';
import { Cape } from './entities/cloth.js';
import { portrait, crown, lockOfHair, collarAndMantle, pauldron } from './entities/portrait.js';
import { buildScout, adjustDetail, disposeDetail } from './entities/distance.js';
import { makePistol, thirdPersonBlade } from './arms.js';
import { launchRig, guard } from './entities/harness.js';
import * as THREE from 'three';
import { capeTexture } from './textures.js';
import { clamp, damp, lerp, mergeStaticMeshes } from './util.js';



export const APPEARANCE_PRESETS = {
  skinTones: [
    { id: '#f0cfb6', label: 'Porcelain' },
    { id: '#e4bca0', label: 'Warm Fair' },
    { id: '#d2a27f', label: 'Olive Tan' },
    { id: '#b5805a', label: 'Bronze' },
    { id: '#8c5a3c', label: 'Umber' },
    { id: '#5e3b28', label: 'Deep Espresso' },
  ],
  eyeColors: [
    { id: '#4e7898', label: 'Steel Blue' },
    { id: '#4c7e58', label: 'Emerald' },
    { id: '#7d5533', label: 'Amber Hazel' },
    { id: '#2d323a', label: 'Storm Gray' },
    { id: '#9e382e', label: 'Crimson' },
    { id: '#c69e46', label: 'Gold' },
  ],
  expressions: [
    { id: 'focused', label: 'Focused' },
    { id: 'fierce', label: 'Fierce' },
    { id: 'stoic', label: 'Stoic' },
    { id: 'confident', label: 'Confident' },
  ],
  accessories: [
    { id: 'none', label: 'None' },
    { id: 'scar', label: 'Battle Scar' },
    { id: 'goggles', label: 'Storm Goggles', unlockKey: 'accessory:goggles' },
    { id: 'eyepatch', label: 'Eyepatch' },
    { id: 'mask', label: 'Tactical Mask' },
    { id: 'visor', label: 'Ballistic Visor', unlockKey: 'accessory:visor' },
  ],
  hairStyles: [
    { id: 'scout', label: 'Scout Sweep' },
    { id: 'levi', label: 'Center Curtain' },
    { id: 'ponytail', label: 'High Ponytail' },
    { id: 'bun', label: 'Tactical Bun' },
    { id: 'long', label: 'Long Layered' },
    { id: 'spiky', label: 'Vanguard Spikes' },
    { id: 'undercut', label: 'Short Undercut' },
    { id: 'garrison', label: 'Headband' },
  ],
  hairColors: [
    { id: '#181512', label: 'Raven Black' },
    { id: '#462c1b', label: 'Chestnut' },
    { id: '#8a5a32', label: 'Warm Auburn' },
    { id: '#c8a25c', label: 'Ash Blonde' },
    { id: '#7c241d', label: 'Copper Red' },
    { id: '#cfd6de', label: 'Silver White' },
    { id: '#2b3a4a', label: 'Midnight Blue' },
    { id: '#3a4a3c', label: 'Pine Ash' },
  ],
  capeStyles: [
    { id: 'survey', label: 'Survey Cloak', tint: '#ffffff' },
    { id: 'aurora', label:'Northern Lights', tint:'#268c83', unlockKey:'cloak:aurora' },
    { id: 'sunrise', label: 'Beacon Keeper', tint: '#ae5a20', unlockKey: 'cloak:sunrise' },
    { id: 'crimson', label: 'Garrison Red', tint: '#d45a4a', unlockKey: 'cloak:crimson' },
    { id: 'obsidian', label: 'Night Ops', tint: '#42474f', unlockKey: 'cloak:obsidian' },
    { id: 'ivory', label: 'Honor Ivory', tint: '#f4efe4', unlockKey: 'cloak:ivory' },
    { id: 'royal', label: 'Royal Navy', tint: '#4b6894' },
    { id: 'none', label: 'No Cloak', tint: '#ffffff' },
  ],
  scarfColors: [
    { id: '#b82924', label: 'Crimson' },
    { id: '#e8e8e2', label: 'Ivory Cravat' },
    { id: '#22252a', label: 'Tactical Black' },
    { id: '#d8a848', label: 'Commander Gold' },
    { id: '#35543e', label: 'Forest Green' },
    { id: '#3b5272', label: 'Slate Blue' },
  ],
  jacketColors: [
    { id: '#9a7a55', label: 'Classic Tan' },
    { id: '#26292e', label: 'Midnight Ops' },
    { id: '#596570', label: 'Slate Steel' },
    { id: '#5a3626', label: 'Dark Leather' },
    { id: '#34473a', label: 'Survey Olive' },
    { id: '#6e2e28', label: 'Garrison Maroon' },
  ],
  pantsThemes: [
    { id: 'ivory', label: 'Corps Ivory', pants: '#ebe5d8', boots: '#3a2518', skirt: '#4a3020' },
    { id: 'charcoal', label: 'Shadow Ops', pants: '#2c3036', boots: '#1c1a19', skirt: '#262220' },
    { id: 'khaki', label: 'Field Khaki', pants: '#bcae92', boots: '#483020', skirt: '#5a3d28' },
    { id: 'navy', label: 'Garrison Slate', pants: '#444f5c', boots: '#2b2019', skirt: '#3d2c22' },
  ],
  rigFinishes: [
    { id: 'steel', label: 'Brushed Steel', metal: '#b4bcc4', sheath: '#5a636c', trim: '#cfa454' },
    { id: 'gunmetal', label: 'Gunmetal', metal: '#5a626b', sheath: '#32373d', trim: '#9ca4ac' },
    { id: 'brasswing', label: 'Aster Postmaster', metal: '#17546a', sheath: '#702b29', trim: '#ffcd61', unlockKey: 'rigFinish:brasswing' },
    { id: 'obsidian', label: 'Night-Forged', metal: '#272b30', sheath: '#181b1f', trim: '#6eb8ff', unlockKey: 'rigFinish:obsidian' },
    { id: 'gold', label: 'Commander Gold', metal: '#d8b468', sheath: '#3f3830', trim: '#fff0c4', unlockKey: 'rigFinish:gold' },
    { id: 'crimson', label: 'Crimson Alloy', metal: '#8e3830', sheath: '#2d2424', trim: '#e0b060' },
  ],
  bladeAuras: [
    { id: '#7ac8ff', label: 'Cold Steel', trail2: '#bfe8ff' },
    { id: '#ffcc55', label: 'Solar Gold', trail2: '#fff0b8', unlockKey: 'bladeAura:#ffcc55' },
    { id: '#5ef6ea', label: 'Valley Ice', trail2: '#ddfff9', unlockKey: 'bladeAura:#5ef6ea' },
    { id: '#ff5242', label: 'Crimson Edge', trail2: '#ffb0a0' },
    { id: '#58ff9a', label: 'Emerald Glint', trail2: '#c4ffe0' },
    { id: '#c8a0ff', label: 'Violet Flash', trail2: '#ebd8ff' },
    { id: '#ffffff', label: 'Pure Silver', trail2: '#e4eef6' },
  ],
  crests: [
    { id: 'survey', label: 'Wings Crest', color: '#cfd6de' },
    { id: 'vanguard', label: 'Twin Blades', color: '#8ac8ff' },
    { id: 'garrison', label: 'Wall Rose', color: '#d46a5a' },
    { id: 'wings_gold', label: 'Gold Wings', color: '#f0c464', unlockKey: 'crest:wings_gold' },
  ],
};

export const DEFAULT_APPEARANCE = {
  skinTone: '#e4bca0',
  eyeColor: '#4e7898',
  expression: 'focused',
  accessory: 'none',
  hairStyle: 'scout',
  hairColor: '#181512',
  capeStyle: 'survey',
  scarfColor: '#b82924',
  jacketColor: '#26292e',
  pantsTheme: 'navy',
  rigFinish: 'steel',
  bladeAura: '#7ac8ff',
  crest: 'survey',
};

const _browShadow = new THREE.Color(0x4f372f);
let BASE_MATS = null;
function getBaseMats() {
  if (BASE_MATS) return BASE_MATS;
  BASE_MATS = {
    strap: new THREE.MeshStandardMaterial({ color: '#281b12', roughness: 0.56 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.34, metalness: 0.86 }),
    spear: new THREE.MeshStandardMaterial({ color: '#34302c', emissive: '#ff5a28', emissiveIntensity: 1.35, roughness: 0.42, metalness: 0.65 }),
    glass: new THREE.MeshStandardMaterial({ color: '#3e627a', roughness: 0.12, metalness: 0.85, transparent: true, opacity: 0.82 }),
    scar: new THREE.MeshStandardMaterial({ color: '#9e4a42', roughness: 0.78 }),
    shirt: new THREE.MeshStandardMaterial({ color: '#e6e0d2', roughness: 0.84 }),
    lips: new THREE.MeshStandardMaterial({ color: '#773f3a', roughness: 0.65 }),
  };
  return BASE_MATS;
}

export class PlayerModel {
  constructor(scene, appearance = {}, opts = {}) {
    this.scene = scene;
    this.lightweight = !!opts.lightweight;
    this.performer = !!opts.performer;
    this.sheathed = !!opts.sheathed;
    const M = getBaseMats();

    this.skinMat = new THREE.MeshStandardMaterial({ color: '#e4bca0', roughness: 0.56 });
    this.irisMat = new THREE.MeshStandardMaterial({ color: '#4e7898', roughness: 0.16, metalness: 0.15 });
    this.jacketMat = new THREE.MeshStandardMaterial({ color: '#9a7a55', roughness: 0.72 });
    this.pantsMat = new THREE.MeshStandardMaterial({ color: '#ebe5d8', roughness: 0.84 });
    this.bootsMat = new THREE.MeshStandardMaterial({ color: '#3a2518', roughness: 0.48 });
    this.skirtMat = new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.65, side: THREE.DoubleSide });
    this.hairMat = new THREE.MeshStandardMaterial({ color: '#181512', roughness: 0.67 });
    this.sheenMat = new THREE.MeshStandardMaterial({ roughness: .57 });
    this.browMat = new THREE.MeshStandardMaterial({ roughness: .71 });
    this.scarfMat = new THREE.MeshStandardMaterial({ color: '#b82924', roughness: 0.85 });
    this.capeMat = new THREE.MeshStandardMaterial({ map: capeTexture(), side: THREE.DoubleSide, roughness: 0.88 });
    this.metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.24, metalness: 0.92 });
    this.sheathMat = new THREE.MeshStandardMaterial({ color: '#5a636c', roughness: 0.34, metalness: 0.8 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#cfa454', roughness: 0.28, metalness: 0.88 });
    this.crestMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.28, metalness: 0.86 });
    this.bladeMat = new THREE.MeshStandardMaterial({ color: '#e7eef7', vertexColors:true, roughness: 0.25, metalness: 0.83, emissive: '#7ac8ff', emissiveIntensity: 0.1 });

    this.ownedGeos = [];
    this.ownedMats = [
      this.skinMat, this.irisMat, this.jacketMat, this.pantsMat, this.bootsMat, this.skirtMat,
      this.hairMat, this.browMat, this.sheenMat, this.scarfMat, this.capeMat, this.metalMat, this.sheathMat, this.trimMat,
      this.crestMat, this.bladeMat,
    ];

    const mk = (g, m, parent, x = 0, y = 0, z = 0) => {
      this.ownedGeos.push(g);
      const me = new THREE.Mesh(g, m);
      me.position.set(x, y, z);
      me.castShadow = !this.lightweight;
      me.receiveShadow = true;
      parent.add(me);
      return me;
    };
    const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    const root = new THREE.Group();
    this.root = root;
    scene.add(root);

    const pelvis = G(root, 0, 0.02, 0);
    this.pelvis = pelvis;
    mk(new THREE.SphereGeometry(0.16, 12, 10), this.pantsMat, pelvis, 0, -0.02, 0).scale.set(1.12, 0.82, 0.84);
    const waistWrap = mk(new THREE.CylinderGeometry(0.175, 0.215, 0.27, 14, 1, true, -Math.PI * 0.72, Math.PI * 1.44), this.skirtMat, pelvis, 0, -0.07, 0);
    waistWrap.rotation.y = Math.PI;
    this.spearMeshes = [];
    launchRig(this,mk,M,pelvis,G);

    const spine = G(pelvis, 0, 0.08, 0);
    this.spine = spine;
    ridingCoat(this,mk,M);
    const neck = G(spine, 0, 0.51, 0);
    this.neck = neck;
    mk(new THREE.CylinderGeometry(0.044, 0.056, 0.11, 12), this.skinMat, neck, 0, 0.042, 0);
    collarAndMantle(this,spine,neck,mk,M);
    const head = G(neck, 0, 0.095, 0.006);
    this.head = head;
    portrait(this,head,mk,M);

    fitAccessories(this,head,G,mk,M);

    this.hairGroups = {};
    crown(this,head,mk);
    const addStrand = (parent, x, y, z, rx, ry, rz, w = 0.032, len = 0.085, th = 0.016, bend=1, shine=false) => {
      const g = lockOfHair(w,len,th,bend);
      const m = mk(g, shine ? this.sheenMat : this.hairMat, parent, x, y, z);
      m.rotation.set(rx, ry, rz,'YXZ');
      return m;
    };

    const gScout = G(head);
    for(let i=-4;i<=4;i++) {
      const a=i*.292;
      const x=.084*Math.sin(a), z=.088*Math.cos(a)+.002;
      const len=.074+(i===-4||i===4?.037:0)+.017*Math.sin(i*4.2+1.7);
      addStrand(gScout,x,.182-.016*Math.abs(i/4),z,-.114,a,i>1?.16:-.28,.037,len,.025,i>1?1:-.74,i===-3||i===1);
    }
    for(let i=0;i<9;i++){
      const a=i*2.399;
      addStrand(gScout,.061*Math.sin(a),.201+.007*Math.cos(i*5),.052*Math.cos(a)-.009,-.68,a,.49,.044,.076,.025,.95,i%3===0);
    }
    this.hairGroups.scout = gScout;

    const curtain = G(head);
    for (const sx of [-1, 1]) {
      addStrand(curtain, sx * 0.042, 0.17, 0.072, -0.22, sx * 0.28, sx * 0.28, 0.048, 0.078, 0.022);
      addStrand(curtain, sx * 0.078, 0.146, 0.042, -0.08, sx * 0.55, sx * 0.1, 0.032, 0.09, 0.018);
    }
    this.hairGroups.levi = curtain;

    const gPony = G(head);
    addStrand(gPony, -0.022, 0.17, 0.074, -0.22, -0.12, -0.15, 0.044, 0.066, 0.018);
    addStrand(gPony, 0.034, 0.168, 0.072, -0.22, 0.2, 0.18, 0.04, 0.064, 0.018);
    const tailPivot = G(gPony, 0, 0.14, -0.102);
    this.ponytailPivot = tailPivot;
    mk(new THREE.TorusGeometry(0.026, 0.008, 6, 12), this.scarfMat, tailPivot, 0, 0, 0);
    for (let j = 0; j < 7; j++) {
      const a = j*2.399;
      addStrand(tailPivot,.017*Math.sin(a),-.018,.016*Math.cos(a),.24+.28*Math.cos(a),.19*Math.sin(a),.22*Math.sin(a),.048,.256+.064*Math.sin(a),.047,.7*Math.sin(a),j%3===0);
    }
    this.hairGroups.ponytail = gPony;

    const gBun = G(head);
    mk(new THREE.SphereGeometry(0.046, 12, 10), this.hairMat, gBun, 0, 0.158, -0.104);
    mk(new THREE.TorusGeometry(0.032, 0.007, 6, 12), this.scarfMat, gBun, 0, 0.152, -0.088).rotation.x = 0.4;
    for (const sx of [-1, 1]) addStrand(gBun, sx * 0.068, 0.145, 0.052, -0.12, sx * 0.4, sx * 0.12, 0.022, 0.08, 0.014);
    this.hairGroups.bun = gBun;

    const gLong = G(head);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 0.62 + (i / 6) * Math.PI * 0.76;
      addStrand(gLong, Math.sin(a) * 0.092, 0.135, Math.cos(a) * 0.092 - 0.008, 0.08, a, 0, 0.042, 0.2, 0.02);
    }
    for (const sx of [-1, 1]) addStrand(gLong, sx * 0.062, 0.16, 0.058, -0.14, sx * 0.35, sx * 0.12, 0.032, 0.13, 0.016);
    this.hairGroups.long = gLong;

    const gSpiky = G(head);
    for (let i=0; i<19; i++) {
      const a=i*2.399, band=(i+.24)/19;
      const x=Math.sin(a)*.088*band, z=Math.cos(a)*.076*band;
      addStrand(gSpiky,x,.197-.045*band,z-.012,Math.PI+.49+Math.cos(a)*.58,.22*Math.sin(a),.49*Math.sin(a),.053,.098+.021*Math.sin(a),.046,.64,i%4===0);
    }
    this.hairGroups.spiky = gSpiky;

    const gUnder = G(head);
    mk(new THREE.SphereGeometry(0.094, 14, 10), this.hairMat, gUnder, 0, 0.168, 0.004).scale.set(0.95, 0.52, 1.04);
    this.hairGroups.undercut = gUnder;

    const gGar = G(head);
    const band = mk(new THREE.CylinderGeometry(0.111, 0.113, 0.024, 32, 1, true), this.scarfMat, gGar, 0, 0.144, -0.009);
    band.scale.set(1., 1, 1.15);
    addStrand(gGar, 0, 0.172, 0.07, -0.22, 0, 0, 0.05, 0.052, 0.018);
    addStrand(gGar, -0.02, 0.132, -0.105, 0.28, 0, -0.14, 0.022, 0.14, 0.008);
    this.hairGroups.garrison = gGar;

    this.cutIK = new StrikeIK();
    this.sh = []; this.el = []; this.hand = []; this.blades = []; this.bladeSteel = []; this.firearms = [];
    for (const sx of [-1, 1]) {
      const sh = G(spine, sx * 0.215, 0.425, 0);
      const el = G(sh, 0, -0.275, 0);
      const hd = G(el, 0, -0.26, 0);
      sleeve(this,mk,M,sh,el,hd,sx);
      pauldron(this,sh,el,null,mk,M,sx);

      const bl = new THREE.Group();
      hd.add(bl);
      bl.position.set(0, -0.03, 0.03);
      guard(this,mk,M,bl,sx);
      const steel = mk(thirdPersonBlade(), this.bladeMat, bl, 0, .55, 0);
      this.bladeSteel.push(steel);
      bl.rotation.set(Math.PI / 2 - 0.1, sx * 0.08, 0);
      const gun = makePistol(hd);
      gun.rotation.y = Math.PI;
      gun.position.y = -.025;
      gun.scale.setScalar(.82);
      this.firearms.push(gun);
      this.sh.push(sh); this.el.push(el); this.hand.push(hd); this.blades.push(bl);
    }

    this.th = []; this.kn = []; this.foot = [];
    for (const sx of [-1, 1]) {
      const th = G(pelvis, sx * 0.098, -0.05, 0);
      const kn = G(th, 0, -0.435, 0);
      const ankle = G(kn, 0, -.392, 0);
      ridingBoot(this,mk,M,th,kn,ankle,sx);
      this.foot.push(ankle);
      pauldron(this,null,null,kn,mk,M,sx);
      this.th.push(th); this.kn.push(kn);
    }

    this.buildCape();
    this.resetPose();
    const independent = new Set([this.head, ...this.blades, ...this.firearms, ...this.spearMeshes]);
    this.uniform = assembleUniform(this, independent);
    this.applyAppearance({ ...DEFAULT_APPEARANCE, ...appearance });
    const keep = new Set([...this.brows, this.mouthMesh, ...this.bladeSteel, ...this.firearms, ...this.spearMeshes]);
    mergeStaticMeshes(root, keep, !this.lightweight);
    // Track only live, model-owned geometry after combining the accessories.
    const live = new Set([this.capeGeo]);
    root.traverse(o => { if (o.isMesh && !this.firearms.includes(o) && o !== this.distanceMesh) live.add(o.geometry); });
    this.ownedGeos = [...live];
  }

  resetPose() {
    if(this.cutIK?.mask)this.cutIK.release(this);
    this.prevVy = this.landK = this.footBlend = 0;
    this.capeInit = false;
    this.slash = 0;
    this.slashSide = 1;
    this.spinAngle = 0;
    this.runPhase = 0;
    this.steps = stepState();
    this.wasAir = false;
    this.animTime = 0;
    this.blinkT = 2.4;
    this.reloadAnim = 0;
    this.spearAnim = 0;
    this.flareAnim = 0;
  }

  applyAppearance(app) {
    this.appearance = { ...DEFAULT_APPEARANCE, ...app };
    const A = this.appearance;
    this.skinMat.color.set(A.skinTone);
    this.irisMat.color.set(A.eyeColor);
    this.hairMat.color.set(A.hairColor);
    this.sheenMat.color.copy(this.hairMat.color).lerp(new THREE.Color(0xbe9b84), .033);
    this.browMat.color.copy(this.hairMat.color).multiplyScalar(.57);
    if (this.browMat.color.g > .119) this.browMat.color.lerp(_browShadow, .83);
    this.scarfMat.color.set(A.scarfColor);
    this.jacketMat.color.set(A.jacketColor);
    this.bladeMat.emissive.set(A.bladeAura);

    const pt = APPEARANCE_PRESETS.pantsThemes.find((p) => p.id === A.pantsTheme) || APPEARANCE_PRESETS.pantsThemes[0];
    this.pantsMat.color.set(pt.pants);
    this.bootsMat.color.set(pt.boots);
    this.skirtMat.color.set(pt.skirt);

    const rf = APPEARANCE_PRESETS.rigFinishes.find((r) => r.id === A.rigFinish) || APPEARANCE_PRESETS.rigFinishes[0];
    this.metalMat.color.set(rf.metal);
    this.sheathMat.color.set(rf.sheath);
    this.trimMat.color.set(rf.trim);

    const cr = APPEARANCE_PRESETS.crests.find((c) => c.id === A.crest) || APPEARANCE_PRESETS.crests[0];
    this.crestMat.color.set(cr.color);
    recolorUniform(this.uniform);

    const exprAngle = { focused: 0.14, fierce: 0.28, stoic: 0.03, confident: -0.06 }[A.expression] ?? 0.14;
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1;
      this.brows[i].rotation.z = sx * exprAngle;
      this.brows[i].position.y = A.expression === 'fierce' ? 0.1135 : 0.117;
    }
    this.say(0, { confident:.5, fierce:-.4, focused:-.1 }[A.expression] || 0);

    for (const [k, grp] of Object.entries(this.hairGroups)) grp.visible = k === A.hairStyle;
    for (const [k, grp] of Object.entries(this.accGroups)) grp.visible = k === A.accessory;

    const preset = APPEARANCE_PRESETS.capeStyles.find((c) => c.id === A.capeStyle) || APPEARANCE_PRESETS.capeStyles[0];
    this.noCape = A.capeStyle === 'none';
    this.capeMat.map = capeTexture(preset.id, cr.id);
    if (this.cape) this.cape.visible = this.root.visible && !this.hideCape && !this.noCape;
    if (this.lightweight) {
      disposeDetail(this.distanceMesh);
      this.distanceMesh = buildScout(this);
    }
  }

  triggerReloadAnim() { this.reloadAnim = 0.38; }
  triggerSpearAnim() { this.spearAnim = 0.32; }
  triggerFlareAnim() { this.flareAnim = 0.42; }

  buildCape() {
    this.fabric = new Cape(this.lightweight);
    this.capeGeo = this.fabric.geometry;
    this.ownedGeos.push(this.capeGeo);
    this.cape = new THREE.Mesh(this.capeGeo, this.capeMat);
    this.cape.castShadow = !this.lightweight;
    this.cape.frustumCulled = false;
    this.scene.add(this.cape);
    this.capeInit = false;
  }

  updateCape(dt, vel, showcase, replayPose) {
    this.cape.visible = this.root.visible && !this.noCape && !this.hideCape;
    if (!this.cape.visible && (!replayPose || this.noCape)) { this.capeInit = false; return; }
    this.fabric.update(this.spine.matrixWorld, dt, this.animTime, vel, !this.capeInit, showcase);
    this.capeInit = true;
  }

  bladeTip(i, out) {
    // Follow the actual tempered edge as gas-gear blades wear and retract.
    return out.set(0, .47, 0).applyMatrix4(this.bladeSteel[i].matrixWorld);
  }
  bladeBase(i, out) { return out.set(0, 0.12, 0).applyMatrix4(this.blades[i].matrixWorld); }
  gearPos(side, out) { return out.set(side * 0.26, 0, 0.12).applyMatrix4(this.pelvis.matrixWorld); }

  update(dt, pos, quat, st) {
    if(this.cutIK.mask)this.cutIK.release(this);
    this.animTime += dt;
    this.reloadAnim = Math.max(0, this.reloadAnim - dt);
    this.spearAnim = Math.max(0, this.spearAnim - dt);
    this.flareAnim = Math.max(0, this.flareAnim - dt);
    if (st.showcase) {
      st = {
        ...st, grounded: true, speed: 0, latVel: 0, fwdVel: 0, lookSwayX: 0, lookSwayY: 0,
        charge: 0, wall: null, hooked: false, spin: false, slashT: -1, grabbed: false, fp: false, pitch: 0,
      };
    }
    const r = this.root;
    r.position.copy(pos);
    r.quaternion.copy(quat);
    if(st.cross && st.slashT>=0 && !st.fp){
      const progress=clamp(st.slashT,0,1);
      r.rotateZ(st.slashSide*Math.PI*2*progress*progress*(3-2*progress));
    }
    if (st.spin) {
      this.spinAngle += dt * 28;
      r.rotateZ(this.spinAngle);
    } else this.spinAngle = 0;

    this.blinkT -= dt;
    let opening = 1;
    if (this.blinkT < 0) {
      if (this.blinkT < -0.13) this.blinkT = 2.6 + Math.random() * 3.4;
      else opening = 1 - .96 * Math.sin((-this.blinkT / 0.13) * Math.PI);
    }
    this.eyes.z = opening;

    const D = (o, prop, v, k = 14) => { o[prop] = damp(o[prop], v, k, dt); };

    const run = st.wall ? 1 : st.grounded ? clamp(st.speed / 9, 0, 1) : 0;
    const air = st.grounded || st.wall ? 0 : 1;
    if (st.grounded && this.wasAir && (this.prevVy || 0) < -5) this.landK = clamp(-this.prevVy / 20, 0.3, 1);
    this.wasAir = !st.grounded; this.prevVy = st.vel ? st.vel.y : 0;
    const bank = this.bank = damp(this.bank || 0, st.bank || 0, 12, dt);
    const glide = st.flyby || 0;
    const stance = (1-run)*(1-air)*Number(!st.fp && !st.grabbed);
    const lk = (this.landK = st.showcase ? 0 : damp(this.landK || 0, 0, 7, dt));
    const steps = this.steps;
    advanceStep(steps, dt, st.speed, st.grounded, st.wall, lk, st.injuries?.legs || 0);
    const ph = this.runPhase = steps.phase*Math.PI;
    const footBlend = this.footBlend = damp(this.footBlend || 0, st.grounded && !st.wall ? 1 : 0, 30, dt);
    for (let i = 0; i < 2; i++) {
      const sore = (st.injuries?.legs || 0) * (i ? .08 : .47);
      const sw = Math.sin(ph + i * Math.PI) * (1-sore);
      const inside = (i ? 1 : -1) * (bank + glide);
      const airTh = (st.hooked ? -0.25 - i * 0.35 : -0.6 + i * 0.25) + inside*.34;
      const airKn = (st.hooked ? 0.5 + i * 0.4 : 1.1 - i * 0.2) - inside*.37;
      const leg=steps.legs[i],sign=i?1:-1;
      // A planted foot must be locked to the authored target. Smoothing is
      // reserved for air and wall transitions to avoid skating on the ground.
      const thigh=st.wall ? -sw*.9 : airTh;
      const knee=st.wall ? .05+Math.max(0,-Math.sin(ph+i*Math.PI+.9))*1.3 : airKn;
      this.th[i].rotation.x=lerp(damp(this.th[i].rotation.x,thigh,15,dt),leg.thigh,footBlend);
      this.kn[i].rotation.x=lerp(damp(this.kn[i].rotation.x,knee,15,dt),leg.knee,footBlend);
      this.foot[i].rotation.x=lerp(damp(this.foot[i].rotation.x,air?.36:.15,18,dt),leg.ankle,footBlend);
      D(this.th[i].rotation,'z',sign*(stance*.083-air*.12));
      D(this.th[i].rotation,'y',sign*stance*(i?.12:.24));
      D(this.foot[i].rotation,'z',-sign*stance*.083);
      this.spearMeshes[i].visible = (st.spears || 0) > i;
    }
    if (this.ponytailPivot && this.hairGroups.ponytail.visible) {
      this.ponytailPivot.rotation.x = damp(this.ponytailPivot.rotation.x, clamp(st.speed * 0.03, 0, 0.9) + Math.sin(this.animTime * 8) * 0.07, 8, dt);
    }

    const sl = st.slashT;
    const chargeShake = (st.charge || 0) > 0.1 ? Math.sin(this.animTime * 55) * 0.04 * st.charge : 0;
    for (let i = 0; i < 2; i++) {
      const sg = i ? 1 : -1;
      let sx = lerp((st.wall ? Math.sin(ph) : steps.arms) * -sg * .78 * run, .55, air);
      let sz = sg * lerp(0.16, 0.55, air);
      let ex = lerp(-0.6 * run - 0.2, -0.35, air);
      let hx = lerp(1.15 - 0.3 * run, 1.95, air);
      if(stance && sl<0){
        const wave=Math.sin(this.animTime*2.2+i*.4);
        sx+=stance*(sg*.12+.026*wave-.034);
        sz+=sg*stance*(.128+.013*wave);
        ex-=stance*(i?.089:.225);
        hx-=stance*(i?.31:.11);
      }
      if (st.fp) {
        const swayX = clamp(-(st.latVel || 0) * 0.011 + (st.lookSwayX || 0) * 0.55, -0.2, 0.2);
        const swayY = clamp((st.lookSwayY || 0) * 0.42 - clamp((st.fwdVel || 0) * 0.003, -0.05, 0.1), -0.15, 0.14);
        const bob = Math.sin(ph + i * Math.PI) * 0.05 * run + Math.sin(this.animTime * 2.2 + i) * 0.015;
        const hookPull = st.hooked ? 0.09 : 0;
        sx = -1.16 - air * 0.08 - hookPull - (st.pitch || 0) * 0.85 + bob + swayY + chargeShake;
        sz = sg * (0.56 + (st.charge || 0) * 0.24) + swayX;
        ex = -0.34 - (st.charge || 0) * 0.2;
        hx = 0.68 + air * 0.06;
        if (this.reloadAnim > 0) {
          const rp = 1 - this.reloadAnim / 0.38;
          sx = rp < 0.45 ? lerp(-1.16, 0.25, rp / 0.45) : lerp(0.25, -1.18, (rp - 0.45) / 0.55);
          hx = lerp(1.4, 0.68, rp);
        }
        if (i === 0 && this.spearAnim > 0) sx -= Math.sin((this.spearAnim / 0.32) * Math.PI) * 0.48;
        if (i === 1 && this.flareAnim > 0) { sx = -1.85; sz = 0.18; ex = -0.2; }
      }
      if (!st.fp && !st.wall && sl < 0 && !st.grabbed) {
        // The leading arm folds on the line. The trailing blade opens to
        // counterbalance the hips, then both blades spread on release.
        const pull=Math.max(0,bank*sg), trail=Math.max(0,-bank*sg);
        sx += trail * .58 - pull * 1.49;
        sz += sg*(trail*.39+pull*.57+Math.abs(glide)*.93);
        ex -= pull*.59;
        hx -= trail*.58 + Math.abs(glide)*1.68;
      }
      if (st.spin) { sx = -0.2; sz = sg * 1.45; ex = -0.05; hx = 0.1; }
      else if (sl >= 0 && st.fp) {
        const w = sl < 0.2 ? sl / 0.2 : 1;
        const sweep = sl < 0.2 ? 0 : Math.min(1, (sl - 0.2) / 0.44);
        const alt = (st.slashSide || 1) * sg > 0 ? 1 : 0.82;
        sx = lerp(lerp(-1.22, -2.12, w), -0.68, sweep) * alt;
        sz = sg * lerp(lerp(0.28, 1.02, w), -0.48, sweep);
        ex = lerp(-0.9, -0.14, sweep);
        hx = lerp(0.45, -0.52, sweep);
      } else if (sl >= 0) {
        const k = sl < 0.22 ? sl / 0.22 : 1 - (sl - 0.22) / 0.78;
        const sweep = sl < 0.22 ? 0 : (sl - 0.22) / 0.78;
        sx = lerp(1.25, -2.05, sweep) * (sl < 0.22 ? k : 1);
        sz = sg * lerp(1.38, -0.15, sweep);
        ex = -0.2;
        hx = lerp(1.9, -0.25, Math.min(1, sweep * 1.6));
      } else if (st.wall === 'climb' && !st.fp) {
        sx = -2.5 + Math.sin(ph + i * Math.PI) * 0.55; sz = sg * 0.3; ex = -0.5 - Math.max(0, Math.sin(ph + i * Math.PI)) * 0.5; hx = 0.3;
      } else if (st.grabbed) {
        sx = Math.sin(this.animTime * 20 + i) * 0.8 - 1.5; sz = sg * 0.8;
      }
      const pistol = !!st.pistols;
      this.firearms[i].visible = pistol;
      this.blades[i].visible = !pistol;
      if (pistol && !st.grabbed) {
        const kick = (st.pistols.side === sg ? 1 : 0)*Math.pow(st.pistols.fireCd/.16,3);
        const load = Math.sin(Math.PI*clamp(st.pistols.reloadT/(st.pistols.reloadTime || .72),0,1));
        sx = -1.23 - kick*.25 + load*.45 - st.pitch*.68;
        sz = sg*(.15+load*.42);
        ex = -.36-load;
        hx = 1.57+load*.37;
      }
      const arm = st.injuries?.[i ? 'right' : 'left'] || 0;
      if (sl < 0 && !st.grabbed) { sx += arm*.22; ex -= arm*.38; }
      D(this.sh[i].rotation, 'x', sx, sl >= 0 ? 42 : 14);
      D(this.sh[i].rotation, 'z', sz, sl >= 0 ? 42 : 14);
      D(this.el[i].rotation, 'x', ex, 20);
      D(this.hand[i].rotation, 'x', hx, sl >= 0 ? 42 : 16);
      D(this.hand[i].rotation, 'z', !pistol && sl<0 ? -sg*stance*.12 : 0, 15);
      const bladePct = clamp((st.blade ?? 100) / 100, 0, 1);
      const reloadSlide = this.reloadAnim > 0 ? clamp((0.38 - this.reloadAnim) / 0.28, 0.15, 1) : 1;
      const bladeLen = (0.38 + bladePct * 0.62) * reloadSlide;
      this.bladeSteel[i].visible = (st.blade ?? 100) > 0;
      this.bladeSteel[i].scale.y = damp(this.bladeSteel[i].scale.y, bladeLen, 16, dt);
      this.bladeSteel[i].position.y = 0.08 + 0.47 * this.bladeSteel[i].scale.y;
    }
    for (const bl of this.blades) bl.scale.y = damp(bl.scale.y, st.fp ? 0.54 : 1, 12, dt);
    this.bladeMat.emissiveIntensity = damp(this.bladeMat.emissiveIntensity, st.speed > 26 || st.spin || sl >= 0 ? 0.85 : 0.12, 8, dt);
    D(this.spine.rotation, 'x', lerp(run * 0.35, st.hooked ? 0.15 : 0.35, air) + lk * 0.5 + .24*(st.injuries?.chest || 0));
    D(this.spine.rotation, 'y', sl >= 0 ? Math.sin(sl * Math.PI) * (st.cross ? 1.15*st.slashSide : 0.78) :
        steps.arms*run*.206 - stance*.15, 24);
    this.head.visible = !st.fp;
    const idle = (1-run)*(1-air)*Number(sl<0 && !st.fp && !st.grabbed);
    D(this.head.rotation, 'y', Math.sin(this.animTime*1.23)*.061*idle, 5);
    D(this.spine.rotation, 'z', Math.sin(this.animTime*1.94)*.01*idle, 5);
    this.spine.position.y = .08+.003*Math.sin(this.animTime*3.1)*idle;
    const flick = (st.invuln || 0) > 0 && Math.floor(st.invuln * 14) % 2 === 1;
    this.root.visible = !this._hidden && !flick;
    D(this.head.rotation, 'x', -this.spine.rotation.x * 0.6);
    D(this.pelvis.rotation,'y',steps.arms * run * -.092 + idle*.093,16);
    this.pelvis.position.y=st.showcase ? .024 : lerp(.02, steps.offset, footBlend);
    if(st.sail && sl<0 && !st.wall){
      const q=st.sail;
      const fly=(node,axis,to)=>{node.rotation[axis]=lerp(node.rotation[axis],to,q)};
      fly(this.spine,'x',.16);
      fly(this.spine,'y',-.11*st.trim);
      fly(this.head,'x',-.68);
      fly(this.head,'y',-.38*st.trim);
      for(let i=0;i<2;i++){
        const s=i?1:-1, inside=Math.max(0,s*st.trim),pull=Math.max(0,-s*st.trim);
        const flutter=.045*Math.sin(this.animTime*5.8+s);
        fly(this.th[i],'x',-.16+flutter-.44*inside);
        fly(this.th[i],'z',.205*s);
        fly(this.kn[i],'x',.37+.47*inside-flutter);
        fly(this.foot[i],'x',.52);
        fly(this.sh[i],'z',s*(1.33-.21*inside+.085*pull));
        fly(this.sh[i],'x',-.42+pull*.43);
        fly(this.el[i],'x',-.38-.74*inside);
        fly(this.hand[i],'x',-1.56+pull*.51);
      }
    }
    if(st.kneel){
      const q=st.kneel;
      const pose=(node,axis,to)=>{node.rotation[axis]=lerp(node.rotation[axis],to,q)};
      this.pelvis.position.y-=.352*q;
      pose(this.spine,'x',.41);
      pose(this.spine,'z',-.12);
      pose(this.head,'x',.17+Math.sin(this.animTime*2.6)*.065);
      pose(this.th[0],'x',-.32);
      pose(this.kn[0],'x',1.74);
      pose(this.foot[0],'x',-.14);
      pose(this.th[1],'x',-1.32);
      pose(this.kn[1],'x',1.42);
      pose(this.foot[1],'x',-.1);
      pose(this.sh[0],'x',-.44);
      pose(this.el[0],'x',-1.64);
      pose(this.sh[1],'x',-.71);
      pose(this.el[1],'x',-.35);
    }
    if (st.suspended) {
      const pull=Math.sin(st.call*3.4);
      this.spine.rotation.set(-.083,.15,-.085);
      this.head.rotation.set(-.16+.095*pull,.22*Math.cos(st.call),.05);
      this.sh[0].rotation.set(-1.37-.17*pull,0,-.97);
      this.el[0].rotation.x=-.73+.22*pull;
      this.sh[1].rotation.set(-2.28+.16*pull,0,.27);
      this.el[1].rotation.x=-1.16;
      this.th[0].rotation.x=-.25+.14*pull;
      this.kn[0].rotation.x=.71;
      this.th[1].rotation.x=-.91-.18*pull;
      this.kn[1].rotation.x=1.36;
    }
    r.updateMatrixWorld(true);
    if(st.gun)manGun(this,st.gun,st.pitch);
    else if (st.contact?.weight && !st.fp) this.cutIK.solve(this,st.contact);
    if (st.camera && this.lightweight) {
      adjustDetail(this, this.pelvis, st.camera, st.quality, 1.8, 6.5, !!st.pistols || st.fp);
    }
    this.updateCape(dt, st.vel, st.showcase, st.replayPose);
  }

  setVisible(v) {
    this._hidden = !v;
    this.root.visible = v;
    this.cape.visible = v && !this.hideCape && !this.noCape;
  }

  dispose() {
    disposeDetail(this.distanceMesh);
    this.uniform.mesh.skeleton.dispose();
    this.scene.remove(this.root);
    this.scene.remove(this.cape);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
  }
}
