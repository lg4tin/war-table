// War Table — app shell: home screen, settings, offline support.
import { h, store, show, header, btn, toggle, sheet, applySettings } from './lib.js';
import { cordonMenu } from './cordon/ui.js';
import { pretextMenu } from './pretext/ui.js';
import { tenaceMenu } from './tenace/ui.js';
import { chessMenu } from './chess/ui.js';

const GAMES = [
  { id: 'cordon', name: 'Cordon', tag: 'Hidden strengths, supply lines, five towns.', open: () => cordonMenu(home) },
  { id: 'pretext', name: 'Pretext', tag: 'Open board, secret sites, one accusation.', open: () => pretextMenu(home) },
  { id: 'tenace', name: 'Tenace', tag: 'Cards decide battles; terrain decides trumps.', open: () => tenaceMenu(home) },
  { id: 'chess', name: 'Chess', tag: 'The classic, with mate puzzles.', open: () => chessMenu(home) },
];

function home() {
  show(h('div', null,
    h('div', { class: 'scroll stack' },
      h('div', { class: 'hero' }, h('h1', null, 'War Table'), h('p', null, 'Thinking games for one. No luck in the moves.')),
      GAMES.map((g) => h('button', { class: 'card' + (g.open ? '' : ' off'), disabled: !g.open, onclick: g.open },
        store.data[g.id] && store.data[g.id].current ? h('span', { class: 'meta' }, 'game in progress') : null,
        h('h2', null, g.name), h('p', null, g.tag))),
      h('div', { style: 'flex:1' }),
      btn('Settings', settings))));
}

function settings() {
  const s = store.data.settings;
  show(h('div', null,
    header('Settings', { back: home }),
    h('div', { class: 'scroll stack' },
      h('div', { class: 'card' },
        toggle('Confirm attacks in Cordon', s.confirmAttack, (v) => { s.confirmAttack = v; store.save(); }),
        h('p', null, 'Shows the odds and asks before you commit to a fight.')),
      h('div', { class: 'card' },
        toggle('Animations', s.animations, (v) => { s.animations = v; store.save(); applySettings(); })),
      h('div', { class: 'label' }, 'Data'),
      h('p', { style: 'margin:0 2px;color:var(--muted)' }, 'Everything is stored on this device only.'),
      btn('Erase all progress', () => sheet((close) => [
        h('h2', null, 'Erase everything?'),
        h('p', null, 'Stats, solved puzzles, saved games and settings will be deleted from this device. This cannot be undone.'),
        h('div', { class: 'row' }, btn('Cancel', close), btn('Erase', () => { store.reset(); close(); home(); }, 'danger')),
      ]), 'danger'))));
}

home();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.search.includes('offline-test'))) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
