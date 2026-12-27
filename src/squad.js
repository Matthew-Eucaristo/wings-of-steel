import { Wingman, clearPassage } from './physics/wingman.ts';
import { CutPose } from './combat/contact.ts';
import {
  pickOpening,
  approachOpening,
  canConnect,
  struckBy,
  windUp,
  trackOpening,
} from './combat/formation.js';
import * as THREE from 'three';
import { PlayerModel } from './playerModel.js';
import { Ribbon } from './particles.js';
import { rand } from './util.js';
import {
  initSquadVitals,
  damageSquadMember,
  updateDownedMember,
  closestCasualty,
  attachRescue,
} from './combat/squadRescue.ts';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _goal = new THREE.Vector3();
const _lever = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion(),
  _bank = new THREE.Quaternion();
const rollAxis = new THREE.Vector3(0, 0, 1);

const ROSTER = [
  {
    name: 'Capt. Reno',
    role: 'Vanguard',
    appearance: {
      hairStyle: 'levi',
      hairColor: '#181512',
      capeStyle: 'survey',
      scarfColor: '#d8a848',
      jacketColor: '#2a2d32',
      bladeAura: '#7ac8ff',
    },
    offset: new THREE.Vector3(-9, 6, -6),
  },
  {
    name: 'Sgt. Mira',
    role: 'Flanker',
    appearance: {
      hairStyle: 'ponytail',
      hairColor: '#7c2820',
      capeStyle: 'survey',
      scarfColor: '#b82924',
      jacketColor: '#9a7a55',
      bladeAura: '#ffcc55',
    },
    offset: new THREE.Vector3(9, 7, -6),
  },
  {
    name: 'Cpl. Dax',
    role: 'Support',
    appearance: {
      hairStyle: 'scout',
      hairColor: '#c8a25c',
      capeStyle: 'survey',
      scarfColor: '#e8e8e2',
      jacketColor: '#606b76',
      bladeAura: '#58ff9a',
    },
    offset: new THREE.Vector3(0, 9, -11),
  },
];

export class Squad {
  constructor(game) {
    this.game = game;
    this.members = [];
    this.focusTarget = null;
    this.focusT = 0;
    this.rallyT = 0;
    this.cmdCD = 0;

    const markGeo = new THREE.OctahedronGeometry(0.95, 0);
    const markMat = new THREE.MeshBasicMaterial({ color: '#ff4d38', wireframe: true });
    this.targetBeacon = new THREE.Mesh(markGeo, markMat);
    this.targetBeacon.visible = false;
    game.scene.add(this.targetBeacon);

    const fog = game.scene.fog;
    for (let i = 0; i < ROSTER.length; i++) {
      const cfg = ROSTER[i];
      const model = new PlayerModel(game.scene, cfg.appearance, { lightweight: true });
      const cable = new Ribbon(game.scene, 12, {
        steel: true,
        color: 0x79858d,
        color2: 0x272423,
        opacity: 0.96,
        fog,
      });
      const trail = new Ribbon(game.scene, 10, {
        color: 0xffffff,
        color2: cfg.appearance.bladeAura,
        additive: true,
        opacity: 0.8,
        fog,
      });
      this.members.push({
        idx: i,
        name: cfg.name,
        role: cfg.role,
        offset: cfg.offset,
        model,
        cable,
        trail,
        cablePts: Array.from({ length: 12 }, () => new THREE.Vector3()),
        trailPts: Array.from({ length: 10 }, () => new THREE.Vector3()),
        trailLen: 0,
        trailHead: 0,
        trailSlice: [],
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        flight: new Wingman(i),
        contact: new CutPose(),
        strikePoint: new THREE.Vector3(),
        legTarget: null,
        slashSide: 1,
        anchor: new THREE.Vector3(),
        anchorHouse: null,
        hasAnchor: false,
        anchorT: 0,
        target: null,
        attackCD: rand(0.5, 1.8),
        spearCD: rand(6, 10),
        slashT: -1,
        status: 'STANDBY',
        orbitPhase: i * 2.1,
      });
    }
    this.reset();
  }

