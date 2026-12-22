// All sound is synthesised with WebAudio — no audio files, no network.
// A puttering engine follows the player's speed, drift tyres squeal, and
// short jingles mark pickups, boosts, hits, laps and the finish fanfare.
export function makeAudio() {
  let ctx = null, master = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engine.connect(filter).connect(engineGain).connect(master);
    engine.start();
    return true;
  }
  function tone(freq, dur, type = 'sine', gain = 0.22, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    engine(speedRatio, drifting, racing) {
      if (!ctx) return;
      const target = racing ? 0.035 + speedRatio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(muted ? 0 : target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(62 + speedRatio * 168 + (drifting ? 26 : 0), ctx.currentTime, 0.06);
    },
    pickup() { tone(880, 0.12, 'sine', 0.2, 1320); },
    itemReady() { tone(660, 0.1, 'triangle', 0.24); tone(990, 0.16, 'triangle', 0.24, null, 0.09); },
    boost() { tone(220, 0.42, 'sawtooth', 0.16, 880); },
    hit() { tone(320, 0.35, 'square', 0.2, 70); },
    shield() { tone(520, 0.25, 'sine', 0.22, 780); },
    count(final) { tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'square', 0.2); },
    lap() { tone(784, 0.14, 'triangle', 0.24); tone(1046, 0.22, 'triangle', 0.24, null, 0.12); },
    fanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, 0.34, 'triangle', 0.26, null, i * 0.16));
    },
  };
}
