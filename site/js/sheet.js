// Fiches A4 en SVG autonome : couleurs et traits sont des attributs, pas du CSS,
// pour un rendu identique dans un navigateur, Inkscape ou un logiciel d'impression.
const NS = 'http://www.w3.org/2000/svg';
const FILL = { root: '#ff9191', third: '#ffd47d', fifth: '#96caff', seventh: '#caaff0', other: '#eeeeee', blank: '#ffffff' };
const STYLE = {
  wood: { fill: '#ffffff', stroke: 'none' }, zone: { fill: '#fff3cc' }, inlay: { fill: '#d5d5d5' },
  fret: { stroke: '#8a8a8a', 'stroke-width': 2 }, nut: { stroke: '#111111', 'stroke-width': 7 }, string: { stroke: '#666666' },
  num: { fill: '#444444', 'font-size': 14, 'text-anchor': 'middle' },
};
const set = (el, o) => { for (const [k, v] of Object.entries(o)) el.setAttribute(k, v); };

/** Contenu d'un manche (sortie de board()) converti pour le papier. */
function paper(html) {
  const svg = new DOMParser().parseFromString(html, 'text/html').querySelector('svg');
  svg.querySelectorAll('.hit').forEach(x => x.remove()); // cases cliquables de l'écran
  for (const el of svg.querySelectorAll('[class]')) {
    const c = el.classList;
    for (const k in STYLE) if (c.contains(k)) set(el, STYLE[k]);
    if (c.contains('zone') && c.contains('next')) set(el, { fill: '#d6eaff', 'fill-opacity': 0.75 });
    if (c.contains('m')) {
      const kind = Object.keys(FILL).find(k => c.contains(k)) || 'other';
      const [stroke, w] = c.contains('common') ? ['#16803c', 4] : c.contains('ring') ? ['#000000', 4] : ['#555555', 1.5];
      set(el.querySelector('circle'), { fill: FILL[kind], stroke, 'stroke-width': w });
      for (const t of el.querySelectorAll('text'))
        set(t, { fill: '#111111', 'text-anchor': 'middle', 'font-weight': 700, 'font-size': t.classList.contains('sub') ? 10 : t.classList.contains('two') ? 11 : 13 });
    }
  }
  svg.querySelectorAll('[class],[data-p]').forEach(x => { x.removeAttribute('class'); x.removeAttribute('data-p'); });
  const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
  const ser = new XMLSerializer();
  return { w, h, body: [...svg.childNodes].map(n => ser.serializeToString(n)).join('').replaceAll(` xmlns="${NS}"`, '') };
}

/** necks: [{title, html}] ; dimensions en millimètres. */
export function sheet({ title, sub, necks, portrait }) {
  const [W, H] = portrait ? [210, 297] : [297, 210], M = 10, top = sub ? 29 : 22, foot = 14;
  const slot = (H - top - foot) / necks.length;
  const text = (x, y, size, s, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="#111111" ${extra}>${s}</text>`;
  let g = text(M, 16, 7.5, title, 'font-weight="700"') + (sub ? text(M, 23.5, 4.6, sub) : '');
  necks.forEach((n, i) => {
    const p = paper(n.html), head = n.title ? 6 : 1, k = Math.min((W - 2 * M) / p.w, (slot - head - 2) / p.h), y = top + i * slot;
    if (n.title) g += text(M, y + 4.5, 4.6, n.title, 'font-weight="700"');
    g += `<g transform="translate(${((W - p.w * k) / 2).toFixed(3)} ${(y + head).toFixed(3)}) scale(${k.toFixed(5)})">${p.body}</g>`;
  });
  g += text(M, H - 8, 3.8, 'Date : ____ /____ /____ &#160;&#160;&#160; Tempo : ________ &#160;&#160;&#160; À revoir : __________________________');
  return `<svg xmlns="${NS}" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif"><title>${title}</title><rect width="${W}" height="${H}" fill="#ffffff"/>${g}</svg>`;
}
