// Shared app helpers: storage, tiny DOM builder, screen switching, sheets.

const KEY = 'wartable.v1';
const DEFAULTS = {
  settings: { confirmAttack: true, animations: true },
  cordon: {
    stats: {}, // level -> { w, l, d }
    solved: {}, // puzzle id -> true
    current: null, // game in progress
    lastSetup: null,
    history: [], // finished games, newest first
    tutorialDone: false,
    level: 1,
    first: 'alt',
    games: 0,
  },
  pretext: {
    stats: {}, solved: {}, current: null, history: [], tutorialDone: false, level: 1, first: 'alt', games: 0,
  },
  tenace: {
    stats: {}, solved: {}, current: null, history: [], tutorialDone: false, level: 1, first: 'alt', games: 0,
  },
  chess: {
    stats: {}, solved: {}, current: null, history: [], tutorialDone: false, level: 1, first: 'alt', games: 0,
  },
};

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  return {
    settings: { ...DEFAULTS.settings, ...(saved.settings || {}) },
    cordon: { ...DEFAULTS.cordon, ...(saved.cordon || {}) },
    pretext: { ...DEFAULTS.pretext, ...(saved.pretext || {}) },
    tenace: { ...DEFAULTS.tenace, ...(saved.tenace || {}) },
    chess: { ...DEFAULTS.chess, ...(saved.chess || {}) },
  };
}

export const store = {
  data: load(),
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage full or blocked */ }
  },
  reset() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    this.data = load();
  },
};

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  first: '<path d="M18 5l-7 7 7 7M7 5v14"/>',
  last: '<path d="M6 5l7 7-7 7M17 5v14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17v.1"/>',
};
export function icon(name) {
  return h('span', { html: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`, style: 'display:contents' });
}
export function iconBtn(name, label, onclick) {
  return h('button', { class: 'icon-btn', 'aria-label': label, onclick }, icon(name));
}

export function header(title, { back, right, sub } = {}) {
  return h('div', { class: 'bar' },
    // call back() with no arguments: the tap event must not leak into screen functions
    back ? iconBtn('back', 'Back', () => back()) : h('div', { class: 'spacer48' }),
    h('h1', null, title, sub ? h('span', { class: 'sub' }, sub) : null),
    right || h('div', { class: 'spacer48' }));
}

let cleanup = null;
// Replace the current screen. `onLeave` runs when another screen is shown.
export function show(el, onLeave) {
  const app = document.getElementById('app');
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } }
  cleanup = onLeave || null;
  el.classList.add('screen');
  app.replaceChildren(el);
  applySettings();
}

export function applySettings() {
  document.getElementById('app').classList.toggle('no-anim', !store.data.settings.animations);
}

// Bottom sheet. Returns a function that closes it.
export function sheet(build, { dismissable = true } = {}) {
  const app = document.getElementById('app');
  const close = () => veil.remove();
  const veil = h('div', { class: 'veil', onclick: (e) => { if (dismissable && e.target === veil) close(); } });
  veil.append(h('div', { class: 'sheet' }, build(close)));
  app.append(veil);
  return close;
}

export const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, onclick }, label);

export function toggle(label, value, onchange) {
  const sw = h('button', { class: 'sw' + (value ? ' on' : ''), role: 'switch', 'aria-checked': String(value), 'aria-label': label });
  const row = h('div', { class: 'toggle', onclick: () => {
    value = !value; sw.classList.toggle('on', value); sw.setAttribute('aria-checked', String(value)); onchange(value);
  } }, h('span', null, label), sw);
  return row;
}

export function segmented(options, value, onchange) {
  const el = h('div', { class: 'seg' });
  const draw = () => el.replaceChildren(...options.map(([val, label]) =>
    h('button', { class: val === value ? 'on' : '', onclick: () => { value = val; draw(); onchange(val); } }, label)));
  draw();
  return el;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const animMs = () => (store.data.settings.animations ? 200 : 0);
