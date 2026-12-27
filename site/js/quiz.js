// Exercices : fabrication des questions, déroulé, résultat.
import * as T from './theory.js';
import * as A from './audio.js';
import { board, kindOf, center } from './board.js';
import { db, save, track, mastery } from './store.js';

export const TYPES = {
  name: ['Nommer la note', 'Une case s’allume, tu donnes son nom.'],
  find: ['Trouver la note', 'On te donne une note et une corde, tu cliques la case.'],
  all: ['Toutes les octaves', 'Tu places toutes les occurrences d’une note.'],
  guitar: ['Sur ta guitare', 'Tu joues la note demandée, le micro vérifie.'],
  degree: ['Donner le degré', 'Une note de la tonalité s’allume, tu donnes sa fonction.'],
  double: ['Note et degré', 'Les deux réponses à la suite : le vrai test.'],
  ear: ['Reconnaître à l’oreille', 'Un accord pose la tonique, tu identifies la note qui suit.'],
  chord: ['Construire l’accord', 'Tu retrouves les notes d’un accord de la tonalité.'],
};
export const EAR_SETS = { '3 b3': '3 ou ♭3', '1 3 5': '1, 3, 5', '1 3 5 7': '1, 3, 5, 7', '1 2 3 5': '1, 2, 3, 5', '1 b3 4 5': '1, ♭3, 4, 5', '4 #4': '4 ou ♯4', '4 #4 7 b7': '4, ♯4, 7, ♭7', '2 6 b6': '2, 6, ♭6', '3 b3 6 b6 7 b7': '3, 6, 7 et leurs bémols', '1 2 3 4 5 6 7': 'Les sept degrés majeurs' };
const NATS = [0, 2, 4, 5, 7, 9, 11];
const usesBoard = t => ['name', 'find', 'guitar', 'degree', 'double', 'all'].includes(t);
const usesKey = t => ['degree', 'double', 'chord'].includes(t);
const int = (x, lo, hi, d) => (Number.isInteger(x) && x >= lo && x <= hi ? x : d);

export function norm(c = {}) {
  const type = TYPES[c.type] ? c.type : 'name', minor = c.minor === true;
  const strings = Array.isArray(c.strings) ? [0, 1, 2, 3, 4, 5].filter(s => c.strings.includes(s)) : [0, 1, 2, 3, 4, 5];
  const lo = int(c.lo, 0, 12, 0);
  return {
    type, minor, strings: strings.length ? strings : [0, 1, 2, 3, 4, 5], lo, hi: Math.max(lo + 3, int(c.hi, 3, 15, 12)),
    chroma: c.chroma === true, seventh: c.seventh === true, set: EAR_SETS[c.set] ? c.set : '1 3 5',
    root: T.rootsFor(minor).includes(c.root) ? c.root : minor ? 'A' : 'G',
    count: int(c.count, 4, 60, 24), seed: Number.isInteger(c.seed) ? c.seed : null,
  };
}
export function describe(c) {
  const N = n => T.noteName(n, db.fr);
  let s = TYPES[c.type][0];
  if (usesKey(c.type)) s += `, ${N(c.root)} ${c.minor ? 'mineur' : 'majeur'}`;
  if (c.type === 'ear') s += ` : ${EAR_SETS[c.set]}`;
  if (c.type === 'chord' && c.seventh) s += ', septièmes';
  if (usesBoard(c.type)) s += `, ${c.strings.length === 6 ? 'six cordes' : 'cordes ' + [...c.strings].reverse().map(x => 6 - x).join(', ')}, cases ${c.lo} à ${c.hi}`;
  return s;
}
export function questions(c, adaptive = false) {
  const rand = T.rng(c.seed ?? Math.floor(Math.random() * 1e9));
  let pool;
  if (c.type === 'ear') pool = c.set.split(' ').map(deg => ({ deg }));
  else if (c.type === 'chord') pool = [0, 1, 2, 3, 4, 5, 6].map(i => ({ i }));
  else if (c.type === 'all') pool = (c.chroma ? [...Array(12).keys()] : NATS).map(p => ({ pc: p }));
  else if (usesKey(c.type)) pool = T.positions(c.root, T.PROFILES[c.minor ? 'mineur' : 'majeur'].formula, c.lo, c.hi).filter(x => c.strings.includes(x.s));
  else {
    pool = [];
    for (const s of c.strings) for (let f = c.lo; f <= c.hi; f++) if (c.chroma || NATS.includes(T.midiAt(s, f) % 12)) pool.push({ s, f });
  }
  const w = q => { if (!adaptive || q.s === undefined) return 1; const m = mastery(q.s, q.f); return m === null ? 1.5 : 0.4 + 3 * (1 - m); };
  const qs = T.draw(pool, c.count, rand, w);
  return qs.map(q => ({ ...q, tonic: 45 + Math.floor(rand() * 10), up: rand() < 0.5 }));
}

