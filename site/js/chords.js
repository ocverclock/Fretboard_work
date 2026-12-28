// Dictionnaire d'accords : doigtés de référence transposés, sans DOM ni audio.
import { OPEN, midiAt, mod, pc, semis, spell } from './theory.js';

/* Chaque doigté est écrit comme on le lit (corde 6 -> corde 1, x = non jouée) pour une
   tonique de référence, puis déplacé. « ! » : seulement avec ses cordes à vide. */
const c = (name, suffix, group, minor, formula, shapes) => ({ name, suffix, group, minor, formula: formula.split(' '), shapes: shapes.split(', ').map(s => s.split(' ')) });
export const CHORDS = {
  maj: c('Majeur', '', 'Accords de base', false, '1 3 5', 'C x32010, A x02220, G 320003, E 022100, D xx0232'),
  min: c('Mineur', 'm', 'Accords de base', true, '1 b3 5', 'A x02210, E 022000, D xx0231, C x3101x'),
  7: c('Septième (7)', '7', 'Septièmes', false, '1 3 5 b7', 'C x32310!, C x3231x, A x02020, G 320001, E 020100, D xx0212'),
  maj7: c('Majeur 7 (maj7)', 'maj7', 'Septièmes', false, '1 3 5 7', 'C x32000, A x02120, G 320002, E 021100, E 0x110x, D xx0222'),
  m7: c('Mineur 7 (m7)', 'm7', 'Septièmes', true, '1 b3 5 b7', 'A x02010, E 020000, E 0x000x, D xx0211, C x3131x'),
  m7b5: c('Demi-diminué (m7♭5)', 'm7♭5', 'Septièmes', true, '1 b3 b5 b7', 'A x0101x, E 010030!, G 3x332x, D xx0111'),
  dim7: c('Diminué 7 (dim7)', 'dim7', 'Septièmes', true, '1 b3 b5 bb7', 'B x2313x, G 3x232x, D xx0101'),
  sus2: c('Suspendu 2 (sus2)', 'sus2', 'Suspendus', false, '1 2 5', 'A x02200, D xx0230, C x3001x, G 300033!, E 024400!'),
  sus4: c('Suspendu 4 (sus4)', 'sus4', 'Suspendus', false, '1 4 5', 'A x02230, E 022200, D xx0233, C x33011, G 330013!'),
  6: c('Sixte (6)', '6', 'Sixtes et neuvièmes', false, '1 3 5 6', 'C x32210, A x02222, G 320000, E 022120!, G 3x243x, D xx0202'),
  m6: c('Mineur 6 (m6)', 'm6', 'Sixtes et neuvièmes', true, '1 b3 5 6', 'A x02212, E 022020, G 3x233x, D xx0201'),
  9: c('Neuvième (9)', '9', 'Sixtes et neuvièmes', false, '1 3 5 b7 9', 'C x32333, E 020102, G 300001!, A x02423!, G xx5465'),
  add9: c('Neuvième ajoutée (add9)', 'add9', 'Sixtes et neuvièmes', false, '1 3 5 9', 'C x32030, E 022102!, A x02420!, G 300003!, G 3x5435, G xx5435'),
  dim: c('Diminué (dim)', 'dim', 'Diminué et augmenté', true, '1 b3 b5', 'A x0121x, E 0120xx, D xx0131'),
  aug: c('Augmenté (aug)', 'aug', 'Diminué et augmenté', false, '1 3 #5', 'C x32110, A x03221, E 0x211x, D xx0332'),
};
const HIGH = 15;

/** Barrés utiles : l'index sur la case la plus basse, puis un autre doigt si la main n'y suffit pas. */
export function fingering(frets) {
  const at = f => frets.flatMap((x, s) => (x === f ? [s] : []));
  const used = [...new Set(frets.filter(f => f > 0))].sort((a, b) => a - b), low = used[0], barres = [];
  let fingers = frets.filter(f => f > 0).length;
  // Un doigt couché ne peut couvrir ni une corde à vide ni une case plus basse.
  const lay = f => {
    let best = [], run = [];
    frets.forEach((x, s) => { if (x === f) { run.push(s); if (run.length > best.length) best = [...run]; } else if (x !== null && x < f) run = []; });
    if (best.length < 2) return;
    barres.push({ f, from: best[0], to: best.at(-1) }); fingers -= best.length - 1;
  };
  if (low && !frets.includes(0) && (fingers > 4 || at(low).length > 2)) lay(low);
  for (const f of used.slice(barres.length ? 1 : 0).reverse()) if (fingers > 4) lay(f);
  return { fingers, barres };
}

/** Toutes les positions d'un accord, du bas au haut du manche. */
export function voicings(root, type) {
  const t = CHORDS[type], by = new Map(t.formula.map(d => [mod(pc(root) + semis(d), 12), d])), seen = new Set(), out = [];
  for (const [ref, raw] of t.shapes) {
    const fixed = raw.endsWith('!'), base = [...raw.replace('!', '')].map(x => (x === 'x' ? null : +x));
    const low = Math.min(...base.filter(x => x !== null)), shift = mod(pc(root) - pc(ref) + low, 12) - low;
    if (fixed && shift) continue;
    const frets = base.map(x => (x === null ? null : x + shift)), key = frets.join();
    if (Math.max(...frets) > HIGH || seen.has(key)) continue;
    seen.add(key);
    const notes = frets.flatMap((f, s) => { if (f === null) return []; const deg = by.get(midiAt(s, f) % 12); return [{ s, f, deg, note: spell(root, deg), midi: OPEN[s] + f }]; });
    const press = frets.filter(f => f > 0);
    out.push({ frets, notes, open: frets.includes(0), low: Math.min(...press), high: Math.max(...press), missing: t.formula.filter(d => !notes.some(n => n.deg === d)), ...fingering(frets) });
  }
  return out.sort((a, b) => b.open - a.open || a.low - b.low || a.high - b.high);
}
