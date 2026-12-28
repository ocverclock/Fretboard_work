import * as T from './theory.js';
import * as A from './audio.js';
import { board, kindOf, center } from './board.js';
import { WEEKS, PHASES } from './curriculum.js';
import { db, save, importData, reset, mastery, due, nextDue, weekDone } from './store.js';
import * as Q from './quiz.js';
import { sheet, chordSheet } from './sheet.js';
import { CHORDS, voicings } from './chords.js';
import { diagram } from './diagram.js';

const main = document.querySelector('main');
const $ = (s, r = main) => r.querySelector(s);
const N = n => T.noteName(n, db.fr);
const opt = (v, l, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${l}</option>`;
const field = (id, label, opts) => `<label class="f" for="${id}">${label}<select id="${id}">${opts}</select></label>`;
const seg = (name, items, cur) => `<div class="seg" role="group" aria-label="${name}">${items.map(([v, l]) => `<button data-${name}="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
const pct = x => `${Math.round(x * 100)} %`;
const mmss = ms => `${Math.floor(ms / 60000)} min ${String(Math.round(ms / 1000) % 60).padStart(2, '0')} s`;
let engine = null; // horloge active (boucle, métronome, lecture)
const halt = () => { engine?.stop(); engine = null; A.silence(); };

/* ---------- Parcours ---------- */
const PLAN = [
  ['Rappel à voix haute', 3, 'Sans guitare et sans carte : récite les notes ou les degrés de la semaine.', null],
  ['Rappel actif', 7, 'L’exercice de la semaine, sans regarder la carte.', 'quiz'],
  ['Carte du jour', 8, 'Sur la guitare, joue lentement et nomme chaque note.', 'map'],
  ['Application musicale', 8, 'Sur une boucle d’accords, termine tes phrases sur une note d’accord.', 'prog'],
  ['Test et bilan', 4, 'Refais une série courte et regarde ce qui bloque.', 'free'],
];
let timer = null;
function parcours() {
  const w = WEEKS[db.week - 1], st = db.weeks[w.n] || {}, late = due(), nx = nextDue();
  const last = db.sessions.filter(s => s.week === w.n && !s.retest).at(-1);
  const step = (ok, t, sub) => `<li class="${ok ? 'ok' : ''}"><b>${t}</b><span>${sub}</span></li>`;
  main.innerHTML = `
  <section class="band hero"><div class="wrap">
    <p class="where">Semaine ${w.n} sur 24, phase ${w.phase} : ${PHASES[w.phase]}</p>
    <h1>${w.title}</h1><p class="lead">${w.goal}</p>
    <div class="row">${w.map ? '<button class="big light" data-go="map">Voir la carte</button>' : ''}<button class="big" data-go="quiz">Lancer l’exercice</button>${w.prog ? '<button class="big light" data-go="prog">Jouer sur la boucle</button>' : ''}</div>
    ${w.map ? drawMap({ ...mapDefaults, ...w.map, compare: 'none' }) : drawMap({ ...mapDefaults, shape: 'all', layer: 'chord' })}
  </div></section>
  ${late.length ? `<section class="band alert"><div class="wrap row"><p><b>${late.length} contrôle${late.length > 1 ? 's' : ''} à 48 h.</b> Refais la même série : c’est la mémoire qu’on mesure, pas la chance.</p><button class="big" data-go="retest">Refaire maintenant</button></div></section>` : ''}
  <section class="band"><div class="wrap two">
    <div><h2>À jouer cette semaine</h2><ul class="play">${w.play.map(x => `<li>${x}</li>`).join('')}</ul>
      ${w.extra ? `<h3>Exercices complémentaires</h3><div class="row">${w.extra.map(([l], k) => `<button class="ghost" data-extra="${k}">${l}</button>`).join('')}</div>` : ''}
      <h2>Pour valider</h2><ol class="valid">
        ${step(st.quiz, '90 % à l’exercice', last ? `Dernier essai : ${pct(last.score)} en ${mmss(last.time)}` : 'Et moins de 20 secondes par question en moyenne')}
        ${step(st.keep, 'Même série 48 heures plus tard', st.quiz && !st.keep && nx ? `Prochain contrôle : ${new Date(nx).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}` : 'La série te sera reproposée ici')}
        ${step(st.self, 'Avec la guitare', `<label class="chk"><input type="checkbox" id="self" ${st.self ? 'checked' : ''}> ${w.check}</label>`)}
      </ol>
      ${weekDone(w.n) ? (w.n < 24 ? '<button class="big" data-go="nextweek">Passer à la semaine suivante</button>' : '<p><b>Cursus terminé. Bravo !</b></p>') : ''}
    </div>
    <div class="today"><h2>Séance de 30 minutes</h2><ol>${PLAN.map(([t, m, d, g], k) => `<li id="p${k}"><div><b>${t}</b> <span>${m} min</span><p>${d}</p></div>${g && (g === 'free' || w[g]) ? `<button class="ghost" data-go="${g}">Ouvrir</button>` : ''}</li>`).join('')}</ol>
      <button class="big" data-go="timer">${timer ? 'Arrêter la séance' : 'Démarrer la séance'}</button></div>
  </div></section>
  <section class="band tint"><div class="wrap"><h2>Les 24 semaines</h2><p>Avance quand la semaine est validée. Tout reste ouvert si tu connais déjà le début.</p>
    ${PHASES.slice(1).map((ph, k) => `<h3>${ph}</h3><div class="weeks">${WEEKS.filter(x => x.phase === k + 1).map(x => { const s = db.weeks[x.n] || {}, d = !!s.quiz + !!s.keep + !!s.self; return `<button data-week="${x.n}" class="${weekDone(x.n) ? 'done' : ''}" ${x.n === w.n ? 'aria-current="step"' : ''}><b>${x.n}</b><span>${x.title}</span><small>${d === 3 ? 'validée' : d ? `${d} sur 3` : ''}</small></button>`; }).join('')}</div>`).join('')}
  </div></section>`;
  main.onclick = e => {
    const h = e.target.closest('[data-hit]');
    if (h) return A.play(T.midiAt(...h.dataset.hit.split('-').map(Number)));
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.week) { db.week = +b.dataset.week; save(); parcours(); scrollTo(0, 0); }
    else if (b.dataset.extra) startQuiz(w.extra[+b.dataset.extra][1]);
    else if (b.dataset.go === 'map') { map = { ...mapDefaults, ...w.map }; go('manche'); }
    else if (b.dataset.go === 'quiz') startQuiz(w.quiz, { week: w.n });
    else if (b.dataset.go === 'free') startQuiz({ ...w.quiz, count: 12, seed: null });
    else if (b.dataset.go === 'prog') { prog = { ...progDefaults, ...w.prog }; go('progressions'); }
    else if (b.dataset.go === 'retest') { const s = late[0]; startQuiz(s.cfg, { week: s.week, retest: s }); }
    else if (b.dataset.go === 'nextweek') { db.week++; save(); parcours(); scrollTo(0, 0); }
    else if (b.dataset.go === 'timer') toggleTimer();
  };
  center(main);
  $('#self').onchange = e => { db.weeks[w.n] = { ...st, self: e.target.checked }; save(); parcours(); };
}
const bar = document.querySelector('#timer');
function toggleTimer() {
  if (timer) { clearInterval(timer); timer = null; bar.hidden = true; if (route() === 'parcours') parcours(); return; }
  const t0 = Date.now(); let cur = -1;
  const tick = () => {
    let s = (Date.now() - t0) / 1000, k = 0;
    while (k < PLAN.length && s >= PLAN[k][1] * 60) s -= PLAN[k++][1] * 60;
    if (k === PLAN.length) { A.strum([48, 55, 60, 64, 67]); return toggleTimer(); }
    if (k !== cur) { if (cur >= 0) A.play(76); cur = k; }
    const r = Math.ceil(PLAN[k][1] * 60 - s);
    bar.querySelector('span').textContent = `${PLAN[k][0]} : ${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
  };
  bar.hidden = false; A.audio(); timer = setInterval(tick, 500); tick();
  if (route() === 'parcours') $('[data-go=timer]').textContent = 'Arrêter la séance';
}
bar.querySelector('button').onclick = toggleTimer;

/* ---------- Manche ---------- */
const mapDefaults = { root: 'G', profile: 'majeur', shape: 'E', layer: 'scale', label: 'mixte', link: false, compare: 'none', bpm: 72 };
let map = { ...mapDefaults }, shown = new Set();
function mapData(m, zone) {
  const pr = T.PROFILES[m.profile], sh = m.shape === 'all' ? null : T.shapeAt(m.root, m.shape, pr.tpl);
  const z = zone || sh;
  const nx = sh && m.link ? T.shapeAt(m.root, T.nextShape(m.shape), pr.tpl, sh.start) : null;
  const degs = m.layer === 'tonic' ? ['1'] : m.layer === 'chord' ? pr.chord : pr.formula;
  const v = new Set(sh && !zone ? sh.voicing.map(p => `${p.s}-${p.f}`) : []);
  const notes = T.positions(m.root, degs).filter(p => !z || (p.f >= z.lo && p.f <= Math.max(z.hi, nx?.hi ?? 0)));
  return { pr, z, nx, v, notes };
}
function drawMap(m, zone, hot) {
  const { z, nx, v, notes } = mapData(m, zone), added = T.PROFILES[m.profile].added;
  const marks = notes.map(p => {
    const n = N(p.note), d = T.pretty(p.deg), hide = m.label === 'none' && !shown.has(`${p.s}-${p.f}`);
    return { ...p, kind: hide ? 'blank' : kindOf(p.deg), ring: v.has(`${p.s}-${p.f}`), common: !hide && p.deg === added,
      label: hide ? '' : m.label === 'degre' ? d : n, sub: !hide && (m.label === 'mixte' || m.label === 'none') ? d : '' };
  });
  const zones = z ? [{ lo: z.lo, hi: z.hi }] : [];
  if (nx) zones.push({ lo: nx.lo, hi: nx.hi, c: 'next' });
  return board({ marks, zones, hit: true, left: db.left, title: `Manche en ${N(m.root)}` });
}
/** Seconde tonalité à comparer, ou null. */
function compared() {
  if (!['majeur', 'mineur'].includes(map.profile) || map.compare === 'none') return null;
  const minor = T.PROFILES[map.profile].minor, r = map.compare === 'parallel' ? map.root : T.spell(map.root, minor ? 'b3' : '6');
  return { root: T.rootsFor(!minor).includes(r) ? r : T.respell(r, !minor), profile: minor ? 'majeur' : 'mineur' };
}
function manche() {
  const pr = T.PROFILES[map.profile], minor = pr.minor;
  if (!T.rootsFor(minor).includes(map.root)) map.root = T.respell(map.root, minor);
  const { z, nx } = mapData(map);
  const canCmp = map.profile === 'majeur' || map.profile === 'mineur', o = compared();
  const head = (k, n) => `<div class="row cmp"><h2>${N(k.root)} ${k.profile}</h2><button class="big" data-listen="${n}">Écouter ${N(k.root)} ${k.profile}</button></div>`;
  const second = o ? `${head(o, 2)}<div id="b2">${drawMap({ ...map, ...o, link: false }, z)}</div>
      <p>${map.compare === 'relative' ? `Mêmes notes que ${N(map.root)} ${map.profile}, autre centre : les degrés changent, pas les cases.` : 'Même tonique : seules les cases des degrés 3, 6 et 7 bougent d’une case.'}</p>` : '';
  const groups = [...new Set(Object.values(T.PROFILES).map(x => x.group))];
  const f = pr.formula.map(d => `<li class="${kindOf(d)}${d === pr.added ? ' add' : ''}"><b>${N(T.spell(map.root, d))}</b><span>${T.pretty(d)}</span></li>`).join('');
  main.innerHTML = `<section class="band"><div class="wrap">
    <h1>Manche</h1>
    <div class="controls">
      ${field('root', 'Tonique', T.rootsFor(minor).map(r => opt(r, N(r), map.root)).join(''))}
      ${field('profile', 'Gamme ou accord', groups.map(g => `<optgroup label="${g}">${Object.entries(T.PROFILES).filter(([, x]) => x.group === g).map(([k, x]) => opt(k, x.name, map.profile)).join('')}</optgroup>`).join(''))}
      ${field('label', 'Étiquettes', [['mixte', 'Note et degré'], ['note', 'Notes'], ['degre', 'Degrés'], ['none', 'Cachées, clic pour vérifier']].map(([v, l]) => opt(v, l, map.label)).join(''))}
      ${canCmp ? field('compare', 'Comparer', [['none', 'Non'], ['parallel', 'Même tonique, autre mode'], ['relative', 'Tonalité relative']].map(([v, l]) => opt(v, l, map.compare)).join('')) : ''}
    </div>
    <div class="row">${seg('shape', [['all', 'Tout le manche'], ...T.SHAPES.map(s => [s, `Forme ${s}`])], map.shape)}
      ${seg('layer', [['tonic', 'Toniques'], ['chord', 'Accord'], ['scale', 'Gamme']], map.layer)}</div>
    <ul class="formula">${f}</ul>
    ${second ? head(map, 1) : ''}<div id="b1">${drawMap(map)}</div>${second}
    <div class="row">
      ${second ? '' : '<button class="big" data-listen="1">Écouter</button>'}
      <button class="ghost" id="metro">Métronome</button>
      <label class="f inline" for="bpm">Tempo <input id="bpm" type="range" min="40" max="180" value="${map.bpm}"><output>${map.bpm}</output></label>
      ${map.shape !== 'all' ? `<label class="chk"><input type="checkbox" id="link" ${map.link ? 'checked' : ''}> Montrer la forme suivante (${T.nextShape(map.shape)})</label>` : ''}
      <button class="ghost" id="a4">Fiche A4 à imprimer</button>
    </div>
    <p class="hint">${pr.tip ? pr.tip + ' La note ajoutée a un contour vert. ' : ''}${map.shape !== 'all' ? 'Les notes au contour blanc épais forment l’accord à plaquer. ' : ''}${nx ? `La zone commune aux formes ${map.shape} et ${T.nextShape(map.shape)} est l’endroit où passer de l’une à l’autre.` : 'Clique une case pour l’entendre.'}</p>
  </div></section>`;
  center(main);
  $('#root').onchange = e => set({ root: e.target.value });
  $('#profile').onchange = e => set({ profile: e.target.value, compare: 'none' });
  $('#label').onchange = e => set({ label: e.target.value });
  if (canCmp) $('#compare').onchange = e => set({ compare: e.target.value });
  if ($('#link')) $('#link').onchange = e => set({ link: e.target.checked });
  $('#bpm').oninput = e => { map.bpm = +e.target.value; e.target.nextElementSibling.textContent = map.bpm; engine?.setBpm(engine.metro ? map.bpm : map.bpm * 2); };
  main.onclick = e => {
    const h = e.target.closest('[data-hit]'), b = e.target.closest('button');
    if (h) {
      const [s, fr] = h.dataset.hit.split('-').map(Number);
      A.play(T.midiAt(s, fr));
      if (map.label === 'none') { const k = `${s}-${fr}`; shown.has(k) ? shown.delete(k) : shown.add(k); const n = $('#b1 .neck'), x = n.scrollLeft; $('#b1').innerHTML = drawMap(map); $('#b1 .neck').scrollLeft = x; }
    } else if (!b) return;
    else if (b.dataset.shape) set({ shape: b.dataset.shape });
    else if (b.dataset.layer) set({ layer: b.dataset.layer });
    else if (b.id === 'a4') openSheet();
    else if (b.id === 'metro') {
      const was = engine?.metro; stopMap(); if (was) return;
      engine = A.clock(map.bpm, (n, t) => A.click(t, n % 4 === 0)); engine.metro = true; b.textContent = 'Arrêter le métronome';
    } else if (b.dataset.listen) playMap(+b.dataset.listen);
  };
}
function stopMap() {
  halt();
  main.querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
  if ($('#metro')) $('#metro').textContent = 'Métronome';
  main.querySelectorAll('[data-listen]').forEach(b => { if (b.dataset.label) b.textContent = b.dataset.label; });
}
function set(o) { halt(); const y = scrollY; shown.clear(); Object.assign(map, o); manche(); scrollTo(0, y); }
/** Joue le manche n (1 : principal, 2 : comparé). Un second appui arrête ; l'autre bouton bascule. */
function playMap(n) {
  const same = engine?.neck === n; stopMap(); if (same) return;
  const b = $(`[data-listen="${n}"]`), zone = mapData(map).z;
  let { notes } = n === 2 ? mapData({ ...map, ...compared(), link: false }, zone) : mapData(map);
  const seen = new Set();
  notes = notes.sort((a, z) => a.midi - z.midi || a.f - z.f).filter(p => !seen.has(p.midi) && seen.add(p.midi));
  const from = Math.max(0, notes.findIndex(p => p.deg === '1'));
  notes = notes.slice(from); // on part toujours de la tonique
  const seq = [...notes, ...notes.slice(0, -1).reverse()];
  b.dataset.label = b.textContent; b.textContent = 'Arrêter';
  engine = A.clock(map.bpm * 2, (k, t) => { if (seq[k]) A.play(seq[k].midi, t, 0.6, 0.9); }, k => {
    main.querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
    if (!seq[k]) return stopMap();
    $(`#b${n} [data-p="${seq[k].s}-${seq[k].f}"]`)?.classList.add('hot');
  });
  engine.neck = n;
}

/* ---------- Accords ---------- */
const dico = { root: 'C', type: 'maj', label: 'note' };
const where = v => (v.open ? 'Avec cordes à vide' : `Cases ${v.low} à ${v.high}`);
const spelled = v => v.frets.map((f, s) => `corde ${6 - s} ${f === null ? 'non jouée' : f ? `case ${f}` : 'à vide'}`).join(', ');
const barred = v => v.barres.map(b => `barré case ${b.f}`).join(', ');
const drawChord = v => diagram(v, n => (dico.label === 'note' ? N(n.note) : T.pretty(n.deg)), db.left, spelled(v));
const chordName = () => { const x = CHORDS[dico.type].suffix; return N(dico.root) + (db.fr && /^(maj|sus|add|dim|aug)/.test(x) ? ' ' : '') + x; }; // « Sol maj7 » mais « Gmaj7 »
function accords() {
  const t = CHORDS[dico.type];
  if (!T.rootsFor(t.minor).includes(dico.root)) dico.root = T.respell(dico.root, t.minor);
  const all = voicings(dico.root, dico.type);
  // Ordre écrit ici : JavaScript range les clés numériques (6, 7, 9) en premier.
  const order = ['Accords de base', 'Septièmes', 'Suspendus', 'Sixtes et neuvièmes', 'Diminué et augmenté'];
  main.innerHTML = `<section class="band"><div class="wrap">
    <h1>Accords</h1>
    <div class="controls">
      ${field('croot', 'Note', T.rootsFor(t.minor).map(r => opt(r, N(r), dico.root)).join(''))}
      ${field('ctype', 'Type d’accord', order.map(g => `<optgroup label="${g}">${Object.entries(CHORDS).filter(([, x]) => x.group === g).map(([k, x]) => opt(k, x.name, dico.type)).join('')}</optgroup>`).join(''))}
      ${field('clabel', 'Dans les ronds', opt('note', 'Notes', dico.label) + opt('degre', 'Degrés', dico.label))}
      <button class="ghost" id="a4">Fiche A4 à imprimer</button>
    </div>
    <h2 class="cname">${chordName()}</h2>
    <ul class="formula">${t.formula.map(d => `<li class="${kindOf(d)}"><b>${N(T.spell(dico.root, d))}</b><span>${T.pretty(d)}</span></li>`).join('')}</ul>
    <ul class="dico">${all.map((v, i) => `<li><h3>${where(v)}</h3>${drawChord(v)}
      <p>${[barred(v), v.missing.length ? 'sans la quinte' : ''].filter(Boolean).join(', ')}</p>
      <button class="big" data-v="${i}" aria-label="Écouter ${chordName()}, ${where(v)}">▶ Écouter</button></li>`).join('')}</ul>
    <p class="hint">Corde grave ${db.left ? 'à droite' : 'à gauche'}. × : corde à ne pas jouer. Rond au-dessus du manche : corde à vide. Le chiffre à gauche est le numéro de la case.</p>
  </div></section>`;
  const set = o => { halt(); const id = document.activeElement?.id; Object.assign(dico, o); accords(); if (id) document.getElementById(id)?.focus(); };
  $('#croot').onchange = e => set({ root: e.target.value });
  $('#ctype').onchange = e => set({ type: e.target.value });
  $('#clabel').onchange = e => set({ label: e.target.value });
  main.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'a4') return openChordSheet(all);
    A.silence(); A.strum(all[+b.dataset.v].notes.map(n => n.midi), 0, 0.32, 3);
  };
}
function openChordSheet(all) {
  halt();
  const t = CHORDS[dico.type], title = `Accord ${chordName()}`;
  showSheet({
    portrait: true, about: 'Toutes les positions affichées, avec la place pour tes notes.', file: `accord-${dico.root}-${t.suffix || 'majeur'}`,
    svg: chordSheet({ title, sub: t.formula.map(d => `${T.pretty(d)} = ${N(T.spell(dico.root, d))}`).join(' &#160; '), items: all.map(v => ({ title: where(v), sub: barred(v), html: drawChord(v) })) }),
  });
}

