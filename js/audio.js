/* Música y efectos de sonido sintetizados con Web Audio (sin archivos) */
(function () {
'use strict';
const G = window.G;
const AU = (G.audio = { ctx: null, ready: false, musicVol: 0.55, sfxVol: 0.85, song: null });
let ctx = null;

function makeNoise(sec, pink) {
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (!pink) { d[i] = w; continue; }
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return buf;
}
function makeIR(sec) {
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return buf;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

AU.init = function () {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  try { ctx = AU.ctx = new C(); } catch (e) { return; }
  AU.master = ctx.createGain(); AU.master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  AU.master.connect(comp); comp.connect(ctx.destination);
  AU.music = ctx.createGain(); AU.music.connect(AU.master);
  AU.sfx = ctx.createGain(); AU.sfx.connect(AU.master);
  AU.rev = ctx.createConvolver(); AU.rev.buffer = makeIR(2.4);
  AU.revSend = ctx.createGain(); AU.revSend.gain.value = 0.3;
  AU.revSend.connect(AU.rev); AU.rev.connect(AU.sfx);
  // Delay para la música
  AU.dly = ctx.createDelay(1); AU.dlyFb = ctx.createGain(); AU.dlyOut = ctx.createGain();
  AU.dlyFb.gain.value = 0.32; AU.dlyOut.gain.value = 0.28;
  AU.dly.connect(AU.dlyFb); AU.dlyFb.connect(AU.dly); AU.dly.connect(AU.dlyOut); AU.dlyOut.connect(AU.music);
  AU.noise = makeNoise(2, false);
  AU.pink = makeNoise(5, true);
  AU.setVolumes(AU.musicVol, AU.sfxVol);
  startCrowd();
  setInterval(tick, 25);
  AU.ready = true;
  if (AU.pendingSong) AU.playSong(AU.pendingSong);
};

AU.setVolumes = function (m, s) {
  AU.musicVol = m; AU.sfxVol = s;
  if (!ctx) return;
  AU.music.gain.setTargetAtTime(m * 0.42, ctx.currentTime, 0.1);
  AU.sfx.gain.setTargetAtTime(s, ctx.currentTime, 0.05);
};

/* ---------------- Instrumentos ---------------- */
function env(g, t, a, peak, d, sus, rel, end) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus), t + a + d);
  if (end) { g.gain.setValueAtTime(Math.max(0.0001, sus), end); g.gain.exponentialRampToValueAtTime(0.0001, end + rel); }
}
function noiseSrc(t, dur, buf) {
  const s = ctx.createBufferSource();
  s.buffer = buf || AU.noise;
  s.start(t, Math.random() * 1.2, dur + 0.05);
  return s;
}
function kick(t, v, dest) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
  o.connect(g); g.connect(dest || AU.music); o.start(t); o.stop(t + 0.4);
  const c = noiseSrc(t, 0.02), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
  cf.type = 'highpass'; cf.frequency.value = 3000; cg.gain.setValueAtTime(v * 0.25, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
  c.connect(cf); cf.connect(cg); cg.connect(dest || AU.music);
}
function snare(t, v) {
  const n = noiseSrc(t, 0.22), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  n.connect(f); f.connect(g); g.connect(AU.music);
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
  og.gain.setValueAtTime(v * 0.6, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(og); og.connect(AU.music); o.start(t); o.stop(t + 0.12);
}
function clap(t, v) {
  for (let i = 0; i < 3; i++) {
    const tt = t + i * 0.011;
    const n = noiseSrc(tt, 0.12), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.2;
    g.gain.setValueAtTime(v * (i === 2 ? 1 : 0.6), tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + (i === 2 ? 0.14 : 0.02));
    n.connect(f); f.connect(g); g.connect(AU.music);
  }
}
function hat(t, v, open) {
  const n = noiseSrc(t, open ? 0.25 : 0.05), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'highpass'; f.frequency.value = 7500;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.22 : 0.045));
  n.connect(f); f.connect(g); g.connect(AU.music);
}
function bass(t, m, dur, v) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'square';
  o.frequency.value = mtof(m); o2.frequency.value = mtof(m - 12);
  f.type = 'lowpass'; f.Q.value = 6;
  f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + dur * 0.9);
  env(g, t, 0.006, v, dur * 0.8, v * 0.3, 0.05, t + dur);
  o.connect(f); o2.connect(f); f.connect(g); g.connect(AU.music);
  o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}
