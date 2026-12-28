import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/home/ubuntu/.local/bin/google-chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find(existsSync);
const bakeSky = process.argv.includes('--bake-sky');
const shotDir = process.env.SHOTS || '';
if (shotDir) mkdirSync(shotDir, { recursive: true });

if (!CHROME) throw new Error('Set CHROME to an installed Chrome or Chromium executable.');
// Use separate ports and browser profiles in parallel test worktrees. The
// OS chooses the debugging endpoint and Chrome announces it in this profile.
const vite = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
});
await vite.listen();
const origin = 'http://127.0.0.1:' + vite.httpServer.address().port + '/';
const profile=mkdtempSync(join(tmpdir(),'wos-verify-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--enable-unsafe-swiftshader', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--window-size=1440,900', '--enable-webgl', '--ignore-gpu-blocklist', '--no-first-run', bakeSky ? origin+'?bake-sky' : origin,
], { stdio: 'ignore' });
let stopping=false;
const shutdown = (code) => {
  if(stopping)return;
  stopping=true;
  const stopVite = vite.close().catch((error) => console.warn(error.message));
  const cleanup=async()=>{
    await stopVite;
    try { rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:120}); }
    catch(e){ console.warn('Could not clean up test profile',e.message); }
    process.exit(code);
  };
  if(chrome.exitCode!==null||chrome.signalCode!==null)return cleanup();
  chrome.once('exit',cleanup);
  chrome.kill('SIGTERM');
  setTimeout(()=>chrome.kill('SIGKILL'),5000).unref();
};
process.on('uncaughtException', (err) => { console.error(err); shutdown(1); });
process.on('unhandledRejection', (err) => { console.error(err); shutdown(1); });
process.on('SIGINT',()=>shutdown(130));
process.on('SIGTERM',()=>shutdown(143));

chrome.on('error', (err) => { console.error(err.message); shutdown(1); });
let wsUrl;
for (let i = 0; i < 240 && !wsUrl; i++) {
  if (chrome.exitCode !== null) throw new Error('Chrome stopped before opening the game.');
  try {
    const port = parseInt(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8'), 10);
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    wsUrl = list.find((x) => x.type === 'page' && x.url.startsWith(origin))?.webSocketDebuggerUrl;
  } catch {}
  if (!wsUrl) await sleep(200);
}
if (!wsUrl) throw new Error('Chrome did not open the expected game URL');

const ws = new WebSocket(wsUrl);
ws.addEventListener('close', () => { if (!stopping) { console.error('Browser lost'); shutdown(1); } });
ws.addEventListener('error', () => { if (!stopping) shutdown(1); });
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expr) => {
  const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.error) throw new Error('CDP error: ' + JSON.stringify(r.error));
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed');
  if (r.result?.result?.type === 'object' && r.result?.result?.value === undefined) throw new Error('Unserializable object: ' + JSON.stringify(r.result.result));
  return r.result?.result?.value;
};
const snap = async (name) => {
  if (!shotDir) return;
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${shotDir}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};

await cdp('Page.enable');
await cdp('Runtime.enable');
// Keep the desktop HUD layout even on slow software-rendered CI hosts.
const deviceScaleFactor = Number(process.env.VERIFY_DPR || 1);
if (!(deviceScaleFactor >= 0.25 && deviceScaleFactor <= 2)) throw new Error('VERIFY_DPR must be 0.25–2.');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor, mobile: false });
for (let i = 0; i < 540; i++) { if (await run('!!window.game')) break; await sleep(200); }
if (!(await run('!!window.game'))) {
  console.error('window.game never initialized; errors:', pageErrors);
  throw new Error('WebGL game initialization failed');
}

if (bakeSky) {
  const {bakeSkylight}=await import('./skylight.mjs');
  await bakeSkylight(run);
  if (pageErrors.length) throw Error(pageErrors.join(' | '));
  shutdown(0);
  // Wait until the browser exits and the temporary profile is gone.
  await new Promise(()=>{});
}
await run(`(() => {
  const g = window.game;
  g.frozen = true;
  const gl = g.renderer.getContext();
  let px;
  window.__lum = () => {
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    // One readback avoids synchronizing the GPU separately for each of 144 probes.
    if (px?.length !== W * H * 4) px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let sum = 0, black = 0;
    for (let iy = 0; iy < 9; iy++) for (let ix = 0; ix < 16; ix++) {
      const start = 4 * (Math.floor((ix + 0.5) * W / 16) + W * Math.floor((iy + 0.5) * H / 9));
      const l = (0.299 * px[start] + 0.587 * px[start + 1] + 0.114 * px[start + 2]) / 255;
      sum += l; if (l < 0.01) black++;
    }
    return { avg: sum / 144, black: black / 144 };
  };
  window.__frames = (n, each) => {
    let minAvg = 9, maxBlack = 0, minTs = 1;
    for (let f = 0; f < n; f++) {
      if (each) each(f);
      g.step(1 / 60); g.post.render(g.elapsed); g.input.endFrame();
      const s = window.__lum();
      minAvg = Math.min(minAvg, s.avg); maxBlack = Math.max(maxBlack, s.black); minTs = Math.min(minTs, g.timeScale);
    }
    return { minAvg: +minAvg.toFixed(3), maxBlack, minTs: +minTs.toFixed(3) };
  };
  window.__fresh = (mode = 'campaign', fp = true) => {
    g.mode = mode; g.restart(); g.locked = true; g.syncPause(); g.cam.fp = fp;
  };
  window.__titan = (type, z, h) => {
    const t = new g.TitanClass(g, new THREE.Vector3(0, 0, z), { type, height: h, instant: true, seed: 12749 });
    t.heading = 0; t.root.rotation.y = 0; t.update(0.016); g.titans.push(t); return t;
  };
})()`);

const cases = {
  'kill 3rd person': `__fresh('campaign', false); const t = __titan('normal', 60, 14); g.player.pos.copy(t.nape.c).add(new THREE.Vector3(0, 0.4, -6)); g.player.vel.set(0, 0, 30); g.cam.yaw = 0; g.cam.pitch = -0.05; g.step(1/60); g.input.mouse.l = true; g.input.mouse.lPressed = true; return { ...__frames(45), kills: g.kills };`,
  'kill 1st person': `__fresh('campaign', true); const t = __titan('normal', 60, 14); g.player.pos.copy(t.nape.c).add(new THREE.Vector3(0, 0.4, -6)); g.player.vel.set(0, 0, 30); g.cam.yaw = 0; g.cam.pitch = -0.05; g.step(1/60); g.input.mouse.l = true; g.input.mouse.lPressed = true; return { ...__frames(45), kills: g.kills };`,
  'limb cut': `__fresh(); const t = new g.TitanClass(g,new THREE.Vector3(0,0,60),{height:18,type:'tank',instant:true,seed:710});
     t.heading=t.root.rotation.y=0;t.update(.016);g.titans.push(t);
     const a=t.parts.find(p=>p.part==='arm'&&p.side===-1);g.player.pos.copy(a.b).add(new THREE.Vector3(-1.3,0,-1.4));
     g.cam.yaw=.45;g.cam.pitch=.23;g.input.mouse.l=g.input.mouse.lPressed=true;
     const r=__frames(30);return {...r,severed:t.armCut[0]>0&&!t.elbows[0].visible&&t.elbows[1].visible};`,
  'armor + spear blast': `__fresh(); const t = __titan('armored', 60, 20); g.player.pos.copy(t.nape.c).add(new THREE.Vector3(0, 1, -9)); g.explode(t.nape.c.clone());
     const r=__frames(30);return {...r,broken:t.armor===0&&!t.napePlateMesh.visible&&g.vfx.fragments.metal.mesh.count===8};`,
  'gunslinger shot': `__fresh(); g.player.applyClass('gunslinger', true); const t = __titan('normal', 60, 14); g.player.pos.copy(t.nape.c).add(new THREE.Vector3(0, 0.2, -16)); g.cam.yaw = 0; g.cam.pitch = 0; g.step(1/60); g.input.mouse.l = true; g.input.mouse.lPressed = true; const r = __frames(18); return { ...r, ammo: g.player.pistols.ammo };`,
  'parkour roll': `__fresh(); g.player.pos.set(0, 5, 22); g.player.vel.set(0, -32, 8); g.input.keys.add('ControlLeft'); const r = __frames(20); g.input.keys.clear(); return { ...r, hp: Math.round(g.player.hp), rolled: g.player.parkour.rollAnimT > 0 };`,
  'warhammer spikes': `__fresh(); const t = __titan('warhammer', 55, 20); g.shifters.castWarhammerSpikes(t, g.player.pos.clone().add(new THREE.Vector3(12, 0, 12))); const r = __frames(25); return { ...r, spikes: g.shifters.spikes.length };`,
  'hard landing': `__fresh(); g.player.pos.set(0, 4, 22); g.player.vel.set(0, -32, 5); const r = __frames(20); return { ...r, hp: Math.round(g.player.hp), dead: g.player.dead };`,
  'particle fuzz': `__fresh(); const pt = g.player.pos.clone().add(new THREE.Vector3(0, 0, 4)); g.vfx.flash(pt, 5, 0xffaa33); g.vfx.flash(pt, 5, '#44ccff'); g.vfx.add.spawn(pt, { x: NaN, y: Infinity, z: 0 }, { color: NaN, size0: NaN, alpha: NaN, life: NaN }); return __frames(15);`,
};

