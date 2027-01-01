// Tenace — SVG map renderer: thirteen hexagonal provinces.
import { NP, POS, ADJ, TERR, LETTERS, NAMES, SUITS, CAP, isCap, suppliedMask } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 100, W = Math.sqrt(3) * R, STEP = 150;
const svg = (tag, attrs, text) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text != null) el.textContent = text;
  return el;
};
const xy = (i) => [POS[i][0] * W, POS[i][1] * STEP];
const hexPoints = (x, y, r) => Array.from({ length: 6 }, (_, k) => {
  const a = (Math.PI / 180) * (60 * k - 90);
  return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');

// Suit glyphs, drawn in a 24 x 24 box.
export const GLYPHS = [
  'M12 2 L20 15 H14.2 V22 H9.8 V15 H4 Z',                               // Wood: a tree
  'M1.5 20 L9 5 L13 12.5 L15.8 8.5 L22.5 20 Z',                         // Peak: mountains
  'M2 7.5 q2.5 -4 5 0 t5 0 t5 0 t5 0 M2 15.5 q2.5 -4 5 0 t5 0 t5 0 t5 0', // River: two waves (stroked)
  'M3.5 3.5 h7.5 v7.5 h-7.5 z M13 3.5 h7.5 v7.5 h-7.5 z M3.5 13 h7.5 v7.5 h-7.5 z M13 13 h7.5 v7.5 h-7.5 z', // Field: plots
];
const STAR = 'M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z';

export function createMap(onTap) {
  const pad = 8;
  const root = svg('svg', {
    class: 'board tmap', viewBox: `${-W / 2 - pad} ${-R - pad} ${3 * W + 2 * pad} ${4 * STEP + 2 * R + 2 * pad}`,
    role: 'img', 'aria-label': 'Map of thirteen provinces',
  });
  const gHex = svg('g', {}), gMark = svg('g', {}), gRing = svg('g', {});
  root.append(gHex, gMark, gRing);
  const hexes = [], rings = [], badges = [];
  for (let i = 0; i < NP; i++) {
    const [x, y] = xy(i);
    const hx = svg('polygon', { class: 'hx', points: hexPoints(x, y, R - 5), 'data-p': i });
    gHex.append(hx); hexes.push(hx);
    const g = svg('g', { class: 'tbadge' });
    if (isCap(i)) {
      g.append(svg('path', { class: 'star', d: STAR, transform: `translate(${x - 36} ${y - 44}) scale(3)` }));
      g.append(svg('text', { class: 'tname cap', x, y: y + 56 }, i === CAP[0] ? 'You' : 'Them'));
    } else {
      const su = TERR[i];
      if (su >= 0) {
        g.append(svg('circle', { class: 'disc', cx: x, cy: y - 12, r: 40 }));
        g.append(svg('path', { class: 'gl su' + su, d: GLYPHS[su], transform: `translate(${x - 27.6} ${y - 39.6}) scale(2.3)` }));
      } else g.append(svg('circle', { class: 'disc open', cx: x, cy: y - 12, r: 14 }));
      g.append(svg('text', { class: 'tname', x, y: y + 58 }, LETTERS[i]));
    }
    gMark.append(g); badges.push(g);
    const ring = svg('polygon', { class: 'tring', points: hexPoints(x, y, R - 14) });
    gRing.append(ring); rings.push(ring);
  }
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-p]');
    if (t) onTap(Number(t.dataset.p));
  });

  // model: { state, targets: Set of provinces that can be attacked now, selected, contested, hint }
  function update({ state: s, targets = new Set(), selected = -1, contested = -1, hint = -1 }) {
    const sup = [suppliedMask(s.owner, 0), suppliedMask(s.owner, 1)];
    for (let i = 0; i < NP; i++) {
      const o = s.owner[i];
      const cut = o >= 0 && !(sup[o] & (1 << i));
      const done = !isCap(i) && (s.fought & (1 << i)) !== 0 && i !== contested;
      hexes[i].setAttribute('class', `hx own${o < 0 ? 'n' : o}` + (isCap(i) ? ' cap' : '') + (cut ? ' cut' : '') + (done ? ' done' : ''));
      badges[i].setAttribute('class', 'tbadge' + (done ? ' done' : '') + (isCap(i) ? ' cap own' + o : ''));
      rings[i].setAttribute('class', 'tring' + (i === contested ? ' fight' : i === selected ? ' sel' : i === hint ? ' hint' : targets.has(i) ? ' on' : ''));
      const terr = isCap(i) ? 'capital' : TERR[i] >= 0 ? SUITS[TERR[i]] + ' country' : 'open ground';
      hexes[i].setAttribute('aria-label', `${NAMES[i]}, ${terr}, ${o === 0 ? 'yours' : o === 1 ? 'theirs' : 'unclaimed'}${cut ? ', cut off' : ''}`);
    }
  }
  function flash(i) {
    const el = hexes[i];
    el.classList.remove('hit'); void el.getBoundingClientRect(); el.classList.add('hit');
  }
  return { el: root, update, flash };
}
export { ADJ };
