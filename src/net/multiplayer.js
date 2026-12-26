import { ui } from '../locale/interface.js';
import * as THREE from 'three';
import { PlayerModel } from '../playerModel.js';
import { Ribbon } from '../particles.js';
import { findClearSpot } from '../trials.js';
import { HUNT, MAX_SCOUTS, PVP_DAMAGE, appearance, callsign, roomName, validScout, validState, validWeapon, vector } from './protocol.js';

const temp = new THREE.Vector3();
const velocity = new THREE.Vector3();
const recoil = new THREE.Vector3();
const axis = new THREE.Vector3(0,0,1);

function disposePeer(peer) {
  peer.model.dispose();
  peer.cable.mesh.removeFromParent();
  peer.cable.geo.dispose();
  peer.cable.mat.dispose();
  peer.label.remove();
}
function pack(v, scale=100) {
  return v.toArray().map(n=>Math.round(n*scale)/scale);
}

export class MultiplayerClient {
  constructor(game) {
    this.game=game;
    this.connected=false;
    this.callsign='Scout';
    this.netMode='coop';
    this.roomCode='';
    this.peers=new Map();
    this.targets=[];
    this.sendAcc=0;
  }
  get active() {return this.connected && this.game.mode==='network';}
  get dueling() {return this.active && this.netMode==='pvp';}
  setStatus(text,connected=false) {
    this.statusText=text;
    this.connected=connected;
    this.onStatus?.(text,connected,this.peers.size);
  }
  send(msg) {
    if(this.ws?.readyState!==WebSocket.OPEN || this.ws.bufferedAmount>65536) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }
  connect(url,room,name,mode='coop') {
    this.disconnect();
    this.roomCode=roomName(room||'HALVARD-1');
    this.callsign=callsign(name);
    this.netMode=mode;
    if(!this.roomCode) return this.setStatus('Use letters, numbers, dashes or underscores in your room code.');
    if(!/^wss?:\/\//i.test(url)) return this.setStatus('Enter a ws:// or wss:// relay URL.');
    try {
      const ws=this.ws=new WebSocket(url);
      this.setStatus('Contacting relay…');
      this.timeout=setTimeout(()=>{
        if(ws===this.ws && !this.connected) {
          this.disconnect();
          this.setStatus('No room confirmation. Check the relay address and version.');
        }
      },9000);
      ws.onopen=()=>{
        if(this.ws===ws) this.send({type:'join',room:this.roomCode,callsign:this.callsign,mode,appearance:this.game.prefs.appearance});
      };
      ws.onmessage=event=>{
        if(this.ws!==ws || typeof event.data!=='string' || event.data.length>4096) return;
        let msg;
        try {msg=JSON.parse(event.data);} catch {return;}
        this.handleMessage(msg);
      };
      ws.onerror=()=>{ if(ws===this.ws) this.onStatus?.('Relay unavailable. Start npm run relay or launch a local skirmish.',false,0); };
      ws.onclose=event=>{
        if(ws!==this.ws) return;
        const inGame=this.game.mode==='network';
        this.disconnect();
        if(inGame) this.game.returnToMenu();
        this.setStatus(event.code===1008 ? 'Room unavailable. Check the room code and capacity.' : 'Relay disconnected. Check the address or launch a local skirmish.');
        if(inGame) document.getElementById('multiplayer').classList.remove('hidden');
      };
    } catch {
      this.setStatus('WebSocket unavailable. Check the address and browser settings.');
    }
  }
  disconnect() {
    clearTimeout(this.timeout);
    const ws=this.ws;
    this.ws=null;
    ws?.close();
    for(const peer of this.peers.values()) disposePeer(peer);
    this.peers.clear();
    this.hunt=null;
    this.targets=[];
    this.playerId=null;
    this.setStatus('Offline · Connect to a room or launch a local skirmish.');
  }
  join(msg) {
    if(this.peers.has(msg.id) || this.peers.size>=MAX_SCOUTS-1) return;
    const g=this.game, name=callsign(msg.callsign);
    const model=new PlayerModel(g.scene,appearance(msg.appearance),{lightweight:true});
    model.setVisible(false);
    const cable=new Ribbon(g.scene,10,{color:0x2b2928,opacity:.9,fog:g.scene.fog});
    cable.hide();
    const label=document.createElement('div');
    label.className='scout-label'+(this.netMode==='pvp'?' hostile':'');
    label.textContent=name;
    label.hidden=true;
    document.getElementById('hud').append(label);
    this.peers.set(msg.id,{
      id:msg.id,callsign:name,label,model,cable,ready:false,
      cablePts:Array.from({length:10},()=>new THREE.Vector3()),
      pos:new THREE.Vector3(),targetPos:new THREE.Vector3(),vel:new THREE.Vector3(),
      quat:new THREE.Quaternion(),targetQuat:new THREE.Quaternion(),hookTip:new THREE.Vector3(),
      pistols:{side:1,fireCd:0,reloadT:0},slashT:-1,age:0
    });
    this.setStatus(this.statusText,true);
    if(this.active) g.hud.killFeed(name,this.roomCode,0,true);
  }
  handleMessage(msg) {
    if(!msg || typeof msg!=='object') return;
    if(msg.type==='welcome') {
      if(this.connected || msg.room!==this.roomCode || msg.mode!==this.netMode || !validScout(msg.id)) return;
      clearTimeout(this.timeout);
      this.playerId=msg.id;
      this.slot=Number.isInteger(msg.slot) && msg.slot>=0 && msg.slot<MAX_SCOUTS ? msg.slot : 0;
      this.setStatus('Connected · '+this.roomCode+' · '+this.netMode.toUpperCase(),true);
      return;
    }
    if(!this.connected) return;
    if(msg.type==='hunt' && this.netMode==='coop') {
      if(!Number.isSafeInteger(msg.round) || !Array.isArray(msg.targets) || msg.targets.length!==HUNT.length
        || !msg.targets.every((t,i)=>t && Number.isFinite(t.hp) && t.hp>=0 && t.hp<=HUNT[i].hp
          && Number.isFinite(t.armor) && t.armor>=0 && t.armor<=(HUNT[i].armor||0))) return;
      const newRound=this.hunt?.round!==msg.round;
      this.hunt=msg;
      if(this.active) this.syncHunt(newRound);
      return;
    }
    if(!validScout(msg.id) || msg.id===this.playerId) return;
    if(msg.type==='join') return this.join(msg);
    const peer=this.peers.get(msg.id);
    if(!peer) return;
    if(msg.type==='state' && validState(msg)) {
      peer.targetPos.fromArray(msg.p);
      peer.targetQuat.fromArray(msg.q).normalize();
      if(!peer.ready || peer.pos.distanceToSquared(peer.targetPos)>2500) {
        peer.pos.copy(peer.targetPos);
        peer.quat.copy(peer.targetQuat);
      }
      peer.ready=true;
      peer.vel.fromArray(msg.v);
      peer.hooked=!!msg.h;
      if(msg.h) peer.hookTip.fromArray(msg.h);
      peer.ground=!!msg.ground;
      peer.dead=!!msg.dead;
      peer.gun=!!msg.gun;
      peer.slashT=msg.sl;
      peer.age=0;
    } else if(msg.type==='leave') {
      disposePeer(peer);
      this.peers.delete(msg.id);
      this.setStatus(this.statusText,true);
    } else if(msg.type==='pvp-hit' && this.dueling && msg.target===this.playerId && this.game.locked &&
      validWeapon(msg.weapon) && vector(msg.dir,3,1.01)) {
      const p=this.game.player;
      if(p.dead) return;
      recoil.fromArray(msg.dir).normalize();
      p.knockback(recoil,14,PVP_DAMAGE[msg.weapon]);
      this.game.audio.steelClash(p.pos);
    }
  }
  // Each participant fights the same stationary targets. The relay owns
  // armor, remaining HP and round changes. The rig and hit effects are local.
  start() {
    const g=this.game;
    this.sendAcc=1;
    const p=g.player;
    p.pos.x=-9+6*(this.slot%4);
    p.pos.z-=this.slot>=4 ? 4 : 0;
    if(this.slot%2 && this.dueling) {
      p.pos.copy(g.world.rampartsSpawn);
      p.pos.x+=this.slot%4===3 ? 1.5:-1.5;
      p.pos.z+=this.slot>=4 ? 2:0;
      g.cam.yaw=Math.PI;
    } else g.cam.yaw=0;
    g.cam.computeAxes();
    g.cam.target.copy(p.pos);
    this.targets=[];
    this.syncHunt(true);
    this.refreshText();
    g.hud.toast(this.dueling?'DUEL LIVE':'SQUAD HUNT',1.4);
  }
  refreshText() {
    const g = this.game;
    document.getElementById('wave').textContent = this.dueling
      ? ui(g,'ODM DUEL') : ui(g,'SQUAD HUNT') + '  ·  ' + (this.hunt?.round ?? 1);
    document.getElementById('obj').textContent = ui(g,this.dueling
      ? 'Track rival scouts on the radar. Land a clean strike to knock them back.'
      : 'Clear all five shared training targets with your squad.');
  }
  syncHunt(rebuild) {
    if(!this.hunt || this.netMode!=='coop') return;
    const g=this.game;
    if(rebuild) {
      for(const t of this.targets) {
        const i=g.titans.indexOf(t);
        if(i>=0){g.titans.splice(i,1);t.dispose();}
      }
      this.targets=HUNT.map(({x,z,type,height},i)=>{
        const pos=findClearSpot(g.world,new THREE.Vector3(x,height*.47,z),4.2,true);
        pos.y=0;
        const t=new g.TitanClass(g,pos,{type,height,passive:true,instant:true,seed:711+i});
        t.huntId=i;
        t.heading=0;
        t.root.rotation.y=0;
        t.body.position.y=0;
        t.updateHitboxes();
        g.titans.push(t);
        return t;
      });
      this.refreshText();
    }
    this.hunt.targets.forEach((s,i)=>{
      const t=this.targets[i];
      if(t.alive && s.hp<=0) {
        t.die(axis);
        g.vfx.napeKill(t.nape.c,axis);
        const by=this.peers.get(this.hunt.by);
        if(by) g.hud.killFeed(by.callsign,t.label);
      }
      if(t.alive && (t.armor>s.armor || t.hp>s.hp)) t.hitFlash=1;
      if(t.alive && t.armor>0 && s.armor===0) {
        t.stagger();
        g.vfx.armorShatter(t.nape.c,axis,t);
      }
      t.armor=s.armor;
      if(t.napePlateMesh) t.napePlateMesh.visible=s.armor>0;
      t.hp=s.hp;
    });
    if(this.hunt.targets.every(t=>!t.hp)) {
      g.hud.toast('HUNT COMPLETE',2.8);
      g.audio.fanfare();
    }
  }
  recordStrike(target,result,dmg) {
    if(!this.active || this.dueling || !this.hunt || !['kill','nape','armor','armor-break'].includes(result)) return;
    this.send({type:'strike',round:this.hunt.round,target:target.huntId,part:result.startsWith('armor')?'armor':'hp',dmg});
  }
  sendPvpHit(peer,dir,weapon) {
    if(!this.dueling || !peer.ready || peer.dead) return false;
    if(!this.send({type:'pvp-hit',target:peer.id,dir:dir.toArray(),weapon})) return false;
    this.game.hud.hitmarker('hit');
    return true;
  }
  update(dt) {
    if(!this.active) return;
    const g=this.game,p=g.player;
    this.sendAcc+=dt;
    if(this.sendAcc>=.05) {
      this.sendAcc%=.05;
      const att=p.hooks.find(h=>h.state==='attached');
      this.send({type:'state',p:pack(p.pos),v:pack(p.vel),q:pack(p.quat,1000),
        h:att?pack(att.path.first(att.tip),10):null,sl:p.slashT>=0?+p.slashT.toFixed(2):-1,
        gun:p.combatStyle==='pistols',ground:p.grounded,dead:p.dead});
    }
    const camera=g.cam.camera;
    for(const peer of this.peers.values()) {
      peer.age+=dt;
      const visible=peer.ready && !peer.dead && peer.age<4;
      peer.model.setVisible(visible);
      peer.label.hidden=true;
      if(!visible){peer.cable.hide();continue;}
      // Cap extrapolation at 80 ms to avoid a runaway peer on packet loss.
      velocity.copy(peer.targetPos).addScaledVector(peer.vel, Math.min(peer.age+.03,.08));
      const k=-Math.expm1(-19*dt);
      peer.pos.lerp(velocity,k);
      peer.quat.slerp(peer.targetQuat,k);
      peer.model.update(dt,peer.pos,peer.quat,{
        camera: g.cam.camera, quality: g.prefs.quality,
        grounded:peer.ground,speed:peer.vel.length(),vel:peer.vel,hooked:peer.hooked,
        slashT:peer.slashT,fp:false,blade:100,spears:1,pistols:peer.gun?peer.pistols:null
      });
      if(peer.hooked) {
        const from=peer.model.gearPos(1,temp);
        peer.cablePts.forEach((point,i)=>point.lerpVectors(from,peer.hookTip,i/(peer.cablePts.length-1)));
        peer.cable.set(peer.cablePts,camera.position,.045,.85);
      } else peer.cable.hide();
      temp.copy(peer.pos);temp.y+=1.62;
      const distance=velocity.subVectors(temp,camera.position).length();
      if(distance<145 && distance>1 && !g.world.col.raycast(camera.position,velocity.normalize(),distance-.25,{dynamics:false})) {
        temp.project(camera);
        if(temp.z<=1 && temp.z>=-1 && Math.abs(temp.x)<.95 && Math.abs(temp.y)<.9){
          peer.label.hidden=false;
          peer.label.style.left=((temp.x+1)*50)+'%';
          peer.label.style.top=((1-temp.y)*50)+'%';
        }
      }
    }
  }
}
