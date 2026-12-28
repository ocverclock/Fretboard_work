// Diagramme d'accord vertical en SVG. Mêmes classes de notes que le manche (board.js).
import { kindOf } from './board.js';
const X0 = 46, Y0 = 46, SG = 32, FG = 38, ROWS = 5;
/** label(note) donne le texte d'un rond ; v vient de voicings(). */
export function diagram(v, label, left = false, title = '') {
  const top = v.high <= ROWS ? 1 : v.low, W = X0 + 5 * SG + 28, H = Y0 + ROWS * FG + 12;
  const cx = s => X0 + (left ? 5 - s : s) * SG, cy = f => Y0 + (f - top + 0.5) * FG;
  let g = `<rect class="dwood" x="${X0}" y="${Y0}" width="${5 * SG}" height="${ROWS * FG}"/>`;
  for (let i = 0; i <= ROWS; i++) g += `<line class="${!i && top === 1 ? 'dnut' : 'dfret'}" x1="${X0}" x2="${X0 + 5 * SG}" y1="${Y0 + i * FG}" y2="${Y0 + i * FG}"/>`;
  for (let s = 0; s < 6; s++) g += `<line class="dstring" x1="${cx(s)}" x2="${cx(s)}" y1="${Y0}" y2="${Y0 + ROWS * FG}"/>`;
  if (top > 1) g += `<text class="dnum" x="${X0 - 31}" y="${cy(top) + 6}">${top}</text>`;
  for (const b of v.barres) {
    const a = Math.min(cx(b.from), cx(b.to));
    g += `<rect class="barre" x="${a - 15}" y="${cy(b.f) - 9}" width="${Math.abs(cx(b.to) - cx(b.from)) + 30}" height="18" rx="9"/>`;
  }
  v.frets.forEach((f, s) => { if (f === null) g += `<text class="mute" x="${cx(s)}" y="${Y0 - 14}">×</text>`; });
  for (const n of v.notes) {
    const x = cx(n.s), y = n.f ? cy(n.f) : Y0 - 20, t = label(n);
    g += `<g class="m ${kindOf(n.deg)}"><circle cx="${x}" cy="${y}" r="14.5"/><text x="${x}" y="${y + 4.5}" class="${t.length > 3 ? 'two' : ''}">${t}</text></g>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">${g}</svg>`;
}
