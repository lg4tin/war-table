// Cordon — SVG board renderer. Keeps unit elements alive between updates so that
// moves animate with a plain CSS transition.
import { N, CELLS, cellXY, DEPOT, IS_TOWN, ownerOf, supplyMap, NUM_UNITS } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const S = 50; // hex size in SVG units
const svg = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
};
export const cellPx = (c) => { const { x, y } = cellXY(c); return [x * S, y * S]; };
const hexPts = (cx, cy, size) => {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push((cx + size * Math.cos(a)).toFixed(1) + ',' + (cy + size * Math.sin(a)).toFixed(1));
  }
  return pts.join(' ');
};

export function createBoard(onTap) {
  const root = svg('svg', { class: 'board', viewBox: '-282 -309 564 618', role: 'img', 'aria-label': 'Cordon board' });
  const gCells = svg('g', {}), gMarks = svg('g', {}), gTargets = svg('g', {}), gUnits = svg('g', {}), gFx = svg('g', {});
  root.append(gCells, gMarks, gTargets, gUnits, gFx);
  const cells = [];
  for (let c = 0; c < N; c++) {
    const [x, y] = cellPx(c);
    const p = svg('polygon', { class: 'cell', points: hexPts(x, y, S - 1), 'data-c': c });
    gCells.append(p); cells.push(p);
    if (IS_TOWN[c]) {
      gMarks.append(svg('circle', { class: 'town', cx: x, cy: y, r: 38 }));
      gMarks.append(svg('circle', { class: 'town-dot', cx: x, cy: y, r: 6 }));
    }
    const d = DEPOT.indexOf(c);
    if (d >= 0) {
      gMarks.append(svg('polygon', { class: 'depot p' + d, points: hexPts(x, y, S - 7) }));
      gMarks.append(svg('rect', { class: 'depot-mark p' + d, x: x - 11, y: y - 11, width: 22, height: 22, rx: 4 }));
    }
  }
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-c]');
    if (t) onTap(Number(t.dataset.c));
  });

  const units = new Array(NUM_UNITS).fill(null);
  const sup = [new Uint8Array(N), new Uint8Array(N)];

  function unitEl(id) {
    const g = svg('g', { class: 'unit p' + ownerOf(id) });
    g.append(svg('circle', { r: 30 }), svg('text', {}));
    gUnits.append(g);
    return g;
  }

  // model: { state, label(id) -> string, selected, targets: Map(cell -> 'move'|'attack'|'hint'), last: [cells], flagged: unit id }
  function update({ state, label, selected = -1, targets = null, last = null, flagged = -1, instant = false }) {
    supplyMap(state, 0, sup[0]); supplyMap(state, 1, sup[1]);
    for (let c = 0; c < N; c++) {
      const k = state.ctrl[c];
      let cls = 'cell';
      if (k >= 0) cls += ' c' + k + (sup[k][c] ? '' : ' cut');
      if (last && last.includes(c)) cls += ' last';
      if (cells[c].getAttribute('class') !== cls) cells[c].setAttribute('class', cls);
    }
    for (let id = 0; id < NUM_UNITS; id++) {
      const c = state.pos[id];
      let el = units[id];
      if (c < 0) {
        if (el) { const dead = el; units[id] = null; dead.classList.add('dead'); setTimeout(() => dead.remove(), instant ? 0 : 260); }
        continue;
      }
      const [x, y] = cellPx(c);
      if (!el) { el = units[id] = unitEl(id); el.style.transition = 'none'; el.style.transform = `translate(${x}px, ${y}px)`; void el.getBoundingClientRect(); el.style.transition = ''; }
      if (instant) { el.style.transition = 'none'; }
      el.style.transform = `translate(${x}px, ${y}px)`;
      if (instant) { void el.getBoundingClientRect(); el.style.transition = ''; }
      const p = ownerOf(id);
      let cls = 'unit p' + p;
      if (!sup[p][c]) cls += ' cut';
      if (c === selected) cls += ' sel';
      if (id === flagged) cls += ' flag';
      if (el.getAttribute('class') !== cls) el.setAttribute('class', cls);
      const text = label(id);
      const t = el.lastChild;
      if (t.textContent !== text) { t.textContent = text; t.setAttribute('class', text.length > 1 ? 'sm' : ''); }
    }
    gTargets.replaceChildren();
    if (targets) {
      for (const [c, kind] of targets) {
        const [x, y] = cellPx(c);
        gTargets.append(kind === 'move'
          ? svg('circle', { class: 'target move', cx: x, cy: y, r: 11 })
          : svg('circle', { class: 'target ' + kind, cx: x, cy: y, r: 41 }));
      }
    }
  }

  function flash(c) {
    const [x, y] = cellPx(c);
    const f = svg('polygon', { class: 'flash', points: hexPts(x, y, S - 1) });
    gFx.append(f);
    setTimeout(() => f.remove(), 450);
  }

  function clear() {
    for (let id = 0; id < NUM_UNITS; id++) if (units[id]) { units[id].remove(); units[id] = null; }
  }

  return { el: root, update, flash, clear };
}