const ramp = await run(`(async () => {
  const g = window.game, by = name => document.getElementById(name);
  const marks = performance.getEntriesByType('mark').map(e=>e.name);
  const loaded = !by('title').inert && !by('loading').children.length &&
    marks.includes('halvard-menu') && marks.indexOf('halvard-menu') < marks.indexOf('halvard-ready');
  const start = () => {
    by('openplay').click();
    g.input.controllerClick=true;
    g.frozen=false;
    try { by('start').click(); }
    finally { g.frozen=true; g.input.controllerClick=false; }
  };
  start();
  const screen = by('departure')?.offsetHeight > 0 && g.locked;
  dispatchEvent(new KeyboardEvent('keydown',{code:'Tab',key:'Tab'}));
  dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',cancelable:true}));
  const cancel = !g.departure && !g.locked && !g.started && !g.atlas.open && !by('title').classList.contains('hidden');
  start();
  const end = performance.now()+90000;
  let frozen = true, painted = false;
  while (g.departure && performance.now()<end) {
    g.departure.step();
    if (g.departure){
      frozen &&= !g.story.t && !g.stats.time && !g.audio.dialogue.until;
      if(g.departure.phase==='open')painted=true;
    }
    await new Promise(r => requestAnimationFrame(r));
  }
  const intro = !g.departure && !by('departure') && g.story.active && g.locked;
  g.returnToMenu();
  return {loaded,screen,cancel,frozen,painted,intro};
})()`);
let failed = !Object.values(ramp).every(Boolean);
console.log(failed ? 'FAIL' : 'PASS', 'first sortie and cancellation', ramp);
for (const [name, body] of Object.entries(cases)) {
  const r = await run(`(() => { const g = window.game; ${body} })()`);
  let ok = r.maxBlack < 0.05 && r.minAvg > 0.25 && (!('kills' in r) || r.kills >= 1);
  if (name === 'limb cut') ok &&= r.severed;
  if (name === 'armor + spear blast') ok &&= r.broken;
  if (name === 'hard landing') ok &&= r.hp < 100 && r.hp > 50 && !r.dead;
  if (name === 'gunslinger shot') ok &&= r.ammo < 12;
  if (name === 'parkour roll') ok &&= r.hp === 100 && r.rolled;
  if (name === 'warhammer spikes') ok &&= r.spikes >= 4;
  failed ||= !ok;
  if (!ok) console.error(name, r);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(20)} minLum=${r.minAvg} black=${r.maxBlack} minTimeScale=${r.minTs}${'kills' in r ? ' kills=' + r.kills : ''}${'hp' in r ? ' hp=' + r.hp : ''}`);
}

const sys = await run(`(() => {
  const g = window.game;
  __fresh();
  let minConvoy = 1e9, spawned = 0, maxPerFrame = 0;
  for (let w = 0; w < 3; w++) {
    g.spawnWave();
    for (let i = 0; i < 400 && g.spawnQueue.length; i++) {
      const before = g.titans.length;
      g.spawnGroupT = 0;
      g.updateSpawns(1 / 60, 0);
      maxPerFrame = Math.max(maxPerFrame, g.titans.length - before);
    }
    for (const t of g.titans) minConvoy = Math.min(minConvoy, t.root.position.distanceTo(g.engineers.convoyPos));
    spawned = g.titans.length;
  }

  __fresh();
  g.player.pos.set(0, 35, 0); g.player.vel.set(0, 0, 0); g.cam.yaw = 0; g.cam.pitch = 0;
  g.input.keys.add('ShiftLeft'); g.input.keys.add('KeyW');
  for (let i = 0; i < 30; i++) g.step(1/60);
  const idleBoostSpd = Math.hypot(g.player.vel.x, g.player.vel.z);
  g.input.keys.clear();

  __fresh();
  g.player.pos.set(0, 35, 0); g.player.vel.set(0, 0, 28); g.cam.yaw = Math.PI / 2; g.cam.pitch = 0;
  g.input.keys.add('ShiftLeft'); g.input.keys.add('KeyW');
  for (let i = 0; i < 32; i++) g.step(1/60);
  g.input.keys.clear();
  const turn = Math.atan2(g.player.vel.x, g.player.vel.z) * 180 / Math.PI;
  const ampSpd = g.player.vel.length();

  __fresh();
  g.player.pos.set(0, 24, 0); g.player.vel.set(0, 0, 8); g.cam.yaw = 0; g.cam.pitch = 0.05;
  g.step(1/60);
  g.input.keys.add('KeyQ'); g.input.keys.add('KeyE'); g.input.keys.add('Space');
  for (let i = 0; i < 55; i++) g.step(1/60);
  const grappleSpd = g.player.vel.length();
  const grappleGas = g.player.gas;
  g.input.keys.clear();

  __fresh();
  const house = g.world.houses.find(h => !h.dead);
  g.player.hooks[0].state = 'attached';
  g.player.hooks[0].house = house;
  g.player.hooks[0].tip.set(house.x, house.h * 0.5, house.z);
  g.world.collapseHouse(house, new THREE.Vector3(house.x, 4, house.z), new THREE.Vector3(1, 0, 0));
  const hookDetached = g.player.hooks[0].state === 'ret';
  const chunksSpawned = g.world.chunks.length;
  g.post.render(g.elapsed);
  for (let i = 0; i < 90; i++) g.step(1/60);
  const settledChunks = g.world.chunks.filter(c => c.m.position.y < 6).length;

  __fresh();
  g.spawnBoulder(new THREE.Vector3(0, 40, -120), new THREE.Vector3(30, 0, 30), 1.4);
  const b = g.boulders[0];
  const marked = !!(b && b.mark && b.mark.visible);
  const mk = marked ? b.mark.position.clone() : null;
  for (let i = 0; i < 500 && g.boulders.length; i++) g.step(1/60);
  const boulderErr = mk ? Math.hypot(b.pos.x - mk.x, b.pos.z - mk.z) : -1;

  __fresh('endless');
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const t = __titan('normal', 0, 13); t.root.position.set(Math.sin(a) * 6, 0, Math.cos(a) * 6); t.cooldown = 0; }
  g.player.pos.set(0, 6, 0);
  let maxAttackers = 0;
  for (let i = 0; i < 240; i++) { g.player.invuln = 5; g.player.hp = 100; g.step(1/60); maxAttackers = Math.max(maxAttackers, g.activeAttackers()); }

  // Compare the same wave and rubble after the first upload of shared
  // meshes. A different random wardrobe each round grows the rig cache.
  const waveCycle = () => {
    __fresh('endless');
    for (const [x,z,type,seed] of [[0,21,'normal',12749],[-8,32,'sprinter',712],[12,60,'normal',711]]) {
      const actor = new g.TitanClass(g, new THREE.Vector3(x,0,z), { type, height:13, seed, instant:true });
      actor.heading = actor.root.rotation.y = Math.PI;
      g.titans.push(actor);
    }
    g.world.destroyNear(new THREE.Vector3(60, 2, 60), 25, 250);
    for (let i = 0; i < 10; i++) { g.step(1/60); g.post.render(g.elapsed); }
    if (g.titans.length !== 3 || !g.world.chunks.length) throw new Error('Empty resource stress test');
    __fresh('endless');
    g.post.render(g.elapsed);
    return { ...g.renderer.info.memory };
  };
  const m0 = waveCycle();
  let m1;
  for (let c = 0; c < 4; c++) m1 = waveCycle();
  return {
    minConvoy: Math.round(minConvoy),
    spawned,
    maxPerFrame,
    idleBoostSpd: +idleBoostSpd.toFixed(1),
    turn: Math.round(turn),
    ampSpd: Math.round(ampSpd),
    grappleSpd: Math.round(grappleSpd),
    grappleGas: Math.round(grappleGas),
    hookDetached,
    chunksSpawned,
    settledChunks,
    maxAttackers,
    geoDelta: m1.geometries - m0.geometries,
    texDelta: m1.textures - m0.textures,
    boulderMark: marked,
    boulderErr: +boulderErr.toFixed(1),
  };
})()`);
const sysOk = sys.minConvoy >= 130 && sys.minConvoy < 1e6
  && sys.spawned >= 15 && sys.maxPerFrame === 1
  && sys.idleBoostSpd < 10
  && sys.turn >= 55
  && sys.ampSpd >= 34
  && sys.grappleSpd >= 18
  && sys.grappleGas >= 95
  && sys.hookDetached === true
  && sys.chunksSpawned >= 12
  && sys.settledChunks >= 8
  && sys.maxAttackers >= 1 && sys.maxAttackers <= 2
  && sys.geoDelta <= 0 && sys.texDelta <= 0
  && sys.boulderMark === true && sys.boulderErr >= 0 && sys.boulderErr < 8;
failed ||= !sysOk;
console.log(`${sysOk ? 'PASS' : 'FAIL'} systems              ${JSON.stringify(sys)}`);


const bal = await run(`(() => {
  const g = window.game;
  const strike = (t, speed) => {
    g.player.slashHits.clear(); g.player.slashT = -1; g.player.spin = 0; g.player.lungeFrom = -1; g.player.execLungeT = 0;
    t.guardT = 0; t.regen = 99; t.root.position.set(0, 0, 60); t.heading = 0; t.root.rotation.y = 0; t.update(0.001);
    g.player.pos.copy(t.nape.c).add(new THREE.Vector3(0, 0.4, -6)); g.player.vel.set(0, 0, speed); g.player.strikeSpeed = speed;
    g.cam.yaw = 0; g.cam.pitch = -0.05; g.step(1 / 60);
    g.input.mouse.l = true; g.input.mouse.lPressed = true;
    // Balance depends on the same 30 simulation ticks. Framebuffer
    // probes for attack effects run separately in the visual cases above.
    for (let i = 0; i < 30; i++) {
      t.wanderH = 0; t.heading = 0;
      g.step(1 / 60); g.input.endFrame();
    }
    g.input.mouse.l = false;
    return t.alive;
  };
  const mk = (type, h) => { const t = new g.TitanClass(g, new THREE.Vector3(0, 0, 60), { type, height: h, instant: true, passive: true }); g.titans.push(t); return t; };
  __fresh('campaign', true);
  const standNormalAlive = strike(mk('normal', 13), 0);
  __fresh('campaign', true);
  const standTankAlive = strike(mk('tank', 18), 0);
  __fresh('campaign', true);
  const fastTankAlive = strike(mk('tank', 18), 32);
  __fresh('campaign', true);
  const boss = mk('beast', 20);
  const bossHits = [];
  for (let i = 0; i < 4 && boss.alive; i++) { strike(boss, 40); bossHits.push(Math.round(boss.hp)); }
  const firstBossHitPct = Math.round((1 - bossHits[0] / boss.napeHP) * 100);

  __fresh('campaign', true);
  const small = mk('crawler', 8); small.hp = 100;
  const m = g.squad.members[0];
  m.pos.copy(small.nape.c);
  for (let i = 0; i < 6; i++) g.squad.performStrike(m, small);
  const unmarkedAlive = small.alive;
  g.squad.focusTarget = small;
  g.squad.performStrike(m, small);
  const markedKilled = !small.alive;
  const kills = g.kills, squadKills = g.squadKills;

  g.mode = 'campaign'; g.chapterIdx = 0; g.maxWave = 3; g.restart();
  g.spawnWave(); const ch1w1 = g.spawnQueue.length;
  g.mode = 'endless'; g.restart();
  g.wave = 8; g.spawnWave(); const end9 = g.spawnQueue.length; const end9Boss = g.spawnQueue[0];
  return { standNormalAlive, standTankAlive, fastTankAlive, bossHits, firstBossHitPct, bossDead: !boss.alive, unmarkedAlive, markedKilled, kills, squadKills, ch1w1, end9, end9Boss };
})()`);
const balOk = !bal.standNormalAlive && bal.standTankAlive && !bal.fastTankAlive
  && bal.bossDead && bal.bossHits.length === 3 && bal.firstBossHitPct <= 40
  && bal.unmarkedAlive && bal.markedKilled && bal.squadKills === 1 && bal.kills === 0
  && bal.ch1w1 <= 6 && bal.end9 >= 16 && bal.end9Boss === 'warhammer';
failed ||= !balOk;
console.log(`${balOk ? 'PASS' : 'FAIL'} combat balance       ${JSON.stringify(bal)}`);

const precision = await run(`(()=>{
  const g=window.game, p=g.player, I=g.input;
  const tick=(n)=>{for(let i=0;i<n;i++){g.step(1/60);I.endFrame()}};
  const remember=g.prefs.comfort;
  g.prefs.comfort=true;
  const spawn=()=>{
    __fresh();
    const t=new g.TitanClass(g,new THREE.Vector3(0,0,60),{height:18,type:'tank',instant:true,passive:true,seed:710});
    t.heading=t.root.rotation.y=0;
    t.setState('wander');t.update(.016);
    g.titans.push(t);
    p.hookMode='auto';
    return t;
  };
  let count=0;
  for(const side of [-1,1])for(const gun of [true,false]) {
    const t=spawn(),a=t.parts.find(x=>x.part==='arm'&&x.side===side);
    const point=a.b.clone().lerp(a.a,.26);
    p.pos.copy(point).add(new THREE.Vector3(side*(gun?5.4:1.8),-.6,-1.32));
    g.cam.yaw=Math.atan2(point.x-p.pos.x,point.z-p.pos.z);g.cam.pitch=0;
    if(gun)p.applyClass('gunslinger',true);
    I.edge.add(g.prefs.binds.hookMode);tick(3);
    const target=p.aim?.collider;
    const onArm=p.precision && target?.side===side && p.cand[0]?.collider===target &&
      document.getElementById('pinpoint').textContent===(side<0?'L ARM':'R ARM');
    I.mouse.l=I.mouse.lPressed=true;tick(1);I.clear();tick(12);
    const hit=side<0?0:1;
    if(onArm && t.armCut[hit]>0 && !t.elbows[hit].visible && !t.armCut[1-hit] && t.hp===t.napeHP && !p.execLungeT)count++;
  }
  let unguided=false,guided=false;
  for(const style of ['auto','focus']){
    const t=spawn();
    p.pos.set(0,1,26);p.hookMode=style;g.cam.yaw=0;g.cam.pitch=.29;tick(8);
    I.edge.add(g.prefs.binds.spear);tick(1);
    const shot=p.spearShots[0];
    if(style==='auto')guided=shot?.homingTarget===t;
    else unguided=!!shot && !shot.homingTarget && p.precision;
  }
  const t=spawn();
  p.pos.set(0,1,25);p.hookMode='focus';g.cam.yaw=0;g.cam.pitch=.25;tick(6);
  I.keys.add(g.prefs.binds.orbit);I.edge.add(g.prefs.binds.orbit);tick(25);
  const orbit=p.run.target===t && p.hooked && !p.precision;
  I.clear();p.hookMode='auto';g.prefs.comfort=remember;
  return {count,guided,unguided,orbit};
})()`);
const precOk=precision.count===4 && precision.guided && precision.unguided && precision.orbit;
failed ||= !precOk;
console.log(`${precOk?'PASS':'FAIL'} precision targeting  ${JSON.stringify(precision)}`);

const endFlow = await run(`(() => {
  const g = window.game;
  g.mode = 'campaign'; g.chapterIdx = 0; g.maxWave = 3; g.restart(); g.locked = true;
  g.victory();
  const r = {
    title: document.getElementById('wintitle').textContent,
    next: !document.getElementById('nextch').classList.contains('hidden'),
    reward: document.getElementById('winreward').textContent,
  };
  document.getElementById('nextch').click();
  r.chapterAfterNext = g.chapterIdx;
  if(g.story.phase==='briefing'){
    g.input.edge.add('Space');g.story.update(.55);g.input.clear();
  }
  r.winHidden = document.getElementById('win').classList.contains('hidden');
  g.locked = true;
  g.player.die('swat');
  for (let i = 0; i < 5; i++) { g.step(1 / 60); g.input.endFrame(); }
  return r;
})()`);
await sleep(1400);
endFlow.tip = await run(`document.getElementById('deadtip').textContent`);
endFlow.deadShown = await run(`!document.getElementById('dead').classList.contains('hidden')`);
const endOk = endFlow.title === 'CHAPTER I CLEARED' && endFlow.next && endFlow.chapterAfterNext === 1 && endFlow.winHidden && endFlow.deadShown && endFlow.tip.startsWith('TIP');
failed ||= !endOk;
console.log(`${endOk ? 'PASS' : 'FAIL'} victory + death flow ${JSON.stringify(endFlow)}`);

const uiCheck = await run(`(() => {
  const g = window.game;
  g.offerUpgrades();
  const shown = !document.getElementById('upgrades').classList.contains('hidden');
  const cards = document.getElementById('upcards').children.length;
  g.pickUpgrade(0);
  const hidden = document.getElementById('upgrades').classList.contains('hidden');
  const applied = !g.pendingUpgrades;
  g.player.invuln = 0.5; g.player.animate(1 / 60);
  const flickered = g.player.model.root.visible === false;
  g.player.invuln = 0; g.player.animate(1 / 60);
  const restored = g.player.model.root.visible === true;
  g.prefs.binds.hookL = 'KeyZ';
  g.hud.syncBindHints();
  const rebindReflected = document.getElementById('hl').textContent === 'Z';
  g.prefs.binds.hookL = 'KeyQ';
  g.hud.syncBindHints();
  const bodyTxt = document.body.innerText;
  const indonesianLeak = /OPERASI|PENGATURAN|KUSTOMISASI|TENGKUK|RUDAL PETIR|TERJUN|KAMU GUGUR/i.test(bodyTxt);
  return { shown, cards, hidden, applied, flickered, restored, rebindReflected, indonesianLeak };
})()`);
const uiOk = uiCheck.shown && uiCheck.cards === 3 && uiCheck.hidden && uiCheck.applied && uiCheck.flickered && uiCheck.restored && uiCheck.rebindReflected && !uiCheck.indonesianLeak;
failed ||= !uiOk;
console.log(`${uiOk ? 'PASS' : 'FAIL'} ui + rebind + en     ${JSON.stringify(uiCheck)}`);

const flow = { phases: [] };
await run(`(() => { const g = window.game; g.returnToMenu(); g.mode = 'campaign'; g.chapterIdx=0; g.startSession(true, true); g.locked = true; })()`);
for (const t of [1.4, 3.0, 5.6, 7.2, 9.5, 11.0, 12.6, 13.8]) {
  const st = await run(`(() => { const g = window.game; while (g.story.t < ${t} && g.story.active) { g.step(1/60); g.input.endFrame(); } g.post.render(g.elapsed); return { phase: g.story.phase, t: +g.story.t.toFixed(1), cap: document.getElementById('cap').textContent, fade: +document.getElementById('fade').style.opacity, lum: +__lum().avg.toFixed(3) }; })()`);
  flow.phases.push(st);
  await snap('intro-' + t);
}
flow.afterIntro = await run(`(() => { const g = window.game; for (let i = 0; i < 1200 && g.story.active; i++) { g.step(1/60); g.input.endFrame(); } g.step(1/60); g.post.render(g.elapsed); return { phase: g.story.phase, started: g.started, hud: !document.getElementById('hud').classList.contains('hidden'), tut: !document.getElementById('tut').classList.contains('hidden'), capCleared: document.getElementById('cap').textContent === '' }; })()`);
await sleep(380);
await snap('tutorial');
flow.afterSkip = await run(`(() => { const g = window.game; g.input.edge.add('Enter'); g.step(1/60); g.input.endFrame(); for (let i = 0; i < 400; i++) { g.step(1/60); g.input.endFrame(); } return { phase: g.story.phase, wave: g.wave, titans: g.titans.filter(t => t.alive).length }; })()`);
const introLums = flow.phases.filter((p) => p.fade < 0.5).map((p) => p.lum);
const flowOk = flow.afterIntro.phase === 'tut' && flow.afterIntro.started && flow.afterIntro.hud && flow.afterIntro.tut && flow.afterIntro.capCleared && flow.afterSkip.phase === 'play' && flow.afterSkip.wave >= 1 && Math.min(...introLums) > 0.12;
failed ||= !flowOk;
console.log(`${flowOk ? 'PASS' : 'FAIL'} story flow           ${JSON.stringify({ introLums, ...flow.afterIntro, skip: flow.afterSkip })}`);
for (const p of flow.phases) console.log(`     t=${p.t} cap="${p.cap}" fade=${p.fade} lum=${p.lum}`);

const sceneBreak = await run(`(() => {
  const g=game,w=g.world;
  const gate=w.breachPlug,rows=[];
const prior=[g.mode,g.chapterIdx,g.arena,g.cam.fp,g.prefs.comfort];
for (const [hz,cut] of [[30,4.69],[60,7.97],[144,14.62],[24,10],[60,12.981]]){
 g.returnToMenu();g.mode='campaign';g.chapterIdx=0;g.arena='town';g.cam.fp=hz===24;g.prefs.comfort=hz===30;g.startSession(true,false);g.locked=true;g.syncPause();
 const s=g.story,actor=s.breachScene;
 const rig=gate.parts.map(b=>b.m.matrix.clone());
 let struck=0,seen=0,crew=false,wings=0,gap=0,angle=0,r=0;
 const cam=g.cam.camera;
 const pos=cam.position.clone(),q=cam.quaternion.clone();
 while(s.active && s.t<cut && r++<hz*15){
   pos.copy(cam.position);q.copy(cam.quaternion);
   g.step(1/hz);g.input.endFrame();
   if(gate.active)struck=actor.contactTime;
   seen=Math.max(seen,actor.attackers.filter(c=>c.root.visible).length);
   if(g.engineers.wagon.position.z<51)crew=true;
   if(s.t>12.98)wings=Math.max(wings,g.squad.members.filter(m=>m.model.root.visible).length);
   if(!s.active){gap=cam.position.distanceTo(pos);angle=q.angleTo(cam.quaternion)}
 }
 if(s.active){g.input.edge.add('Space');g.step(1/hz);g.input.endFrame()}
 const ok=g.started&&!s.active&&s.phase==='play'&&!gate.visible&&!gate.active&&!g.cam.override&&!actor.colossus&&!actor.attackers.length&&!s.breachScene&&!w.flock.visible&&!w.belfry.yoke.rotation.x&&g.engineers.convoyRing.visible&&g.engineers.wagon.position.distanceTo(g.engineers.convoyPos)===0&&g.engineers.wheels.every(m=>m.rotation.x===0)&&gate.parts.every((b,i)=>rig[i].equals(b.m.matrix))&&g.titans.length===0;
 rows.push({hz,cut,t:s.t,ok,struck,seen,crew,wings,gap,angle});
}
g.returnToMenu();
[g.mode,g.chapterIdx,g.arena,g.cam.fp,g.prefs.comfort]=prior;
return rows
})()`);
const gateFlow = sceneBreak.every(r => r.ok && r.struck >= 4.4 && r.struck <= 4.55 &&
  (r.cut < 7 || r.seen === 3) && (r.cut < 9 || r.crew) && (r.cut < 12.95 || r.wings === 3) &&
  (r.cut < 14.4 || (r.gap < .08 && r.angle < .01)));
failed ||= !gateFlow;
console.log(`${gateFlow ? 'PASS' : 'FAIL'} south gate contact, skips and hand-off ${JSON.stringify(sceneBreak)}`);

const toll = await run(`(() => {
 const g=game,p=g.player,w=g.world,c=w.curfew;
 const prior=[g.mode,g.arena,g.cam.fp,g.prefs.language];
 g.mode='endless';g.arena='town';g.prefs.language='id';g.startSession(false);g.locked=true;g.syncPause();g.cam.fp=false;g.waveT=500;
 const advance=n=>{for(let i=0;i<n;i++){g.step(1/60);g.input.endFrame()}};
 const list=[['normal',21,36],['sprinter',-7,75],['armored',88,76],['normal',33,281]].map(([type,x,z],i)=>{
   const t=new g.TitanClass(g,p.pos.clone().set(x,0,z),{type,seed:2028+i,instant:true});
   t.heading=t.root.rotation.y=0;t.setState('chase');g.titans.push(t);return t;
 });
 p.pos.set(0,45.54,-24);p.vel.set(0,0,0);g.cam.yaw=g.cam.pitch=0;
 g.cam.target.copy(p.pos);g.cam.computeAxes();advance(2);
 const h=p.hooks[0],cam=g.cam.camera;
 cam.lookAt(c.origin);cam.updateMatrixWorld();p.updateAim();p.computeCandidate(0);g.hud.update(.01);
 const ready=p.aim?.collider?.curfew && p.cand[0].collider?.curfew && g.hud.el.pinpoint.textContent==='PANCING RAKSASA';
 p.fire(h);for(let i=0;i<26&&h.state==='fly';i++)p.updateHook(h,1/60);
 const hit=h.state==='attached'&&h.curfew&&Math.abs(h.tip.z)<1.5;
 const pulled=c.listeners.size===2&&c.listeners.has(list[0])&&c.listeners.has(list[1])&&!c.strike(h.tip);
 advance(12);
 g.atlas.show(true);g.atlas.markAt(...g.atlas.proj.toMap(c.origin));
 const marked=g.atlas.target===c.origin;
 const hands=w.towerClock.mesh.instanceMatrix;
 const t=c.elapsed,rev=hands.version;advance(30);
 const paused=g.atlas.open&&c.elapsed===t&&rev===hands.version;
 g.atlas.hide(false);g.locked=true;g.syncPause();advance(1);
 const resumed=c.elapsed>t&&hands.version>rev;
 g.returnToMenu();
 const reset=!c.remaining&&!c.listeners.size&&!w.belfry.clapper.rotation.x&&!g.atlas.target;
 [g.mode,g.arena,g.cam.fp,g.prefs.language]=prior;
 return {ready:!!ready,hit,pulled,marked,paused,resumed,reset};
})()`);
const pealOK=Object.values(toll).every(Boolean);
failed ||= !pealOK;
console.log((pealOK?'PASS':'FAIL')+' clocktower hook, aggro and pause',JSON.stringify(toll));

const tutorial = await run(`(() => {
  const g=game, i=g.input, p=g.player;
  const before=[g.playerClass,g.arena,g.cam.fp,g.prefs.fieldTutorial,g.prefs.language,g.prefs.binds.orbit];
  const tick=frames=>{for(let n=0;n<frames;n++){g.step(1/60);i.endFrame();}};
  const records=[];
  g.prefs.language='id';
  g.prefs.binds.orbit='KeyU';
  for(const [loadout,arena,fp] of [['balanced','town',false],['gunslinger','forest',true]]){
    g.playerClass=loadout;g.arena=arena;g.startSession(false,true);
    g.locked=true;g.cam.fp=fp;g.syncPause();tick(20);
    const s=g.story.school;
    const tut=document.getElementById('tut');
    const rebound=tut.lang==='id' && tut.querySelector('p kbd')?.textContent==='U';
    const alone=g.squad.members.every(m=>!m.model.root.visible);
    i.edge.add('KeyY');tick(5);
    const retry=s.targets.length===2 && g.titans.length===2 && s.stage===0;
    for(const side of ['KeyA','KeyD']){
      i.keys.add('KeyU');i.keys.add(side);i.edge.add('KeyU');
      for(let n=0;n<230&&!p.run.sweet;n++)tick(1);
      if(!p.run.sweet)break;
      tick(5);
      if(g.timeScale>.4)break;
      i.mouse.l=i.mouse.lPressed=true;tick(1);i.clear();tick(27);
    }
    const pair=g.kills===2 && p.run.best===2;
    tick(98);
    const roof=s.stage===2 && !g.titans.length && !g.kills;
    i.mouse.r=true;tick(38);i.keys.add('Space');tick(20);
    const release=s.canRelease;
    i.clear();tick(90);
    const clear=g.story.phase==='play'&&!g.story.school&&tut.classList.contains('hidden')&&!g.kills&&
      !g.stats.bestCombo&&p.hp===100&&p.gas===100&&!p.hooked&&p.className===loadout;
    records.push({loadout,arena,rebound,alone,retry,pair,roof,release,clear});
  }
  [g.playerClass,g.arena,g.cam.fp,g.prefs.fieldTutorial,g.prefs.language,g.prefs.binds.orbit]=before;
  g.hud.syncBindHints();__fresh();
  return records;
})()`);
const tutOk=tutorial.every(result=>Object.values(result).every(Boolean));
failed ||= !tutOk;
console.log(`${tutOk?'PASS':'FAIL'} guided first flight  ${JSON.stringify(tutorial)}`);

const mission = await run(`(() => {
  const g = window.game;
  const advance=n=>{for (let j=0;j<n;j++){g.step(1/60);g.input.endFrame();}};
  g.chapterIdx=0; g.maxWave=3;
  __fresh('campaign');
  const e=g.engineers, world=g.world;
  g.wave=3; g.spawnQueue=['normal'];g.spawnBurst=1;
  advance(1);
  const reinforcement = !g._waveDone && g.titans.length===1 && !g.won;
  for(const t of g.titans) t.dispose();
  g.titans=[];
  advance(45);
  const waiting = !g.won && !e.atGate && !e.sealProgress;
  e.convoyPos.z=e.convoyTargetZ-.012;
  advance(90);
  const raising = e.atGate && e.sealProgress>0 && e.sealProgress<1 && !g.won;
  const ray=(height)=>world.col.raycast(new THREE.Vector3(0,height,369),new THREE.Vector3(0,0,1),40,{dynamics:false})?.collider;
  const barrier = ray(7)===world.gateCollision && ray(40)!==world.gateCollision;
  advance(280);
  const won = g.won && e.objectiveComplete && ray(27)===world.gateCollision;
  document.getElementById('cont').click();
  g.locked=true;
  g.pickUpgrade(1);
  g.waveT=0;
  advance(2);
  const continueRun = !g.won && g.wave===4 && g.mode==='endless' && !e.wagon.visible;
  g.chapterIdx=2;g.maxWave=4;
  __fresh('campaign'); g.wave=4; advance(1);
  const clearForest=g.won && !e.wagon.visible && !e.sealProgress;
  g.chapterIdx=0;g.maxWave=3;
  __fresh('campaign');
  return {reinforcement, waiting, raising, barrier, won, continueRun, clearForest};
})()`);
const missionOk = Object.values(mission).every(Boolean);
failed ||= !missionOk;
console.log(`${missionOk ? 'PASS' : 'FAIL'} mission completion   ${JSON.stringify(mission)}`);

const epilogue = await run(`(() => {
  const g=window.game,p=g.player;
  const click=id=>document.getElementById(id).click();
  const advance=n=>{for(let i=0;i<n;i++){g.step(1/60);g.input.endFrame();}};
  const skip=()=>{advance(32);g.input.edge.add('Enter');advance(1);};
  g.returnToMenu();
  const old=g.prefs.introCutscene;
  g.prefs.introCutscene=true;
  g.mode='campaign';g.chapterIdx=5;g.arena='aqueduct';g.weather='dawn';g.maxWave=3;
  g.startSession(true,false);g.locked=true;
  const sealed=g.world.gateCollision.planes[2][3]>30&&g.story.phase==='approach';
  skip();
  const play=g.started && g.story.phase==='play' && g.engineers.signals.lit===0;
  const signals=g.engineers.signals;
  g.waveT=0;advance(1);
  g.spawnGroupT=15;
  g.input.keys.add('KeyW');g.input.mouse.r=true;g.input.edge.add('KeyW');
  let i=0;
  while(!signals.lit && i++<280)advance(1);
  const assisted=p.hp===100 && signals.lit===1 && !g.pendingUpgrades && g.spawnQueue.length>0;
  g.input.clear();
  g.spawnQueue.length=0;
  advance(2);
  const gear=!!g.pendingUpgrades;
  g.pickUpgrade(0);
  g.waveT=0;
  advance(1);
  g.spawnQueue.length=0;
  advance(125);
  const towerPending=!g.pendingUpgrades && signals.pending && g.wave===2;
  const pass=()=>{p.pos.copy(signals.goal);p.vel.set(0,0,0);advance(3);};
  pass();
  const second=signals.lit===2 && !!g.pendingUpgrades;
  g.pickUpgrade(0);
  g.waveT=0;
  advance(1);
  const finalBoss=g.spawnQueue[0]==='armored';
  g.spawnQueue.length=0;
  advance(2);
  const noWin=!g.won;
  pass();
  const ending=g.won && g.story.phase==='crossing' && g.story.crossing.actors.length===30 &&
    g.prefs.progress.chaptersCleared.includes('ch6');
  skip();
  const panel=!document.getElementById('win').classList.contains('hidden') && !g.story.crossing.group.visible;
  click('cont');g.locked=true;
  const endless=g.mode==='endless' && !g.engineers.signals && g.engineers.flight?.freeFlight && g.engineers.towers.group.visible &&
    g.started && !g.won && !g.cam.override && !!g.pendingUpgrades;
  g.returnToMenu();
  g.mode='campaign';g.chapterIdx=5;g.arena='aqueduct';g.maxWave=3;g.prefs.introCutscene=false;
  g.startSession(false,false);g.locked=true;g.syncPause();
  g.waveT=0;advance(1);g.spawnGroupT=18;
  const route=g.engineers.signals, school=route.school;
  g.input.keys.add('KeyW');g.input.mouse.r=true;g.input.edge.add('KeyW');
  i=0;
  while(!route.lit && i++<280)advance(1);
  g.input.edge.add(g.prefs.binds.interact);advance(1);g.input.clear();
  const catapult=school.canopy.open && school.onRail;
  i=0;
  while(route.lit<2 && i++<365)advance(1);
  const relay=route.lit===2 && school.trial.best===3 && school.shortcut &&
    p.hp===100 && g.wave===1 && g.spawnQueue.length>0 && !g.pendingUpgrades;
  const before=g.prefs.progress.chaptersCleared.join();
  g.returnToMenu();
  g.mode='endless';g.arena='aqueduct';g.weather='dawn';
  g.startSession(false,false);g.locked=true;g.syncPause();
  const free=g.engineers.flight;
  advance(65);
  g.input.edge.add(g.prefs.binds.interact);advance(1);g.input.clear();advance(270);
  const arena=free.school.trial.best===3 && free.school.canopy.open && g.wave===1 &&
    g.prefs.progress.chaptersCleared.join()===before && !g.engineers.signals;
  const cols=free.course.cols;
  const mounted=cols.length>0 && cols.every(c=>g.world.col.statics.includes(c));
  g.returnToMenu();
  const clean=!g.engineers.flight && !free.group.visible && cols.every(c=>!g.world.col.statics.includes(c));
  // Isolate the final approach so the hit goes through real input, flight,
  // attack selection and collision detection on an intact armored target.
  g.mode='campaign';g.chapterIdx=5;g.arena='aqueduct';g.maxWave=3;
  g.startSession(false,false);g.locked=true;g.syncPause();
  g.waveT=40;advance(1);
  const t=new g.TitanClass(g,new THREE.Vector3(40,0,538),{type:'armored',height:20,instant:true,seed:12749,passive:true});
  t.heading=t.root.rotation.y=0;t.update(.016);g.titans.push(t);
  p.pos.copy(t.nape.c).add(new THREE.Vector3(0,13,-23));p.grounded=false;
  p.vel.set(0,-26,46);p.gas=38;p.dashCD=2;
  g.cam.yaw=0;g.cam.pitch=-.47;g.input.edge.add(g.prefs.binds.interact);
  let cut=false;
  const attack=g.engineers.flight.school.trial;
  for(let j=0;j<46 && !attack.strikes;j++){
    if(!cut && p.pos.distanceTo(t.nape.c)<10 && attack.charged){
      g.input.mouse.lPressed=g.input.mouse.l=true;
      cut=true;
    }else if(cut)g.input.mouse.l=false;
    advance(1);
  }
  const dive=attack.cracked===1 && attack.strikes===1 && !attack.charged && !t.armor &&
    t.alive && t.hp<t.napeHP && t.hp>=t.napeHP-Math.round(t.napeHP*.24) && !p.dashCD && p.gas>=62;
  g.prefs.introCutscene=old;
  g.returnToMenu();g.chapterIdx=0;g.maxWave=3;g.mode='campaign';
  return {sealed,play,assisted,gear,towerPending,second,finalBoss,noWin,ending,panel,endless,catapult,relay,arena,mounted,clean,dive};
})()`);
const epilogueOK=Object.values(epilogue).every(Boolean);
failed ||= !epilogueOK;
console.log((epilogueOK ? 'PASS':'FAIL')+' aqueduct campaign    '+JSON.stringify(epilogue));

const intermission = await run(`(() => {
  const g=game;
  __fresh('endless');
  g.wave=2;
  g._waveDone=true;
  g.offerUpgrades();
  g.waveT=.01;
  g.step(1/60);
  const picked=!g.pendingUpgrades && document.getElementById('upgrades').classList.contains('hidden');
  return picked && g.wave===3 && g.spawnQueue.length>0;
})()`);
failed ||= !intermission;
console.log(`${intermission ? 'PASS':'FAIL'} upgrade timeout`);

const field = await run(`(() => {
  const g = window.game, w = g.world, v = new THREE.Vector3(), near = [];
  const routes = [];
  for (const arena of ['town','forest','ramparts','aqueduct','airyard','spire']) {
    g.arena = arena;
    __fresh('training');
    const trial = g.engineers.trial;
    let blocked = 0, last = g.player.pos.clone();
    for (const pt of trial.points) {
      w.col.nearby(pt,near);
      if (near.some(c => c.sphere(pt,5,v)>0)) blocked++;
      const d = pt.clone().sub(last), len = d.length(), sample = last.clone();
      if (w.col.raycast(last,d.normalize(),len,{ dynamics:false })) blocked++;
      for(let k=0;k<2*len;k++){
        sample.lerpVectors(last,pt,k/(2*len));
        w.col.nearby(sample,near);
        const y=sample.y;
        for(const off of [-.5,.25]) {
          sample.y=y+off;
          if (near.some(c=>c.sphere(sample,.42,v)>0)) blocked++;
        }
      }
      last.copy(pt);
      g.player.pos.copy(pt);
      g.engineers.update(1/60,.2);
    }
    routes.push(trial.finished && g.prefs.trialBests[arena]?.splits.length===8 && blocked===0);
  }
  g.arena = 'town';
  __fresh('endless');
  const h = w.houses[32], count = w.col.statics.length;
  w.damageHouse(h,new THREE.Vector3(h.x,4,h.z),null,3);
  const crack = w.marks.mesh.count > 0;
  w.collapseHouse(h); w.update(.01);
  const rubble = w.debris.all.some(x=>x.count>0) && w.col.statics.length === count-h.cols.length;
  w.resetDestruction();
  const intact = !h.dead && !w.marks.mesh.count && w.col.statics.length === count && w.debris.all.every(x=>!x.count);

  const gun = g.engineers.cannons[0];
  g.player.pos.copy(gun.pos);
  const mounted = g.cannon.toggleMount();
  let aligned = false;
  const tracer = g.vfx.cannonShot;
  g.vfx.cannonShot = (a,b) => { aligned = b.clone().sub(a).normalize().dot(g.cam.forward) > .999; };
  g.cam.yaw = 0.4; g.cam.pitch = .32; g.cam.computeAxes();
  g.cannon.fireManual(); g.vfx.cannonShot = tracer;
  g.cannon.dismount();

  g.playerClass = 'gunslinger';
  __fresh('training');
  g.input.mouse.l = g.input.mouse.lPressed = true;
  g.step(1/60); g.input.endFrame();
  const pistol = g.player.pistols.ammo === 11 && g.player.slashT < 0;
  g.input.mouse.l = false;
  const before = [g.elapsed,g.player.pos.toArray(),g.engineers.trial.time];
  g.locked = false; g.step(.44);
  const paused = before[0] === g.elapsed && before[2] === g.engineers.trial.time && g.player.pos.equals(v.fromArray(before[1]));
  g.locked = true;
  g.playerClass = 'balanced';
  return { courses:routes.length===6 && routes.every(Boolean), crack, rubble, intact, mounted, aligned, pistol, paused };
})()`);
const fieldOk = Object.values(field).every(Boolean);
failed ||= !fieldOk;
console.log(`${fieldOk ? 'PASS' : 'FAIL'} live field           ${JSON.stringify(field)}`);

const lighting = await run(`(() => {
  const g = window.game, w = g.world;
  const original = { ...g.prefs };
  const results = [];
  __fresh('training');
  for(const [weather,quality,aa,scale] of [['storm',2,'smaa',.8],['dawn',1,'off',.8],['moon',0,'smaa',.65],
    ['storm',2,'taa',.8],['dusk',1,'taa',1],['moon',0,'taa',.65],['dusk',2,'fxaa',1]]) {
    g.prefs.aa = aa; g.prefs.scale = scale;
    g.prefs.airDetail = weather==='dawn' ? 'native' : 'balanced';
    g.prefs.ao = weather==='storm' ? 'gtao' : weather==='dawn' ? 'off' : 'ssao';
    g.setQuality(quality,false);
    w.applyAtmosphere(weather);
    const r = __frames(2);
    results.push({
      weather, lum:r.minAvg,
      air: quality===0 || (weather==='dawn'
        ? !g.post.air.uniforms.reduced.value
        : g.post.air.uniforms.reduced.value &&
          g.post.air.field.width===Math.ceil(g.renderer.domElement.width/2) &&
          g.post.air.field.height===Math.ceil(g.renderer.domElement.height/2)),
      gtao: g.post.air.uniforms.horizonAO.value === (weather==='storm') &&
        (weather!=='storm' || g.post.air.gtao.gtaoMap===g.post.air.uniforms.tAmbient.value),
      finite:r.minAvg>.035 && r.maxBlack<.3,
      rain:w.weatherFX.rain.visible===(weather==='storm'),
      smaa:g.post.smaa.enabled===(quality>0 && aa==='smaa'),
      fxaa:g.post.fxaa.enabled===(aa==='fxaa'||(quality===0 && ['smaa','taa'].includes(aa))),
      temporal:aa==='taa' && quality>0
        ? g.post.temporal.enabled && g.post.temporal.u.valid.value && !g.post.temporal.active &&
          g.post.temporal.texture?.image.width===g.renderer.domElement.width
        : !g.post.temporal.enabled && !g.post.temporal.texture,
      scaled:g.post.composer.readBuffer.width===g.renderer.domElement.width,
      valid:g.renderer.getContext().getError()===0
    });
  }
  Object.assign(g.prefs,original);
  g.setQuality(original.quality,false);
  w.applyAtmosphere('dusk');
  return results;
})()`);
const lightingOk = lighting.every(r=>r.air && r.gtao && r.finite && r.rain && r.smaa && r.fxaa && r.temporal && r.scaled && r.valid);
failed ||= !lightingOk;
console.log(`${lightingOk ? 'PASS' : 'FAIL'} lighting             ${JSON.stringify(lighting)}`);

const pacing = await run(`(() => {
  const g = window.game;
  const realClock = g.clock;
  const realRender = g.post.render;
  let renders = 0;
  try {
    g.clock = {getDelta: () => 1 / 60};
    g.post.render = () => { renders++; g.post.dirty = false; };
    g.frozen = false;
    g.locked = false;
    const before = g.elapsed;
    for (let i = 0; i < 200; i++) g.frame();
    const still = renders === 1 && g.elapsed === before;
    g.post.resize();
    g.frame(); g.frame();
    const resized = renders === 2;
    g.locked = true;
    g.frame();
    const resumed = renders === 3 && g.elapsed > before;
    const workers = g.rigs.ready && g.rigs.prepared > 0;
    return {still, resized, resumed, workers};
  } finally {
    g.frozen = true;
    g.post.render = realRender;
    g.clock = realClock;
  }
})()`);
const pacingOk = Object.values(pacing).every(Boolean);
failed ||= !pacingOk;
console.log(`${pacingOk ? 'PASS' : 'FAIL'} rendering budget     ${JSON.stringify(pacing)}`);

const marksman = await run(`(async () => {
  const g=window.game, click=id=>document.getElementById(id).click();
  g.returnToMenu();
  click('openplay');
  document.querySelector('[data-mode=training]').click();
  const drill=g.drill;
  const option=!document.getElementById('range-options').classList.contains('hidden');
  await drill.start(false);
  drill.frame(2);
  const budget=g.renderer.info.render.calls<=40 && g.renderer.info.render.triangles<=20000;
  const idle=drill.round.left===30 && drill.active;
  const ui=document.getElementById('range-ui');
  const aim=(x,y)=>ui.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,button:0,cancelable:true}));
  for(let i=0;i<3;i++){
    const pos=drill.plate.position.clone().project(drill.camera);
    aim((1+pos.x)*innerWidth/2,(1-pos.y)*innerHeight/2);
    drill.frame(.21);
  }
  aim(8,8);
  const desktop=drill.round.hits===3 && drill.round.score===450 && drill.round.accuracy===75;
  // Exercise controller coordinates and the select event without requesting
  // device access. A real session still needs an immersive hardware test.
  const {controller}=drill.controllers[0];
  const backup=drill.session;
  drill.session={visibilityState:'visible'};
  controller.visible=true;
  controller.position.set(-.23,-.18,0);
  controller.updateMatrix();
  const origin=controller.getWorldPosition(new THREE.Vector3());
  controller.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),drill.plate.position.clone().sub(origin).normalize());
  controller.updateMatrix();
  controller.dispatchEvent({type:'selectstart'});
  drill.session=backup;
  controller.visible=false;
  const simulatedRay=drill.round.hits===4;
  drill.frame(31);
  const completed=drill.round.state==='complete' && g.prefs.rangeBest===600;
  click('range-retry');
  const retry=drill.round.state==='ready' && drill.round.score===0;
  click('range-exit');
  const back=!drill.active && !g.renderer.xr.enabled && !document.getElementById('deploy').classList.contains('hidden');
  click('closedeploy');
  click('opencust');
  click('cust-face');
  g.step(1/60);
  const wardrobe=g.post.worldPass.scene===g.wardrobe.scene && g.cam.camera.view.enabled;
  click('closecust');
  const clean=g.player.model.root.parent===g.scene && !g.cam.camera.view.enabled && g.post.worldPass.scene===g.scene;
  g.mode='campaign';
  return {option, budget, idle, desktop, simulatedRay, completed, retry, back, wardrobe, clean};
})()`);
const marksmanOk=Object.values(marksman).every(Boolean);
failed ||= !marksmanOk;
console.log(`${marksmanOk?'PASS':'FAIL'} marksman + wardrobe  ${JSON.stringify(marksman)}`);

const yard = await run(`(() => {
  const g=window.game, w=g.world, v=THREE.Vector3, p=g.player;
  g.arena='airyard'; g.yardSeed=871; __fresh('endless');
  const sig=()=>[w.houses.length,w.col.statics.length,w.obstacles.length,w.houseSections.length,w.airyard.group.children.length,w.depots.length,w.airyard.sections[0].houses[0].w].join('/');
  const original=sig(), sec=w.airyard.sections[0];
  const foundries=w.airyard.sections.flatMap(s=>s.houses);
  const lights=w.loadingLight.data, initialLight=lights.reduce((s,b)=>s+b,0);
  const plant=foundries.every(h=>h.siding&&h.cols.every(c=>c.house===h))&&foundries.some(h=>h.cols.some(c=>c.kind==='cyl'&&c.surface==='metal'));
  w.collapseHouse(sec.houses[0]);
  const dark=w.loadingLight.flush()&&lights.reduce((s,b)=>s+b,0)<initialLight&&w.chunkMats.wall.map===w.airyard.materials.walls.map;
  const broken=w.routes.airyard.dirty && sec.houses[0].cols.every(c=>!w.col.statics.includes(c));
  g.yardSeed=1111; __fresh('endless');
  const varied=sig()!==original && !w.houseSections.includes(sec) && sec.houses.every(h=>h.cols.every(c=>!w.col.statics.includes(c)));
  g.yardSeed=871;__fresh('endless');
  const replay=sig()===original&&initialLight===lights.reduce((s,b)=>s+b,0);
  const supply=w.nearestDepot(p.pos).depot.name==='LAUNCH DECK';
  const hull=!!w.col.raycast(p.pos,new v(713,83,-28).sub(p.pos).normalize(),200,{dynamics:false})?.collider?.airship;
  __fresh('training');
  const fixed=w.airyard.seed===7319 && g.engineers.trial.points.length===8;
  g.step(1/60);
  const map=g.atlas, key=new KeyboardEvent('keydown',{code:g.prefs.binds.map,cancelable:true});
  dispatchEvent(key);
  const before=g.elapsed;
  g.step(.1);
  const paused=map.open && !g.locked && g.elapsed===before && document.getElementById('paused').classList.contains('hidden');
  document.getElementById('atlas-next').click();
  const pin=map.target===g.engineers.trial.goal;
  document.getElementById('atlas-close').click();
  const menu=!map.open && !document.getElementById('paused').classList.contains('hidden');
  const trial=g.engineers.trial;
  trial.advance(trial.goal,.1);
  map.update();
  const follows=map.target===trial.goal;
  g.arena='town';g.yardSeed=7319;__fresh('endless');
  const clean=!w.airyard.group.visible && !map.target && !map.open && !w.nearestDepot(p.pos).depot.name.includes('DECK');
  const pier=w.ramparts.piers[72], hammer=new v(pier.x,5,pier.z);
  const count=w.col.statics.length;
  const tooth=pier.collider.merlons[1], aim=tooth.c.clone().setY(68), down=new v(0,-1,0);
  const crown=()=>w.col.raycast(aim,down,16,{dynamics:false});
  const pilot=p.pos.clone(),speed=p.vel.clone();
  p.pos.copy(aim).setY(61.30);p.vel.set(0,-7,0);p.collide(1/180);
  const cover=p.grounded&&Math.abs(p.pos.y-61.32)<.01&&crown()?.collider===tooth;
  p.pos.copy(pilot);p.vel.copy(speed);
  const cable=p.hooks[0];cable.state='attached';cable.target.copy(tooth.c);cable.tip.copy(tooth.c);
  cable.house=pier.blocks[3];
  w.ramparts.strike(pier.blocks[0],hammer,1e5);
  const snapped=cable.house==null&&cable.state==='ret'&&crown()===null;
  const gap=!pier.standing && w.col.statics.length===count-1;
  w.resetDestruction();
  const repaired=pier.standing===4 && w.col.statics.length===count && crown()?.collider===tooth;
  const town=w.chunkMats.wall.map===w.textures.facade.map;
  return {plant,dark,town,broken,varied,replay,supply,hull,fixed,paused,pin,menu,follows,clean,gap,repaired,snapped,cover};
})()`);
const yardOk=Object.values(yard).every(Boolean);
failed ||= !yardOk;
console.log(`${yardOk?'PASS':'FAIL'} airyard + chart      ${JSON.stringify(yard)}`);

const survival = await run(`(() => {
  const g=window.game,p=g.player;
  g.arena='town';g.playerClass='balanced';__fresh('endless');g.waveT=100;
  p.pos.copy(g.engineers.cannons[0].pos);
  const mounted=!!g.cannon.toggleMount();
  p.invuln=0;
  p.knockback(g.cam.rightFlat.clone(),12,16);
  g.hud.update(.01);
  const hurt=Object.values(p.injuries).some(n=>n>0) && !document.getElementById('injury').classList.contains('hidden');
  const hp=p.hp;
  for(let i=0;i<72;i++){g.step(1/60);g.input.endFrame()}
  p.knockback(g.cam.rightFlat.clone(),10,16);
  const exposed=p.hp<hp;
  g.cannon.dismount();g.squad.issueCommand();
  const recovery=Object.values(p.injuries).every(v=>v<=0);
  __fresh('endless');g.waveT=100;
  const grabber=__titan('normal',60,14);
  grabber.grabSide=1;grabber.setState('grab');p.grab(grabber);
  g.input.keys.add(g.prefs.binds.command);g.input.edge.add(g.prefs.binds.command);
  g.step(1/60);g.input.endFrame();
  const rescued=g.squad.focusTarget===grabber && g.squad.cmdCD>0;
  __fresh('endless');g.waveT=60;
  const titan=__titan('tank',60,15);
  titan.setState('slam');titan.stateT=.78;titan.guardT=1.75;
  p.pos.set(0,1,64);p.vel.set(0,0,0);p.grounded=true;p.invuln=0;
  g.cam.yaw=Math.PI;g.cam.pitch=.21;g.hud.updateThreats();
  const prompt=document.getElementById('counter').textContent.includes('EVADE');
  g.input.keys.add('KeyA');g.input.keys.add('ShiftLeft');g.input.edge.add('ShiftLeft');
  const gas=p.gas;
  p.update(1/60);g.input.clear();
  const dodged=!!titan.evaded && p.gas<gas && Math.abs(p.vel.x)>4;
  for(let k=0;k<58;k++){g.step(1/60);g.input.endFrame()}
  const safe=p.hp===100;
  g.returnToMenu();
  return {mounted,hurt,exposed,recovery,rescued,prompt,dodged,safe};
})()`);
const survivalOk=Object.values(survival).every(Boolean);
failed ||= !survivalOk;
console.log(`${survivalOk?'PASS':'FAIL'} injuries + evasion   ${JSON.stringify(survival)}`);

const wallTurns = await run(`(()=>{
  const g=window.game,p=g.player,C=g.cam,I=g.input;
  const old=[g.prefs.autoCycle,g.cam.fp,g.chapterIdx,g.arena,g.mode,g.maxWave,g.playerClass];
  g.prefs.autoCycle=true;g.cam.fp=false;g.mode='campaign';g.arena='town';g.chapterIdx=1;
  g.maxWave=4;g.playerClass='balanced';
  g.startSession(false,false);g.locked=true;g.syncPause();
  g.wave=1;g.waveT=999;g._waveDone=false;g.engineers.rescue.wave=1;
  const set=g.prefs.binds;
  const seed=Math.random;let state=33958;Math.random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  let escapes=0,blocked=0,pinned=0;
  for(const [x,y,z,a,c] of [[2,22,5.426,4,-54],[95,17,41,4,-54],[40,17,-13,93,-30]]){
    for(const auto of [true,false]){
      p.reset();p.hookMode='auto';
      p.pos.set(x,y,z);p.vel.set(0,0,0);p.grounded=false;
      p.wallT=0;p.mantleCD=0;p.gas=100;
      I.clear();g.prefs.autoCycle=auto;C.trauma=C.hitJoltT=C.killCam=C.execT=0;C.yaw=Math.atan2(a-x,c-z);C.pitch=0;C.computeAxes();
      C.camera.position.copy(p.pos);C.update(.1,.1);
      for(const b of ['hookL','hookR','reel','forward']){I.keys.add(set[b]);I.edge.add(set[b])}
      let released=0,far=0;
      for(let k=0;k<357;k++){
        const prev=p.wallTurn.cooldown;
        g.step(1/60);I.endFrame();
        if(p.wallTurn.cooldown>1&&prev<1)released++;
        far=Math.max(far,Math.hypot(x-p.pos.x,z-p.pos.z));
      }
      if(!auto&&released===0)blocked++;
      if(auto&&far>16&&!p.dead)escapes++;
      if(auto&&released>0)pinned++;
    }
  }
  I.clear();Math.random=seed;g.returnToMenu();
  [g.prefs.autoCycle,g.cam.fp,g.chapterIdx,g.arena,g.mode,g.maxWave,g.playerClass]=old;
  return {escapes,blocked,pinned};
})()`);
const turnsOK=wallTurns.escapes===3 && wallTurns.blocked===3 && wallTurns.pinned>0;
failed ||= !turnsOK;
console.log(`${turnsOK?'PASS':'FAIL'} tower and rooftops ${JSON.stringify(wallTurns)}`);

const squadRescue = await run(`(async () => {
  const g=window.game,w=g.world,p=g.player,s=g.squad,i=g.input;
  const {damageSquadMember}=await import('/src/combat/squadRescue.ts');
  const tick=(n=1)=>{for(let j=0;j<n;j++){g.step(1/60);i.endFrame()}};
  const scene=()=>{
   g.arena='town';g.playerClass='balanced';__fresh('endless',false);g.waveT=200;
   i.clear();p.pos.set(0,.92,288);p.vel.set(0,0,0);g.cam.yaw=0;g.cam.pitch=0;s.reset(true);
  };
  scene();
  const m=s.members[1],V=p.pos.constructor;
  tick(24);
  m.pos.set(-4,6,328);m.vel.set(0,0,0);
  damageSquadMember(g,m,110);
  tick(56);
  const drop=m.downed && m.landed && m.pos.y>.9 && m.kneel>.99 && m.reviveProg===0;
  const el=document.getElementById('lifeline');
  const prompted=!el.hidden&&el.classList.contains('ready')&&el.textContent.toUpperCase().includes('MIRA')&&s.casualty()===m;
  g.atlas.show(false);
  const pin=g.atlas.fixes.find(f=>f.patient===m);
  if(pin)g.atlas.select(pin);
  g.atlas.hide(false);g.locked=true;g.syncPause();
  i.edge.add(g.prefs.binds.interact);tick(21);
  const rope=m.cable.geo.drawRange.count>0&&m.tether&&m.cablePts[0].distanceTo(p.pos)<2&&!g.cannon.mounted;
  tick(112);
  const saved=!m.downed&&m.hp>=84&&!m.tether&&el.hidden&&!g.atlas.target;
  scene();
  p.pos.copy(g.engineers.cannons[0].pos).add(new V(0,.93,0));
  tick(1);
  m.pos.copy(p.pos).add(new V(1,0,1));m.vel.set(0,0,0);
  damageSquadMember(g,m,110);i.edge.add(g.prefs.binds.interact);tick();
  const nearGun=m.tether&&!g.cannon.mounted;
  tick(44);i.edge.add(g.prefs.binds.interact);tick();
  const used=!!g.cannon.mounted&&!m.downed;
  scene();
  const t=__titan('normal',300,14);
  s.members.forEach((b,j)=>{b.pos.set(j*2-2,15,270);b.attackCD=4});
  t.grabSide=1;t.setState('grab');p.grab(t);
  i.edge.add(g.prefs.binds.command);tick();
  const called=s.focusTarget===t;
  let frames=1;
  while(p.grabbedBy&&frames<240){tick();frames++}
  const freed=!p.dead&&t.armCut[1]>1&&!p.grabbedBy;
  scene();
  const enemy=__titan('normal',320,15);enemy.passive=true;
  s.members[1].attackCD=0;s.members[1].pos.set(3,5,304);
  let checks=0,blocked=0,walls=0,ankle=false,entry=false;
  const temp=new V(),n=new V(),near=[];
  for(let k=0;k<227;k++){
   tick();ankle||=enemy.legCut>0;entry||=m.contact.weight>.1;
   for(const b of s.members){
     w.col.nearby(b.pos,near);if(near.some(c=>c.sphere(b.pos,.24,n)>.25))walls++;
     if(!b.hasAnchor)continue;
     checks++;
     const d=temp.subVectors(b.anchor,b.pos).length();
     if(w.col.raycast(b.pos,temp.normalize(),d-.16,{dynamics:false}))blocked++;
   }
  }
  scene();
  const cleared=s.members.every(m=>!m.tether&&!m.hasAnchor&&!m.downed&&m.hp===100);
  g.returnToMenu();
  return {drop,prompted,pin:!!pin,rope,saved,nearGun,used,called,freed,ankle,entry,cleared,checks,frames,walls,blocked}
})()`);
const squadOk=squadRescue.checks>100 && !squadRescue.blocked && !squadRescue.walls && squadRescue.frames<240 &&
  Object.entries(squadRescue).every(([k,v])=>typeof v!=='boolean'||v);
failed ||= !squadOk;
console.log(`${squadOk?'PASS':'FAIL'} rescue line and escort ${JSON.stringify(squadRescue)}`);

const operations = await run(`(() => {
  const g=window.game,p=g.player,oldIntro=g.prefs.introCutscene;
  g.prefs.introCutscene=true;
  const go=(idx,arena)=>{
    g.mode='campaign';g.chapterIdx=idx;g.maxWave=4;g.arena=arena;
    g.startSession(true,false);g.locked=true;g.syncPause();
    const intro=g.story.phase==='briefing'&&!g.started;
    g.story.updateBriefing(.6);
    g.input.edge.add('Space');g.story.updateBriefing(.01);g.input.clear();
    return intro && g.story.phase==='play' && g.started && !g.cam.override && !g.story.brief;
  };
  const clearEnemies=()=>{
    g.spawnQueue.length=0;
    for(const t of g.titans)t.dispose();
    g.titans=[];
  };
  const tick=()=>{g.step(1/60);g.input.endFrame()};
  const skipped=go(1,'town');
  const run=g.engineers.rescue;
  const ready=run.scene.duration===19.85 && !run.scene.desk.group.visible &&
    run.lamps.posts.every(x=>x.on) && !g.input.pressed('Space');
  let locked=true,aboard=true,landed=true,caught=false;
  for(let j=0;j<3;j++){
    if(!j)g.spawnWave();
    else {g.waveT=.001;tick()}
    clearEnemies();
    tick();
    locked&&=g.wave===j+1 && !g._waveDone && run.pending;
    p.vel.set(0,0,0);
    if(!j){
      const s=run.goal;
      p.pos.copy(s).lerp(run.home,33/s.distanceTo(run.home));
      p.pos.y=s.y+23;p.grounded=false;
      const v=s.clone().sub(p.pos),c=g.cam;
      c.pitch=Math.atan2(v.y,Math.hypot(v.x,v.z));c.yaw=Math.atan2(v.x,v.z);
      c.computeAxes();c.camera.position.copy(p.pos);
      g.input.edge.add(g.prefs.binds.interact);
      tick();caught=run.cable.engaged && !run.carrying;
      for(let j=0;j<150 && !run.carrying;j++)tick();
      caught&&=run.catches===1 && run.farthest>39 && run.sling.active && !run.cable.engaged;
    }else {p.pos.copy(run.goal);tick()}
    aboard&&=run.carrying && run.goal===run.home && run.signal.marker.visible;
    p.pos.copy(run.home);tick();tick();
    landed&&=!run.carrying&&run.delivered===j+1&&g._waveDone;
  }
  g.waveT=.001;tick();
  clearEnemies(); tick();
  const saved=g.won && run.done && run.catches===1 && !run.sling.active;
  const end=g.story.phase==='post' && run.scene.duration===18.35 && run.scene.desk.folio.visible;
  if(end){
    g.story.updatePost(.6);
    g.input.edge.add('Space');g.story.updatePost(.02);
  }
  const close=!run.scene.desk.group.visible && !g.cam.override && !g.input.pressed('Space') &&
    !g.story.active && !g.vfx.light.intensity;
  g.returnToMenu();
  const forest=go(2,'forest')&& !run.group.visible&&run.lamps.posts.every(x=>!x.on);
  const cover=go(3,'ramparts');
  const line=g.engineers.batteries;
  const [west,east]=line.posts;
  const deck=!!line.decks.on&&!line.scene.bench.group.visible&&!line.scene.store.group.visible&&
    !line.posts[0].marker.visible&&p.pos.distanceTo(west.pos)<3.2;
  g.input.edge.add(g.prefs.binds.interact);tick();
  const operate=g.cannon.mounted===west.cannon&&!p.model.blades[0].visible&&
    p.model.hand[1].getWorldPosition(p.pos.clone()).distanceTo(west.cannon.root.localToWorld(p.pos.clone().set(.32,1.176,-1.645)))<.03;
  p.gas=54;
  g.input.mouse.lPressed=true;
  g.input.edge.add(g.prefs.binds.reel);tick();
  const jump=!g.cannon.mounted&&p.vel.y>17&&p.gas>68&&g.stats.launches===1&&g.cannon.shells.active.length>0;
  g.restart();
  const s=line.salvo;
  const shooter=new g.TitanClass(g,west.pos.clone().set(-105,0,261),{type:'normal',height:14,instant:true});
  g.titans.push(shooter);shooter.setState('chase');g.wave=1;s.wave=1;s.delay=0;
  s.approach(.01);
  const declare=s.giant===shooter && s.post===west;
  const from=shooter.root.position.clone();from.y=18;
  const thrown=declare && s.throw(shooter,from) && s.pending && !!s.active.shell.light.visible;
  if(thrown){
    const b=s.active;
    g.explode(b.pos.clone(),'spear');
    if(g.boulders.includes(b))throw Error('Armed projectile survived the blast');
  }
  const cut=thrown&&g.stats.stopped===1&&!s.pending&&west.hp===100;
  clearEnemies();
  g.restart();
  const breach=post=>{
    p.pos.copy(post.pos);
    const mounted=g.cannon.toggleMount()&&g.cannon.mounted===post.cannon;
    const attacker=new g.TitanClass(g,post.pos.clone(),{type:'normal',height:13,instant:true});
    attacker.setState('wander');
    g.titans.push(attacker);
    post.hp=.001;
    line.update(g,.1);
    clearEnemies();
    return mounted&&!post.hp&&!g.cannon.mounted&&post.wreck.visible&&!post.cannon.root.visible;
  };
  const hit=breach(west) && !p.dead && line.priority===east;
  const lost=breach(east) && p.dead && line.lost;
  g.restart();
  const restored=!p.dead && line.posts.every(x=>x.hp===100 && x.cannon.root.visible&&!x.wreck.visible);
  g.returnToMenu();
  const wagon=go(4,'town') && !line.group.visible && !line.decks.on && g.engineers.wagon.visible;
  g.returnToMenu();g.chapterIdx=0;
  g.prefs.introCutscene=oldIntro;
  return {skipped,ready,caught,locked,aboard,landed,saved,end,close,forest,cover,deck,operate,jump,declare,thrown,cut,hit,lost,restored,wagon};
})()`);
const opsOk=Object.values(operations).every(Boolean);
failed ||= !opsOk;
console.log(`${opsOk?'PASS':'FAIL'} courier + guns     ${JSON.stringify(operations)}`);

const canopyTest=await run(`(()=>{
  const g=window.game,w=g.world,p=g.player,originalWeather=g.weather,originalView=g.cam.fp;
  g.mode='campaign';g.arena='forest';g.chapterIdx=2;g.maxWave=4;
  g.weather='dawn'; g.startSession(false); g.locked=true;g.syncPause();
  const I=g.input,tick=n=>{for(let i=0;i<n;i++){g.step(1/60);I.endFrame()}};
  g.waveT=120;
  const v=p.pos.clone(),ground=w.col.raycast(v,new THREE.Vector3(0,-1,0),4);
  const deck=ground?.surface==='wood'&&Math.abs(ground.point.y-26.7)<.008;
  tick(44);
  let cables=0;
  for(const tree of w.redwoods.trees){
   const c=new THREE.Vector3(tree.x,22,tree.z);
   const ray=new THREE.Vector3(1,0,0);
   const hit=w.col.raycast(c.addScaledVector(ray,-tree.solid.radiusAt(22)-1),ray,1.1,{dynamics:false});
   if(hit?.hookable&&hit.collider===tree.solid&&Math.abs(hit.t-1)<.001)cables++;
  }
  const t=new g.TitanClass(g,new THREE.Vector3(0,0,-308),{type:'normal',height:20,instant:true,seed:1327});
  g.titans.push(t);
  t.heading=0;t.root.rotation.y=0;t.update(.016);
  w.tracks.reset();
  g.onTitanStep(t,0);
  const mark=t.ankles[0].getWorldPosition(v);
  const stamp=w.tracks.at(mark.x,mark.z)>.28&&w.tracks.count>0;
  w.applyAtmosphere('moon');
  tick(3);
  w.followShadow(g.cam.camera.position);
  const moon=w.outpost.halo.visible&&w.outpost.halo.count===12;
  const settled=p.grounded && Math.abs(p.pos.y-27.62)<.02;
  g.restart();g.locked=true;g.syncPause();
  const clear=!w.tracks.count&&!w.tracks.at(mark.x,mark.z);
  g.returnToMenu();g.weather=originalWeather;g.cam.fp=originalView;g.chapterIdx=0;
  return {deck,settled,allTrees:cables===70,stamp,moon,clear};
})()`);
const canopyOK=Object.values(canopyTest).every(Boolean);
failed ||= !canopyOK;
console.log(`${canopyOK?'PASS':'FAIL'} forest outpost     ${JSON.stringify(canopyTest)}`);

const lookout=await run(`(()=>{
const g=window.game,w=g.world,p=g.player;
const originalWeather=g.weather,originalView=g.cam.fp;
const originalPrefs=structuredClone(g.prefs);g.cam.fp=false;g.prefs.introCutscene=true;
g.prefs.language='id';g.mode='campaign';g.chapterIdx=2;g.arena='forest';g.maxWave=4;g.weather='dawn';g.startSession(true,false);g.locked=true;g.syncPause();const H=g.engineers.hunt,I=g.input;
const advance=n=>{for(let k=0;k<n;k++){g.step(1/60);I.endFrame();if(p.dead||g.won)break}};
const aim=at=>{const d=at.clone().sub(p.pos);g.cam.yaw=Math.atan2(d.x,d.z);g.cam.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));g.cam.computeAxes()};

