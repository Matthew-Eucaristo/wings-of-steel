// Pure procedural geometry, also used in the dedicated worker. No DOM, game
// state or WebGL context is needed to prepare one segmented, articulated rig.
import * as THREE from 'three';
import { neckGuard, plateParts } from './plate.js';
import { buildHand } from './grasp.js';
import { sculptFace, faceMaterials } from './visage.js';
import { kit, iron } from './armor.js';
import { batchSentinel } from './articulation.js';
import { buildSentinel } from './distance.js';
import { clamp, lerp, mulberry32, mergeStaticMeshes } from '../util.js';
import { napeArmor } from '../combat/vitals.js';
import { BOSS_TYPES } from '../progression.js';

let SHARED = null;
export function sharedMetals() {
  if (SHARED) return SHARED;
  SHARED = {
    ...faceMaterials,
    alloy: plateParts.material,
    iron: iron(),
    wound: new THREE.MeshStandardMaterial({
      color: '#7a0b08',
      emissive: '#a81810',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    }),
    rock: new THREE.MeshStandardMaterial({ color: '#746b60', roughness: 0.95 }),
    armor: new THREE.MeshStandardMaterial({
      color: '#d2bf9f',
      roughness: 0.34,
      metalness: 0.28,
      emissive: '#5a2410',
      emissiveIntensity: 0.1,
    }),
  };
  return SHARED;
}

const SKIN_TONES = ['#b09a8e', '#a89184', '#9c877d', '#b8a59a', '#8e7a70', '#ab968b', '#a2938b'];

function limbGeo(len, r0, r1, bulge = 0.15, bulgeAt = 0.3, seg = 14, bulge2 = 0, bulge2At = 0.72) {
  const pts = [];
  const N = 14;
  pts.push(new THREE.Vector2(0.001, 0.02 * len));
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let r = lerp(r0, r1, t) + Math.sin(Math.PI * clamp((t - bulgeAt + 0.3) / 0.6, 0, 1)) * bulge * r0;
    if (bulge2 > 0) r += Math.sin(Math.PI * clamp((t - bulge2At + 0.22) / 0.44, 0, 1)) * bulge2 * r0;
    pts.push(new THREE.Vector2(r, -t * len));
  }
  pts.push(new THREE.Vector2(0.001, -len - 0.02 * len));
  // Revolve from the negative-Y tip toward the joint for outward normals.
  const g = new THREE.LatheGeometry(pts.reverse(), seg);
  g.computeVertexNormals();
  return g;
}

