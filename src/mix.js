// Second-in and bar length measured against each orchestral master.
const bars = {
  pursuit: [10.675, 40],
  vigil: [22.5, 30],
  carillon: [11.75, 64],
  venery: [39.475, 32],
  eaves: [20.08, 40],
  foundry: [19.94, 64],
  avenue: [17.425, 57.54],
  sundial: [26.7, 64 * (120 / 108)],
};
// Crossfade the matching bars so the opening fanfare is only heard once.
export function wrapLoop(id, buffer, limit=Infinity) {
  const n = Math.min(buffer.length, Math.round(limit*buffer.sampleRate));
  const step = buffer.sampleRate;
  const [lead, span] = bars[id] ?? [0, 0];
  const cyclic = lead > 0 && n >= Math.round(step * (lead + span));
  const start = cyclic ? Math.round(step * lead) : 0;
  const end = cyclic ? start + Math.round(step * span) : n;
  const fade = Math.min(Math.floor((end - start) * 0.24), Math.round(step * (cyclic ? 0.42 : 0.5)));
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < fade; i++) {
      const t = i / Math.max(fade - 1, 1);
      const a = t * Math.PI * 0.5;
      const j = end - fade + i;
      // The orchestral bars share a strong transient. Keep their sum flat.
      data[j] = cyclic
        ? data[j] * (1 - t) + data[start - fade + i] * t
        : data[j] * Math.cos(a) + data[i] * Math.sin(a);
    }
  }
  return { start: (cyclic ? start : fade) / step, end: end / step };
}

const strikes = { stone: [0.133, 0.915, 1.759], wood: [3.239, 4.062, 4.873], grass: [6.556, 7.312, 8.084] };
export function bootCue(surface, index) {
  const material = surface === 'roof' || surface === 'wood' ? 'wood' : surface === 'grass' ? 'grass' : 'stone';
  const offset = strikes[material][index % 3];
  return { material, offset, volume: material === 'stone' ? 0.26 : material === 'wood' ? 0.55 : 0.82 };
}

export function encounterMix(game, active) {
  if (!active || game.net.active || game.won || game.player.dead) return false;
  if (game.mode === 'training') {
    const c = game.engineers?.trial;
    return c?.kind === 'duel' && c.started && !c.finished;
  }
  return game.titans.some((t) => t.alive && t.isBoss);
}

// Duck the continuous flight bed before the individual impact or speech cues.
// The return value is relative to the user's effects level.
export function flightBed(inFlight, speed, speaking, impact, gas, reel, charge) {
  const rush = Math.min(1, Math.max(0, (speed - 4) / 48));
  const focus = !inFlight ? 0 : impact ? 0.16 : speaking ? 0.48 : 1;
  return {
    wind: (0.013 + rush * 0.095) * focus,
    gas: gas ? 0.053 * focus : 0,
    jet: gas ? (0.175 + rush * 0.093) * focus : 0,
    reel: reel ? 0.063 * focus : 0,
    spin: charge > 0.05 ? charge * 0.115 * focus : 0,
  };
}

// Keep the distant engine directional. The wheels beneath the pilot have
// a separate speed-controlled sound bed in the railway chapter.
export function railMix(game, active, into) {
  const origin = active && game.arena === 'airyard' && game.world.airyard?.line.soundOrigin;
  into.gain = into.pan = 0;
  if (!origin) return into;
  const eye = game.cam.camera.position;
  const d = eye.distanceTo(origin);
  const gain = Math.max(0, 1 - d / 486);
  const x = origin.x - eye.x,
    z = origin.z - eye.z;
  const right = game.cam.right;
  into.gain = gain * gain * 0.92;
  into.pan = (0.8 * (x * right.x + z * right.z)) / Math.max(1, d);
  return into;
}
