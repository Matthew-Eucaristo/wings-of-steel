// Short envelopes for dual-motor pads. Coalesce impacts per displayed frame:
// two cable latches must never interrupt a decisive hit in the same step.
const cues = {
  latch: [42, 0.05, 0.29, 1],
  evade: [94, 0.17, 0.52, 2],
  scrape: [74, 0.12, 0.41, 2],
  cut: [93, 0.38, 0.64, 3],
  stagger: [130, 0.65, 0.32, 4],
  parry: [104, 0.28, 0.98, 5],
  finish: [154, 0.83, 0.78, 6],
} as const;
type Cue = keyof typeof cues;
type Actuator = {
  playEffect?: (name: string, params: GamepadEffectParameters) => Promise<unknown>;
  reset?: () => Promise<unknown>;
};

export class Haptics {
  queued: Cue | null = null;
  until = 0;
  priority = 0;
  last: Actuator | null = null;
  request(cue: Cue) {
    if (!this.queued || cues[cue][3] > cues[this.queued][3]) this.queued = cue;
  }
  flush(motor: Actuator | null, now: number, gain: number) {
    const cue = this.queued;
    this.queued = null;
    if (!cue || !motor?.playEffect || !Number.isFinite(gain) || gain <= 0) return;
    const [duration, strong, weak, priority] = cues[cue];
    if (motor === this.last && now < this.until && priority <= this.priority) return;
    this.last = motor;
    this.priority = priority;
    this.until = now + duration * 0.8;
    const level = Math.min(gain, 1);
    try {
      motor
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          strongMagnitude: strong * level,
          weakMagnitude: weak * level,
        })
        ?.catch(() => {});
    } catch {
      // The device may disconnect between the HID sample and presentation.
    }
  }
  stop() {
    this.queued = null;
    if (!this.last) return;
    try {
      this.last.reset?.()?.catch(() => {});
    } catch {}
    this.last = null;
    this.priority = this.until = 0;
  }
}