let stopMic = null;
export function leave() { stopMic?.(); stopMic = null; }

export function run(el, cfg, { adaptive = false, onDone, onQuit }) {
  leave();
  const c = norm(cfg), N = n => T.noteName(n, db.fr), P = p => T.pcName(p, db.fr);
  const queue = questions(c, adaptive), total = queue.length;
  const scale = T.PROFILES[c.minor ? 'mineur' : 'majeur'].formula.map(d => ({ d, n: T.spell(c.root, d) }));
  const misses = [];
  let i = 0, good = 0, time = 0, t0 = 0, answered = false, q, step, picked, wrong, token = 0;
  const keyName = `${N(c.root)} ${c.minor ? 'mineur' : 'majeur'}`;
  const b = (marks, hit) => board({ marks, hit, left: db.left, last: Math.max(12, c.hi), active: usesBoard(c.type) ? c.strings : null });
  const btn = (v, label) => `<button class="ans" data-a="${v}">${label}</button>`;
  const alive = () => el.isConnected && el.querySelector('.quiz');

  const target = () => ({ s: q.s, f: q.f });
  const label = m => (usesKey(c.type) ? N(scale.find(x => T.pc(x.n) === m % 12)?.n ?? T.SHARPS[m % 12]) : P(m % 12));
  function playEar() {
    A.silence();
    const t = A.audio().currentTime + 0.05, sus = /3/.test(c.set.replace('b3', '')) && c.set.includes('b3');
    // Si la question porte sur la tierce, l'accord posé n'en contient pas.
    const third = sus ? [] : [q.tonic + (c.set.includes('b3') || c.set.includes('b6') ? 15 : 16)];
    A.strum([q.tonic, q.tonic + 7, q.tonic + 12, ...third], t, 0.3, 1.3);
    A.play(q.tonic + 12 + T.semis(q.deg), t + 1.5, 0.7, 1.8);
  }
  function show(again = false) {
    if (i >= queue.length) return finish();
    q = queue[i]; step = 0; picked = new Set(); wrong = 0; answered = false; token++;
    const done = Math.min(i, total);
    let prompt, body, ans = '';
    const mark = [{ ...target(), kind: 'ask', label: '?' }];
    if (c.type === 'name') {
      prompt = 'Quelle est cette note ?'; body = b(mark);
      ans = (c.chroma ? [...Array(12).keys()] : NATS).map(p => btn(p, P(p))).join('');
    } else if (c.type === 'find' || c.type === 'guitar') {
      prompt = `${c.type === 'find' ? 'Trouve' : 'Joue'} <b>${P(T.midiAt(q.s, q.f) % 12)}</b> sur la corde ${6 - q.s} (${N(T.SHARPS[T.OPEN[q.s] % 12])}${[' grave', '', '', '', '', ' aigu'][q.s]})`;
      body = b([], c.type === 'find');
      if (c.type === 'guitar') ans = `<div class="mic"><meter id="lvl" min="0" max="0.2" value="0"></meter><span id="heard">Je t’écoute.</span><button class="ghost" id="skip">Je ne sais pas</button></div>`;
    } else if (c.type === 'all') {
      prompt = `Place tous les <b>${P(q.pc)}</b> entre les cases ${c.lo} et ${c.hi}`; body = b([], true);
    } else if (c.type === 'degree') {
      prompt = `En ${keyName}, quel degré est-ce ?`; body = b(mark);
      ans = scale.map(x => btn(x.d, T.pretty(x.d))).join('');
    } else if (c.type === 'double') {
      prompt = `En ${keyName} : quelle note ?`; body = b(mark);
      ans = scale.map(x => btn(x.n, N(x.n))).join('');
    } else if (c.type === 'ear') {
      prompt = 'Quel degré entends-tu après l’accord ?'; body = '<div class="ear"><button id="again" class="big">Réécouter</button></div>';
      ans = c.set.split(' ').map(d => btn(d, T.pretty(d))).join('');
    } else {
      const ch = T.diatonic(c.root, c.minor, q.i, c.seventh);
      prompt = `En ${keyName}, quelles sont les ${ch.notes.length} notes du degré <b>${ch.roman}</b> ?`; body = '';
      ans = scale.map(x => `<button class="ans" aria-pressed="false" data-a="${x.n}">${N(x.n)}</button>`).join('') + '<button id="ok" class="big">Valider</button>';
    }
    el.innerHTML = `<section class="quiz"><div class="qtop"><span>${i < total ? `Question ${i + 1} sur ${total}` : 'On reprend tes erreurs'}</span><progress max="${total}" value="${done}"></progress>${c.type === 'ear' ? '' : `<button class="ghost" id="names" aria-label="Changer les noms des notes">${db.fr ? 'Do Ré Mi → C D E' : 'C D E → Do Ré Mi'}</button>`}<button class="ghost" id="quit">Arrêter</button></div>
      <h2 class="prompt" aria-live="polite">${prompt}</h2>${body}<div class="answers">${ans}</div><div class="fb" role="status"></div></section>`;
    center(el);
    if (c.type === 'ear') playEar();
    if (!again) t0 = performance.now(); // changer les noms ne remet pas le chrono à zéro
  }
  const markOn = (s, f, m) => {
    const old = el.querySelector('.neck'); if (!old) return;
    const left = old.scrollLeft;
    const tmp = document.createElement('div');
    tmp.innerHTML = b(m, false); old.replaceWith(tmp.firstChild);
    el.querySelector('.neck').scrollLeft = left;
  };
  function verdict(ok, text, marks) {
    if (answered) return;
    answered = true;
    const ms = performance.now() - t0, first = !q.retry;
    if (first) { time += ms; if (ok) good++; else misses.push(q); }
    if (q.s !== undefined && first) { track(q.s, q.f, ok, ms); save(); }
    if (!ok && first) queue.push({ ...q, retry: true });
    if (marks) markOn(q.s, q.f, marks);
    el.querySelectorAll('.answers button, #names').forEach(x => (x.disabled = true));
    const fb = el.querySelector('.fb');
    fb.className = `fb ${ok ? 'yes' : 'no'}`;
    fb.innerHTML = `<span>${ok ? 'Juste.' : 'Non.'} ${text}</span>${ok ? '' : '<button id="next" class="big">Continuer</button>'}`;
    const my = token;
    if (ok) setTimeout(() => { if (alive() && token === my) { i++; show(); } }, c.type === 'ear' ? 1100 : 850);
    else el.querySelector('#next').focus();
  }
  const reveal = (kind = 'root') => [{ ...target(), kind: q.deg ? kindOf(q.deg) : kind, label: N(q.note ?? (T.SHARPS[T.midiAt(q.s, q.f) % 12])), sub: q.deg ? T.pretty(q.deg) : '' }];
  const where = () => `Corde ${6 - q.s}, case ${q.f} : ${label(T.midiAt(q.s, q.f))}${q.deg ? `, degré ${T.pretty(q.deg)}` : ''}.`;

  function answer(v, button) {
    if (answered) return;
    if (c.type === 'chord') {
      if (picked.has(v)) picked.delete(v); else picked.add(v);
      button.setAttribute('aria-pressed', picked.has(v)); return;
    }
    if (c.type === 'ear') {
      const ok = v === q.deg;
      if (!ok) playEar();
      return verdict(ok, `C’était ${T.pretty(q.deg)}.`);
    }
    const m = T.midiAt(q.s, q.f);
    if (c.type === 'name') { A.play(m); return verdict(Number(v) === m % 12, where(), reveal()); }
    if (c.type === 'degree') { A.play(m); return verdict(v === q.deg, where(), reveal()); }
    if (step === 0) {
      if (v !== q.note) { A.play(m); return verdict(false, where(), reveal()); }
      step = 1; A.play(m);
      el.querySelector('.prompt').innerHTML = `${N(q.note)}, oui. Quel degré ?`;
      el.querySelector('.answers').innerHTML = scale.map(x => btn(x.d, T.pretty(x.d))).join('');
    } else verdict(v === q.deg, where(), reveal());
  }
  function hitBoard(s, f) {
    if (answered) return;
    A.play(T.midiAt(s, f));
    if (c.type === 'find') {
      const p = T.midiAt(q.s, q.f) % 12, ok = s === q.s && T.midiAt(s, f) % 12 === p;
      const marks = [{ s: q.s, f: ok ? f : q.f, kind: 'root', label: N(T.SHARPS[p]) }];
      if (!ok) marks.push({ s, f, kind: 'bad', label: N(T.SHARPS[T.midiAt(s, f) % 12]) });
      return verdict(ok, ok ? where() : `Tu as cliqué ${P(T.midiAt(s, f) % 12)}, corde ${6 - s}. ${where()}`, marks);
    }
    const all = [];
    for (const st of c.strings) for (let k = c.lo; k <= c.hi; k++) if (T.midiAt(st, k) % 12 === q.pc) all.push(`${st}-${k}`);
    if (all.includes(`${s}-${f}`)) picked.add(`${s}-${f}`); else wrong++;
    const marks = (wrong ? all : [...picked]).map(k => { const [a, z] = k.split('-').map(Number); return { s: a, f: z, kind: 'root', label: N(T.SHARPS[q.pc]), dim: wrong && !picked.has(k) }; });
    if (wrong) return verdict(false, `Cette case est ${P(T.midiAt(s, f) % 12)}. Il y avait ${all.length} positions.`, [...marks, { s, f, kind: 'bad', label: N(T.SHARPS[T.midiAt(s, f) % 12]) }]);
    if (picked.size === all.length) return verdict(true, `Les ${all.length} positions y sont.`, marks);
    const left = el.querySelector('.neck').scrollLeft, tmp = document.createElement('div');
    tmp.innerHTML = b(marks, true); el.querySelector('.neck').replaceWith(tmp.firstChild);
    el.querySelector('.neck').scrollLeft = left;
    el.querySelector('.fb').textContent = `${picked.size} sur ${all.length}`;
  }
  function heard(m) {
    if (answered || !alive()) return;
    const want = T.midiAt(q.s, q.f);
    // Les cases à l'octave sur la même corde sont acceptées.
    const f = m - T.OPEN[q.s];
    if (m % 12 === want % 12 && f >= 0 && f <= 24) { q = { ...q, f: f <= c.hi ? f : q.f }; return verdict(true, where(), reveal()); }
    wrong++;
    el.querySelector('#heard').textContent = `J’entends ${P(m % 12)}. ${m % 12 === want % 12 ? 'Bonne note, mauvaise octave.' : f > want - T.OPEN[q.s] ? 'Trop haut.' : 'Trop bas.'}`;
    if (wrong >= 3) verdict(false, where(), reveal());
  }
  function finish() {
    leave(); A.silence();
    const score = good / total, pass = score >= 0.9 && time <= total * 20000;
    onDone({ cfg: c, score, time: Math.round(time), good, total, pass, misses });
  }
  el.onclick = e => {
    const x = e.target.closest('button');
    if (!x) return;
    if (x.dataset.a !== undefined) answer(x.dataset.a, x);
    else if (x.id === 'next') { i++; show(); }
    else if (x.id === 'names') { if (answered) return; db.fr = !db.fr; save(); show(true); }
    else if (x.id === 'again') playEar();
    else if (x.id === 'skip') verdict(false, where(), reveal());
    else if (x.id === 'quit') { leave(); A.silence(); onQuit(); }
    else if (x.id === 'ok') {
      const ch = T.diatonic(c.root, c.minor, q.i, c.seventh), ok = picked.size === ch.notes.length && ch.notes.every(n => picked.has(n));
      let last = 44; const up = ch.notes.map(n => (last += T.mod(T.pc(n) - last, 12) || 12));
      A.strum(up, 0, 0.35);
      verdict(ok, `${ch.roman} = ${N(ch.root)}${ch.suffix} : ${ch.notes.map(N).join(', ')}.`);
    }
  };
  const hitter = e => { const h = e.target.closest('[data-hit]'); if (h && alive()) hitBoard(...h.dataset.hit.split('-').map(Number)); };
  el.removeEventListener('click', el._hit); el._hit = hitter; el.addEventListener('click', hitter);
  if (c.type !== 'guitar') return show();
  el.innerHTML = '<section class="quiz"><h2>Autorise le micro</h2><p>Le son est analysé dans ton navigateur et n’est jamais envoyé ni enregistré.</p></section>';
  A.listen(heard, r => { const l = el.querySelector('#lvl'); if (l) l.value = r; })
    .then(stop => { if (!alive()) return stop(); stopMic = stop; show(); })
    .catch(() => { if (alive()) { el.innerHTML = '<section class="quiz"><h2>Micro indisponible</h2><p>Autorise le micro pour cette page dans ton navigateur, puis relance l’exercice. Une adresse https est nécessaire.</p><button id="quit" class="big">Retour</button></section>'; } });
}
