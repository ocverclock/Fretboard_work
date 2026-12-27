// Guitare synthétique (somme d'harmoniques), métronome et écoute au micro.
import { detectPitch, freqToMidi } from './theory.js';
let ctx, out;
const cache = new Map();
export let volume = 0.8;
export function setVolume(v) { volume = v; if (out) out.gain.value = v; }
export function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
/** Corde douce : peu d'harmoniques, et les aigus s'éteignent bien avant la fondamentale. */
export function string(midi, sr) {
  const f = 440 * 2 ** ((midi - 69) / 12), len = Math.floor(sr * 2.8), d = new Float32Array(len);
  const base = 0.9 + Math.max(0, midi - 40) * 0.028; // une corde aiguë résonne moins longtemps
  for (let n = 1; n <= 20 && n * f < 4500; n++) {
    // Pincée vers la rosace (28 % de la corde), puis adoucie par la caisse.
    const amp = Math.abs(Math.sin(Math.PI * n * 0.28)) / n ** 0.9 / (1 + (n * f / 2000) ** 2);
    const w = (2 * Math.PI * n * f) / sr, k = 2 * Math.cos(w), fade = Math.exp(-(base + 0.22 * n ** 1.4) / sr);
    let y1 = 0, y2 = -Math.sin(w), env = amp;
    for (let i = 0; i < len; i++) { d[i] += y1 * env; const y = k * y1 - y2; y2 = y1; y1 = y; env *= fade; }
  }
  const att = Math.floor(sr * 0.006), end = Math.floor(sr * 0.1);
  let peak = 0;
  for (let i = 0; i < att; i++) d[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / att);
  for (let i = 0; i < end; i++) d[len - 1 - i] *= i / end;
  for (const x of d) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < len; i++) d[i] *= 0.85 / peak;
  return d;
}
function pluck(midi) {
  if (!cache.has(midi)) {
    const d = string(midi, ctx.sampleRate), b = ctx.createBuffer(1, d.length, ctx.sampleRate);
    b.copyToChannel(d, 0);
    cache.set(midi, b);
  }
  return cache.get(midi);
}
const live = new Set();
export function play(midi, when = 0, gain = 0.6, dur = 2.4) {
  const c = audio(), t = Math.max(c.currentTime, when), b = pluck(midi);
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b;
  g.gain.setValueAtTime(gain, t);
  g.gain.setTargetAtTime(0, t + dur, 0.06);
  s.connect(g).connect(out);
  s.start(t); s.stop(t + dur + 0.4);
  live.add(s); s.onended = () => live.delete(s);
}
export const strum = (midis, when = 0, gain = 0.32, dur = 2.4) => {
  const t = Math.max(audio().currentTime, when);
  midis.forEach((m, i) => play(m, t + i * 0.022, gain, dur));
};
export function click(when, accent) {
  const c = audio(), o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.value = accent ? 880 : 620; // clic de bois, sans pointe aiguë
  g.gain.setValueAtTime(accent ? 0.35 : 0.2, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
  o.connect(g).connect(out); o.start(when); o.stop(when + 0.06);
  live.add(o); o.onended = () => live.delete(o);
}
export function silence() { for (const s of live) try { s.stop(); } catch { /* déjà arrêté */ } live.clear(); }

/** Horloge à anticipation. onBeat(n, temps) planifie ; onShow(n) affiche en synchro. */
export function clock(bpm, onBeat, onShow = () => {}) {
  const c = audio();
  let n = 0, next = c.currentTime + 0.12, tempo = bpm;
  const timers = new Set();
  const tick = () => {
    // Onglet en arrière-plan : on repart du présent au lieu de rattraper en rafale.
    if (next < c.currentTime - 0.2) next = c.currentTime + 0.05;
    while (next < c.currentTime + 0.15) {
      const k = n++;
      onBeat(k, next);
      const id = setTimeout(() => { timers.delete(id); onShow(k); }, Math.max(0, (next - c.currentTime) * 1000));
      timers.add(id);
      next += 60 / tempo;
    }
  };
  tick();
  const iv = setInterval(tick, 30);
  return {
    setBpm(b) { tempo = b; },
    stop() { clearInterval(iv); timers.forEach(clearTimeout); silence(); },
  };
}

/** Écoute la guitare. onNote(midi) : une fois par attaque, note stable. */
export async function listen(onNote, onLevel = () => {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const c = audio(), src = c.createMediaStreamSource(stream), an = c.createAnalyser();
  an.fftSize = 4096;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  let cand = null, hits = 0, reported = null, floor = 0;
  const iv = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const { rms, freq } = detectPitch(buf, c.sampleRate);
    onLevel(rms, freq ? freqToMidi(freq) : null);
    if (rms < 0.006 || rms > floor * 1.6) reported = null; // silence ou nouvelle attaque
    floor = rms;
    if (!freq) { cand = null; hits = 0; return; }
    const m = Math.round(freqToMidi(freq));
    if (m === cand) hits++; else { cand = m; hits = 1; }
    if (hits >= 3 && m !== reported) { reported = m; onNote(m); }
  }, 60);
  return () => { clearInterval(iv); src.disconnect(); stream.getTracks().forEach(t => t.stop()); };
}
