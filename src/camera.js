import { followHarness, protectCamera } from "./physics/cameraClearance.js";
import * as THREE from 'three';
import { clamp, damp, lerp } from './util.js';
import { createRayHit } from './collision.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _execPos = new THREE.Vector3();
const _camHit = createRayHit();
const _cutDir=new THREE.Vector3(), _composed=new THREE.Quaternion(), _cutRotation=new THREE.Quaternion();
const _reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

export class CameraRig {
  constructor(game) {
    this.game = game;
    this.baseFov = 75;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, innerWidth / innerHeight, 0.1, 4000);
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.invertY = false;
    this.forward = new THREE.Vector3();
    this.forwardFlat = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.rightFlat = new THREE.Vector3();
    this.dist = 4.5;
    this.shoulder = .55;
    this.fov = 75;
    this.trauma = 0;
    this.hitJoltT = 0;
    this.hitJoltDur = 0.12;
    this.hitJoltAmp = 0;
    this.roll = 0;
    this.fpRoll = 0;
    this.fpKick = 0;
    this.swayYaw = 0;
    this.swayPitch = 0;
    this.t = 0;
    this.fp = true;
    this.target = new THREE.Vector3();
    this.sens = 0.0022;
    this.killCam = 0;
    this.execT = 0;
    this.execDur = 0.52;
    this.execSide = 1;
    this.execNape = new THREE.Vector3();
    this.customizing = false;
    this.wardrobeAngle = 0.28;
    this.wardrobeZoom = 2.45;
    this.impactFov = 0;
    this.computeAxes();
  }
  look(dx, dy) {
    const sy = dx * this.sens;
    const sp = dy * this.sens * (this.invertY ? 1 : -1);
    this.game.engineers?.flight?.school.lean(Math.hypot(sy,sp));
    this.yaw -= sy;
    this.pitch = clamp(this.pitch + sp, -1.45, 1.35);
    this.swayYaw = clamp(this.swayYaw - sy * 0.45, -0.22, 0.22);
    this.swayPitch = clamp(this.swayPitch + sp * 0.45, -0.18, 0.18);
  }
  shake(a) {
    if (_reducedMotion.matches || !this.game.prefs.shake || this.game.prefs.comfort) return;
    this.trauma = Math.min(1.15, this.trauma + a);
  }
  hitJolt(amp = 0.75, dur = 0.12) {
    if (_reducedMotion.matches || !this.game.prefs.shake || this.game.prefs.comfort) return;
    this.hitJoltAmp = Math.max(this.hitJoltAmp, amp);
    this.hitJoltT = Math.max(this.hitJoltT, dur);
    this.hitJoltDur = Math.max(0.05, dur);
  }
  triggerExecution(napePos) {
    if (this.game.prefs.comfort) return;
    this.execNape.copy(napePos);
    this.execDur = 0.52;
    this.execT = this.execDur;
    this.execSide = -this.execSide || 1;
    this.killCam = 0.8;
  }
  computeAxes() {
    const cp = Math.cos(this.pitch);
    this.forward.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    this.forwardFlat.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.rightFlat.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    this.right.copy(this.rightFlat);
  }
  update(dt, rdt) {
    const p = this.game.player;
    this.t += rdt;
    this.swayYaw = damp(this.swayYaw, 0, 9.5, rdt);
    this.swayPitch = damp(this.swayPitch, 0, 9.5, rdt);
    const school=this.game.engineers?.flight?.school;
    const sail=school?.canopy;
    const wings=sail?.reef || 0;
    school?.look(this,dt);
    const focus=p.run.target || (p.execLungeT>0 && p.run.cutSide && p.run.chosen===p.execTarget ? p.execTarget:null);
    if (focus?.alive && !this.game.cannon.mounted && dt>0) {
      _v.subVectors(focus.nape.c,p.pos);
      const range=Math.hypot(_v.x,_v.z);
      _v.y-=.52;
      // Smoothly acquire the rope bearing, with angular feed-forward once
      // attached. The shortest arc prevents a jump at the yaw discontinuity.
      const err=Math.atan2(_v.x,_v.z)-this.yaw;
      const error=Math.atan2(Math.sin(err),Math.cos(err));
      const drift=focus.runner?.velocity;
      const lead = p.hooked && range>3 ? clamp(((p.vel.z-(drift?.z||0))*_v.x-(p.vel.x-(drift?.x||0))*_v.z)/(range*range),-3.4,3.4) : 0;
      const slew = this.game.prefs.comfort ? 2.54 : 5.65;
      this.yaw+=clamp(error*(1-Math.exp(-14*dt))+lead*dt, -slew*dt, slew*dt);
      this.pitch=damp(this.pitch,clamp(Math.atan2(_v.y,range),-1.1,1.14),11,dt);
    }
    this.computeAxes();
    const cam = this.camera;

    const sp = p.speed;
    const tgt = _t.copy(p.pos); tgt.y += 0.55 + wings*.48;
    if (p.grabbedBy) { p.grabbedBy.head.getWorldPosition(_v); tgt.lerp(_v, 0.4); }
    if (!this.game.started) tgt.y += 2.2;
    followHarness(this.target, tgt, rdt);
    let wantDist = clamp(4.2 + sp * 0.04, 4.2, 6.0) + 1.03*wings;
    if (p.grabbedBy) wantDist = 6 + p.grabbedBy.height * 0.9;
    if (p.dead) wantDist = 10;
    if (!this.game.started) wantDist = 13.5;
    const orbitSide=focus ? p.run.side : 0;
    if (orbitSide) wantDist+=1.05;
    // Keep the harness to one side of steep upward shots. Shortening a
    // pitched boom against the ground used to put the lens inside the cape.
    const up = THREE.MathUtils.smoothstep(this.pitch, .25, 1.16);
    this.shoulder = damp(this.shoulder, orbitSide ? 2.72*orbitSide : .55*(1-wings) + up * 1.21, 8, rdt);
    this.dist = damp(this.dist, wantDist, 4.5, rdt);

    const lat = p.vel.dot(this.rightFlat);
    const accLat = p.accS ? p.accS.dot(this.rightFlat) : 0;
    const wantRoll = p.grounded ? clamp(-lat * 0.0025, -0.04, 0.04) : clamp(-lat * 0.0062 - accLat * 0.0022, -0.24, 0.24);
    const steady = this.game.prefs.comfort;
    if (steady) this.execT = this.trauma = this.hitJoltT = 0;
    this.roll = steady ? 0 : damp(this.roll, wings ? wantRoll*(1-wings) + sail.bank*wings*.087 : wantRoll, 5.5, rdt);

    if (p.grounded && !this.wasGrounded) this.dip = clamp(-this.lastVy * 0.012, 0, 0.28);
    this.wasGrounded = p.grounded; this.lastVy = p.vel.y;
    this.dip = damp(this.dip || 0, 0, 7.5, rdt);
    const fp = this.isFP();
    p.model.hideCape = fp || wings > .08;
    if (p.model.cape) p.model.cape.visible = p.model.root.visible && !p.model.hideCape && !p.model.noCape;
    if (cam.near !== (fp ? 0.04 : 0.1)) { cam.near = fp ? 0.04 : 0.1; cam.updateProjectionMatrix(); }
    const roofLift = !fp && p.grounded && p.groundSurface === 'roof' ? 1 : 0;
    this.roofLift = damp(this.roofLift || 0, roofLift, 7, rdt);

    const post=this.game.cannon.mounted;
    if (post && !p.dead && !p.grabbedBy) {
      // Keep the physical bore visible while the gun pivots. The HUD
      // projects the estimated impact, including parallax and drop.
      const pivot=_v.copy(post.pos);
      pivot.y+=1.26;
      const recoil=steady?0:post.recoil*.19;
      cam.position.copy(pivot).addScaledVector(this.forward,fp ? -1.64-recoil : -4.93);
      // Keep the eye clear of the deck even at maximum counter-fire elevation.
      cam.position.y+=fp?.67:1.73;
      cam.position.y=Math.max(cam.position.y,pivot.y+(fp?.085:.43));
      if(!fp)cam.position.addScaledVector(this.right,1.25);
      cam.lookAt(_t.copy(pivot).addScaledVector(this.forward,25));
      this.roll=this.fpKick=this.fpRoll=this.execT=0;
    } else if (fp) {
      this.updateFP(cam, rdt);
      if(p.contact?.weight && p.run.cutSide && !p.dead && !p.grabbedBy) this.frameCut(cam,p,steady);
    } else {
      const desired = _v.copy(this.target).addScaledVector(this.forward, -this.dist).addScaledVector(this.right, this.shoulder);
      desired.y += 0.35 + this.roofLift * 0.95 + wings*(steady?.92:1.94);
      // Clip only the vertical part at the ground plane. Keep the side
      // arm intact and let protectCamera test the shortened diagonal.
      desired.y = Math.max(.38, desired.y);
      const d = _t.subVectors(desired, this.target);
      const L = d.length();
      if (L > 1e-5) d.divideScalar(L);
      const hit = this.game.world.col.raycast(this.target, d, L + 0.3, { dynamics: false }, _camHit);
      let dd = L;
      if (hit && hit.t < L + 0.3) dd = Math.max(0.6, hit.t - 0.35);
      cam.position.copy(this.target).addScaledVector(d, dd);
      if (cam.position.y < 0.3) cam.position.y = 0.3;
      _v.copy(this.target).addScaledVector(this.right, this.shoulder*.53).addScaledVector(this.forward, 10);
      cam.lookAt(_v);
      cam.rotateZ(this.roll);

      if (this.execT > 0) {
        const prog = 1 - this.execT / this.execDur;
        const blend = Math.sin(clamp(prog, 0, 1) * Math.PI);
        const orbitYaw = this.yaw + this.execSide * lerp(0.8, 0.16, prog);
        const rad = lerp(3.2, 4.4, prog);
        _execPos.set(
          p.pos.x - Math.sin(orbitYaw) * rad,
          p.pos.y + lerp(-0.2, 0.6, prog),
          p.pos.z - Math.cos(orbitYaw) * rad,
        );
        if (_execPos.y < 0.5) _execPos.y = 0.5;
        cam.position.lerp(_execPos, blend * 0.78);
        // Recheck after blending. A turn close to a chimney can otherwise
        // interpolate through the wall even if the chase pose was clear.
        const trace = _t.subVectors(cam.position, p.pos);
        const length=trace.length();
        if (length > .01) {
          trace.multiplyScalar(1/length);
          const obstruction = this.game.world.col.raycast(p.pos,trace,length+.22,{dynamics:false},_camHit);
          if (obstruction) cam.position.copy(p.pos).addScaledVector(trace,Math.max(.04,obstruction.t-.23));
        }
        _v.lerpVectors(p.pos, this.execNape, 0.52);
        _t.copy(this.target).addScaledVector(this.forward, 8).lerp(_v, blend * 0.82);
        cam.lookAt(_t);
        cam.rotateZ(this.roll + this.execSide * 0.12 * blend);
      }
    }

    if (this.game.started && !post && !this.override) protectCamera(this.game.world.col, p.pos, cam.position, fp);
    if (this.execT > 0) this.execT = Math.max(0, this.execT - rdt);
    if (this.override) this.override(cam, rdt);

    this.trauma = Math.max(0, this.trauma - rdt * 1.9);
    const s = this.trauma * this.trauma;
    if (s > 0) {
      const t = this.t * 36;
      cam.rotateX((Math.sin(t * 1.1) + Math.sin(t * 2.3)) * 0.0095 * s);
      cam.rotateY((Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9)) * 0.0095 * s);
      cam.rotateZ(Math.sin(t * 0.9 + 4) * 0.015 * s);
    }
    if (this.hitJoltT > 0) {
      this.hitJoltT = Math.max(0, this.hitJoltT - rdt);
      const jt = this.t * 165;
      const a = this.hitJoltAmp * (this.hitJoltT / this.hitJoltDur);
      cam.rotateX(Math.sin(jt) * 0.015 * a);
      cam.rotateY(Math.cos(jt * 1.37) * 0.015 * a);
      cam.rotateZ(Math.sin(jt * 0.83) * 0.012 * a);
    } else {
      this.hitJoltAmp = 0;
    }

    const base = this.baseFov;
    const execZoom = this.execT > 0 ? -7 * Math.sin((this.execT / this.execDur) * Math.PI) : 0;
    const speedFov = clamp(Math.max(0, sp - 9) * 0.42, 0, 19);
    const wantFov = steady ? base : post ? (this.game.input.mouse.r || this.game.input.padActions.has('hookL') ? 36 : 68) : clamp(base + speedFov + (fp ? 5 : 0), base, base + 24) + execZoom + this.impactFov * (_reducedMotion.matches ? 0.3 : 1);
    this.impactFov = damp(this.impactFov, 0, 11, rdt);
    this.fov = this.fovOverride ?? damp(this.fov, wantFov, 6.2, rdt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.killCam = Math.max(0, this.killCam - rdt);
    if (this.debug) this.debug(cam);
  }

  isFP() { const p = this.game.player; return this.fp && this.game.started && !p.dead && !p.grabbedBy; }

  // During a committed orbit the camera rides back along the line of
  // travel. Profile the real upper body rather than testing the old nape
  // marker. Preserve free look and keep the static wall test last.
  frameCut(camera,p,steady) {
    const cut=p.contact;
    const weight=cut.weight;
    const retreat=steady?.82:1.08;
    camera.position.addScaledVector(this.forward, -weight*retreat);
    camera.position.y-=weight*.31;
    _cutDir.subVectors(cut.point,camera.position);
    if (_cutDir.dot(this.forward)<.2)return;
    _cutDir.normalize();
    _cutRotation.setFromUnitVectors(this.forward,_cutDir);
    _composed.copy(camera.quaternion).premultiply(_cutRotation);
    const limit=steady?.34:.51;
    const angle=camera.quaternion.angleTo(_composed);
    camera.quaternion.slerp(_composed,weight*Math.min(.66,limit/Math.max(.001,angle)));
  }

  updateFP(cam, rdt) {
    const p = this.game.player, m = p.model;
    m.root.updateMatrixWorld(true);
    if (this.game.prefs.comfort) {
      _v.copy(p.pos).addScaledVector(this.forwardFlat, 0.14);
      _v.y += 0.66;
      cam.position.copy(_v);
      cam.lookAt(_t.copy(_v).add(this.forward));
      this.fpRoll = this.fpKick = 0;
      return;
    }
    // A full turn of the third-person rig on a cross cut must not swing
    // the first-person eye around the pelvis. Follow the harness instead.
    if(p.run.sweep && p.slashT>=0) {
      _v.set(0,.69,0).applyQuaternion(p.quat).add(p.pos);
    } else m.head.getWorldPosition(_v);
    const bodyUp = _t.set(0, 1, 0).applyQuaternion(p.quat);
    const targetFpRoll = clamp(-bodyUp.dot(this.right) * 0.42 + this.roll * 0.55, -0.3, 0.3);
    this.fpRoll = damp(this.fpRoll || 0, targetFpRoll, 6.0, rdt);
    const run = p.grounded ? clamp(Math.hypot(p.vel.x, p.vel.z) / 10, 0, 1.2) : 0;
    const ph = m.runPhase;
    _v.y += Math.abs(Math.sin(ph)) * 0.038 * run - this.dip * 0.55;
    _v.addScaledVector(this.right, Math.sin(ph) * 0.018 * run).addScaledVector(this.forwardFlat, 0.14);
    const acc = p.accS || _t.set(0, 0, 0);
    const aF = p.grounded ? 0 : acc.dot(this.forward);
    this.fpKick = damp(this.fpKick || 0, clamp(aF * 0.0022, -0.06, 0.06), 5.5, rdt);
    const execTilt = this.execT > 0 ? this.execSide * 0.12 * Math.sin((this.execT / this.execDur) * Math.PI) : 0;
    cam.position.copy(_v);
    cam.lookAt(_t.copy(_v).add(this.forward));
    cam.rotateZ(this.fpRoll + execTilt);
    cam.rotateX(this.fpKick + Math.sin(ph * 2) * 0.005 * run - this.dip * 0.14);
  }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
}
