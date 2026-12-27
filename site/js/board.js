// Dessin du manche en SVG. marks: [{s,f,label,sub,kind,ring,dim,common,hot}]
import { LAST } from './theory.js';
const X0 = 62, FW = 66, SG = 36, Y0 = 34;
export const kindOf = d => ({ 1: 'root', 3: 'third', 5: 'fifth', 7: 'seventh' }[d.at(-1)] && !/^#|b2/.test(d)
  ? { 1: 'root', 3: 'third', 5: 'fifth', 7: 'seventh' }[d.at(-1)] : 'other');
export function board({ marks = [], zones = [], last = LAST, hit = false, left = false, active = null, title = 'Manche de guitare' }) {
  const W = X0 + last * FW + 26, H = Y0 + 5 * SG + 56;
  const mx = x => (left ? W - x : x);
  const cx = f => mx(f === 0 ? X0 - 24 : X0 + (f - 0.5) * FW);
  const cy = s => Y0 + (5 - s) * SG;
  const rect = (x, w, y, h, c) => `<rect class="${c}" x="${left ? W - x - w : x}" y="${y}" width="${w}" height="${h}"/>`;
  let g = rect(X0, last * FW, Y0 - 18, 5 * SG + 36, 'wood');
  for (const z of zones) {
    const a = z.lo === 0 ? X0 - 46 : X0 + (z.lo - 1) * FW;
    g += rect(a, X0 + z.hi * FW - a, Y0 - 18, 5 * SG + 36, `zone ${z.c || ''}`);
  }
  for (const f of [3, 5, 7, 9, 15, 17]) if (f <= last) g += `<circle class="inlay" cx="${cx(f)}" cy="${Y0 + 2.5 * SG}" r="7"/>`;
  if (last >= 12) for (const k of [1.5, 3.5]) g += `<circle class="inlay" cx="${cx(12)}" cy="${Y0 + k * SG}" r="7"/>`;
  for (let f = 0; f <= last; f++) {
    const x = mx(X0 + f * FW);
    g += `<line class="${f ? 'fret' : 'nut'}" x1="${x}" x2="${x}" y1="${Y0 - 18}" y2="${Y0 + 5 * SG + 18}"/>`;
    g += `<text class="num" x="${cx(f)}" y="${H - 12}">${f}</text>`;
  }
  for (let s = 0; s < 6; s++)
    g += `<line class="string${active && !active.includes(s) ? ' off' : ''}" x1="${mx(X0 - 46)}" x2="${mx(X0 + last * FW)}" y1="${cy(s)}" y2="${cy(s)}" stroke-width="${3.4 - s * 0.45}"/>`;
  for (const m of marks) {
    if (m.f > last) continue;
    const x = cx(m.f), y = cy(m.s), r = m.dim ? 11 : 16;
    g += `<g class="m ${m.kind || 'other'}${m.dim ? ' dim' : ''}${m.ring ? ' ring' : ''}${m.common ? ' common' : ''}" data-p="${m.s}-${m.f}">`
      + `<circle cx="${x}" cy="${y}" r="${r}"/>`
      + (m.sub ? `<text x="${x}" y="${y - 0.5}" class="two">${m.label}</text><text x="${x}" y="${y + 10.5}" class="sub">${m.sub}</text>`
        : m.label ? `<text x="${x}" y="${y + 4.6}" class="${m.label.length > 3 ? 'two' : ''}">${m.label}</text>` : '') + '</g>';
  }
  if (hit) for (let s = 0; s < 6; s++) for (let f = 0; f <= last; f++)
    g += `<rect class="hit" data-hit="${s}-${f}" x="${cx(f) - (f ? FW / 2 : 22)}" y="${cy(s) - SG / 2}" width="${f ? FW : 44}" height="${SG}"><title>Corde ${6 - s}, case ${f}</title></rect>`;
  return `<div class="neck" tabindex="0" role="group" aria-label="${title}"><svg viewBox="0 0 ${W} ${H}" style="min-width:${Math.round(W * 0.72)}px">${g}</svg></div>`;
}
/** Sur petit écran, amène la case demandée ou la zone étudiée au centre. */
export function center(root) {
  for (const n of root.querySelectorAll('.neck')) {
    const x = n.querySelector('.ask, .zone');
    if (!x) continue;
    const a = x.getBoundingClientRect(), b = n.getBoundingClientRect();
    n.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2;
  }
}
