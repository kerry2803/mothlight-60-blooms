// Procedural WebAudio: wing hum, pollination chimes that climb with the
// chain, lantern crackle when the light has you. No files, no network.
let ctx = null, master = null, hum = null, humGain = null, muted = false;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 68;
    humGain = ctx.createGain(); humGain.gain.value = 0.0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 13;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain); lfoGain.connect(humGain.gain);
    hum.connect(humGain); humGain.connect(master);
    hum.start(); lfo.start();
  } catch (e) { ctx = null; }
}

export function setHum(speed, danger) {
  if (!ctx || muted) return;
  hum.frequency.setTargetAtTime(58 + speed * 2.4 + danger * 30, ctx.currentTime, 0.1);
  humGain.gain.setTargetAtTime(0.02 + speed * 0.0012, ctx.currentTime, 0.1);
}

function tone(freq, dur, type, vol, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

// Each link in the chain chimes one step higher: you hear the combo grow.
export function chime(chain) {
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];
  tone(scale[Math.min(chain, scale.length - 1)], 0.5, 'sine', 0.16);
  tone(scale[Math.min(chain, scale.length - 1)] * 2, 0.3, 'sine', 0.05, 0.03);
}
export function pickup() { tone(392, 0.35, 'sine', 0.1); tone(587.33, 0.4, 'sine', 0.08, 0.07); }
export function wilt() { tone(330, 0.5, 'sine', 0.1); tone(246.9, 0.7, 'sine', 0.1, 0.14); }
export function crackle() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const buf = ctx.createBuffer(1, 900, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600;
  const g = ctx.createGain(); g.gain.value = 0.12;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}
export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.7, 'triangle', 0.14, i * 0.13));
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