function pad(t, notes, dur, v) {
  const f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 0.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.35);
  g.gain.setValueAtTime(v, t + dur - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
  f.connect(g); g.connect(AU.music);
  for (const m of notes) for (const det of [-8, 7]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
    o.connect(f); o.start(t); o.stop(t + dur + 0.3);
  }
}
function pluck(t, m, v, dur) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = mtof(m);
  f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.25);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.3));
  o.connect(f); f.connect(g); g.connect(AU.music); g.connect(AU.dly);
  o.start(t); o.stop(t + (dur || 0.3) + 0.05);
}
function stab(t, notes, v) {
  const f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.3);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  f.connect(g); g.connect(AU.music);
  for (const m of notes) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m + 12); o.connect(f); o.start(t); o.stop(t + 0.4); }
}

/* ---------------- Secuenciador ---------------- */
// La menor - Fa - Do - Sol / variaciones
const SONGS = {
  menu: { bpm: 90, prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], roots: [45, 41, 48, 43] },
  match: { bpm: 122, prog: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64], [52, 55, 59], [53, 57, 60], [55, 59, 62]], roots: [45, 45, 41, 43, 45, 40, 41, 43] },
  win: { bpm: 112, prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], roots: [48, 43, 45, 41] }
};
const seq = { step: 0, next: 0, on: false };
AU.playSong = function (name) {
  if (!ctx) { AU.pendingSong = name; return; }
  if (AU.song === name && seq.on) return;
  AU.song = name; seq.step = 0; seq.next = ctx.currentTime + 0.1; seq.on = !!name;
};
AU.stopSong = function () { seq.on = false; AU.song = null; };

const melodyA = [0, 2, 1, 2, 0, 2, 1, 3, 2, 1, 0, 1, 2, 3, 2, 1];
function playStep(n, t) {
  const S = SONGS[AU.song];
  if (!S) return;
  const s = n % 16, bar = Math.floor(n / 16);
  const ci = bar % S.prog.length;
  const chord = S.prog[ci], root = S.roots[ci];
  const beat = 60 / S.bpm;
  if (AU.song === 'menu') {
    if (s === 0 || s === 10) kick(t, 0.55);
    if (s === 8) { snare(t, 0.22); clap(t, 0.12); }
    if (s % 2 === 0) hat(t, s % 4 === 2 ? 0.07 : 0.035);
    if (s === 0) { pad(t, chord, beat * 4, 0.035); bass(t, root, beat * 1.5, 0.22); }
    if (s === 6 || s === 12) bass(t, root + (s === 12 ? 7 : 0), beat * 0.8, 0.16);
    if (s % 3 === 0 && bar % 2 === 1) pluck(t, chord[melodyA[s] % 3] + 12, 0.05, 0.35);
  } else if (AU.song === 'match') {
    const sec = Math.floor(bar / 8) % 2; // alterna secciones
    if (s % 4 === 0) kick(t, 0.75);
    if (s === 14 && bar % 2 === 1) kick(t, 0.45);
    if (s === 4 || s === 12) { snare(t, 0.32); clap(t, 0.18); }
    hat(t, s % 4 === 2 ? 0.1 : 0.04, s % 4 === 2 && sec === 1);
    if (s % 2 === 1 || s === 0) bass(t, root + (s % 8 === 7 ? 12 : 0), beat * 0.42, 0.24);
    if (s === 0) pad(t, chord, beat * 4, 0.028);
    if (sec === 1 && (s === 0 || s === 6 || s === 10)) stab(t, chord, 0.06);
    if (sec === 0 && bar % 4 >= 2) pluck(t, chord[(s * 2) % 3] + (s % 8 < 4 ? 12 : 24), 0.035, 0.2);
  } else if (AU.song === 'win') {
    if (s % 4 === 0) kick(t, 0.6);
    if (s === 4 || s === 12) clap(t, 0.2);
    if (s % 2 === 0) hat(t, 0.06);
    if (s === 0) { pad(t, chord, beat * 4, 0.04); stab(t, chord, 0.08); }
    if (s % 2 === 0) bass(t, root, beat * 0.4, 0.2);
    pluck(t, chord[s % 3] + 12 + (s % 8 >= 4 ? 12 : 0), 0.04, 0.2);
  }
}
function tick() {
  if (!ctx || !seq.on || !AU.song) return;
  const S = SONGS[AU.song];
  const stepDur = 60 / S.bpm / 4;
  if (seq.next < ctx.currentTime - 0.5) seq.next = ctx.currentTime + 0.05;
  while (seq.next < ctx.currentTime + 0.12) {
    playStep(seq.step, seq.next);
    seq.next += stepDur; seq.step++;
  }
}

