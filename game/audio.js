// Tiny synthesized sound: no audio files, everything is an oscillator
// shaped into a beep, a pickup chirp or a soft engine hum.
let ctx = null;
let engine = null;
let engineGain = null;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engine = ctx.createOscillator();
  engine.type = "sawtooth";
  engine.frequency.value = 70;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(filter).connect(engineGain).connect(ctx.destination);
  engine.start();
}

export function setEngine(speedRatio, racing) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(65 + speedRatio * 165, t, 0.08);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedRatio * 0.03 : 0, t, 0.12);
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function beep(final) {
  tone(final ? 880 : 440, final ? 0.55 : 0.22, "square", 0.09);
}
export function pickupSound() {
  tone(660, 0.12, "triangle", 0.14);
  tone(990, 0.18, "triangle", 0.14, null, 0.09);
}
export function boostSound() {
  tone(240, 0.5, "sawtooth", 0.08, 920);
}
export function spinSound() {
  tone(720, 0.55, "triangle", 0.13, 140);
}
export function bumpSound() {
  tone(120, 0.16, "square", 0.1, 70);
}
export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, "triangle", 0.15, null, i * 0.16));
}
