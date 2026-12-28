// Moteur musical pur (sans DOM ni audio). Cordes indexées 0..5 = cordes 6..1.
export const OPEN = [40, 45, 50, 55, 59, 64];
export const LAST = 17;
const LETTERS = 'CDEFGAB';
const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
export const mod = (n, m) => ((n % m) + m) % m;

const DEG_SEMI = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 14 };
const accValue = a => [...a].reduce((t, c) => t + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
export const semis = d => DEG_SEMI[d.at(-1)] + accValue(d.slice(0, -1));
export const pc = note => mod(NAT[note[0]] + accValue(note.slice(1)), 12);

/** Orthographe correcte : la lettre vient du degré, l'altération complète. */
export function spell(root, degree) {
  const letter = LETTERS[(LETTERS.indexOf(root[0]) + Number(degree.at(-1)) - 1) % 7];
  let d = mod(pc(root) + semis(degree) - NAT[letter], 12);
  if (d > 6) d -= 12;
  return letter + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d));
}
export const pretty = s => s.replaceAll('#', '♯').replaceAll('b', '♭');
export const noteName = (n, fr = true) => (fr ? FR[n[0]] : n[0]) + pretty(n.slice(1));
export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function pcName(p, fr = true) {
  return SHARPS[p] === FLATS[p] ? noteName(SHARPS[p], fr) : `${noteName(SHARPS[p], fr)}/${noteName(FLATS[p], fr)}`;
}
export const midiAt = (s, f) => OPEN[s] + f;

const MAJ_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MIN_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const rootsFor = minor => (minor ? MIN_ROOTS : MAJ_ROOTS);
export const respell = (root, minor) => rootsFor(minor)[pc(root)];

const p = (name, group, minor, formula, chord, tpl, extra = {}) => ({ name, group, minor, formula: formula.split(' '), chord: chord.split(' '), tpl, ...extra });
export const PROFILES = {
  majeur: p('Gamme majeure', 'Gammes', false, '1 2 3 4 5 6 7', '1 3 5', 'majeur'),
  mineur: p('Gamme mineure naturelle', 'Gammes', true, '1 2 b3 4 5 b6 b7', '1 b3 5', 'mineur'),
  pentamaj: p('Pentatonique majeure', 'Gammes', false, '1 2 3 5 6', '1 3 5', 'majeur'),
  pentamin: p('Pentatonique mineure', 'Gammes', true, '1 b3 4 5 b7', '1 b3 5', 'mineur'),
  maj7: p('Accord maj7 et sa gamme', 'Accords de septième', false, '1 2 3 4 5 6 7', '1 3 5 7', 'maj7'),
  dom7: p('Accord 7 et sa gamme', 'Accords de septième', false, '1 2 3 4 5 6 b7', '1 3 5 b7', '7'),
  m7: p('Accord m7 et sa gamme', 'Accords de septième', true, '1 2 b3 4 5 b6 b7', '1 b3 5 b7', 'm7'),
  maj1235: p('Cellule majeure 1-2-3-5', 'Cellules de quatre notes', false, '1 2 3 5', '1 3 5', 'majeur', { added: '2', tip: 'Couleur ouverte. Le 2 sert d’élan vers 1 ou 3.' }),
  maj1345: p('Cellule majeure 1-3-4-5', 'Cellules de quatre notes', false, '1 3 4 5', '1 3 5', 'majeur', { added: '4', tip: 'Couleur suspendue. Le 4 est une tension : ramène-le vers 3 ou pousse-le vers 5.' }),
  'maj13#45': p('Cellule majeure 1-3-♯4-5', 'Cellules de quatre notes', false, '1 3 #4 5', '1 3 5', 'majeur', { added: '#4', tip: 'Couleur lydienne. Le ♯4 pousse vers 5.' }),
  min1235: p('Cellule mineure 1-2-♭3-5', 'Cellules de quatre notes', true, '1 2 b3 5', '1 b3 5', 'mineur', { added: '2', tip: 'Le ♭3 dit « mineur ». Le 2 approche 1 ou ♭3.' }),
  min1345: p('Cellule mineure 1-♭3-4-5', 'Cellules de quatre notes', true, '1 b3 4 5', '1 b3 5', 'mineur', { added: '4', tip: 'Noyau de la pentatonique mineure : il ne manque que ♭7.' }),
  'maj+4': p('Penta majeure + 4', 'Pentatoniques enrichies', false, '1 2 3 4 5 6', '1 3 5', 'majeur', { added: '4', tip: 'Ajoute le 4 ponctuellement, puis résous vers 3 ou 5.' }),
  'maj+#4': p('Penta majeure + ♯4', 'Pentatoniques enrichies', false, '1 2 3 #4 5 6', '1 3 5', 'majeur', { added: '#4', tip: 'Couleur lydienne : ♯4 pousse vers 5.' }),
  'maj+7': p('Penta majeure + 7', 'Pentatoniques enrichies', false, '1 2 3 5 6 7', '1 3 5', 'majeur', { added: '7', tip: 'Décrit l’accord maj7 : le 7 aspire vers 1.' }),
  'maj+b7': p('Penta majeure + ♭7', 'Pentatoniques enrichies', false, '1 2 3 5 6 b7', '1 3 5', 'majeur', { added: 'b7', tip: 'Couleur dominante : ♭7 descend vers 6 ou monte vers 1.' }),
  'min+2': p('Penta mineure + 2', 'Pentatoniques enrichies', true, '1 2 b3 4 5 b7', '1 b3 5', 'mineur', { added: '2', tip: 'Ouvre la pentatonique : 2 retombe vers 1 ou ♭3.' }),
  'min+6': p('Penta mineure + 6', 'Pentatoniques enrichies', true, '1 b3 4 5 6 b7', '1 b3 5', 'mineur', { added: '6', tip: 'Couleur dorienne : 6 glisse vers 5 ou ♭7.' }),
  'min+b6': p('Penta mineure + ♭6', 'Pentatoniques enrichies', true, '1 b3 4 5 b6 b7', '1 b3 5', 'mineur', { added: 'b6', tip: 'Couleur mineure naturelle, sombre : ♭6 retombe vers 5.' }),
};