/* ---------------- Público ---------------- */
let crowdGain, crowdFilt, roarGain, roarFilt;
function startCrowd() {
  const src = ctx.createBufferSource(); src.buffer = AU.pink; src.loop = true;
  crowdFilt = ctx.createBiquadFilter(); crowdFilt.type = 'bandpass'; crowdFilt.frequency.value = 700; crowdFilt.Q.value = 0.6;
  crowdGain = ctx.createGain(); crowdGain.gain.value = 0;
  src.connect(crowdFilt); crowdFilt.connect(crowdGain); crowdGain.connect(AU.sfx);
  src.start();
  // murmullo modulado
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = 0.13; lg.gain.value = 120; lfo.connect(lg); lg.connect(crowdFilt.frequency); lfo.start();
  // rugido para celebraciones
  const s2 = ctx.createBufferSource(); s2.buffer = AU.pink; s2.loop = true; s2.loopStart = 1.3;
  roarFilt = ctx.createBiquadFilter(); roarFilt.type = 'bandpass'; roarFilt.frequency.value = 520; roarFilt.Q.value = 1.1;
  roarGain = ctx.createGain(); roarGain.gain.value = 0;
  s2.connect(roarFilt); roarFilt.connect(roarGain); roarGain.connect(AU.sfx); roarGain.connect(AU.revSend);
  s2.start();
}
AU.crowd = function (level) { // nivel de fondo 0..1
  if (!ctx) return;
  crowdGain.gain.setTargetAtTime(0.22 * level, ctx.currentTime, 0.8);
};
AU.cheer = function (amount) {
  if (!ctx) return;
  const t = ctx.currentTime, a = Math.min(1.4, amount || 1);
  roarGain.gain.cancelScheduledValues(t);
  roarGain.gain.setValueAtTime(roarGain.gain.value, t);
  roarGain.gain.linearRampToValueAtTime(0.55 * a, t + 0.25);
  roarGain.gain.setTargetAtTime(0.0001, t + 0.9 + a * 0.8, 0.9);
  roarFilt.frequency.setValueAtTime(420, t); roarFilt.frequency.linearRampToValueAtTime(700 + a * 200, t + 0.4);
  roarFilt.frequency.setTargetAtTime(500, t + 1.2, 1);
  const claps = Math.floor(10 + a * 30);
  for (let i = 0; i < claps; i++) {
    const tt = t + 0.3 + Math.random() * (1.5 + a * 1.5);
    const n = noiseSrc(tt, 0.05), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1600; f.Q.value = 1.5;
    g.gain.setValueAtTime(0.05 + Math.random() * 0.05, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.04);
    n.connect(f); f.connect(g); g.connect(AU.sfx);
  }
};
AU.ooh = function () { // reacción del público ("¡uuuh!")
  if (!ctx) return;
  const t = ctx.currentTime;
  const n = noiseSrc(t, 1.3, AU.pink), f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(300, t + 1.1);
  f2.type = 'bandpass'; f2.Q.value = 5; f2.frequency.value = 850;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
  n.connect(f); n.connect(f2); f.connect(g); f2.connect(g); g.connect(AU.sfx); g.connect(AU.revSend);
};

