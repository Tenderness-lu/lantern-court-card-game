// Every sound is synthesised on the spot: short oscillator plucks for cards,
// a soft thud for hits, a little arpeggio for the end of a duel. No files.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() { muted = !muted; return muted; },
  unlock() { ensure(); },
  pick() { tone(660, 0.07, 'triangle', 0.05); },
  play() { tone(392, 0.12, 'triangle', 0.09, 587); noise(0.08, 0.03); },
  spell() { tone(880, 0.22, 'sine', 0.08, 1320); tone(1174, 0.18, 'sine', 0.05, 1568, 0.06); },
  attack() { noise(0.14, 0.12); tone(160, 0.16, 'square', 0.05, 80); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.06, 110); },
  heal() { tone(523, 0.2, 'sine', 0.06, 784); },
  die() { tone(330, 0.3, 'triangle', 0.08, 82); noise(0.2, 0.05, 0.03); },
  chain() { tone(784, 0.1, 'triangle', 0.07); tone(1046, 0.14, 'triangle', 0.07, null, 0.07); },
  turn() { tone(494, 0.1, 'triangle', 0.05, 659); },
  error() { tone(196, 0.12, 'square', 0.04, 147); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.38, 'triangle', 0.08, null, i * 0.16)); },
};
