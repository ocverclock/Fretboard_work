// Vérifications sans dépendance : exécutables dans Node comme dans un navigateur.
export function cases(T, W, Q) {
  const eq = (a, b, m = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${m} attendu ${y}, obtenu ${x}`); };
  const ok = (v, m) => { if (!v) throw new Error(m); };
  const scale = (r, p) => T.PROFILES[p].formula.map(d => T.spell(r, d)).join(' ');
  return {
    'orthographe des gammes'() {
      eq(scale('G', 'majeur'), 'G A B C D E F#'); eq(scale('F#', 'majeur'), 'F# G# A# B C# D# E#');
      eq(scale('Db', 'majeur'), 'Db Eb F Gb Ab Bb C'); eq(scale('Eb', 'mineur'), 'Eb F Gb Ab Bb Cb Db'); eq(T.spell('G', '#4'), 'C#');
    },
    'jamais de double altération dans les tonalités proposées'() {
      for (const m of [false, true]) for (const r of T.rootsFor(m)) ok(!/##|bb/.test(scale(r, m ? 'mineur' : 'majeur')), r);
    },
    'chaque voicing contient exactement les notes de son accord'() {
      const chord = { majeur: '1 3 5', mineur: '1 b3 5', 7: '1 3 5 b7', maj7: '1 3 5 7', m7: '1 b3 5 b7' };
      for (const [q, d] of Object.entries(chord)) for (const s of T.SHAPES) for (const r of T.rootsFor(false)) {
        const want = d.split(' ').map(x => T.mod(T.pc(r) + T.semis(x), 12)), z = T.shapeAt(r, s, q);
        const got = new Set(z.voicing.map(p => T.midiAt(p.s, p.f) % 12));
        ok(got.has(want[0]) && got.has(want[1]) && [...got].every(x => want.includes(x)), `${r} ${q} ${s} : ${[...got]}`);
        ok(z.voicing.every(p => p.f <= T.LAST), 'hors manche');
      }
    },
    'chaque zone contient la gamme entière'() {
      for (const p of ['majeur', 'mineur']) for (const s of T.SHAPES) for (const r of T.rootsFor(p === 'mineur')) {
        const z = T.shapeAt(r, s, p); eq(new Set(T.positions(r, T.PROFILES[p].formula, z.lo, z.hi).map(x => x.deg)).size, 7, r + s);
      }
    },
    'formes voisines : zones communes'() {
      for (const s of T.SHAPES) { const a = T.shapeAt('G', s), b = T.shapeAt('G', T.nextShape(s), 'majeur', a.start); ok(b.lo <= a.hi && b.start > a.start, s); }
    },
    'harmonisation'() {
      const f = (r, m, s) => [0, 1, 2, 3, 4, 5, 6].map(i => { const c = T.diatonic(r, m, i, s); return c.root + c.suffix; }).join(' ');
      eq(f('G', false), 'G Am Bm C D Em F#°'); eq(f('A', true), 'Am B° C Dm Em F G');
      eq(f('G', false, true), 'Gmaj7 Am7 Bm7 Cmaj7 D7 Em7 F#m7♭5'); eq(T.diatonic('A', true, 6).roman, '♭VII');
    },
    'séries reproductibles, sans doublon consécutif'() {
      const c = Q.norm({ type: 'name', seed: 5 }), a = Q.questions(c); eq(a, Q.questions(c)); eq(a.length, 24);
      ok(a.every((q, i) => !i || q.s !== a[i - 1].s || q.f !== a[i - 1].f), 'doublon');
    },
    'parcours : 24 semaines aux réglages valides'() {
      eq(W.length, 24);
      for (const w of W) {
        const n = Q.norm(w.quiz); for (const k of Object.keys(w.quiz)) eq(n[k], w.quiz[k], `semaine ${w.n} ${k}`);
        for (const [, x] of w.extra || []) { const y = Q.norm(x); for (const k of Object.keys(x)) eq(y[k], x[k], `semaine ${w.n} extra ${k}`); }
        if (w.map) ok(T.PROFILES[w.map.profile], `carte ${w.n}`);
        if (w.prog) ok(T.PROGRESSIONS[w.prog.minor][w.prog.name], `progression ${w.n}`);
      }
    },
    'détection de hauteur sur tout le manche'() {
      for (const sr of [44100, 48000]) for (let m = 40; m <= 81; m++) {
        const f = 440 * 2 ** ((m - 69) / 12), b = new Float32Array(4096);
        for (let i = 0; i < b.length; i++) for (const [h, a] of [[1, .5], [2, .7], [3, .4], [4, .2]]) b[i] += .15 * a * Math.sin(2 * Math.PI * f * h * i / sr + h);
        const g = T.freqToMidi(T.detectPitch(b, sr).freq); ok(Math.abs(g - m) < 0.2, `midi ${m} à ${sr} : ${g}`);
      }
      eq(T.detectPitch(new Float32Array(4096), 48000).freq, 0);
    },
  };
}
