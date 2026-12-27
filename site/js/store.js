// Progression enregistrée dans ce navigateur uniquement.
const KEY = 'fretboard-work';
const blank = () => ({ v: 1, fr: true, left: false, volume: 0.8, week: 1, weeks: {}, items: {}, sessions: [] });
const obj = x => x && typeof x === 'object' && !Array.isArray(x);
function clean(d) {
  if (!obj(d) || d.v !== 1) throw new Error('format inconnu');
  const o = blank();
  o.fr = d.fr !== false; o.left = d.left === true;
  if (d.volume >= 0 && d.volume <= 1) o.volume = +d.volume;
  if (Number.isInteger(d.week) && d.week >= 1 && d.week <= 24) o.week = d.week;
  for (let n = 1; n <= 24; n++) if (obj(d.weeks?.[n])) o.weeks[n] = { quiz: !!d.weeks[n].quiz, keep: !!d.weeks[n].keep, self: !!d.weeks[n].self };
  for (const [k, v] of Object.entries(obj(d.items) ? d.items : {}))
    if (/^[0-5]-\d{1,2}$/.test(k) && obj(v) && [v.n, v.e, v.t].every(Number.isFinite)) o.items[k] = { n: v.n, e: v.e, t: v.t };
  if (Array.isArray(d.sessions)) o.sessions = d.sessions.filter(s => obj(s) && obj(s.cfg) && [s.at, s.score, s.time].every(Number.isFinite)).slice(-300);
  return o;
}
export let db = blank();
try { const raw = localStorage.getItem(KEY); if (raw) db = clean(JSON.parse(raw)); } catch (e) { console.warn('Progression illisible, départ à neuf', e); }
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* stockage bloqué */ } };
export const importData = text => { db = clean(JSON.parse(text)); save(); };
export const reset = () => { db = blank(); save(); };
export function track(s, f, ok, ms) {
  const k = `${s}-${f}`, i = db.items[k] || { n: 0, e: 0.5, t: 6000 };
  i.n++; i.e = i.e * 0.7 + (ok ? 0 : 0.3); i.t = i.t * 0.7 + Math.min(ms, 20000) * 0.3;
  db.items[k] = i;
}
/** 0 = à apprendre, 1 = automatique ; null = jamais vu. */
export function mastery(s, f) {
  const i = db.items[`${s}-${f}`];
  if (!i) return null;
  return Math.max(0, 1 - i.e * 1.4) * Math.min(1, 1 - Math.max(0, i.t - 4000) / 16000);
}
const H48 = 48 * 3600e3;
/** Séries réussies il y a plus de 48 h et pas encore recontrôlées. */
export const due = (now = Date.now()) => db.sessions.filter(s => s.pass && !s.retest && !s.kept && now - s.at >= H48);
export const nextDue = (now = Date.now()) => db.sessions.filter(s => s.pass && !s.retest && !s.kept && now - s.at < H48).map(s => s.at + H48).sort((a, b) => a - b)[0];
export const weekDone = n => { const w = db.weeks[n]; return !!(w && w.quiz && w.keep && w.self); };