  report(cue, priority = false) {
    if (!priority && (this.members[2].downed || this.broadcast > 0)) return;
    const talk = this.game.audio.dialogue;
    if (!talk || (talk.cinematic && talk.time < talk.until)) return;
    talk.say(cue, priority);
    if (talk.key === cue) this.broadcast = priority ? 2.6 : 8.2;
  }
  casualty() {
    return closestCasualty(this.game, this.members);
  }
  tryLifeline() {
    return attachRescue(this.game, this.members);
  }
  reset(visible = true) {
    this.broadcast = 0;
    this.cartSent = false;
    this.grip = null;
    if (this.focusTarget) this.focusTarget.squadMarked = false;
    const { player, world, arena } = this.game;
    const pSpawn = player?.pos ?? world.getArenaSpawn?.(arena) ?? world.playerSpawn;
    this.focusTarget = null;
    this.focusT = 0;
    this.rallyT = 0;
    this.cmdCD = 0;
    this.targetBeacon.visible = false;
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      m.pos.copy(pSpawn).add(m.offset);
      m.vel.set(0, 0, 0);
      m.flight.reset(i);
      m.flight.release(m);
      m.attackCD = 0.45 + 0.262 * i;
      m.spearCD = 6 + i * 1.47;
      m.orbitPhase = i * 2.1;
      m.legTarget = null;
      m.slashSide = 1;
      m.quat.identity();
      m.contact.reset();
      m.target = null;
      m.slashT = -1;
      m.trailLen = 0;
      m.status = 'FORMATION';
      initSquadVitals(m);
      m.model.capeInit = false;
      m.model.setVisible(visible);
      m.cable.mat.uniforms.uColor.value.setHex(0x79858d);
      m.cable.mat.uniforms.uColor2.value.setHex(0x272423);
      m.cable.hide();
      m.trail.hide();
    }
  }

  detachHouse(house) {
    for (const m of this.members) {
      if (m.anchorHouse === house) {
        m.flight.release(m);
      }
    }
  }

  orderTarget() {
    const g = this.game,
      p = g.player;
    let tgt = p.grabbedBy?.alive ? p.grabbedBy : p.lock?.alive ? p.lock : null;
    if (!tgt && p.aim?.collider?.owner?.alive) tgt = p.aim.collider.owner;
    if (!tgt) {
      const camDir = g.cam.forward;
      let bestS = 0.84;
      for (let i = 0; i < g.titans.length; i++) {
        const t = g.titans[i];
        if (!t.alive || t.state === 'emerge') continue;
        _v.subVectors(t.nape.c, g.cam.camera.position);
        const d = _v.length();
        if (d > 220 || d < 1) continue;
        const s = _v.dot(camDir) / d;
        if (s > bestS) {
          bestS = s;
          tgt = t;
        }
      }
    }

    return tgt;
  }
  issueCommand() {
    const g = this.game,
      p = g.player;
    if (this.cmdCD > 0 || p.dead || g.engineers.dispatch) return false;
    p.model.triggerFlareAnim();
    g.audio.flareLaunch();
    g.audio.squadAck();
    const tgt = this.orderTarget();
    if (tgt) {
      if (this.focusTarget) this.focusTarget.squadMarked = false;
      this.focusTarget = tgt;
      this.focusT = 16;
      tgt.squadMarked = true;
      this.rallyT = 0;
      this.cmdCD = 6;
      g.vfx.signalFlare(p.pos, 'red');
      for (const m of this.members) {
        m.target = tgt;
        m.attackCD = Math.min(m.attackCD, 0.25 + m.idx * 0.22);
      }
      const cannonsAssigned = g.engineers?.requestArtillery(tgt) || 0;
      if (!p.grabbedBy) this.report(cannonsAssigned ? 'gunLine' : 'markLine');
      g.hud.radio(
        cannonsAssigned > 0
          ? g.prefs?.language === 'id'
            ? 'RENO · Sasaran ditandai! Regu mendekat dan ' + cannonsAssigned + ' meriam menembak!'
            : `CAPT. RENO: Target marked! Squad converging & ${cannonsAssigned} Garrison cannons firing!`
          : 'CAPT. RENO: Copy that! All wings converging on marked Titan!',
      );
    } else {
      if (this.focusTarget) this.focusTarget.squadMarked = false;
      this.focusTarget = null;
      this.focusT = 0;
      this.rallyT = 9.0;
      g.audio.dialogue.say('rally');
      this.cmdCD = 15;
      g.vfx.signalFlare(p.pos, 'green');
      p.gas = Math.min(100, p.gas + 38);
      if (p.combatStyle === 'pistols') p.pistols.reserveMags = Math.min(8, p.pistols.reserveMags + 2);
      else p.blade = Math.min(100, p.blade + 35);
      p.hp = Math.min(100, p.hp + 20);
      p.treat();
      if (p.spears < p.classDef.spears + p.mods.maxSpearBonus) p.spears++;
      if (g.engineers) {
        g.engineers.moraleT = 8.0;
        g.engineers.convoyHP = Math.min(100, g.engineers.convoyHP + 15);
      }
      g.hud.radio('SGT. MIRA: Regrouping on your six! Gas, weapons & spears resupplied.');
    }
    return true;
  }

  pickTargetFor(m) {
    const g = this.game,
      p = g.player;
    if (p.grabbedBy?.alive) return p.grabbedBy;
    if (this.focusTarget?.alive && this.focusTarget.state !== 'emerge') return this.focusTarget;
    if (this.rallyT > 0) return null;

    let best = null,
      bestScore = Infinity;
    const refPos = m.idx === 2 && g.engineers?.activeConvoy ? g.engineers.convoyPos : p.pos;
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || t.state === 'emerge') continue;
      // Escort the pilot past the snare. Only an explicit focus order
      // overrides the ambush and sends a wingman up the road.
      if (g.engineers?.hunt?.runner(t)) continue;
      const d = t.root.position.distanceTo(refPos);
      if (d > 210) continue;
      let mult = 1;
      if (m.idx === 0 && (t.type === 'sprinter' || t.type === 'crawler' || t.hp < 220)) mult = 0.65;
      else if (m.idx === 1 && (t.type === 'tank' || t.type === 'armored') && t.legCut <= 0) mult = 0.6;
      else if (m.idx === 2 && t.type === 'armored') mult = 0.55;
      else if (t.type === 'abnormal') mult = 0.8;
      const score = d * mult;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  performStrike(m, t, part = null) {
    const g = this.game,
      p = g.player;
    if (!part) {
      part = pickOpening(m, t, p, this.focusTarget === t);
      trackOpening(m, t, part);
      if (!canConnect(g.world.col, m, t, part)) return;
    }
    const point = m.strikePoint;
    m.slashT = 0;
    m.attackCD = rand(2.1, 3.5);
    m.contact.start(point, m.slashSide, false);
    m.contact.connect(point, 100);
    m.legTarget = null;
    g.vfx.slashArc(point, m.quat, 2.3);
    g.audio.whoosh(point, 0.75);
    if (part === 'grip' || part === 'arm') {
      t.hit('arm', 190, point, m.vel, m.side);
      if (part === 'grip')
        g.hud.radio(
          g.prefs?.language === 'id'
            ? m.name.toUpperCase() + ' · Bertahan, Komandan! Kubantu kau lepas!'
            : `${m.name.toUpperCase()}: Hang on Commander! Severing its grip!`,
        );
      else g.hud.pop(point, g.prefs?.language === 'id' ? 'LEMPARAN DIBATALKAN' : 'THROW INTERRUPTED', 'small');
      return;
    }
    if (part === 'ankle') {
      t.hit('ankle', 190, point, m.vel, m.side);
      g.vfx.bloodSpray(point, m.vel, 18, 0.85);
      g.hud.pop(point, g.prefs?.language === 'id' ? 'TENDON PUTUS' : 'TENDON CUT', 'small');
      this.report('legLine');
      if (Math.random() < 0.4) g.hud.radio('SGT. MIRA: Tendons severed — nape is wide open!');
      return;
    }
    if (m.idx === 2 && m.spearCD <= 0 && (t.armor > 0 || t.type === 'tank')) {
      m.spearCD = 12;
      g.audio.rocketLaunch();
      g.vfx.flash(t.nape.c, 3.4, 0xffaa44);
      g.vfx.impactRing(t.nape.c, _up, 7.5, 0xffd29a, 0.25);
      const r = t.hit(
        'nape',
        this.focusTarget === t ? 210 : Math.max(0, Math.min(210, t.hp - 1)),
        t.nape.c,
        m.vel,
        0,
        { explosive: true },
      );
      if (r.result === 'kill') {
        g.squadKills++;
        g.hud.killFeed(m.name, t.label);
        return;
      }
      if (r.result === 'armor-break') {
        g.vfx.armorShatter(t.nape.c, m.vel, t);
        g.audio.armorShatter(t.nape.c);
        g.hud.radio('CPL. DAX: Thunder Spear landed — nape armor shattered! Move in!');
      } else {
        t.stagger(3.0);
        g.hud.pop(t.nape.c, g.prefs.language === 'id' ? 'TOMBAK REGU' : 'SQUAD SPEAR', 'small');
      }
      return;
    }

    if (t.armor > 0) {
      const r = t.hit('nape', 145, point, m.vel, 0, { heavy: true });
      if (r.result === 'armor-break') {
        g.vfx.armorShatter(point, m.vel, t);
        g.audio.armorShatter(point);
        g.hud.radio(
          g.prefs?.language === 'id'
            ? m.name.toUpperCase() + ' · Zirahnya retak! Habisi!'
            : `${m.name.toUpperCase()}: Armored nape cracked open! Finish it!`,
        );
      } else g.vfx.sparks(point, 12);
      return;
    }
    const execute = this.focusTarget === t && (t.hp <= 340 || t.legCut > 0);
    const damage = execute ? 420 : Math.min(155, t.hp - 1);
    if (damage <= 0) return;
    const r = t.hit('nape', damage, point, m.vel, 0, { heavy: true });
    if (r.result === 'kill') {
      g.squadKills++;
      g.vfx.napeKill(point, m.vel);
      g.audio.flesh(point, false);
      g.hud.pop(point, m.name.split(' ')[1].toUpperCase(), 'small');
      g.hud.killFeed(m.name, t.label);
    } else g.vfx.bloodSpray(point, m.vel, 18, 0.85);
  }

  update(dt) {
    const g = this.game,
      p = g.player,
      camPos = g.cam.camera.position;
    if (!g.started) {
      for (const m of this.members) m.model.setVisible(false);
      this.targetBeacon.visible = false;
      return;
    }

    const activeMode = g.mode !== 'training' && g.mode !== 'network' && !g.engineers.dispatch;
    this.broadcast = Math.max(0, this.broadcast - dt);
    if (activeMode) {
      if (p.grabbedBy && p.grabbedBy !== this.grip && !this.members[2].downed) this.report('helpLine', true);
      this.grip = p.grabbedBy;
      if (
        !this.cartSent &&
        g.engineers.activeConvoy &&
        g.wave === 1 &&
        p.pos.z > g.engineers.convoyPos.z + 54
      ) {
        this.report('cartLine');
        this.cartSent = true;
      }
    }
    this.cmdCD = Math.max(0, this.cmdCD - dt);
    this.rallyT = Math.max(0, this.rallyT - dt);
    if (this.focusTarget) {
      this.focusT -= dt;
      if (!this.focusTarget.alive || this.focusT <= 0) {
        this.focusTarget.squadMarked = false;
        this.focusTarget = null;
      }
    }

    if (this.focusTarget?.alive) {
      this.targetBeacon.visible = true;
      this.targetBeacon.position
        .copy(this.focusTarget.nape.c)
        .setY(this.focusTarget.nape.c.y + 3.2 * this.focusTarget.s);
      this.targetBeacon.rotation.y += dt * 3.5;
      this.targetBeacon.scale.setScalar(this.focusTarget.s * (1.15 + Math.sin(g.elapsed * 7) * 0.18));
    } else {
      this.targetBeacon.visible = false;
    }

    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      m.model.setVisible(activeMode);
      if (!activeMode) {
        m.cable.hide();
        m.trail.hide();
        continue;
      }
      if (updateDownedMember(g, m, dt)) continue;

      for (let ti = 0; ti < g.titans.length; ti++) {
        const tn = g.titans[ti];
        if (!tn.alive) continue;
        if (struckBy(g.world.col, m, tn)) {
          damageSquadMember(g, m, 36);
        }
      }
      if (m.downed) continue;

      m.attackCD -= dt;
      m.spearCD = Math.max(0, (m.spearCD || 0) - dt);
      m.contact.tick(dt);
      if (m.contact.weight && !Number.isFinite(m.contact.age)) m.contact.reset();
      m.orbitPhase += dt * (1.4 + i * 0.18);
      if (m.slashT >= 0) {
        m.slashT += dt / 0.3;
        if (m.slashT > 1) m.slashT = -1;
      }

      const goal = _goal;
      const race = g.engineers?.winches?.race;
      const sprint = m.idx === 2 && race?.racingMate && race.rival(goal);
      const tgt = sprint ? null : this.pickTargetFor(m);
      m.target = tgt;
      let part;
      if (sprint) {
        m.status = 'RACING';
      } else if (tgt) {
        part = pickOpening(m, tgt, p, this.focusTarget === tgt);
        if (part === 'grip') m.attackCD = Math.min(m.attackCD, 0.15);
        if (part === 'arm' && m.attackCD <= 0.6 && m.pos.distanceToSquared(tgt.nape.c) < 900)
          this.report('armLine');
        approachOpening(m, tgt, part, goal);
        m.status =
          part === 'grip'
            ? 'RESCUING'
            : this.focusTarget === tgt
              ? 'FOCUS FIRE'
              : part === 'ankle'
                ? 'FLANKING'
                : 'ENGAGING';
      } else {
        const base =
          m.idx === 2 && g.engineers?.activeConvoy && this.rallyT <= 0 ? g.engineers.convoyPos : p.pos;
        const oa = m.orbitPhase * 0.55 + i * 2.1;
        const rad = this.rallyT > 0 ? 7.5 : 16;
        goal.set(
          base.x + Math.cos(oa) * rad,
          Math.max(11, base.y + 5 + (i % 2) * 3),
          base.z + Math.sin(oa) * rad,
        );
        m.status =
          this.rallyT > 0 ? 'RALLYING' : m.idx === 2 && g.engineers?.activeConvoy ? 'ESCORT' : 'FORMATION';
      }

      const limit =
        part === 'grip' ? 46 : tgt && this.focusTarget === tgt ? 37 : tgt ? 30 : this.rallyT > 0 ? 42 : 35;
      const col = g.world.col;
      m.flight.advance(col, m, goal, tgt, sprint ? race.speed : limit, dt);
      if (tgt) {
        windUp(m, tgt, part);
        if (m.attackCD <= 0 && canConnect(col, m, tgt, part)) {
          this.performStrike(m, tgt, part);
          if (!tgt.alive && m.flight.target === tgt) m.flight.release(m);
        }
      }

      const spd = m.vel.length();
      if (spd > 19 && Math.random() < dt * 10) {
        _v3.copy(m.vel).normalize();
        g.vfx.gas(m.pos, _v3, 0.45);
      }

      const fwd = _v2.copy(m.vel);
      if (fwd.lengthSq() < 0.2) fwd.set(0, 0, 1);
      else fwd.normalize();
      const right = _v3.crossVectors(_up, fwd);
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      else right.normalize();
      const upOrtho = _v.crossVectors(fwd, right).normalize();
      _m.makeBasis(right, upOrtho, fwd);
      _q.setFromRotationMatrix(_m);
      _q.multiply(_bank.setFromAxisAngle(rollAxis, -0.78 * m.flight.bank));
      m.quat.slerp(_q, 1 - Math.exp(-9 * dt));

      m.model.update(dt, m.pos, m.quat, {
        camera: g.cam.camera,
        quality: g.prefs.quality,
        grounded: false,
        speed: spd,
        vel: m.vel,
        hooked: m.hasAnchor && m.flight.drawn >= 1,
        slashSide: m.slashSide,
        bank: m.flight.bank,
        contact: m.contact,
        spin: false,
        slashT: m.slashT,
        grabbed: false,
        fp: false,
        spears: 1,
        blade: 100,
      });

      const from = m.model.gearPos(i % 2 ? 1 : -1, _v2);
      if (m.hasAnchor && clearPassage(col, from, m.anchor)) {
        const pts = m.cablePts;
        _lever.lerpVectors(from, m.anchor, m.flight.drawn);
        for (let k = 0; k < pts.length; k++) {
          const u = k / (pts.length - 1);
          pts[k].lerpVectors(from, _lever, u);
        }
        const uniforms = m.cable.mat.uniforms;
        uniforms.uColor.value.setHex(0x79858d);
        uniforms.uColor2.value.setHex(0x272423);
        uniforms.uPhase.value = (m.flight.elapsed * 1.7) % 1;
        uniforms.uTravel.value = from.distanceTo(_lever);
        uniforms.uTaut.value = m.flight.drawn;
        m.cable.set(pts, camPos, 0.046, 0.89);
      } else {
        if (m.hasAnchor) m.flight.release(m, 0.041);
        m.cable.hide();
      }

      if (m.slashT >= 0 || spd > 24) {
        const head = (m.trailHead - 1 + m.trailPts.length) % m.trailPts.length;
        m.trailHead = head;
        m.model.bladeTip(m.slashSide < 0 ? 0 : 1, m.trailPts[head]);
        m.trailLen = Math.min(8, m.trailLen + 1);
      } else if (m.trailLen > 0) {
        m.trailLen--;
      }
      if (m.trailLen > 1) {
        m.trailSlice.length = m.trailLen;
        for (let k = 0; k < m.trailLen; k++)
          m.trailSlice[k] = m.trailPts[(m.trailHead + k) % m.trailPts.length];
        m.trail.set(
          m.trailSlice,
          camPos,
          (k, nn) => 0.22 * (1 - k / nn),
          (k, nn) => (1 - k / nn) * 0.65,
        );
      } else {
        m.trail.hide();
      }
    }
  }
}