const flag={},pull=(post)=>{
 let seen=false;
 for(let j=0;j<105&&H.current===post;j++){
   aim(H.goal);
   if(j>3){I.mouse.r=true;I.keys.add(g.prefs.binds.reel)}
   advance(1);
   if(p.hooks.some(h=>h.winch===post))seen=true;
 }
 I.clear();
 return seen&&post.travel===1;
};
const clear=()=>{g.spawnQueue.length=0;for(const t of g.titans)t.dispose();g.titans=[]};
const standby=()=>{p.pos.copy(w.forestSpawn);p.vel.setScalar(0);advance(42)};
const next=()=>{g.waveT=.001;advance(1);clear();};
try {
 g.story.t=10.72;advance(3);
 flag.intro=g.story.brief?.focus>0&&g.story.cap?.[3]==='ifHear'&&H.film.dax.root.visible;
 I.edge.add('Space');advance(1);
 flag.released=g.started&&!H.film.dax.root.visible&&H.group.visible&&H.current===H.pair[0].post&&p.model.root.visible;
 g.startSession(true,false);g.locked=true;g.syncPause();
 g.story.t=H.film.duration-.01;advance(1);
 flag.visible=g.started&&!g.story.active&&p.model.root.visible&&p.model.cape.visible;
 advance(47);g.spawnWave();clear();advance(17);
 flag.required=H.pending&&!g._waveDone&&document.getElementById('obj').textContent.includes('Elsa');
 flag.elsa=pull(H.pair[0].post)&&H.found===1;
 advance(2);
 flag.ahead=!!H.current&&H.current===H.pair[1].post&&H.stage===2;
 next();standby();
 flag.pip=pull(H.pair[1].post)&&H.found===2;
 advance(2);next();standby();
 flag.wheel=pull(H.trap.post)&&H.path.armed;
 advance(4);g.waveT=.001;advance(1);
 flag.mark=g.checkpoint?.phase===4&&g.checkpoint?.forest?.found===2;
 if(flag.mark)g.restart(g.checkpoint);
 g.locked=true;g.syncPause();
 advance(3);
 flag.restore=H.found===2&&H.path.armed&&H.pair.every(m=>m.actor.root.visible&&m.pos.distanceTo(m.landing)<.03);
 p.invuln=40;g.spawnQueue.length=0;g.squad.reset(false);
 let volley=false;
 for(let j=0;j<1200&&H.rush;j++){
   advance(1);volley ||= g.boulders.length>0;
 }
 flag.chase=volley&&H.path.sprung&&H.foe?.state==='kneel'&&g.stats.snared===1;
 clear();
 advance(2);
 flag.home=false;
 if(g.story.phase==='post'){
   g.story.t=9.31;g.step(1/60);I.endFrame();
   flag.home=H.film.dax.root.visible&&H.pair.every(m=>m.actor.root.visible&&m.actor.pelvis.visible&&!m.actor.distanceMesh.visible);
   I.edge.add('Space');g.step(1/60);I.endFrame();
 }
 flag.done=g.won&&!g.story.active&&!g.cam.override&&!H.film.dax.root.visible;
 return flag;
} finally {
 g.returnToMenu();g.weather=originalWeather;g.cam.fp=originalView;Object.assign(g.prefs,originalPrefs);g.chapterIdx=0;
}
})()`);
const whistleOK=Object.values(lookout).every(Boolean);
failed ||= !whistleOK;
console.log(`${whistleOK?'PASS':'FAIL'} canopy rescue      ${JSON.stringify(lookout)}`);

const gates = await run(`(()=>{
 const g=window.game,p=g.player,down=g.input.keys,I=g.input;
 g.mode='campaign';g.arena='town';g.chapterIdx=4;g.maxWave=5;
 g.restart();g.locked=true;g.syncPause();
 let minY=Infinity,track=false;
 const tick=(frames)=>{for(let i=0;i<frames;i++){g.step(1/60);I.endFrame();if(track)minY=Math.min(minY,p.pos.y)}};
 const e=g.engineers,d=e.winches;
 const fp=g.cam.fp;g.cam.fp=false;
 g.wave=5;e.convoyPos.z=e.convoyTargetZ;tick(160);
 const blocked= !g.won && e.sealProgress===.24&&!d.ready;
 const activate=post=>{
   const v=post.point.clone().sub(p.pos);
   g.cam.yaw=Math.atan2(v.x,v.z);
   g.cam.pitch=Math.atan2(v.y,Math.hypot(v.x,v.z));
   g.cam.computeAxes();tick(2);
   I.mouse.r=true;down.add(g.prefs.binds.reel);tick(10);
   const cable=p.hooks.some(h=>h.winch===post);
   tick(38);I.clear();tick(3);
   return cable && post.travel===1;
 };
 p.pos.set(3,22,322);p.vel.set(0,0,0);
 track=true;
 const first=activate(d.posts[0]);
 g.cam.fp=true;
 const second=activate(d.posts[1]);
 g.cam.fp=fp;

 track=false;
 tick(248);
 const victory=g.won && e.objectiveComplete && e.sealProgress===1;
 const plate=g.world.shutter;
 const shut=plate.visible&&!g.world.sealGroup.visible&&Math.abs(plate.position.y-g.world.gateCollision.planes[2][3])<.001;
 const noLanding=minY>12;
 g.restart();
 const restart=e.winches===d && d.count===0 && !d.ready && !e.sealProgress&&!plate.visible;
 p.pos.set(0,.92,387);p.vel.setScalar(0);
 for (let i=0;i<100;i++){g.world.setSealProgress((i+1)*.01);p.collide(1/60)}
 const ridesLift=p.grounded && Math.abs(p.pos.y-plate.position.y-.92)<.01;
 g.chapterIdx=0;g.maxWave=3;g.restart();
 const original=!e.winches&&!d.group.visible&&g.world.sealGroup.visible;
 g.returnToMenu();
 return {blocked,first,second,victory,restart,original,shut,noLanding,ridesLift};
})()`);
const gatesOk = Object.values(gates).every(Boolean);
failed ||= !gatesOk;
console.log(`${gatesOk ? 'PASS' : 'FAIL'} winches + shutter  ${JSON.stringify(gates)}`);

const avenue = await run(`(()=>{
 const g=window.game,p=g.player,I=g.input,C=g.cam;
 const keep=[g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,C.fp,g.playerClass,g.prefs.avenueBest,g.prefs.autoCycle];
 try {
   g.returnToMenu();
   g.mode='campaign';g.chapterIdx=4;g.arena='town';g.weather='dusk';g.maxWave=5;
   g.playerClass='balanced';g.prefs.avenueBest=0;g.prefs.autoCycle=true;
   g.startSession(true,false);I.clear();g.locked=true;g.syncPause();
   const d=g.engineers.winches,stage=g.story.brief;
   const tick=n=>{for(let i=0;i<n;i++){g.step(1/60);I.endFrame()}};
   g.story.t=16.14;tick(3);g.post.render(g.elapsed);
   const apple=stage.actor.root.visible && stage.stage.fruit.length===2 && !p.model.root.visible;
   g.story.t=stage.duration-.02;tick(4);
   const play=g.started && p.model.root.visible && !stage.actor.root.visible;
   I.mouse.r=true;I.keys.add(g.prefs.binds.reel);
   for(let i=0;i<450&&!d.ready;i++) {
     if(d.count===1){
       const v=d.goal.clone().sub(p.pos);
       C.yaw=Math.atan2(v.x,v.z);
       C.pitch=Math.atan2(v.y-.6,Math.hypot(v.x,v.z));
       C.computeAxes();
     }
     tick(1);
   }
   I.clear();tick(3);
   const r=d.race,flight=r.pilot.index===4 && r.dax.index===4 && r.pilot.time>2 && r.pilot.time<3.3;
   const transfer=d.ready && p.hp>94 && Math.round(100*r.pilot.time)===Math.round(100*g.prefs.avenueBest);
   const col=g.world.col;
   const best=g.prefs.avenueBest;
   g.restart();g.locked=true;g.syncPause();
   const reset=d.count===0 && r.pilot.index===0 && best===g.prefs.avenueBest;
   const t=new g.TitanClass(g,new THREE.Vector3(-34,0,317),{type:'founder',instant:true});
   g.titans.push(t);tick(1);
   g.shifters.castFounderSummon(t);tick(9);g.post.render(g.elapsed);
   const charge=!!r.crown.root.visible;
   t.blind=1;tick(3);
   const counter=t.invocation===null && !r.crown.root.visible && g.stats.silenced===1;
   g.chapterIdx=0;g.restart();
   const clear=!g.engineers.winches && !r.crown.root.visible && !d.group.visible &&
     !r.arches.cols.some(o=>col.statics.includes(o));
   return {apple,play,flight,transfer,reset,charge,counter,clear};
 } finally {
   g.returnToMenu();
   [g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,C.fp,g.playerClass,g.prefs.avenueBest,g.prefs.autoCycle]=keep;
   g.world.applyAtmosphere(g.weather);
 }
})()`);
const avenueOK=Object.values(avenue).every(Boolean);
failed ||= !avenueOK;
console.log((avenueOK?'PASS':'FAIL')+' Dax, four gates, wheel transfer and Sovereign',JSON.stringify(avenue));

const cables = await run(`(()=>{
  const g=window.game,p=g.player,I=g.input,B=g.prefs.binds;
  const comfort=g.prefs.comfort;
  const tick=()=>{g.step(1/60);I.endFrame()};
  g.mode='training';g.exercise='flight';g.prefs.comfort=true;
  let bends=0,unwound=true,travel=Infinity,highestStep=0;
  const previous=new THREE.Vector3();
  for (const arena of ['town','forest','ramparts','airyard','aqueduct','spire']) {
    g.arena=arena;
    __fresh('training');
    for(let i=0;i<10;i++)tick();
    const start=p.pos.clone();
    previous.copy(start);
    for(let i=0;i<165;i++){
      if(i===0||i===89){
        I.mouse.r=true;
        for(const key of [B.forward,B.boost,B.reel]){I.keys.add(key);I.edge.add(key)}
      }
      if(i===80)I.clear();
      tick();
      highestStep=Math.max(highestStep,previous.distanceTo(p.pos));
      previous.copy(p.pos);
      for(const h of p.hooks)if(h.state==='attached'&&h.path.count)bends++;
    }
    I.clear();
    for(let i=0;i<48;i++)tick();
    travel=Math.min(travel,Math.round(start.distanceTo(p.pos)));
    unwound&&=p.hooks.every(h=>h.state==='none'&&!h.path.count);
  }
  g.prefs.comfort=comfort;
  return {bends,travel,highestStep,unwound};
})()`);
const cableOk=cables.bends>0&&cables.unwound&&cables.travel>12&&Number.isFinite(cables.highestStep)&&cables.highestStep<3;
failed ||= !cableOk;
console.log(`${cableOk?'PASS':'FAIL'} manual tethers       ${JSON.stringify(cables)}`);

const swings = await run(`(()=>{
  const g=window.game,p=g.player,I=g.input,B=g.prefs.binds;
  const comfort=g.prefs.comfort, prior=p.hookMode;
  g.prefs.comfort=true;
  p.hookMode='auto';
  g.arena='town';
  g.exercise='flight';
  const samples=[];
  for (const hz of [30,60,90,144]) {
    I.clear();
    __fresh('training');
    const tick=()=>{g.step(1/hz);I.endFrame()};
    for (let i=0;i<Math.round(hz*.18);i++)tick();
    p.gas=60;
    for (const k of [B.hookL,B.forward,B.boost,B.right]) {I.keys.add(k);I.edge.add(k)}
    let ready=0;
    for (let i=0;i<hz*2;i++) {
      tick();
      if(!p.slingHand?.swing.gold)continue;
      if(++ready<=hz*.125)continue;
      const element=document.getElementById('sling');
      const seen=element.classList.contains('gold') && !element.classList.contains('hidden') &&
        element.textContent.includes('RELEASE');
      const gas=p.gas,speed=p.speed,heading=p.vel.clone().normalize();
      I.keys.delete(B.hookL); I.keys.delete(B.right);
      tick();
      const ok=seen && !p.hooked && p.slingGold && p.slingAnim>0 &&
        p.gas>gas+3.5 && p.speed>speed+8 && p.vel.clone().normalize().dot(heading)>.98 &&
        element.textContent.includes('PERFECT');
      samples.push({hz,ok,t:+(i/hz).toFixed(3),dv:+p.slingDelta.toFixed(1)});
      break;
    }
  }
  I.clear();g.arena='airyard';__fresh('training');
  for(let i=0;i<15;i++){g.step(1/60);I.endFrame()}
  const cranes=p.cand.every(c=>c.ok && c.point.y>p.pos.y+8);
  const noFreeBoost=p.slingAnim===0&&!p.slingGold;
  const a=p.hooks[0];
  a.owner={alive:true,armCut:[7,0]};a.forearm=0;a.state='attached';
  p.updateHook(a,1/60);
  const arm=a.state==='ret'&&!a.owner&&a.forearm===-1&&p.slingCD===0;
  g.prefs.comfort=comfort;
  p.hookMode=prior;
  return {samples,cranes,noFreeBoost,arm};
})()`);
const times=swings.samples.map(s=>s.t);
const swingsOk=times.length===4&&Math.max(...times)-Math.min(...times)<.075&&
  swings.samples.every(s=>s.ok)&&swings.cranes&&swings.noFreeBoost&&swings.arm;
failed ||= !swingsOk;
console.log(`${swingsOk?'PASS':'FAIL'} slingshot timing     ${JSON.stringify(swings)}`);

const falls=await run(`(()=>{
  const g=window.game,V=THREE.Vector3,w=g.world,p=g.player;
  g.mode='training';g.exercise='flight';g.arena='town';
  const fresh=()=>{
    g.restart();g.locked=true;g.syncPause();
    g.titans.forEach(t=>t.dispose());g.titans=[];g.spawnQueue=[];
    p.pos.set(0,28,108);g.cam.fp=false;
  };
  const place=(z,height=15)=>{
    const t=new g.TitanClass(g,new V(0,0,z),{height,type:'normal',seed:187,passive:true,instant:true});
    t.heading=t.root.rotation.y=Math.PI;t.update(.02);g.titans.push(t);
    return t;
  };
  const drop=(t,d)=>{
    t.die(d);
    for(let i=0;i<180;i++)t.update(1/60);
    return t.landed&&t.ragdoll.settled;
  };
  fresh();
  const first=place(134),second=place(147,12);
  second.guardT=1.32;second.setState('throw');
  first.playerKill=true;p.run.time=1.05;
  const stagger=drop(first,new V(0,0,1))&&second.guardT===0&&second.legCut>2&&second.state==='kneel'&&
    Math.abs(p.run.time-1.7)<.01&&g.stats.toppled===1&&second.hp===second.napeHP;
  const h=p.hooks[0];
  h.owner=first; h.joint=first.neck; h.state='attached';
  first.neck.worldToLocal(h.local.copy(first.nape.c));
  p.updateHook(h,1/60);
  const freed=h.state==='ret'&&!h.owner;
  for(let i=0;i<310;i++)first.update(1/60);
  const cleared=first.remove&&first.cinders.finished&&first.parts.every(c=>first.cinders.gone(c)||c.a.y<-100);
  fresh();
  const stone=place(18);
  const stop=drop(stone,new V(0,0,-1))&&stone.ragdoll.contacts.braced&&stone.head.getWorldPosition(new V()).z>5;
  fresh();
  const target=w.houses.find(h=>!h.dead&&h.x>10&&h.x<36&&h.z>50&&h.z<136);
  const heavy=place(target.z,18);
  heavy.die(new V(1,0,0));
  for(let i=0;i<100&&!target.dead&&!heavy.landed;i++)heavy.update(1/60);
  const hit=target.dead&&!heavy.landed&&w.chunks.length>6&&w.houses.filter(h=>h.dead).length===1;
  fresh();
  const restored=!target.dead&&w.chunks.length===0;
  const a=place(164,13),b=place(172,12);a.hp=b.hp=1;
  g.explode(a.nape.c.clone(),'spear',null,new V(-93,3,0),a);
  const blast=!a.alive&&!b.alive&&Math.abs(a.fallDir+Math.PI/2)<.02&&Math.abs(b.fallDir)<.1;
  g.cam.fp=true;g.returnToMenu();
  return {stagger,stop,hit,restored,blast,freed,cleared};
})()`);
const fallOk=Object.values(falls).every(Boolean);
failed ||= !fallOk;
console.log(`${fallOk?'PASS':'FAIL'} falling impacts     ${JSON.stringify(falls)}`);

const pacers = await run(`(()=>{
  const g=window.game,p=g.player,col=g.world.col,I=g.input,B=g.prefs.binds;
  const tmp=new THREE.Vector3(),normal=new THREE.Vector3(),near=[];
  const before=g.prefs.trialBests,race=g.prefs.race,results=[];
  g.mode='training';g.exercise='flight';g.prefs.race='best';g.prefs.trialBests={};
  const start=()=>{I.clear();g.restart();g.locked=true;g.syncPause()};
  try {
    for(const arena of ['town','forest','airyard','ramparts','aqueduct','spire']){
      g.arena=arena;start();
      const c=g.engineers.trial,pilot=g.engineers.pacer,key='wos-line-v1-'+arena;
      let clear=true,tracking=true,samples=0;
      for(let f=0;f<1600&&!c.finished;f++){
        c.guide.sample(f/60,p.pos);
        col.nearby(p.pos,near);
        for (const dy of [-.5,.25]){
          tmp.copy(p.pos);tmp.y+=dy;
          if(near.some(b=>b.sphere(tmp,.42,normal)>0))clear=false;
        }
        g.engineers.update(1/60,1/60);
        if(pilot.visible&&p.pos.distanceTo(pilot.pos)>=3)tracking=false;
      }
      const line=localStorage.getItem(key),record=c.record?.time;
      const gold=!!line&&c.finished&&c.medal==='GOLD'&&c.improved;
      p.pos.copy(c.points[0]);p.pos.y+=20;
      g.engineers.update(1/60,6);
      const reset=g.engineers.trial!==c&&g.engineers.trial.last.equals(p.pos);
      start();
      const second=g.engineers.trial;
      const replay=!!second.opponent?.best&&!pilot.root.parent;
      for(let f=0;f<1800&&!second.finished;f++){
        second.guide.sample(f/64,p.pos);g.engineers.update(1/60,1/60);
        if(second.time>.5&&second.time<record-.02&&second.best){
          if(second.best.sample(second.time,tmp).distanceTo(g.engineers.pacer.pos)>.01)tracking=false;
          samples++;
        }
      }
      const saved=second.finished&&!second.improved&&second.delta>0&&
        second.record?.time===record&&localStorage.getItem(key)===line;
      start();
      for(const mode of ['off','gold','best']){
        I.edge.add(B.pacer);g.step(1/60);I.endFrame();
        const current=g.engineers.pacer;
        if(g.prefs.race!==mode||(mode==='off'? current!==null : current?.track.best!==(mode==='best')))tracking=false;
      }
      results.push({arena,clear,gold,reset,replay,tracking,samples,saved});
    }
    g.mode='endless';g.restart();
    return {results,released:!g.engineers.pacer&&!g.engineers.trial};
  } finally {
    g.prefs.trialBests=before;g.prefs.race=race;
    g.arena='town';g.returnToMenu();
  }
})()`);
const flightsOk=pacers.released&&pacers.results.length===6&&
  pacers.results.every(q=>q.clear&&q.gold&&q.reset&&q.replay&&q.tracking&&q.samples>300&&q.saved);
failed ||= !flightsOk;
console.log(`${flightsOk?'PASS':'FAIL'} flight ghosts       ${JSON.stringify(pacers)}`);

const aerial = await run(`(()=>{
 const g=window.game,p=g.player,I=g.input;
 const prior=g.prefs.napeBests;
 g.prefs.napeBests={};g.mode='training';g.exercise='nape';
 const routes=[], records=[];
 let minY=Infinity;
 const tick=frames=>{for(let i=0;i<frames;i++){g.step(1/60);I.endFrame();if(g.kills>0)minY=Math.min(minY,p.pos.y)}};
 const controls=g.prefs.binds, orbit=controls.orbit;
 const start=()=>{g.restart();g.locked=true;g.syncPause();tick(18)};
 let noAuto=true;
 for(const arena of ['town','forest','ramparts','aqueduct','airyard','spire']){
   for(const key of [controls.left,controls.right]){
     g.arena=arena;start();
     const c=g.engineers.trial;
     const clean=c.kind==='nape'&&c.time===0 && !p.spears && g.titans.length===5 && p.lock===c.targets[0];
     minY=Infinity;
     let hits=0;
     for(let k=0;k<5;k++){
       const prev=g.kills;
       if(key===controls.right)I.mouse.m=I.mouse.mPressed=true;
       else {I.keys.add(orbit);I.edge.add(orbit)}
       I.keys.add(key);
       for(let f=0;f<263&&!p.run.sweet;f++)tick(1);
       noAuto&&=g.kills===prev;
       if(p.run.ready){
         I.mouse.l=I.mouse.lPressed=true;
         tick(1);hits++;
       }
       I.clear();tick(34);
       if(g.kills===prev)break;
     }
     routes.push(clean&&c.finished&&c.index===5&&p.run.best===5&&hits===5&&minY>3&&c.medal==='GOLD');
     records.push([arena,key.slice(-1),c.index,p.run.best,Math.round(minY),c.medal]);
   }
 }
 // Previous shoulder bearing used to select the second target at the ramparts.
 const previousComfort=g.prefs.comfort;
 g.prefs.comfort=true;
 g.arena='ramparts';
 g.cam.camera.position.set(5,15,271);
 g.cam.camera.lookAt(0,11,237);
 start();
 const startsOnFirst=p.lock===g.engineers.trial.targets[0];
 let manualChain=startsOnFirst;
 for(let n=0;n<5&&manualChain;n++){
    I.keys.add(orbit);I.edge.add(orbit);
    I.keys.add(n%2===0?controls.left:controls.right);
    for(let f=0;f<265&&!p.run.sweet;f++)tick(1);
    tick(7);
    I.mouse.l=I.mouse.lPressed=true;tick(1);I.clear();
    for(let f=0;f<50&&g.kills<=n;f++)tick(1);
    tick(28);
    manualChain=g.kills===n+1 && p.run.best===n+1;
 }
 g.prefs.comfort=previousComfort;
 const saved=Object.keys(g.prefs.napeBests).length===6;
 I.edge.add(controls.retryTrial);tick(3);
 const reset=g.engineers.trial.time===0&&g.engineers.trial.index===0&&!p.run.chain&&!p.run.target&&!g.kills;
 g.arena='town';start();
 I.keys.add(orbit);I.edge.add(orbit);tick(120);
 const h=p.hooks[p.run.hook],attached=h?.state==='attached'&&h.owner===p.run.target&&p.run.target?.alive;
 I.keys.delete(orbit);I.keys.add(h?.side>0 ? controls.hookR : controls.hookL);tick(2);
 const handoff=attached&&!p.run.target&&h.state==='attached';
 I.clear();tick(1);
 const free=!p.hooked&&!p.run.target;
 start();
 p.gas=1;I.keys.add(orbit);I.edge.add(orbit);tick(2);
 const dry=!p.run.target&&p.gas===1;
 g.exercise='flight';start();
 const back=g.engineers.trial.points.length===8 && g.titans.length===0 && p.spears>=2;
 g.prefs.napeBests=prior;
 g.returnToMenu();
 return {routes,records,saved,noAuto,reset,handoff,free,dry,back,startsOnFirst,manualChain};
})()`);
const {routes,records,...airChecks}=aerial;
const aerialOk=routes.length===12 && routes.every(Boolean) && Object.values(airChecks).every(Boolean);
failed ||= !aerialOk;
console.log(`${aerialOk ? 'PASS' : 'FAIL'} airborne chains    ${JSON.stringify(airChecks)}  ${routes.filter(Boolean).length}/12 courses`);
if(!aerialOk) console.log(records);

const duels=await run(`(()=>{
  const g=game, p=g.player, I=g.input, bind=g.prefs.binds;
  const comfortBefore=g.prefs.comfort, recordsBefore=g.prefs.duelBests;
  const rnd=Math.random;
  let seed;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.prefs.duelBests={};
  const tick=n=>{for(let i=0;i<n;i++){g.step(1/60);I.endFrame()}};
  let count=0,openings=0,clean=true,interlock=true,clips=0;
  const misses=[];
  try{
    for(const comfort of [true,false])for(const side of [bind.left,bind.right]){
      for(const arena of ['town','ramparts','aqueduct','airyard','forest','spire']){
        seed=17075;
        g.mode='training'; g.prefs.comfort=comfort;
        g.exercise='duel';g.arena=arena;
        __fresh('training');I.clear();tick(30);
        const c=g.engineers.trial,t=c.foe;
        clean&&=t.awaitDuel && t.alive && !c.started && c.time===0 && !p.spears && !p.maxSpears && p.lock===t;
        for(let k=0;k<5&&t.alive;k++){
          I.keys.add(bind.orbit);I.edge.add(bind.orbit);
          if(k===0)I.keys.add(side);
          tick(3);
          for(let f=0; f<260&&!p.run.sweet&&p.run.target;f++)tick(1);
          if(!p.run.sweet)break;
          I.mouse.l=I.mouse.lPressed=true;tick(1);
          I.mouse.l=false;I.keys.delete(side);
          for(let f=0;f<54&&!p.run.opening && t.alive;f++)tick(1);
          if(t.alive){
            openings++;
            interlock&&=p.run.opening===t&&p.run.lockedOut&&!p.run.target;
          }
          I.clear();tick(30);
        }
        if(c.finished&&c.crosses>=2&&c.medal==='GOLD'&&g.kills===1&&g.titans.length===1) count++;
        else misses.push([arena,side,comfort,c.crosses,t.hp,t.armor,c.medal]);
        if (!c.finished) continue;
        const r=g.replay;
        const sample=()=>JSON.stringify([
          g.elapsed,g.cam.fp,g.cam.camera.position,p.pos,p.vel,p.hp,p.gas,p.blade,t.hp,t.deadT,
          t.root.rotation,t.body.rotation,t.root.position,t.nape.c,g.stats,c.result,g.prefs.duelBests
        ]);
        const live=sample();
        I.edge.add(bind.replay);tick(2);
        if(!r.active)continue;
        const f=r.film;
        const complete=f.marks.length===1+c.crosses && f.marks[0].type===(t.maxArmor?'armor-break':'nape') &&
          f.marks.at(-1).type==='kill' && f.marks.at(-1).cross;
        r.seek(f.end);
        r.jump(-1);
        const focused=Math.abs(r.at-f.marks.at(-1).time)<.001;
        r.seek(f.start);r.cycle();r.rotate(-72,14,-67);r.toggle();tick(3);
        const orbit=r.chase.mode===2 && r.film.start===r.at;
        r.close(false);
        if (complete&&focused&&orbit&&sample()===live&&!document.body.classList.contains('theater'))clips++;
        g.locked=true;
        g.syncPause();
      }
    }
    const save=Object.keys(g.prefs.duelBests).length===6;
    I.edge.add(bind.retryTrial);tick(5);
    const retry=!g.replay.active&&!g.replay.ready&&!g.replay.retained.length&&g.engineers.trial.time===0 && !p.run.opening && !p.run.sweep && !g.kills;
    return {count,openings,interlock,clean,save,retry,clips,misses};
  }finally{
    Math.random=rnd;
    g.prefs.duelBests=recordsBefore;g.prefs.comfort=comfortBefore;
    g.exercise='flight';g.arena='town';g.returnToMenu();
  }
})()`);
const duelsOk=duels.count===24 && duels.openings===64 && duels.interlock &&
  duels.clean && duels.save && duels.retry && duels.clips===24;
failed ||= !duelsOk;
console.log(`${duelsOk?'PASS':'FAIL'} crown duels        ${JSON.stringify(duels)}`);

// Render the sampled visibility into a small target. Checking CPU transforms
// alone would miss a stale depth attachment after destruction or recovery.
const sunlight=await run(`(()=>{
 const g=game,R=g.renderer,w=g.world,TH=THREE;
 const old=g.quality,enable=g.prefs.shadows;
 g.prefs.shadows=true;
 g.setQuality(2,false);
 g.arena='airyard';g.weather='dusk';__fresh('endless',false);
 try{
   const f=w.sunfield;
   const h=w.houses.filter(h=>h.x>770).sort((a,b)=>b.x-a.x)[0];
   const cam=new TH.OrthographicCamera(-1,1,1,-1,0,1);
   const dest=new TH.WebGLRenderTarget(368,368,{depthBuffer:false});
   const data=new Uint8Array(368*368*4);
   const plane=new TH.PlaneGeometry(2,2),scene=new TH.Scene();
   const material=new TH.ShaderMaterial({
     uniforms:f.uniforms,
     vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.);}',
     fragmentShader:\`
     uniform mat4 uSunSpace; uniform highp sampler2DShadow uLandDepth;
     varying vec2 vUv;
     void main(){
       vec3 ground=vec3(665.+(vUv.x-.5)*460.,.0,(vUv.y-.5)*460.);
       vec3 coord=(uSunSpace*vec4(ground,1.)).xyz;
       coord.z-=.00055;
       float sun=texture(uLandDepth,coord);
       gl_FragColor=vec4(vec3(sun),1.);
     }\`,
   });
   scene.add(new TH.Mesh(plane,material));
   function read(){
    const refreshed=f.update(R);
    R.setRenderTarget(dest);
    R.render(scene,cam);
    R.readRenderTargetPixels(dest,0,0,368,368,data);
    R.setRenderTarget(null);
    return [refreshed,f.stones.count,f.count,Uint8Array.from(data.filter((v,i)=>i%4===0))];
   }
   const compare=(a,b)=>{
    let n=0,darker=0,sign=0;
    for(let i=0;i<a[3].length;i++)if(a[3][i]!==b[3][i]){
     n++;
     sign+=b[3][i]-a[3][i];
     if(b[3][i]<a[3][i])darker++;
    }
    return [n,darker,sign];
   };
   const a=read(),b=read();w.collapseHouse(h);w.update(.016);const c=read();
   w.resetDestruction();const d=read();w.applyAtmosphere('dawn');const e=read();

   material.dispose();plane.dispose();dest.dispose();
   return {same:compare(a,b)[0],rendered:b[0],lost:a[1]-c[1],clear:compare(a,c),
           restored:compare(a,d)[0],rotated:compare(d,e)[0],error:R.getContext().getError()};
 }finally{
   g.prefs.shadows=enable;g.setQuality(old,false);
   g.returnToMenu();
 }
})()`);
const litOk=!sunlight.same && !sunlight.rendered && sunlight.lost===1 &&
 sunlight.clear[0]>20 && !sunlight.clear[1] && !sunlight.restored && sunlight.rotated>1000 && !sunlight.error;
failed ||= !litOk;
console.log((litOk?'PASS':'FAIL')+' sunlight after collapse',JSON.stringify(sunlight));

const postFlight=await run(`(()=>{
  const g=game, p=g.player, I=g.input, b=g.prefs.binds;
  const tick=(n=1)=>{for(let k=0;k<n;k++){g.step(1/60);I.endFrame()}};
  const until=(fn,n)=>{for(let j=0;j<n&&!fn();j++)tick()};
  const press=key=>{I.keys.add(key);I.edge.add(key)};
  const intro=g.prefs.introCutscene,random=Math.random;
  let seed=84;
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  try{
    g.mode='campaign';g.arena='airyard';g.chapterIdx=6;g.maxWave=3;
    g.weather='dusk';g.prefs.introCutscene=true;g.playerClass='balanced';
    g.startSession(true,false);
    g.locked=true;g.syncPause();tick(31);
    const introOK=g.story.phase==='post' && g.story.letters?.actor.root.visible && !p.model.root.visible;
    press('Space');tick();I.clear();tick(12);
    let r=g.engineers.dispatch;
    const ship=r.ship;
    const ready=g.story.phase==='play' && g.wave===1 && r.onDeck && r.path.integrity===100;
    tick(418);
    const host=r.target, wing=host.parts.find(c=>c.part==='wing');
    const shot=r.kites[0].charging;
    const hit=host.hit('wing',20,wing.a.clone(),p.vel,wing.side);
    tick(4);
    const denied=shot && hit.result==='wing' && !host.flight.charging && host.flight.stall>0 &&
      r.path.saved===1 && r.onDeck && Math.abs(p.pos.z-ship.deck.z)<.6;
    r.damage(100,ship.deck);
    const lost=p.dead && !r.path.intact && !g.won;
    __fresh('campaign',false);I.clear();tick(20);
    r=g.engineers.dispatch;
    const clean=r.path.integrity===100 && r.onDeck && !p.dead && g.titans.length===1 &&
      ship.solids.every(c=>g.world.col.unbounded.filter(x=>x===c).length===1);
    let strikes=0,tows=0;
    for(let i=0;i<65 && !p.dead && !g.won;i++){
      const t=r.target;
      if(!t || p.pos.distanceTo(t.nape.c)>97 || p.pos.y<128){
        if(!r.onDeck && r.liftCD<=0 && !r.tow){
          press(b.interact);tick();I.clear();tows++;
          until(()=>!r.tow,420);tick(39);
        }else tick(34);
        continue;
      }
      press(b.orbit);tick(2);
      until(()=>p.run.sweet||!p.run.target,224);
      if(p.run.sweet){I.mouse.l=I.mouse.lPressed=true;tick();strikes++}
      I.clear();
      until(()=>p.run.opening||!t.alive,34);
      tick(p.run.opening?13:23);
    }
    const landed=g.won && g.kills===4 && g.wave===3 && r.delivered && r.onDeck;
    const rank=g.prefs.progress.chapterRanks.ch7;
    tick(33);
    const ending=g.story.phase==='post' && g.story.letters.end && g.story.letters.note.visible;
    press('Space');tick(2);I.clear();
    const visible=!document.getElementById('win').classList.contains('hidden');
    g.returnToMenu();
    const removed=!ship.root.visible && ship.solids.every(c=>!g.world.col.unbounded.includes(c));
    return {introOK,ready,denied,lost,clean,landed,strikes,tows,rank,ending,visible,removed};
  }finally{
    Math.random=random;
    g.prefs.introCutscene=intro;
    g.chapterIdx=0;
    g.returnToMenu();
  }
})()`);
const postOk=postFlight.introOK && postFlight.ready && postFlight.denied && postFlight.lost &&
  postFlight.clean && postFlight.landed && postFlight.strikes>=4 && postFlight.tows>0 &&
  postFlight.rank==='S' && postFlight.ending && postFlight.visible && postFlight.removed;
failed ||= !postOk;
console.log((postOk?'PASS':'FAIL')+' airship escort',JSON.stringify(postFlight));

const railway=await run(`(()=>{
  const g=game, p=g.player, I=g.input, b=g.prefs.binds;
  const tick=(n=1)=>{for(let k=0;k<n;k++){g.step(1/60);I.endFrame()}};
  const until=(fn,n)=>{for(let j=0;j<n&&!fn();j++)tick()};
  const press=key=>{I.keys.add(key);I.edge.add(key)};
  const aim=point=>{
    const d=point.clone().sub(p.pos);
    g.cam.yaw=Math.atan2(d.x,d.z);g.cam.pitch=Math.atan2(d.y-.6,Math.hypot(d.x,d.z));
    g.cam.computeAxes();tick(3);
  };
  const intro=g.prefs.introCutscene,random=Math.random;
  let seed=84;
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  try{
    g.mode='campaign';g.arena='airyard';g.chapterIdx=7;g.maxWave=3;
    g.weather='dawn';g.prefs.introCutscene=true;g.playerClass='balanced';
    g.startSession(true,false);
    g.locked=true;g.syncPause();tick(34);
    const introOK=g.story.phase==='post' && !g.story.letters.end && g.story.letters.pilot.actor.root.visible;
    press('Space');tick();I.clear();tick(10);
    let r=g.engineers.dispatch;
    const col=g.world.col, wheels=r.track.coaches;
    const ready=g.story.phase==='play' && g.wave===1 && r.onDeck && p.platform===r.track.frames[2];
    until(()=>r.runners[0].focus>.57,510);
    const swing=r.runners[0];
    const cut=swing.host.hit('arm',84,swing.hand,p.vel,swing.arm);
    tick(4);
    const denied=cut.result==='arm' && !swing.charging && r.path.saved===1 && r.onDeck;
    r.damage(100,r.deck);
    const lost=p.dead && !r.path.intact && !g.won;
    I.clear();__fresh('campaign',false);tick(21);
    r=g.engineers.dispatch;
    const clean=r.path.integrity===100 && r.onDeck && !p.dead && g.titans.length===1 &&
      wheels.every(({c})=>col.unbounded.filter(x=>x===c).length===1);
    let strikes=0,tows=0,crosses=0,signal=0,chain=0;
    for(let i=0;i<84 && !p.dead && !g.won;i++){
      const t=r.target;
      if(!t && r.switchInRange){
        const post=r.signals.current;
        aim(post.point);
        press(g.wave===2?b.hookR:b.hookL);press(b.reel);
        until(()=>post.travel===1,98);I.clear();tick(3);
        if(post.travel===1 && r.onDeck)signal++;
        continue;
      }
      if(!t || p.pos.distanceTo(t.nape.c)>98 || p.pos.y<21){
        if(!r.onDeck && r.liftCD<=0 && !r.tow){
          press(b.interact);tick();I.clear();tows++;
          until(()=>!r.tow,420);tick(43);
        }else until(()=>g.won||r.switchInRange,28);
        continue;
      }
      if(!p.run.opening)aim(t.nape.c);
      press(b.orbit);
      until(()=>p.run.sweet,320);
      if(!p.run.sweet){I.clear();tick(3);continue}
      if(p.run.returning)crosses++;
      I.mouse.l=I.mouse.lPressed=true;tick();strikes++;I.clear();
      until(()=>p.run.opening||!t.alive,34);
      chain=Math.max(chain,p.run.chain);
      tick(p.run.opening?13:26);
    }
    const delivered=g.won && g.kills===4 && g.wave===3 && r.delivered && r.onDeck;
    const rank=g.prefs.progress.chapterRanks.ch8;
    tick(690);
    const cabin=g.story.letters.cabin;
    const ending=g.story.phase==='post' && g.story.letters.end && cabin.group.visible && cabin.outside.every(m=>!m.visible);
    press('Space');tick(2);I.clear();
    const visible=!document.getElementById('win').classList.contains('hidden') && !cabin.group.visible;
    g.returnToMenu();
    const removed=!r.track.active && !r.signals.group.visible && wheels.every(({c})=>!col.unbounded.includes(c)) &&
      r.signals.solids.every(c=>!col.statics.includes(c));
    return {introOK,ready,denied,lost,clean,delivered,strikes,tows,signal,chain,crosses,rank,ending,visible,removed};
  }finally{
    Math.random=random;I.clear();g.prefs.introCutscene=intro;
    g.chapterIdx=0;
    g.returnToMenu();
  }
})()`);
const railOk=railway.introOK && railway.ready && railway.denied && railway.lost &&
  railway.clean && railway.delivered && railway.strikes>=4 && railway.tows>0 &&
  railway.signal===3 && railway.chain>1 && railway.crosses>0 && railway.rank==='S' &&
  railway.ending && railway.visible && railway.removed;
failed ||= !railOk;
console.log((railOk?'PASS':'FAIL')+' valley train',JSON.stringify(railway));

const siege=await run(`(()=>{
  const g=game,p=g.player,w=g.world,col=w.col,i=g.input,b=g.prefs.binds;
  const tick=(n=1)=>{for(let k=0;k<n;k++){g.step(1/60);i.endFrame()}};
  const until=(fn,n)=>{for(let j=0;j<n&&!fn();j++)tick()};
  const press=key=>{i.keys.add(key);i.edge.add(key)};
  const aim=point=>{
    const d=point.clone().sub(p.pos);
    g.cam.yaw=Math.atan2(d.x,d.z);g.cam.pitch=Math.atan2(d.y-.6,Math.hypot(d.x,d.z));
    g.cam.computeAxes();tick(3);
  };
  const old=[g.prefs.introCutscene,g.prefs.difficulty,g.mode,g.arena,g.weather,g.chapterIdx,g.maxWave,g.playerClass,g.cam.fp];
  const random=Math.random;
  let seed=123;
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  try{
    g.mode='campaign';g.arena='spire';g.weather='aurora';g.chapterIdx=8;g.maxWave=3;
    g.prefs.introCutscene=true;g.prefs.difficulty='scout';g.playerClass='balanced';g.cam.fp=false;
    g.startSession(true,false);
    g.locked=true;g.syncPause();tick(34);
    const intro=g.story.phase==='post' && !g.story.letters.end && g.story.letters.pilot.actor.root.visible;
    press('Space');tick();i.clear();tick(10);
    let r=g.engineers.dispatch;
    const restart=()=>{
      i.clear();g.restart();g.locked=true;g.syncPause();
      g.cam.fp=false;r=g.engineers.dispatch;tick(12);
    };
    const ready=g.story.phase==='play' && g.wave===1 && r.onDeck && p.grounded && !g.cam.override;
    // The same shell must change allegiance and open the live pin on return.
    until(()=>g.boulders.length && g.boulders[0].pos.distanceTo(p.pos)<9.5,356);
    const shot=g.boulders[0];
    i.mouse.l=i.mouse.lPressed=true;tick();i.clear();tick(110);
    const parry=!!(shot?.returned && shot.shell.light.visible && !r.target.armor && p.hp===100);
    restart();
    const door=r.signals.posts[0];
    r.path.integrity=84;
    aim(door.point);press(b.hookL);press(b.reel);
    until(()=>door.travel===1,85);i.clear();tick(3);
    const safe=r.path.isSafe(0) && r.path.integrity===100;
    p.pos.set(-697,.94,-44);p.vel.setScalar(0);p.grounded=true;
    press(b.interact);tick();i.clear();tick(97);
    const lift=p.pos.y>60 && r.lift.cooldown>0;
    r.path.integrity=2;r.path.attack='alarm';r.path.windup=.01;
    tick(6);
    const lost=p.dead && !r.path.intact && !g.won;
    restart();
    const m=r.machine,parts=r.hull.parts;
    const fresh=r.path.integrity===100 && r.onDeck && !p.dead && r.path.shelters===0 &&
      m.locks[2].box.parent===m.head && parts.every(({c})=>col.unbounded.filter(s=>s===c).length===1);
    let attacks=0,crosses=0,chain=0,span=0,wings=false,supported=false;
    const entering=p.pos.clone();
    for(let a=0;a<45&&!p.dead&&!g.won;a++){
      const t=r.target;
      if(!t){tick(22);continue}
      if(!p.run.opening)aim(t.nape.c);
      press(b.orbit);if(t.armor)press(b.reel);
      for(let j=0;j<295;j++){
        tick();
        if(!t.armor)i.keys.delete(b.reel);
        if(t.flying){
          span=Math.max(span,entering.distanceTo(t.nape.c));
          wings ||= m.kite.wings.every(q=>q.arm.visible&&q.wake.mesh.visible);
        }
        if(r.rubble.all.some(f=>f.settled&&col.unbounded.includes(f.solid)))supported=true;
        if(p.run.sweet&&!t.armor||j>14&&!p.run.target)break;
      }
      if(!p.run.sweet){
        i.clear();
        if(p.pos.y<60)press(b.interact);
        tick(12);i.clear();continue;
      }
      if(p.run.returning)crosses++;
      const hp=t.hp;
      i.mouse.l=i.mouse.lPressed=true;tick();i.clear();attacks++;
      until(()=>!t.alive||t.hp<hp,32);
      if(t.flying&&span===0)entering.copy(t.nape.c);
      chain=Math.max(chain,p.run.chain);
      tick(p.run.opening?13:17);
    }
    const delivered=g.won&&r.path.pins===3&&g.kills===3&&r.path.sheltered===0&&m.kneel===1;
    const rank=g.prefs.progress.chapterRanks.ch9;
    tick(368);
    const ending=g.story.phase==='post' && g.story.letters.end && g.story.letters.pilot.actor.root.visible;
    press('Space');tick(2);i.clear();
    const visible=!document.getElementById('win').classList.contains('hidden') && !g.cam.override;
    g.returnToMenu();
    const removed=!r.hull.active && !r.signals.group.visible && !m.root.visible &&
      parts.every(({c})=>!col.unbounded.includes(c)) &&
      r.rubble.all.every(f=>!col.unbounded.includes(f.solid)&&!f.root.visible);
    return {intro,ready,parry,safe,lift,lost,fresh,attacks,crosses,chain,span:span|0,wings,supported,delivered,rank,ending,visible,removed};
  }finally{
    Math.random=random;i.clear();g.returnToMenu();
    [g.prefs.introCutscene,g.prefs.difficulty,g.mode,g.arena,g.weather,g.chapterIdx,g.maxWave,g.playerClass,g.cam.fp]=old;
    g.world.applyAtmosphere(g.weather);
  }
})()`);
const bellOk=siege.intro && siege.ready && siege.lost && siege.fresh && siege.parry &&
  siege.safe && siege.lift && siege.attacks>=4 && siege.crosses>0 && siege.chain>1 &&
  siege.span>16 && siege.wings && siege.supported && siege.delivered && siege.rank==='S' &&
  siege.ending && siege.visible && siege.removed;
failed ||= !bellOk;
console.log((bellOk?'PASS':'FAIL')+' bellwalker',JSON.stringify(siege));

const interfaceCheck=await run(`(() => {
  const g=window.game, byId=id=>document.getElementById(id);
  const choose=language=>document.querySelector('[data-ui-language="'+language+'"]').click();
  const old=[g.mode,g.exercise,g.arena,g.prefs.language,g.prefs.subtitles];
  const keep=()=>JSON.stringify([g.prefs.progress,g.prefs.duelBests,g.prefs.binds,g.prefs.subtitles]);
  const progress=keep(),node=byId('openplay'),quick=byId('switch-language');
  try {
    choose('en');
    quick.click();
    const read=()=>JSON.parse(localStorage.getItem('wos-prefs-v2'));
    const welcome=document.documentElement.lang==='id' && quick.lang==='en'
      && node.textContent.trim()==='Main' && read().language==='id' && read().subtitles===old[4];
    g.exercise='duel';g.arena='airyard';
    __fresh('training',false);
    g.locked=false;g.syncPause();
    const r=g.engineers.trial;
    const before=()=>[r.time,g.player.pos.toArray(),g.cam.yaw,g.cam.pitch,r.foe.hp];
    const snapshot=JSON.stringify(before());
    const check=(name,word)=>byId('wave').textContent===name && byId('obj').textContent.includes(word);
    const initial=check('DUEL MAHKOTA','Tahan ');
    choose('en');
    const english=check('CROWN DUEL','Hold ') && byId('openplay')===node && node.textContent.trim()==='Play';
    choose('id');
    const back=check('DUEL MAHKOTA','Tahan ') && JSON.stringify(before())===snapshot &&
      keep()===progress && r===g.engineers.trial && g.prefs.subtitles===old[4] &&
      document.querySelector('[data-ui-language=id]').getAttribute('aria-pressed')==='true';
    return {welcome,initial,english,back};
  } finally {
    g.returnToMenu();[g.mode,g.exercise,g.arena]=old;choose(old[3]);
  }
})()`);
const langOK=Object.values(interfaceCheck).every(Boolean);
failed ||= !langOK;
console.log((langOK?'PASS':'FAIL')+' switch interface language',JSON.stringify(interfaceCheck));

// The cinematics share their actors between sessions. Exercise a real render
// before, during and after a dialogue close-up, including a skip and a motion
// override. Focus must never survive the transition back to flight.
const filmFocus = await run(`(()=>{
  const g=game, I=g.input;
  const old=[g.mode,g.arena,g.weather,g.chapterIdx,g.maxWave,g.prefs.cinemaFocus,g.prefs.comfort,g.quality];
  const sample=()=>{
    g.step(1/60); I.endFrame();g.post.render(g.elapsed);
    return g.post.air.uniforms.focus.value;
  };
  try {
    g.mode='campaign';g.arena='airyard';g.weather='dawn';g.chapterIdx=7;g.maxWave=3;
    g.prefs.cinemaFocus=true;g.prefs.comfort=false;
    g.setQuality(2,false);
    g.startSession(true,false);I.clear();g.locked=true;g.syncPause();
    const wide=sample()===0;
    const a=g.story.letters.pilot.actor;
    const frame=a.mouthMesh.geometry.attributes.position;
    const previous=frame.version;
    g.story.t=10.55;
    const close=sample();
    const face=a.gloves.length===2 && a.eyes.x>0 && frame.version>previous;
    g.prefs.comfort=true;
    const steady=sample()===0;
    g.prefs.comfort=false;g.prefs.cinemaFocus=false;
    const off=sample()===0;
    g.prefs.cinemaFocus=true;
    const restored=sample()>.5;
    I.keys.add('Space');I.edge.add('Space');
    const reset=sample()===0 && !g.story.active && g.started;
    return {wide,focus:close>.5 && close<3,face,steady,off,restored,reset};
  } finally {
    I.clear();g.returnToMenu();
    const q=old.pop();
    [g.mode,g.arena,g.weather,g.chapterIdx,g.maxWave,g.prefs.cinemaFocus,g.prefs.comfort]=old;
    g.setQuality(q,false);
  }
})()`);
const focusOK = Object.values(filmFocus).every(Boolean);
failed ||= !focusOK;
console.log((focusOK?'PASS':'FAIL')+' dialogue focus, hands and skip', JSON.stringify(filmFocus));

const spires = await run(`(() => {
 const g=game,p=g.player,a=g.shifters,I=g.input,B=g.prefs.binds,old=[g.mode,g.arena,g.exercise,g.weather,p.hookMode];
 const step=(n)=>{for(let j=0;j<n;j++){g.step(1/60);I.endFrame()}};
 const key=(k)=>{I.keys.add(B[k]);I.edge.add(B[k])};
 const duel=arena=>{
   g.exercise='duel';g.arena=arena;g.weather='dusk';I.clear();__fresh('training',true);
   const r=g.engineers.trial,t=r.foe;
   t.awaitDuel=false;r.started=true;
   t.cooldown=t.throwCD=t.lungeCD=t.specialCD=60;
   step(12);return t;
 };
 try {
  const t=duel('aqueduct');
  // Offset the approach from the caster's fan. The neighbouring spike
  // can otherwise intercept the central grapple during its rise.
  const bearing=.55;
  p.hookMode='focus';g.cam.yaw=bearing;g.cam.pitch=.45;step(12);
  const target=p.pos.clone();
  target.x+=14*Math.sin(bearing);target.z+=14*Math.cos(bearing);
  a.castWarhammerSpikes(t,target);
  step(37);
  const spire=a.spikes[0],{mesh,mark}=spire.slot;
  const warning=mark.visible&&!mesh.visible&&t.handPos(1,new THREE.Vector3()).y>t.height;
  step(49);
  const picture=__frames(1);
  const solid=mesh.visible&&p.aim?.surface==='crystal'&&picture.minAvg>.01;
  key('hookL');key('reel');step(26);
  const h=p.hooks[0];
  const ascent=h.state==='attached'&&h.joint===mesh&&p.pos.y>4;
  const at=mesh.position.clone();at.y+=spire.height-.3;
  a.forge.blast(at);I.clear();step(14);
  const detached=!h.joint&&!mesh.visible&&!g.world.col.statics.includes(spire.hull);
  const {pose,film}=g.replay;
  pose.save();
  const seek=at=>{const {left,right,t}=film.seek(at);pose.apply(left,right,t)};
  seek(.74);const before=mark.visible&&!mesh.visible;
  seek(1.97);const after=!mark.visible&&mesh.visible;
  seek(film.end);const shards=g.vfx.fragments.ice.mesh.count>0;
  pose.restore();
  const rewind=before&&after&&shards&&!mesh.visible&&!mark.visible;
  // A second, collinear pair tests that the nearer physical spire
  // intercepts the wire when both crystals overlap in screen space.
  const pair=duel('aqueduct');
  p.hookMode='focus';g.cam.yaw=0;g.cam.pitch=.55;step(12);
  const front=p.pos.clone();front.z+=11;
  const back=p.pos.clone();back.z+=19;
  a.castWarhammerSpikes(pair,back);
  const close=a.spikes[1];
  close.pos.copy(front).setY(0);
  close.slot.mesh.position.copy(close.pos);
  step(98);
  const intercepted=p.aim?.collider===close.hull;
  key('hookL');key('reel');step(16);
  const blocked=intercepted&&p.hooks[0].joint===close.slot.mesh&&p.hooks[0].state==='attached';
  I.clear();
  const siege=duel('forest');
  a.castBeastBarrage(siege,p.pos);
  step(105);
  const rocks=g.boulders.length===4&&g.boulders.every(b=>b.source===siege);
  const cut=duel('aqueduct');
  cut.specialCD=0;step(37);
  const cast=cut.state==='invoke'&&a.casts.length===1;
  cut.hit('arm',125,cut.handPos(1,new THREE.Vector3()),new THREE.Vector3(0,0,1),1);step(36);
  const interrupted=cast&&!a.casts.length&&!a.spikes.length&&cut.state==='kneel';
  const forge=duel('aqueduct');
  forge.specialCD=0;step(59);
  key('boost');key('right');step(8);I.clear();step(29);
  const dodge=a.spikes[0]?.evaded===true&&p.hp===100;
  return {warning,solid,ascent,blocked,detached,rewind,rocks,interrupted,dodge};
 }finally{
  g.returnToMenu();I.clear();
  [g.mode,g.arena,g.exercise,g.weather,p.hookMode]=old;
 }
})()`);
const spiresOK = Object.values(spires).every(Boolean);
failed ||= !spiresOK;
console.log((spiresOK?'PASS':'FAIL')+' interrupt, reel, evade and rewind',JSON.stringify(spires));

const formation = await run(`(() => {
 const g=window.game,p=g.player,I=g.input,e=g.engineers;
 const old=[g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.prefs.difficulty,g.prefs.autoCycle];
 const choose=d=>document.querySelector('[data-difficulty="'+d+'"]').click();
 const tick=n=>{for(let i=0;i<n;i++){g.step(1/60);I.endFrame()}};
 try{
   g.returnToMenu();g.mode='campaign';g.chapterIdx=0;g.maxWave=3;g.arena='town';g.weather='dusk';
   document.getElementById('openplay').click();
   const sizes=[];
   for(const level of ['veteran','cadet','scout']){
     choose(level);
     __fresh('campaign',false);g.spawnWave();
     sizes.push(g.spawnQueue.length);
     g.returnToMenu();
   }
   const levels=sizes.join()==='7,3,4';
   __fresh('campaign',false);tick(24);
   const start=p.pos.z>53 && p.pos.y>20 && p.hp===100;
   g.waveT=0;tick(5);
   const first=g.titans[0];
   const d=first.root.position.distanceTo(p.pos);
   const road=d>55 && d<175 && g.titans.length===2 &&
     first.root.position.distanceTo(e.convoyPos)>130;
   g.chapterIdx=5;g.arena='aqueduct';g.weather='dawn';
   const reached=[];
   for(const fp of [false,true]){
     __fresh('campaign',fp);g.wave=e.signals.wave=1;
     const target=e.signals.goal;
     p.pos.copy(target).add(new THREE.Vector3(7,-21,0));
     p.vel.setScalar(0);g.cam.target.copy(p.pos);g.cam.yaw=-Math.PI/2;g.cam.pitch=1.25;tick(5);
     const seen=p.cand.some(c=>!!c.eye) && !document.getElementById('line-cue').classList.contains('hidden');
     for(const k of ['hookL','hookR','forward','reel']){
       const key=g.prefs.binds[k];I.keys.add(key);I.edge.add(key);
     }
     let latched=false;
     for(let t=0;t<170&&!e.signals.lit;t++){tick(1);latched ||= p.hooks.some(h=>h.state==='attached'&&h.eye)}
     I.clear();
     reached.push(!!(seen && latched && e.signals.lit===1 && p.pos.y>=target.y-6 && p.hp>0));
   }
   return {levels,start,road,third:reached[0],first:reached[1]};
 }finally{
   g.returnToMenu();
   [g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.prefs.difficulty,g.prefs.autoCycle]=old;
   choose(old[6]);
   g.world.applyAtmosphere(g.weather);
 }
})()`);
const paceOK = Object.values(formation).every(Boolean);
failed ||= !paceOK;
console.log((paceOK?'PASS':'FAIL')+' campaign formations and rooftop hooks',JSON.stringify(formation));

// Step through second-phase entry for every objective and restart twice.
// A prior wipe and the return to the menu must not become new reward events.
const resuming = await run(`(() => {
 const g=game, p=g.player, e=g.engineers, I=g.input;
 const old=[g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.playerClass];
 const before=structuredClone(g.prefs), go=id=>!document.getElementById(id).classList.contains('hidden');
 const tick=n=>{for(let j=0;j<n;j++){g.step(1/60);I.endFrame()}};
 const passes=[];
 try {
   for(let ch=0;ch<9;ch++){
     g.arena=['town','town','forest','ramparts','town','aqueduct','airyard','airyard','spire'][ch];
     g.chapterIdx=ch;g.maxWave=[3,4,4,4,5,3,3,3,3][ch];g.weather='dawn';
     g.playerClass=ch%2?'gunslinger':'balanced';
     __fresh('campaign',false);
     const oldCount=g.prefs.progress.totalKills;
     if(g.checkpoint||go('pcheckpoint')||go('regroup'))return {stale:ch};
     g.wave=1;g.kills=5;p.pistols.maxAmmo=16;p.pistols.ammo=11;p.mods.gasSaver=.75;
     const r=e.dispatch;
     if(r){
       for(const t of g.titans)t.dispose();
       g.titans=[];
       if(r.bellMode){
          r.path.clear();r.path.pins=1;r.path.age=12.63;
          r.path.integrity=85;r.target=null;r.restore();
       }else if(r.railMode){
          r.runners=[];r.path.signal();r.path.distance=r.path.leg.marker;
          r.signals.posts[0].travel=1;r.track.place(r.path.distance);
       }else{ r.kites=[];r.path.step(55);r.ship.place(r.path.origin); }
       if(!r.bellMode)r.path.hit(15);
       r.path.saved=2;
     }else{
       e.convoyHP=80;e.convoyPos.z=207;
       if(e.winches)e.winches.posts[1].travel=1;
       if(e.batteries)e.batteries.posts[0].hp=0;
       if(e.rescue)e.rescue.wave=e.rescue.delivered=1;
       if(e.signals)e.signals.wave=e.signals.lit=1;
     }
     g.spawnWave();
     const types=g.spawnQueue.join('/');
     if(g.checkpoint?.phase!==2||!go('regroup')||!go('pcheckpoint'))return {absent:ch};
     tick(6);p.pistols.ammo=1;p.mods.gasSaver=.11;g.kills=7;
     g.player.die('swat');
     g.restart(g.checkpoint);g.locked=true;g.syncPause();
     const alive=p.hp===100&&!p.dead&&g.stats.restarts===1&&g.kills===5&&g.wave===2;
     const same=p.mods.gasSaver===.75&&p.pistols.ammo===11&&p.pistols.maxAmmo===16&&types===g.spawnQueue.join('/');
     const link=!!(r?r.path.integrity===85&&r.path.saved===2&&r.path.phase===2&&r.onDeck&&r.target&&
       (!r.bellMode||r.path.pins===1&&r.machine.fallen[0]===1&&r.target.index===1&&r.path.age===12.63)&&
       (!r.railMode||r.path.signals===1&&r.signals.posts[0].travel===1&&r.path.distance===227)
       :e.convoyHP===80&&e.convoyPos.z===207&&(!e.winches||e.winches.count===1)&&
       (!e.signals||e.signals.goal===e.signals.points[1])&&(!e.rescue||e.rescue.goal===e.rescue.sites[1].point)&&
       (!e.batteries||e.batteries.posts[0].wreck.visible));
     tick(26);
     const safe=p.hp===100&&g.titans.some(t=>t.alive);
     g.kills++;g.restart(g.checkpoint);g.locked=true;g.syncPause();g.recordScore();
     const saved=g.stats.restarts===2&&g.prefs.progress.totalKills===oldCount+8;
     if(!alive||!same||!link||!safe||!saved)return {ch,alive,same,link,safe,saved};
     passes.push(ch+1);
   }
   g.returnToMenu();
   return {passes,clean:!g.checkpoint&&!go('regroup')&&!go('pcheckpoint')};
 } finally {
   g.returnToMenu();
   Object.assign(g.prefs,before);
   [g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.playerClass]=old;
   g.applyPrefs(false);g.world.applyAtmosphere(g.weather);
 }
})()`);
const resumed=resuming.clean&&resuming.passes?.length===9;
failed ||= !resumed;
console.log((resumed?'PASS':'FAIL')+' checkpoint restores',JSON.stringify(resuming));

// Drive the actual overlays with a gamepad in slot two. Deliberately hold
// confirm, purchase and pause across mode changes to catch leaked edges.
const pilot = await run(`(() => {
 const g=game, input=g.input, find=(q)=>document.querySelector(q);
 const before=structuredClone(g.prefs), old=[g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.playerClass];
 const oldPads=Object.getOwnPropertyDescriptor(navigator,'getGamepads');
 const pad={mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
 const hold=(...bits)=>pad.buttons.forEach((a,i)=>a.value=+(a.pressed=bits.includes(i)));
 const tick=(n=1)=>{for(let i=0;i<n;i++){
   g.menuInput(1/60);
   if(g.locked||g.story.active)g.step(1/60);
   input.endFrame();
 }};
 const press=(bit)=>{hold(bit);tick();hold();tick(2)};
 const test={};
 try {
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[null,null,pad]});
   g.mode='campaign';g.chapterIdx=0;g.prefs.introCutscene=true;
   g.prefs.progress.chaptersCleared=[];g.prefs.progress.unlockAll=false;
   g.returnToMenu();
   find('#openplay').click();tick(2);
   find('[data-chapter=ch2]').focus();
   const key=(key)=>window.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}));
   key('Enter');
   test.tab=!!(find('#start').disabled && !g.started && !g.story.active);
   press(0);
   test.locked=!!(!g.locked && g.chapterIdx===0 && find('#start').disabled);
   press(12);press(12);
   test.IX=g.chapterIdx===8&&!find('#start').disabled;
   press(5);press(5);
   test.training=g.mode==='training';
   press(4);press(4);
   test.restore=g.mode==='campaign'&&g.chapterIdx===8&&g.arena==='spire';
   hold(0);tick(36);
   test.intro=g.locked&&g.story.active&&!input.action('reel');
   hold();tick();press(8);
   test.skip=g.locked&&g.started&&!g.story.active;
   if(!test.skip)return test;
   g.offerUpgrades();
   hold(13);tick(5);
   test.purchase=!g.pendingUpgrades&&!input.action('spear');
   hold();tick();
   press(8);test.map=g.atlas.open&&!g.locked;
   pad.axes[2]=.72;tick(14);pad.axes[2]=0;press(2);
   test.waypoint=!!g.atlas.target&&find('#hl').textContent==='LT';
   press(3);test.clear=!g.atlas.target;
   press(1);press(9);
   test.resume=g.locked;
   key('Escape');tick(2);
   test.pause=!g.locked&&!find('#paused').classList.contains('hidden');
   press(9);tick(2);
   pad.axes[0]=.48;tick();
   test.walk=g.locked&&input.move.x>0&&input.move.x<.6;
   pad.connected=false;tick();
   test.disconnect=!g.locked&&!input.move.x&&!input.usingPad&&input.padActions.size===0&&find('#hl').textContent!=='LT';
   pad.connected=true;tick(3);
   find('#psettings').click();find('[data-tab=gameplay]').click();
   find('[data-tab=gameplay]').focus();tick(3);
   for(let i=0;i<5;i++)press(13);
   test.slider=document.activeElement.id==='rumble';
   input.controllerClick=true;
   try { find('#closesettings').click(); } finally { input.controllerClick=false; }
   return test;
 } finally {
   if(oldPads)Object.defineProperty(navigator,'getGamepads',oldPads);
   else delete navigator.getGamepads;
   find('#closedeploy').click();g.returnToMenu();
   Object.assign(g.prefs,before);
   [g.mode,g.arena,g.chapterIdx,g.maxWave,g.weather,g.cam.fp,g.playerClass]=old;
   g.applyPrefs(false);g.world.applyAtmosphere(g.weather);
   g.menuInput(1/60);
 }
})()`);
const pilotReady=Object.keys(pilot).length===16 && Object.values(pilot).every(Boolean);
failed ||= !pilotReady;
console.log((pilotReady?'PASS':'FAIL')+' pilot controls',JSON.stringify(pilot));

if (shotDir) {
  await run(`(() => { const g = window.game; g.mode = 'campaign'; g.returnToMenu(); g.step(1/60); g.post.render(g.elapsed); })()`);
  await snap('title');
  await run(`(() => { document.getElementById('opencust').click(); const g = window.game; for (let i = 0; i < 20; i++) g.step(1/60); g.post.render(g.elapsed); })()`);
  await snap('wardrobe-full');
  await run(`(() => { document.getElementById('cust-face').click(); const g = window.game; for (let i = 0; i < 25; i++) g.step(1/60); g.post.render(g.elapsed); })()`);
  await snap('wardrobe-face');
  await run(`(() => { document.getElementById('closecust').click(); document.getElementById('openplay').click(); })()`);
  await snap('deploy-campaign');
  await run(`(() => { document.querySelector('#modes button[data-mode="endless"]').click(); })()`);
  await snap('deploy-endless');
  await run(`(async () => {
    const g=game;
    document.querySelector('#modes button[data-mode="training"]').click();
    await g.drill.start(false);
    g.drill.frame(.01);
  })()`);
  await snap('marksman-trial');
  await run(`game.drill.exit()`);
  await run(`document.querySelector('[data-exercise=duel]').click()`);
  await snap('crown-duel-menu');
  await run(`document.querySelector('[data-exercise=nape]').click()`);
  await snap('nape-run-menu');
  await run(`(() => {
    const g=game; g.arena='town'; __fresh('training',true);
    for (let i=0;i<30;i++)g.step(1/60);
    g.input.keys.add(g.prefs.binds.orbit);
    for (let i=0;i<180&&!g.player.run.sweet;i++){g.step(1/60);g.input.endFrame()}
    g.post.render(g.elapsed);
  })()`);
  await snap('orbit');
  await run(`(() => {
    const g=game;
    g.input.mouse.lPressed=true;
    g.step(1/60);
    g.input.clear();g.cam.fp=false;
    for(let i=0;i<28;i++)g.step(1/60);
    g.post.render(g.elapsed);
  })()`);
  await snap('follow-through');
  await run(`game.exercise='flight';game.returnToMenu();document.getElementById('openplay').click()`);
  await run(`(() => { document.getElementById('closedeploy').click(); document.getElementById('openstory').click(); })()`);
  await snap('storybook');
  await run(`(() => { document.getElementById('closestory').click(); document.getElementById('openmp').click(); })()`);
  await snap('multiplayer');
  await run(`(() => { document.getElementById('closemp').click(); document.getElementById('opensettings').click(); document.querySelector('#settings-tabs button[data-tab="controls"]').click(); })()`);
  await snap('settings-controls');
  await run(`(() => { document.getElementById('closesettings').click(); const g = window.game; g.arena = 'forest'; g.weather = 'moon'; g.world.applyAtmosphere('moon'); __fresh('endless', true); for (let i = 0; i < 12; i++) g.step(1/60); g.post.render(g.elapsed); })()`);
  await snap('arena-forest-moon');
  await run(`(() => { const g = window.game; g.arena = 'town'; g.weather = 'dusk'; g.world.applyAtmosphere('dusk'); })()`);
  await run(`(() => {
    const g = window.game; __fresh('campaign', true);
    const t = __titan('normal', 40, 14); t.root.position.x = -8; t.grabSide = 1; t.setState('swipe'); t.stateT = 0.35;
    const b = __titan('tank', 70, 18); b.root.position.x = 30; b.setState('throw'); b.stateT = 0.6;
    g.player.pos.set(0, 9, 22); g.cam.yaw = 0; g.cam.pitch = 0.05;
    g.hud.killFeed('YOU','Sprinter 9m');
    g.hud.killFeed('Sgt. Mira','Standard 13m');
    g.hud.damageFrom(new THREE.Vector3(-20, 9, 22));
    for (let i = 0; i < 4; i++) { g.step(1/60); g.input.endFrame(); }
    g.post.render(g.elapsed);
  })()`);
  await snap('hud-threats');
  await run(`(() => {
    const g = window.game; __fresh('campaign', true);
    const h = g.world.houses.find(x => Math.hypot(x.x, x.z - 40) < 65 && !x.dead);
    if (h) {
      g.player.pos.set(h.x, 14, h.z - 28);
      g.cam.yaw = Math.atan2(h.x - g.player.pos.x, h.z - g.player.pos.z);
      g.cam.pitch = -0.15;
      g.world.collapseHouse(h, new THREE.Vector3(h.x, 4, h.z - 6), new THREE.Vector3(0, 0.2, 1));
      for (let i = 0; i < 24; i++) { g.step(1/60); g.input.endFrame(); }
      g.post.render(g.elapsed);
    }
  })()`);
  await snap('collapse');
  await run(`(() => { const g = window.game; g.locked = false; g.syncPause(); })()`);
  await snap('paused');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1024, height: 640, deviceScaleFactor: 1, mobile: false });
  await run(`(() => { const g = window.game; __fresh('campaign', true); const t = __titan('normal', 40, 14); t.root.position.x = -8; g.player.pos.set(0, 9, 22); g.cam.yaw = 0; g.cam.pitch = 0.05; g.hud.killFeed('YOU','Sprinter 9m'); dispatchEvent(new Event('resize')); for (let i = 0; i < 3; i++) g.step(1/60); g.post.render(g.elapsed); })()`);
  await sleep(240);
  await snap('hud-small');
  await run(`(() => { const g = window.game; g.returnToMenu(); g.step(1/60); g.post.render(g.elapsed); })()`);
  await snap('title-small');
}

console.log(`page errors: ${pageErrors.length ? pageErrors.join(' | ') : 'none'}`);
shutdown(failed || pageErrors.length ? 1 : 0);
