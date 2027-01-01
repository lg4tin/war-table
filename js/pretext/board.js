// Pretext — SVG board renderer. Piece elements stay alive between updates so
// moves animate with a CSS transition.
import { N, SIZE, SITES, SITE_AT, LETTERS, NUM_SITES, NUM_PIECES, ownerOf, rowOf, colOf } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const C = 100; // cell size in SVG units
const svg = (tag, attrs, text) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text != null) el.textContent = text;
  return el;
};
const xy = (c) => [colOf(c) * C + C / 2, rowOf(c) * C + C / 2];

export function createBoard(onTap) {
  const root = svg('svg', { class: 'board pboard', viewBox: `-6 -6 ${SIZE * C + 12} ${SIZE * C + 12}`, role: 'img', 'aria-label': 'Pretext board' });
  const gCells = svg('g', {}), gSites = svg('g', {}), gTargets = svg('g', {}), gPieces = svg('g', {}), gTags = svg('g', {}), gFx = svg('g', {});
  root.append(gCells, gSites, gTargets, gPieces, gTags, gFx);
  const cells = [], sites = [];
  for (let c = 0; c < N; c++) {
    const [x, y] = xy(c);
    const r = svg('rect', { class: 'sq', x: x - C / 2 + 2, y: y - C / 2 + 2, width: C - 4, height: C - 4, rx: 12, 'data-c': c });
    gCells.append(r); cells.push(r);
  }
  for (let i = 0; i < NUM_SITES; i++) {
    const [x, y] = xy(SITES[i]);
    const g = svg('g', { class: 'site' });
    g.append(
      svg('rect', { class: 'site-fill', x: x - 44, y: y - 44, width: 88, height: 88, rx: 10 }),
      svg('rect', { class: 'site-ring', x: x - 41, y: y - 41, width: 82, height: 82, rx: 9 }),
      svg('path', { class: 'site-x', d: `M${x - 30} ${y - 30}L${x + 30} ${y + 30}M${x + 30} ${y - 30}L${x - 30} ${y + 30}` }));
    gSites.append(g); sites.push(g);
    // The letter sits above the pieces so it stays readable when the site is occupied.
    gTags.append(svg('text', { class: 'site-tag', x: x - 29, y: y - 24 }, LETTERS[i]));
  }
  const tags = [...gTags.children];
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-c]');
    if (t) onTap(Number(t.dataset.c));
  });

  const pieces = new Array(NUM_PIECES).fill(null);
  function pieceEl(id) {
    const g = svg('g', { class: 'unit pc p' + ownerOf(id) });
    g.append(svg('circle', { r: 33 }));
    gPieces.append(g);
    return g;
  }

  // model: { state, mine: mask, theirs: mask (revealed or burned), notes: [0|1|2 x9],
  //          selected: cell, targets: Map(cell -> 'move'|'hint'), last: [cells], flagged: mask of sites }
  function update({ state, mine = 0, theirs = 0, notes = null, selected = -1, targets = null, last = null, flagged = 0, instant = false }) {
    for (let c = 0; c < N; c++) {
      const cls = 'sq' + (last && last.includes(c) ? ' last' : '');
      if (cells[c].getAttribute('class') !== cls) cells[c].setAttribute('class', cls);
    }
    const dead = state.burned[0] | state.burned[1];
    for (let i = 0; i < NUM_SITES; i++) {
      const bit = 1 << i;
      let cls = 'site';
      if (mine & bit) cls += ' mine';
      if (theirs & bit) cls += ' theirs';
      if (dead & bit) cls += ' burned';
      if (notes && !(mine & bit) && !(theirs & bit)) cls += notes[i] === 1 ? ' think' : notes[i] === 2 ? ' ruled' : '';
      if (flagged & bit) cls += ' flag';
      if (sites[i].getAttribute('class') !== cls) sites[i].setAttribute('class', cls);
      const occupied = state.occ[SITES[i]] !== -1;
      const tcls = 'site-tag' + (occupied ? ' on' : '');
      if (tags[i].getAttribute('class') !== tcls) tags[i].setAttribute('class', tcls);
    }
    for (let id = 0; id < NUM_PIECES; id++) {
      const c = state.pos[id];
      let el = pieces[id];
      if (c < 0) {
        if (el) { const gone = el; pieces[id] = null; gone.classList.add('dead'); setTimeout(() => gone.remove(), instant ? 0 : 260); }
        continue;
      }
      const [x, y] = xy(c);
      if (!el) { el = pieces[id] = pieceEl(id); el.style.transition = 'none'; el.style.transform = `translate(${x}px, ${y}px)`; void el.getBoundingClientRect(); el.style.transition = ''; }
      if (instant) el.style.transition = 'none';
      el.style.transform = `translate(${x}px, ${y}px)`;
      if (instant) { void el.getBoundingClientRect(); el.style.transition = ''; }
      const cls = 'unit pc p' + ownerOf(id) + (c === selected ? ' sel' : '');
      if (el.getAttribute('class') !== cls) el.setAttribute('class', cls);
    }
    gTargets.replaceChildren();
    if (targets) {
      for (const [c, kind] of targets) {
        const [x, y] = xy(c);
        gTargets.append(kind === 'move'
          ? svg('circle', { class: 'target move', cx: x, cy: y, r: SITE_AT[c] >= 0 ? 16 : 13 })
          : svg('circle', { class: 'target hint', cx: x, cy: y, r: 42 }));
      }
    }
  }

  function flash(c) {
    const [x, y] = xy(c);
    const f = svg('rect', { class: 'flash', x: x - 48, y: y - 48, width: 96, height: 96, rx: 12 });
    gFx.append(f);
    setTimeout(() => f.remove(), 450);
  }

  return { el: root, update, flash };
}
