// Guitare synthétique (Karplus-Strong), métronome et écoute au micro.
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
function pluck(midi) {
  if (cache.has(midi)) return cache.get(midi);
  const sr = ctx.sampleRate, f = 440 * 2 ** ((midi - 69) / 12);
  const N = Math.floor(sr / f - 0.5), len = Math.floor(sr * 2.6);
  const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < N; i++) { const x = Math.random() * 2 - 1; prev = prev * 0.45 + x * 0.55; d[i] = prev; }
  const mean = d.subarray(0, N).reduce((a, x) => a + x, 0) / N;
  for (let i = 0; i < N; i++) d[i] -= mean;
  const decay = 0.5 * Math.min(0.9995, 0.9985 - (midi - 64) * 0.00003);
  for (let i = N; i < len; i++) d[i] = decay * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : d[N - 1]));
  for (let i = 0; i < 3000; i++) d[len - 1 - i] *= i / 3000;
  const r = { b, rate: f / (sr / (N + 0.5)) };
  cache.set(midi, r);
  return r;
}
const live = new Set();
export function play(midi, when = 0, gain = 0.6, dur = 2.4) {
  const c = audio(), t = Math.max(c.currentTime, when), { b, rate } = pluck(midi);
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.playbackRate.value = rate;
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
  o.frequency.value = accent ? 1600 : 1050;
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