function createModel(tone) {
  const P = this.prop;
  const S = sharedMetals();
  const plated = this.type === 'armored';
  const mat = new THREE.MeshStandardMaterial({ color: tone });
  this.mat = mat;
  const keepSet = new Set();
  const mk = (g, m = mat, parent) => {
    const me = new THREE.Mesh(g, m);
    me.castShadow = true;
    me.receiveShadow = true;
    if (parent) parent.add(me);
    return me;
  };
  const G = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const root = new THREE.Group();
  this.root = root;
  const body = G(root);
  body.scale.setScalar(this.s);
  this.body = body;
  const g = P.girth;
  const hips = G(body, 0, 5.05, 0);
  this.hips = hips;
  const pel = mk(new THREE.SphereGeometry(1, 16, 12), mat, hips);
  pel.scale.set(1.0 * g, 0.62, 0.72 * g);
  pel.position.y = 0.1;
  const spine = G(hips, 0, 0.15, 0);
  this.spine = spine;
  const tp = [
    [0.001, 0],
    [0.95, 0.05],
    [0.88, 0.5],
    [0.84, 0.95],
    [0.98, 1.5],
    [1.12, 2.0],
    [1.05, 2.35],
    [0.62, 2.62],
    [0.35, 2.75],
    [0.001, 2.78],
  ];
  const torso = mk(
    new THREE.LatheGeometry(
      tp.map(([x, y]) => new THREE.Vector2(x * g, y)),
      18,
    ),
    mat,
    spine,
  );
  torso.scale.set(1, 1, 0.68);
  for (const sx of [-1, 1]) {
    const pec = mk(new THREE.SphereGeometry(0.55, 14, 10), mat, spine);
    pec.scale.set(1.05 * g, 0.62, 0.42);
    pec.position.set(sx * 0.45 * g, 1.95, 0.52 * g);
    pec.rotation.z = sx * 0.2;
    const lat = mk(new THREE.SphereGeometry(0.5, 10, 8), mat, spine);
    lat.scale.set(0.6, 1.3, 0.5);
    lat.position.set(sx * 0.7 * g, 1.5, -0.2);
    const glute = mk(new THREE.SphereGeometry(0.55, 12, 8), mat, hips);
    glute.position.set(sx * 0.42 * g, -0.05, -0.38 * g);
    for (let rb = 0; rb < 3; rb++) {
      const rib = mk(new THREE.CapsuleGeometry(0.055, 0.48 * g, 3, 6), mat, spine);
      rib.rotation.set(0, sx * 0.4, Math.PI / 2 - sx * 0.18);
      rib.position.set(sx * 0.52 * g, 1.15 + rb * 0.24, 0.42 * g);
    }
    if (plated) {
      const chestPlate = mk(new THREE.BoxGeometry(0.95 * g, 0.78, 0.35), S.armor, spine);
      chestPlate.position.set(sx * 0.48 * g, 1.92, 0.58 * g);
      chestPlate.rotation.set(-0.1, sx * 0.18, sx * 0.12);
    }
  }
  if (P.belly > 0) {
    const b = mk(new THREE.SphereGeometry(1, 16, 12), mat, spine);
    b.scale.set(0.95 * g, 0.85, 0.55 + P.belly * 0.5);
    b.position.set(0, 0.75, 0.25 * g);
  }
  for (let i = 0; i < 3; i++) {
    const ab = mk(new THREE.SphereGeometry(0.22, 8, 6), plated ? S.armor : mat, spine);
    ab.scale.set(1.8, 0.8, 0.6);
    ab.position.set(0, 0.5 + i * 0.36, 0.56 * g);
  }
  const chest = G(spine, 0, 2.3, 0);
  this.chest = chest;
  for (const sx of [-1, 1]) {
    const trap = mk(new THREE.SphereGeometry(0.5, 12, 8), mat, chest);
    trap.scale.set(1.3 * g, 0.55, 0.8);
    trap.position.set(sx * 0.48 * g, 0.28, -0.18);
    trap.rotation.z = -sx * 0.35;
  }
  const neck = G(chest, 0, 0.35, -0.05);
  this.neck = neck;
  mk(limbGeo(0.9, 0.42, 0.5, 0, 0.5, 12), mat, neck).rotation.x = Math.PI;
  const napeScar = mk(new THREE.SphereGeometry(0.26, 8, 6), S.wound, neck);
  napeScar.position.set(0, 0.42, -0.44);
  napeScar.scale.set(0.85, 1.1, 0.4);
  napeScar.visible = false;
  this.napeScar = napeScar;
  keepSet.add(napeScar);
  if (this.maxArmor > 0) {
    const np = neckGuard(neck);
    this.napePlateMesh = np;
    keepSet.add(np);
  }
  const head = G(neck, 0, 0.75, 0.05);
  this.head = head;
  sculptFace(this);
  this.hands = [];
  this.shoulders = [];
  this.elbows = [];
  this.wrists = [];
  this.stumps = [];
  const al = P.arm;
  for (const sx of [-1, 1]) {
    const sh = G(chest, sx * 1.02 * g, 0.05, -0.05);
    const delt = mk(new THREE.SphereGeometry(0.52, 12, 10), plated ? S.armor : mat, sh);
    delt.scale.set(1.0, 0.9, 0.95);
    mk(limbGeo(2.0 * al, 0.47, 0.32, 0.3, 0.3, 14, 0.12, 0.68), mat, sh);
    const stump = mk(new THREE.SphereGeometry(0.34, 10, 8), S.wound, sh);
    stump.position.set(0, -1.95 * al, 0);
    stump.scale.set(0.95, 0.55, 0.95);
    stump.visible = false;
    keepSet.add(stump);
    this.stumps.push(stump);

    const el = G(sh, 0, -2.0 * al, 0);
    mk(new THREE.SphereGeometry(0.34, 10, 8), mat, el).scale.set(0.82, 0.9, 0.78);
    mk(limbGeo(1.85 * al, 0.35, 0.23, 0.34, 0.16, 14, 0.08, 0.55), plated ? S.armor : mat, el);
    const wr = G(el, 0, -1.85 * al, 0);
    this.hands.push(buildHand(wr, sx, mat));
    if (sx === 1) {
      const heldRock = mk(new THREE.DodecahedronGeometry(0.95, 1), S.rock, wr);
      heldRock.position.set(0, -0.85, 0.35);
      heldRock.visible = false;
      keepSet.add(heldRock);
      this.heldRock = heldRock;
    }
    this.shoulders.push(sh);
    this.elbows.push(el);
    this.wrists.push(wr);
  }
  this.thighs = [];
  this.knees = [];
  this.ankles = [];
  for (const sx of [-1, 1]) {
    const hp = G(hips, sx * 0.5 * g, -0.05, 0);
    mk(limbGeo(2.45, 0.7 * g, 0.42, 0.3, 0.28, 14, 0.14, 0.62), mat, hp);
    const kn = G(hp, 0, -2.45, 0);
    const cap = mk(new THREE.SphereGeometry(0.33, 10, 8), plated ? S.armor : mat, kn);
    cap.position.z = 0.06;
    cap.scale.set(0.85, 0.8, 0.62);
    mk(limbGeo(2.35, 0.44, 0.26, 0.36, 0.16, 14, 0.1, 0.55), mat, kn);
    const an = G(kn, 0, -2.35, 0);
    const foot = mk(new THREE.CapsuleGeometry(0.24, 0.7, 4, 8), mat, an);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.12, 0.3);
    foot.scale.set(1.2, 1, 0.75);
    this.thighs.push(hp);
    this.knees.push(kn);
    this.ankles.push(an);
  }
  mergeStaticMeshes(root, keepSet);
  const shadowMats = new Set([mat, S.armor, S.rock]);
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o === this.napePlateMesh || shadowMats.has(o.material);
  });
  kit(this);
  this.batches = batchSentinel(this, keepSet);
  this.distanceMesh = buildSentinel(this);
}