/* ---------------- Efectos ---------------- */
AU.slam = function (power) {
  if (!ctx) return;
  const t = ctx.currentTime, p = power || 1;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  g.gain.setValueAtTime(0.9 * Math.min(1.3, p), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 + p * 0.1);
  o.connect(g); g.connect(AU.sfx); g.connect(AU.revSend); o.start(t); o.stop(t + 0.6);
  const n = noiseSrc(t, 0.3), f = ctx.createBiquadFilter(), ng = ctx.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.2);
  ng.gain.setValueAtTime(0.7 * p, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  n.connect(f); f.connect(ng); ng.connect(AU.sfx); ng.connect(AU.revSend);
};
AU.grunt = function (pitch, k) {
  if (!ctx) return;
  const t = ctx.currentTime, f0 = 105 * (pitch || 1) * (0.92 + Math.random() * 0.16), int = k || 1;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 1.15, t); o.frequency.linearRampToValueAtTime(f0, t + 0.06); o.frequency.exponentialRampToValueAtTime(f0 * 0.78, t + 0.3);
  const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
  f1.type = 'bandpass'; f1.frequency.value = 620 + Math.random() * 120; f1.Q.value = 6;
  f2.type = 'bandpass'; f2.frequency.value = 1150 + Math.random() * 200; f2.Q.value = 8;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * int, t + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(AU.sfx); g.connect(AU.revSend);
  o.start(t); o.stop(t + 0.35);
  const n = noiseSrc(t, 0.25), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
  nf.type = 'bandpass'; nf.frequency.value = 1500; nf.Q.value = 1;
  ng.gain.setValueAtTime(0.08 * int, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  n.connect(nf); nf.connect(ng); ng.connect(AU.sfx);
};
AU.whistle = function (long) {
  if (!ctx) return;
  const t = ctx.currentTime, dur = long ? 0.9 : 0.45;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.02);
  g.gain.setValueAtTime(0.22, t + dur - 0.05); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const trem = ctx.createGain(); trem.gain.value = 0.6;
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 32; lg.gain.value = 0.4;
  lfo.connect(lg); lg.connect(trem.gain);
  for (const fr of [2850, 3010]) { const o = ctx.createOscillator(); o.frequency.value = fr; o.connect(trem); o.start(t); o.stop(t + dur); }
  trem.connect(g); g.connect(AU.sfx); g.connect(AU.revSend);
  lfo.start(t); lfo.stop(t + dur);
};
AU.buzzer = function () {
  if (!ctx) return;
  const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1600;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.setValueAtTime(0.25, t + 1.1); g.gain.linearRampToValueAtTime(0.0001, t + 1.25);
  for (const fr of [196, 199, 392]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + 1.3); }
  f.connect(g); g.connect(AU.sfx); g.connect(AU.revSend);
};
AU.squeak = function () {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  const f0 = 1700 + Math.random() * 900;
  o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + 0.06);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + 0.1);
};
AU.grip = function () {
  if (!ctx) return;
  const t = ctx.currentTime, n = noiseSrc(t, 0.06), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = 1700 + Math.random() * 800; f.Q.value = 1.4;
  g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  n.connect(f); f.connect(g); g.connect(AU.sfx);
};
AU.whoosh = function () {
  if (!ctx) return;
  const t = ctx.currentTime, n = noiseSrc(t, 0.45), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.3);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  n.connect(f); f.connect(g); g.connect(AU.sfx);
};
AU.ding = function (hi) {
  if (!ctx) return;
  const t = ctx.currentTime;
  [0, 0.09].forEach((d, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = (hi ? 990 : 784) * (i ? 1.5 : 1);
    g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.16, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
    o.connect(g); g.connect(AU.sfx); o.start(t + d); o.stop(t + d + 0.55);
  });
};
AU.click = function () {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1200, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.05);
  g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + 0.08);
};
AU.beep = function (hi) {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = hi ? 1320 : 660;
  g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + 0.16);
};
})();