// Voicings de référence repris des générateurs Python (corde 6 -> corde 1).
const _ = null;
export const TEMPLATES = {
  majeur: { C: [_, 3, 2, 0, 1, 0], A: [_, 0, 2, 2, 2, 0], G: [3, 2, 0, 0, 0, 3], E: [0, 2, 2, 1, 0, 0], D: [_, _, 0, 2, 3, 2] },
  mineur: { C: [_, 3, 1, 0, 1, _], A: [_, 0, 2, 2, 1, 0], G: [3, 1, 0, 0, 3, 3], E: [0, 2, 2, 0, 0, 0], D: [_, _, 0, 2, 3, 1] },
  7: { C: [_, 3, 2, 3, 1, 0], A: [_, 0, 2, 0, 2, 0], G: [3, 2, 0, 0, 0, 1], E: [0, 2, 0, 1, 0, 0], D: [_, _, 0, 2, 1, 2] },
  maj7: { C: [_, 3, 2, 0, 0, 0], A: [_, 0, 2, 1, 2, 0], G: [3, 2, 0, 0, 0, 2], E: [0, 2, 1, 1, 0, 0], D: [_, _, 0, 2, 2, 2] },
  m7: { C: [_, 3, 1, 3, 1, _], A: [_, 0, 2, 0, 1, 0], G: [3, 1, 0, 0, 3, 1], E: [0, 2, 0, 0, 0, 0], D: [_, _, 0, 2, 1, 1] },
};
export const SHAPES = ['C', 'A', 'G', 'E', 'D'];
const SHAPE_ROOT = { C: 0, A: 9, G: 7, E: 4, D: 2 };

/** Position d'une forme : voicing exact + zone de jeu (une case de marge). */
export function shapeAt(root, shape, tpl = 'majeur', from = 0) {
  let start = mod(pc(root) - SHAPE_ROOT[shape], 12);
  while (start < from) start += 12;
  const offs = TEMPLATES[tpl][shape];
  const used = offs.filter(o => o !== null);
  return {
    shape, start,
    voicing: offs.flatMap((o, s) => (o === null ? [] : [{ s, f: start + o }])),
    lo: Math.max(0, start + Math.min(...used) - 1),
    hi: Math.min(LAST, start + Math.max(...used) + 1),
  };
}
export const nextShape = s => SHAPES[(SHAPES.indexOf(s) + 1) % 5];