export function createRig({ type, seed, giant = false, tone }) {
  const isBoss = BOSS_TYPES.includes(type);
  const isTank = type === 'tank',
    isSprinter = type === 'sprinter',
    isCrawler = type === 'crawler';
  const actor = { type, isBoss, seed, maxArmor: napeArmor(type), height: giant ? 90 : 10, s: 1 };
  const r = mulberry32(seed);
  actor.prop = {
    head: isBoss
      ? 0.94
      : isCrawler
        ? 1.08
        : isSprinter
          ? 1.12
          : lerp(0.88, 1.22, r()) * (actor.type === 'abnormal' ? 1.1 : 1),
    arm: isBoss ? 1.18 : isCrawler ? 1.26 : isSprinter ? 1.2 : lerp(1.08, 1.34, r()),
    girth: isBoss ? 1.32 : isTank ? 1.42 : isCrawler ? 0.72 : isSprinter ? 0.8 : lerp(0.88, 1.18, r()),
    belly: isTank ? 0.72 : isBoss || isSprinter || isCrawler ? 0 : r() < 0.28 ? lerp(0.28, 0.65, r()) : 0,
    grin: r(),
    crest: isBoss ? 0.85 : r(),
  };
  const defaultTone =
    actor.type === 'warhammer'
      ? '#d4dae4'
      : actor.type === 'beast'
        ? '#5c463a'
        : actor.type === 'founder'
          ? '#b89476'
          : isBoss
            ? '#8b3e33'
            : isTank
              ? '#96877e'
              : isCrawler
                ? '#9e8f88'
                : actor.type === 'abnormal'
                  ? '#b0968e'
                  : isSprinter
                    ? '#bca698'
                    : SKIN_TONES[Math.floor(r() * SKIN_TONES.length)];

  actor.tone = tone || defaultTone;
  createModel.call(actor, actor.tone);
  return actor;
}
