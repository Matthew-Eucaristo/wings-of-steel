// A 30 second repeat occurs across the second phrase of the encounter cue.
// Crossfade the matching bars so the opening fanfare is only heard once.
export function wrapLoop(id, buffer) {
  const n = buffer.length;
  const step = buffer.sampleRate;
  const cyclic = id === 'vigil' && n > 53 * step;
  const start = cyclic ? Math.round(step * 22.5) : 0;
  const end = cyclic ? start + Math.round(step * 30) : n;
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