/** Toutes les positions d'une formule entre deux cases. */
export function positions(root, degrees, lo = 0, hi = LAST) {
  const by = new Map(degrees.map(d => [mod(pc(root) + semis(d), 12), d]));
  const out = [];
  for (let s = 0; s < 6; s++) for (let f = lo; f <= hi; f++) {
    const deg = by.get(midiAt(s, f) % 12);
    if (deg) out.push({ s, f, deg, note: spell(root, deg), midi: midiAt(s, f) });
  }
  return out;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Accord diatonique n° i (0..6), par empilement de tierces. */
export function diatonic(root, minor, i, seventh = false) {
  const f = PROFILES[minor ? 'mineur' : 'majeur'].formula;
  const scale = f.map(d => spell(root, d));
  const notes = [0, 2, 4, 6].slice(0, seventh ? 4 : 3).map(k => scale[(i + k) % 7]);
  const iv = notes.map(n => mod(pc(n) - pc(notes[0]), 12));
  const third = iv[1] === 3 ? 'b3' : '3', fifth = iv[2] === 6 ? 'b5' : '5';
  const degrees = ['1', third, fifth];
  if (seventh) degrees.push(iv[3] === 11 ? '7' : 'b7');
  const low = third === 'b3', dim = fifth === 'b5';
  let suffix = dim ? '°' : low ? 'm' : '', rs = dim ? '°' : '';
  if (seventh) {
    suffix = dim ? 'm7♭5' : low ? 'm7' : iv[3] === 11 ? 'maj7' : '7';
    rs = dim ? 'ø7' : iv[3] === 11 ? 'maj7' : '7';
  }
  const flat = f[i].startsWith('b') ? '♭' : '';
  return { i, root: notes[0], notes, degrees, suffix, roman: flat + (low ? ROMAN[i].toLowerCase() : ROMAN[i]) + rs };
}
export const PROGRESSIONS = {
  false: { 'I – IV – V – I': [0, 3, 4, 0], 'I – vi – IV – V': [0, 5, 3, 4], 'ii – V – I': [1, 4, 0], 'vi – IV – I – V': [5, 3, 0, 4] },
  true: { 'i – iv – v – i': [0, 3, 4, 0], 'i – ♭VII – ♭VI – ♭VII': [0, 6, 5, 6], 'i – ♭VI – ♭III – ♭VII': [0, 5, 2, 6], 'ii° – v – i': [1, 4, 0] },
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Tirage pondéré sans répéter la question précédente. */
export function draw(pool, count, rand, weight = () => 1) {
  const out = [], ws = pool.map(weight);
  let last = -1;
  while (out.length < count && pool.length) {
    const tot = ws.reduce((t, w, i) => t + (i === last && pool.length > 1 ? 0 : w), 0);
    let r = rand() * tot, k = -1;
    for (let i = 0; i < pool.length; i++) {
      if (i === last && pool.length > 1) continue;
      k = i; r -= ws[i];
      if (r <= 0) break;
    }
    out.push(pool[k]); last = k;
    ws[k] *= 0.35; // une position déjà vue revient moins souvent
  }
  return out;
}

/** Hauteur d'un signal monophonique (autocorrélation normalisée, McLeod). */
export function detectPitch(buf, sr) {
  const n = buf.length;
  let rms = 0;
  for (const x of buf) rms += x * x;
  rms = Math.sqrt(rms / n);
  if (rms < 0.006) return { rms, freq: 0 };
  const max = Math.min(Math.floor(sr / 70), n >> 1), min = Math.floor(sr / 1200);
  const d = new Float32Array(max + 2);
  const w = n - max - 1;
  for (let lag = 1; lag <= max + 1 && lag + w <= n; lag++) {
    let ac = 0, m = 0;
    for (let i = 0; i < w; i++) { const a = buf[i], b = buf[i + lag]; ac += a * b; m += a * a + b * b; }
    d[lag] = m ? (2 * ac) / m : 0;
  }
  let lag = 1;
  while (lag < max && d[lag] > 0) lag++; // sortir du pic central
  let best = 0;
  const peaks = [];
  for (lag = Math.max(lag, min); lag <= max; lag++)
    if (d[lag] > d[lag - 1] && d[lag] >= d[lag + 1]) { peaks.push(lag); best = Math.max(best, d[lag]); }
  if (best < 0.85) return { rms, freq: 0 };
  const k = peaks.find(q => d[q] >= best * 0.93);
  const a = d[k - 1], b = d[k], c = d[k + 1], den = a - 2 * b + c;
  return { rms, freq: sr / (k + (den ? (0.5 * (a - c)) / den : 0)) };
}
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
