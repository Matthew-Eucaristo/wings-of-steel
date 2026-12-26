import { BOSS_HIT_CAP } from '../src/combat/vitals.js';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {WebSocket,WebSocketServer} from 'ws';
import {HUNT, MAX_SCOUTS, appearance, callsign, roomName, validState, vector, validWeapon, PVP_DAMAGE} from '../src/net/protocol.js';

function huntTargets() {
  return HUNT.map(t=>({hp:t.hp,armor:t.armor||0}));
}

export function createRelay({ allowedOrigins = [] }={}) {
  const rooms=new Map();
  let nextId=0;
  const server=createServer((_req,res)=>{
    res.writeHead(200,{'content-type':'text/plain'});
    res.end('Wings of Steel WebSocket Relay\n');
  });
  const sockets=new WebSocketServer({
    server, maxPayload:4096,perMessageDeflate:false,
    verifyClient: info=> !allowedOrigins.length || allowedOrigins.includes(info.origin),
  });

  function send(client,msg){
    const socket=client.socket;
    if(socket.readyState!==WebSocket.OPEN) return;
    // Skip old positions rather than retaining stale frames for slow peers.
    if(socket.bufferedAmount>65536 && msg.type==='state') return;
    if(socket.bufferedAmount>262144) return socket.terminate();
    socket.send(JSON.stringify(msg));
  }
  function broadcast(room,msg,except=null){
    for(const other of room.members.values()) if(other!==except) send(other,msg);
  }
  function leave(client){
    const room=client.room;
    if(!room) return;
    client.room=null;
    room.members.delete(client.id);
    if(!room.members.size){
      clearTimeout(room.next);
      rooms.delete(room.key);
    } else broadcast(room,{type:'leave',id:client.id});
  }
  function join(client,msg){
    const code=roomName(msg.room);
    if(!code || !['coop','pvp'].includes(msg.mode)) return client.socket.close(1008,'Invalid room or game mode');
    const key=msg.mode+'/'+code;
    const room=rooms.get(key)||{ key,mode:msg.mode,members:new Map(),round:1,targets:huntTargets() };
    if(room.members.size>=MAX_SCOUTS) return client.socket.close(1008,'Room is full');
    const slot=Array.from({length:MAX_SCOUTS},(_,i)=>i).find(i=>![...room.members.values()].some(p=>p.slot===i));
    client.room=room;
    client.slot=slot;
    client.meta={type:'join',id:client.id,callsign:callsign(msg.callsign),appearance:appearance(msg.appearance)};
    send(client,{type:'welcome',id:client.id,room:code,mode:room.mode,slot});
    for(const other of room.members.values()){
      send(client,other.meta);
      if(other.state) send(client,other.state);
    }
    broadcast(room,client.meta);
    room.members.set(client.id,client);
    rooms.set(key,room);
    if(room.mode==='coop') send(client,{type:'hunt',round:room.round,targets:room.targets});
  }
  function strike(client,msg){
    const room=client.room;
    if(room.mode!=='coop'||msg.round!==room.round ||!Number.isInteger(msg.target) || !client.state || client.state.dead) return;
    const target=room.targets[msg.target];
    if(!target || target.hp<=0 || !Number.isFinite(msg.dmg) || msg.dmg<=0) return;
    const key=target.armor>0?'armor':'hp';
    if(msg.part!==key) return;
    const config=HUNT[msg.target];
    const limit=key==='hp' && config.type==='armored'?Math.round(BOSS_HIT_CAP*config.hp):1800;
    target[key]=Math.max(0,target[key]-Math.min(limit,Math.round(msg.dmg)));
    broadcast(room,{type:'hunt',round:room.round,targets:room.targets,by:client.id,target:msg.target});
    if(room.targets.every(t=>t.hp===0)){
      room.next=setTimeout(()=>{
        room.round++;
        room.targets=huntTargets();
        broadcast(room,{type:'hunt',round:room.round,targets:room.targets});
      },4500);
    }
  }
  function duel(client,msg){
    const opponent=client.room.members.get(msg.target);
    if(client.room.mode!=='pvp' || !opponent || opponent===client || !validWeapon(msg.weapon)
        || !vector(msg.dir,3,1.01) || Math.hypot(...msg.dir)<.85 || !client.state || client.state.dead
        || !opponent.state || opponent.state.dead) return;
    const now=performance.now();
    const max={blade:11,pistol:155,spear:205,cannon:310}[msg.weapon];
    if(client.state.p.reduce((s,v,i)=>s+(v-opponent.state.p[i])**2,0)>max*max) return;
    if(now-client.lastHit<110) return;
    client.lastHit=now;
    send(opponent,{type:'pvp-hit',id:client.id,target:opponent.id,dir:msg.dir,weapon:msg.weapon,dmg:PVP_DAMAGE[msg.weapon]});
  }

  sockets.on('connection',socket=>{
    const client={socket,id:'s'+(++nextId),room:null,alive:true,budget:96,since:performance.now(),lastHit:-Infinity};
    socket.on('error',()=>socket.terminate());
    socket.on('close',()=>leave(client));
    socket.on('pong',()=>{client.alive=true;});
    socket.on('message',(data,binary)=>{
      if(binary) return socket.close(1003,'JSON text only');
      const now=performance.now();
      client.budget=Math.min(96,client.budget+(now-client.since)*.055);
      client.since=now;
      if(--client.budget<0) return socket.close(1008,'Rate limit');
      let msg;
      try {msg=JSON.parse(data.toString());} catch {return;}
      if(!msg || typeof msg!=='object') return;
      if(!client.room) {
        if(msg.type==='join') join(client,msg);
        return;
      }
      if(msg.type==='state' && validState(msg)){
        client.state={type:'state',id:client.id,p:msg.p,v:msg.v,q:msg.q,h:msg.h||null,sl:msg.sl,
          gun:msg.gun===true,dead:msg.dead===true,ground:msg.ground===true};
        broadcast(client.room,client.state,client);
      } else if(msg.type==='pvp-hit') duel(client,msg);
      else if(msg.type==='strike') strike(client,msg);
    });
    socket.relayClient=client;
  });
  const pulse=setInterval(()=>{
    for(const socket of sockets.clients) {
      const client=socket.relayClient;
      if(!client.alive || !client.room) socket.terminate();
      else {client.alive=false;socket.ping();}
    }
  },24000);
  pulse.unref();
  function close(){
    clearInterval(pulse);
    for(const room of rooms.values()) clearTimeout(room.next);
    for(const socket of sockets.clients) socket.terminate();
    sockets.close();
    return new Promise(resolve=>server.close(resolve));
  }
  return {server,close};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const host=process.env.HOST || '127.0.0.1';
  const port=Number(process.env.PORT || 8787);
  const allowedOrigins=(process.env.ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  const relay=createRelay({allowedOrigins});
  relay.server.listen(port,host,()=>console.log('Wings of Steel relay listening on ws://'+host+':'+relay.server.address().port));
  process.once('SIGTERM',relay.close);
  process.once('SIGINT',relay.close);
}