/* ---------- Fiches A4 ---------- */
const SHEETS = {
  carte: ['La carte affichée', 'Ce que tu vois à l’écran, avec la comparaison si elle est active.'],
  couches: ['Toniques, accord, gamme', 'Trois manches, une couche à la fois.'],
  formes: ['Les cinq formes CAGED', 'Une forme par manche, dans l’ordre du manche.'],
  trous: ['À compléter', 'Les ronds sont vides, à toi d’écrire les notes ou les degrés.'],
  vierge: ['Manches vierges', 'Cinq manches vides pour tes propres schémas.'],
};
let sheetKind = 'carte';
function makeSheet(kind) {
  const pr = T.PROFILES[map.profile], lab = map.label === 'none' ? 'mixte' : map.label, m = { ...map, label: lab };
  const form = map.shape === 'all' ? '' : `, forme ${map.shape}`, plain = pr.name.replace(' et sa gamme', '');
  const base = `${N(map.root)} : ${plain.charAt(0).toLowerCase()}${plain.slice(1)}`;
  const full = pr.formula.map(d => `${T.pretty(d)} = ${N(T.spell(map.root, d))}`).join(' &#160; ');
  const legend = map.shape === 'all' || kind === 'vierge' ? '' : ' &#160; | &#160; contour noir : accord à plaquer';
  if (kind === 'vierge') return { title: 'Manches vierges', portrait: true, necks: Array.from({ length: 5 }, () => ({ html: board({ left: db.left }) })) };
  if (kind === 'formes') {
    const order = T.SHAPES.map(s => T.shapeAt(map.root, s, pr.tpl)).sort((a, b) => a.lo - b.lo || a.start - b.start);
    return { title: base, sub: full, portrait: true, necks: order.map(z => ({ title: `Forme ${z.shape}, cases ${z.lo} à ${z.hi}`, html: drawMap({ ...m, shape: z.shape, link: false }) })) };
  }
  if (kind === 'couches') return { title: base + form, sub: full + legend, necks: [['tonic', 'Toniques'], ['chord', 'Accord'], ['scale', 'Gamme']].map(([layer, title]) => ({ title, html: drawMap({ ...m, layer }) })) };
  if (kind === 'trous') {
    const keep = shown; shown = new Set(); // des ronds vides, même si des notes ont été révélées à l'écran
    const html = drawMap({ ...map, label: 'none' }); shown = keep;
    return { title: base + form, sub: `Formule : ${pr.formula.map(T.pretty).join(' ')}`, necks: [{ title: 'Les notes', html }, { title: 'Les degrés', html }, { title: 'De mémoire, sans repère', html: board({ left: db.left }) }] };
  }
  const o = compared();
  return { title: base + form, sub: full + legend, necks: [{ title: o ? base : '', html: drawMap(m) }, ...(o ? [{ title: `${N(o.root)} ${o.profile}`, html: drawMap({ ...m, ...o, link: false }, mapData(map).z) }] : [])] };
}
function openSheet() {
  halt();
  const draw = () => {
    const o = makeSheet(sheetKind), what = sheetKind === 'vierge' ? 'manches-vierges' : `${map.root}-${map.profile}${map.shape === 'all' || sheetKind === 'formes' ? '' : `-forme-${map.shape}`}-${sheetKind}`;
    const d = showSheet({ svg: sheet(o), portrait: o.portrait, about: SHEETS[sheetKind][1], file: what, extra: `<div class="controls">${field('skind', 'Contenu', Object.entries(SHEETS).map(([k, [l]]) => opt(k, l, sheetKind)).join(''))}</div>` });
    d.querySelector('#skind').onchange = e => { sheetKind = e.target.value; draw(); d.querySelector('#skind').focus(); };
  };
  draw();
}
/** Aperçu, téléchargement et impression, communs aux fiches du manche et des accords. */
function showSheet({ svg, portrait, about, file, extra = '' }) {
  const d = document.querySelector('#sheet');
  d.innerHTML = `<div class="shead"><h2>Fiche A4</h2><button class="ghost" id="sclose">Fermer</button></div>${extra}
      <p>${about} Format ${portrait ? 'portrait' : 'paysage'}.</p><div class="paper">${svg}</div>
      <div class="row"><button class="big" id="sdl">Télécharger le SVG</button><button class="ghost" id="sprint">Imprimer</button></div>`;
  d.querySelector('#sclose').onclick = () => d.close();
  d.querySelector('#sdl').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n', svg], { type: 'image/svg+xml' }));
    a.download = `fretboard-${file.replaceAll('#', 'd').replaceAll('♭', 'b').replaceAll('+', '-plus-')}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  d.querySelector('#sprint').onclick = () => { document.querySelector('#page').textContent = `@page{size:A4 ${portrait ? 'portrait' : 'landscape'};margin:0}`; print(); };
  if (!d.open) d.showModal();
  return d;
}

/* ---------- Exercices ---------- */
let quizCfg = Q.norm({ type: 'name', count: 24 });
let running = null;
function startQuiz(cfg, meta = {}) {
  // Une série de semaine a une graine : on peut la refaire à l'identique 48 h plus tard.
  const c = Q.norm({ ...cfg, seed: meta.week ? (meta.retest ? cfg.seed : Math.floor(Math.random() * 1e9)) : null });
  running = { c, meta }; go('exercices');
}
function exercices() {
  if (running) {
    const { c, meta } = running; running = null;
    main.innerHTML = '<div class="band"><div class="wrap" id="q"></div></div>';
    main.onclick = null;
    A.audio();
    return Q.run($('#q'), c, { adaptive: !meta.week, onQuit: () => (meta.week ? go('parcours') : exercices()), onDone: r => result(r, meta) });
  }
  const c = quizCfg, brd = !['ear', 'chord'].includes(c.type), key = ['degree', 'double', 'chord'].includes(c.type);
  main.innerHTML = `<section class="band"><div class="wrap"><h1>Exercices</h1>
    <p>Les positions que tu rates ou que tu trouves lentement reviennent plus souvent.</p>
    <div class="types">${Object.entries(Q.TYPES).map(([k, [t, d]]) => `<button data-type="${k}" aria-pressed="${k === c.type}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
    <div class="controls">
      ${key ? field('qmode', 'Mode', opt('0', 'Majeur', +c.minor) + opt('1', 'Mineur naturel', +c.minor)) + field('qroot', 'Tonique', T.rootsFor(c.minor).map(r => opt(r, N(r), c.root)).join('')) : ''}
      ${c.type === 'ear' ? field('qset', 'Degrés à distinguer', Object.entries(Q.EAR_SETS).map(([k, l]) => opt(k, l, c.set)).join('')) : ''}
      ${c.type === 'chord' ? field('qsev', 'Accords', opt('0', 'Triades', +c.seventh) + opt('1', 'Septièmes', +c.seventh)) : ''}
      ${brd && !key ? field('qchr', 'Notes', opt('0', 'Naturelles', +c.chroma) + opt('1', 'Avec dièses et bémols', +c.chroma)) : ''}
      ${brd ? field('qzone', 'Cases', [[0, 5], [0, 12], [3, 8], [5, 10], [7, 12], [0, 15]].map(([a, b]) => opt(`${a}-${b}`, `${a} à ${b}`, `${c.lo}-${c.hi}`)).join('')) : ''}
      ${field('qcount', 'Questions', [8, 12, 24, 32].map(n => opt(n, n, c.count)).join(''))}
    </div>
    ${brd ? `<fieldset class="strs"><legend>Cordes</legend>${[5, 4, 3, 2, 1, 0].map(s => `<label class="chk"><input type="checkbox" data-s="${s}" ${c.strings.includes(s) ? 'checked' : ''}> ${6 - s} (${N(T.SHARPS[T.OPEN[s] % 12])})</label>`).join('')}</fieldset>` : ''}
    ${c.type === 'guitar' ? '<p class="hint">Accorde-toi d’abord et joue une note à la fois. Le micro reconnaît la hauteur, pas la corde : à toi de rester honnête sur ce point. Le son ne quitte pas ton appareil.</p>' : ''}
    <button class="big" id="start">Commencer</button></div></section>`;
  const upd = o => { quizCfg = Q.norm({ ...quizCfg, ...o }); const y = scrollY; exercices(); scrollTo(0, y); };
  const on = (id, fn) => { const x = $('#' + id); if (x) x.onchange = () => upd(fn(x.value)); };
  on('qmode', v => ({ minor: v === '1', root: T.respell(c.root, v === '1') })); on('qroot', v => ({ root: v })); on('qset', v => ({ set: v }));
  on('qsev', v => ({ seventh: v === '1' })); on('qchr', v => ({ chroma: v === '1' })); on('qcount', v => ({ count: +v }));
  on('qzone', v => { const [lo, hi] = v.split('-').map(Number); return { lo, hi }; });
  main.querySelectorAll('[data-s]').forEach(x => (x.onchange = () => {
    const strings = [...main.querySelectorAll('[data-s]:checked')].map(y => +y.dataset.s);
    if (strings.length) upd({ strings }); else x.checked = true;
  }));
  main.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.type) upd({ type: b.dataset.type }); else if (b.id === 'start') startQuiz(quizCfg);
  };
}
function result(r, meta) {
  const s = { at: Date.now(), cfg: r.cfg, score: r.score, time: r.time, pass: r.pass && !!meta.week, week: meta.week || null, retest: !!meta.retest };
  db.sessions.push(s); db.sessions = db.sessions.slice(-300);
  if (meta.week) {
    const w = (db.weeks[meta.week] ||= {});
    if (meta.retest) { meta.retest.kept = true; if (r.pass) w.keep = true; else w.quiz = false; } else if (r.pass) w.quiz = true;
  }
  save();
  const per = [5, 4, 3, 2, 1, 0].map(x => [6 - x, r.misses.filter(m => m.s === x).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const slow = r.score >= 0.9 && !r.pass;
  const msg = meta.retest ? (r.pass ? 'Deux jours après, c’est toujours là : acquis.' : 'La mémoire n’a pas tenu. Repasse l’exercice, un nouveau contrôle suivra dans 48 h.')
    : r.pass ? (meta.week ? 'Critère atteint. La même série te sera reproposée dans 48 heures.' : 'Critère atteint. Élargis la zone ou ajoute les altérations.')
      : slow ? 'Tout est juste, mais encore trop lent : vise moins de 20 secondes par question.' : 'Réduis la zone ou le nombre de cordes avant d’ajouter quoi que ce soit.';
  main.innerHTML = `<section class="band"><div class="wrap result"><h1>${pct(r.score)}</h1><p class="lead">${r.good} sur ${r.total} en ${mmss(r.time)}, soit ${(r.time / r.total / 1000).toFixed(1).replace('.', ',')} s par question.</p>
    <p>${msg}</p>${per.length ? `<p>Corde la plus fragile : ${per[0][0]} (${per[0][1]} erreur${per[0][1] > 1 ? 's' : ''}).</p>` : ''}
    <div class="row"><button class="big" id="re">Nouvelle série</button><button class="ghost" id="back">${meta.week ? 'Retour au parcours' : 'Changer de réglages'}</button></div></div></section>`;
  main.onclick = e => {
    if (e.target.id === 're') startQuiz(r.cfg, meta.week ? { week: meta.week } : {});
    if (e.target.id === 'back') meta.week ? go('parcours') : exercices();
  };
}

/* ---------- Progressions ---------- */
const progDefaults = { root: 'G', minor: false, name: 'I – IV – V – I', seventh: false, target: 'all', zone: '0-17', bpm: 72, beats: 4, click: true, chords: true };
let prog = { ...progDefaults };
const TARGETS = { all: 'Arpège complet', root: 'Fondamentales', third: 'Tierces', guide: 'Tierces et septièmes' };
function progressions() {
  if (!T.PROGRESSIONS[prog.minor][prog.name]) prog.name = Object.keys(T.PROGRESSIONS[prog.minor])[0];
  prog.root = T.respell(prog.root, prog.minor);
  if (prog.target === 'guide') prog.seventh = true;
  const chords = T.PROGRESSIONS[prog.minor][prog.name].map(i => T.diatonic(prog.root, prog.minor, i, prog.seventh));
  const nm = c => `${N(c.root)}${c.suffix}`;
  main.innerHTML = `<section class="band"><div class="wrap"><h1>Progressions</h1>
    <div class="controls">
      ${field('pmode', 'Mode', opt('0', 'Majeur', +prog.minor) + opt('1', 'Mineur naturel', +prog.minor))}
      ${field('proot', 'Tonique', T.rootsFor(prog.minor).map(r => opt(r, N(r), prog.root)).join(''))}
      ${field('pname', 'Progression', Object.keys(T.PROGRESSIONS[prog.minor]).map(k => opt(k, k, prog.name)).join(''))}
      ${field('psev', 'Accords', opt('0', 'Triades', +prog.seventh) + opt('1', 'Septièmes', +prog.seventh))}
      ${field('ptar', 'Notes à viser', Object.entries(TARGETS).map(([k, l]) => opt(k, l, prog.target)).join(''))}
      ${field('pzone', 'Zone du manche', [['0-17', 'Tout'], ['0-4', 'Cases 0 à 4'], ['2-7', 'Cases 2 à 7'], ['5-10', 'Cases 5 à 10'], ['7-12', 'Cases 7 à 12']].map(([k, l]) => opt(k, l, prog.zone)).join(''))}
    </div>
    <div class="chords">${chords.map((c, k) => `<button data-c="${k}"><small>${c.roman}</small><b>${nm(c)}</b><span>${c.notes.map(N).join(' ')}</span></button>`).join('')}</div>
    <div id="pb"></div><p class="hint" id="ph" aria-live="off"></p>
    <div class="row"><button class="big" id="loop">Lancer la boucle</button>
      <label class="f inline" for="pbpm">Tempo <input id="pbpm" type="range" min="40" max="160" value="${prog.bpm}"><output>${prog.bpm}</output></label>
      ${field('pbeats', 'Temps par accord', [2, 4, 8].map(n => opt(n, n, prog.beats)).join(''))}
      <label class="chk"><input type="checkbox" id="pclick" ${prog.click ? 'checked' : ''}> Clic</label>
      <label class="chk"><input type="checkbox" id="pch" ${prog.chords ? 'checked' : ''}> Accords</label></div>
  </div></section>`;
  const [lo, hi] = prog.zone.split('-').map(Number);
  let cur = 0;
  function show(k) {
    cur = k;
    const c = chords[k], nx = chords[(k + 1) % chords.length], nset = new Set(nx.notes.map(T.pc));
    const want = { all: () => true, root: d => d === '1', third: d => d.endsWith('3'), guide: d => /[37]$/.test(d) }[prog.target];
    const marks = T.positions(c.root, c.degrees, lo, hi).map(p => ({ ...p, kind: kindOf(p.deg), dim: !want(p.deg), label: want(p.deg) ? N(p.note) : '', sub: want(p.deg) ? T.pretty(p.deg) : '', common: nset.has(T.pc(p.note)) }));
    const el = $('#pb'), x = el.querySelector('.neck')?.scrollLeft || 0;
    el.innerHTML = board({ marks, hit: true, left: db.left, title: `Notes de ${nm(c)}` });
    el.querySelector('.neck').scrollLeft = x;
    main.querySelectorAll('[data-c]').forEach((b, j) => b.setAttribute('aria-pressed', j === k));
    const com = c.notes.filter(n => nset.has(T.pc(n)));
    $('#ph').textContent = T.pc(nx.root) === T.pc(c.root) ? `L’accord suivant est encore ${nm(nx)}.` : com.length ? `Vers ${nm(nx)} : garde ${com.map(N).join(' ou ')} (contour vert), ou vise sa tierce ${N(nx.notes[1])}.` : `Vers ${nm(nx)} : aucune note commune, vise sa tierce ${N(nx.notes[1])}.`;
  }
  const voice = c => { const r = 40 + T.mod(T.pc(c.root) - 40, 12); let last = r + 7; return [r, ...c.notes.map(n => (last += T.mod(T.pc(n) - last, 12) || 12))]; };
  show(0);
  const upd = o => { halt(); Object.assign(prog, o); const y = scrollY; progressions(); scrollTo(0, y); };
  const on = (id, fn) => ($('#' + id).onchange = e => upd(fn(e.target.value)));
  on('pmode', v => ({ minor: v === '1' })); on('proot', v => ({ root: v })); on('pname', v => ({ name: v }));
  on('psev', v => ({ seventh: v === '1', target: v === '0' && prog.target === 'guide' ? 'all' : prog.target })); on('ptar', v => ({ target: v })); on('pzone', v => ({ zone: v })); on('pbeats', v => ({ beats: +v }));
  $('#pbpm').oninput = e => { prog.bpm = +e.target.value; e.target.nextElementSibling.textContent = prog.bpm; engine?.setBpm(prog.bpm); };
  $('#pclick').onchange = e => (prog.click = e.target.checked);
  $('#pch').onchange = e => (prog.chords = e.target.checked);
  main.onclick = e => {
    const h = e.target.closest('[data-hit]'), b = e.target.closest('button');
    if (h) A.play(T.midiAt(...h.dataset.hit.split('-').map(Number)));
    else if (b?.dataset.c) { if (!engine) A.strum(voice(chords[+b.dataset.c])); show(+b.dataset.c); }
    else if (b?.id === 'loop') {
      if (engine) { halt(); b.textContent = 'Lancer la boucle'; return; }
      b.textContent = 'Arrêter la boucle';
      const B = prog.beats, at = n => Math.floor((n - 4) / B) % chords.length; // quatre temps de décompte
      engine = A.clock(prog.bpm, (n, t) => {
        if (prog.click || n < 4) A.click(t, n < 4 ? n === 0 : (n - 4) % B === 0);
        if (n >= 4 && prog.chords && (n - 4) % B === 0) A.strum(voice(chords[at(n)]), t, 0.26, (60 / prog.bpm) * B * 0.95);
      }, n => { if (n < 4) $('#ph').textContent = `Prépare-toi : ${4 - n}`; if (n === 0) { const p = $('#ph').textContent; show(0); $('#ph').textContent = p; } else if (n >= 4 && (n - 4) % B === 0) show(at(n)); });
    }
  };
}

/* ---------- Progrès ---------- */
function progres() {
  const marks = []; let seen = 0, solid = 0;
  for (let s = 0; s < 6; s++) for (let f = 0; f <= 12; f++) {
    const m = mastery(s, f); if (m === null) continue;
    seen++; if (m >= 0.75) solid++;
    marks.push({ s, f, kind: m >= 0.75 ? 'g3' : m >= 0.45 ? 'g2' : 'g1', label: N(T.SHARPS[T.midiAt(s, f) % 12]) });
  }
  const rows = db.sessions.slice(-15).reverse();
  main.innerHTML = `<section class="band"><div class="wrap"><h1>Progrès</h1>
    <p class="lead">${seen ? `${solid} positions solides sur 78, ${seen - solid} en cours.` : 'Ta carte de mémoire se remplira à chaque exercice sur le manche.'}</p>
    ${board({ marks, last: 12, left: db.left, title: 'Carte de mémoire' })}
    <ul class="key"><li class="g3">Solide</li><li class="g2">Hésitant</li><li class="g1">À retravailler</li></ul>
    <button class="big" id="weak">Travailler mes points faibles</button>
    <h2>Dernières séries</h2>${rows.length ? `<ul class="log">${rows.map(s => `<li><span>${new Date(s.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span><b>${pct(s.score)}</b><span>${Q.describe(Q.norm(s.cfg))}${s.retest ? ' (contrôle à 48 h)' : ''}</span><span>${mmss(s.time)}</span></li>`).join('')}</ul>` : '<p>Aucune série pour l’instant.</p>'}
    <h2>Réglages</h2><div class="controls">
      ${field('sleft', 'Guitare', opt('0', 'Droitier', +db.left) + opt('1', 'Gaucher', +db.left))}
      <label class="f" for="svol">Volume<input id="svol" type="range" min="0" max="1" step="0.05" value="${db.volume}"></label></div>
    <h2>Sauvegarde</h2><p>Tes progrès restent dans ce navigateur. Exporte-les pour changer d’appareil.</p>
    <div class="row"><button class="ghost" id="exp">Exporter</button><label class="ghost btn" for="imp">Importer<input id="imp" type="file" accept="application/json,.json"></label><button class="ghost" id="rst">Tout effacer</button></div><p id="msg" role="status"></p>
  </div></section>`;
  $('#sleft').onchange = e => { db.left = e.target.value === '1'; save(); progres(); };
  $('#svol').oninput = e => { db.volume = +e.target.value; A.setVolume(db.volume); save(); };
  $('#svol').onchange = () => A.play(55);
  $('#imp').onchange = async e => {
    if (!e.target.files[0]) return;
    try { const t = await e.target.files[0].text(); JSON.parse(t); if (!confirm('Remplacer les progrès de ce navigateur par ceux du fichier ?')) return; importData(t); A.setVolume(db.volume); progres(); notation(); $('#msg').textContent = 'Progrès importés.'; } catch { $('#msg').textContent = 'Ce fichier n’est pas une sauvegarde valide. Rien n’a été modifié.'; }
  };
  main.onclick = e => {
    if (e.target.id === 'weak') startQuiz({ type: 'name', chroma: true, lo: 0, hi: 12, count: 24 });
    if (e.target.id === 'rst' && confirm('Effacer définitivement tous tes progrès ?')) { reset(); progres(); notation(); }
    if (e.target.id === 'exp') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
      a.download = 'fretboard-progres.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };
}

/* ---------- Navigation ---------- */
const VIEWS = { parcours, manche, accords, exercices, progressions, progres };
const route = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'parcours');
function render() {
  halt(); Q.leave(); shown.clear(); document.querySelector('#sheet').close();
  const r = route();
  document.querySelectorAll('nav a').forEach(a => (a.hash === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  VIEWS[r](); scrollTo(0, 0); notation();
}
function go(r) { if (route() === r && location.hash) render(); else location.hash = r; }
const nota = document.querySelectorAll('[data-fr]');
function notation(fr) {
  if (fr !== undefined && fr !== db.fr) {
    db.fr = fr; save();
    // Une série ou un résultat à l'écran ne doit pas être perdu.
    if ($('.quiz')) Q.refresh();
    else if (!$('.result')) { halt(); const y = scrollY; VIEWS[route()](); scrollTo(0, y); }
  }
  nota.forEach(b => b.setAttribute('aria-pressed', (b.dataset.fr === '1') === db.fr));
}
nota.forEach(b => (b.onclick = () => notation(b.dataset.fr === '1')));
addEventListener('hashchange', render);
A.setVolume(db.volume);
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
