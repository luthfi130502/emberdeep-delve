// Tiny synthesized sound effects and a low dungeon drone. No audio files.
let ctx = null;
let droneStarted = false;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function noiseBurst(dur, gain, filterFreq) {
  const ac = ensureCtx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

export const sfx = {
  swing() { noiseBurst(0.12, 0.10, 2400); },
  hit() { tone(160, 0.10, 'square', 0.08, 70); noiseBurst(0.08, 0.10, 900); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.10, 90); },
  die() { tone(320, 0.35, 'triangle', 0.10, 40); },
  coin() { tone(1320, 0.09, 'sine', 0.07); setTimeout(() => tone(1760, 0.12, 'sine', 0.06), 55); },
  potion() { tone(520, 0.22, 'sine', 0.08, 880); },
  fireball() { noiseBurst(0.28, 0.12, 1400); tone(300, 0.25, 'sawtooth', 0.05, 90); },
  explosion() { noiseBurst(0.45, 0.22, 500); tone(90, 0.4, 'sine', 0.16, 35); },
  chest() { tone(660, 0.12, 'triangle', 0.09); setTimeout(() => tone(990, 0.2, 'triangle', 0.09), 90); },
  levelUp() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.09), i * 95)); },
  stairs() { tone(392, 0.3, 'sine', 0.09, 196); },
  unlock() { tone(880, 0.1, 'square', 0.05); setTimeout(() => tone(587, 0.16, 'square', 0.05), 80); },
};

export function startDrone() {
  const ac = ensureCtx();
  if (!ac || droneStarted) return;
  droneStarted = true;
  const g = ac.createGain();
  g.gain.value = 0.028;
  g.connect(ac.destination);
  for (const freq of [55, 55.7, 110.4]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start();
  }
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 0.012;
  lfo.connect(lfoGain).connect(g.gain);
  lfo.start();
}
