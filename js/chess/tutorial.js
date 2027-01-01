// Chess — interactive tutorial. Eleven tiny positions, each taught by making the move.
import { h, store, show, header, btn, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { chessView } from './view.js';

const LESSONS = [
  { title: 'The rook', fen: '4k3/8/8/8/1R3p2/8/8/4K3 w - - 0 1', want: ['Rxf4'],
    say: 'The rook moves any distance in a straight line. Tap your rook, then capture the pawn on f4.',
    done: 'You capture by landing on an enemy piece. A rook cannot jump: it stops at the first piece in its way.' },
  { title: 'The bishop', fen: '4k3/6p1/8/8/3B4/8/8/4K3 w - - 0 1', want: ['Bxg7'],
    say: 'The bishop moves any distance diagonally. Capture the pawn on g7.',
    done: 'A bishop never leaves the colour of square it starts on, so you have one for each colour.' },
  { title: 'The queen', fen: '3k4/8/1n6/4n3/8/8/1Q6/4K3 w - - 0 1', want: ['Qxb6', 'Qxe5'],
    say: 'The queen moves like a rook and like a bishop. Capture either knight.',
    done: 'That makes the queen by far the strongest piece. Losing her for less is usually losing the game.' },
  { title: 'The knight', fen: '4k3/8/8/8/2PPPb2/3N4/8/4K3 w - - 0 1', want: ['Nxf4'],
    say: 'The knight moves in an L: two squares one way and one to the side. Capture the bishop on f4.',
    done: 'The knight jumped straight over your pawns. It is the only piece that can.' },
  { title: 'Pawns move', fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', want: ['e4'],
    say: 'A pawn moves straight ahead one square. From its starting square it may go two. Push this pawn two squares.',
    done: 'Pawns never move backwards, so every pawn move is a commitment.' },
  { title: 'Pawns capture', fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', want: ['exd5'],
    say: 'A pawn captures differently from how it moves: one square diagonally forward. Take the knight.',
    done: 'A pawn cannot capture what is straight in front of it. Two pawns face to face simply block each other.' },
  { title: 'Check', fen: '4r3/6k1/8/1B6/8/8/8/4K3 w - - 0 1', want: ['Bxe8'],
    say: 'The red square means your king is in check from the rook. You must deal with it now: capture the rook with your bishop.',
    done: 'There are three answers to a check: capture the attacker, block the line, or move the king. You may never leave your king attacked.' },
  { title: 'Checkmate', fen: '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', want: ['Ra8'],
    say: 'Checkmate wins the game: the king is in check and cannot escape. Their king is shut in behind its own pawns. Mate it with the rook.',
    done: 'Checkmate. The king cannot move away, nothing can block, and nothing can capture the rook.' },
  { title: 'Castling', fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1', want: ['O-O'],
    say: 'Castling puts your king in safety and brings a rook out, in one move. Tap the king, then the square two to its right.',
    done: 'Allowed only if the king and that rook have not moved, the squares between are empty, and the king is not in check and crosses no attacked square.' },
  { title: 'En passant', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', pre: 'd5', want: ['exd6'],
    say: 'Their pawn has just jumped two squares and landed beside yours. On this move only, you may take it as if it had moved one. Move your pawn to d6.',
    done: 'This is en passant, "in passing". The chance lasts for one move.' },
  { title: 'Promotion', fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1', want: ['a8=Q', 'a8=R', 'a8=B', 'a8=N'],
    say: 'A pawn that reaches the far side is promoted. Push the pawn and choose a queen.',
    done: 'Nearly always a queen. Very rarely a knight is better, because it moves in a way the queen cannot.' },
];
const bare = (t) => t.replace(/[+#]/g, '');

export function tutorialScreen(back) {
  let li = 0, s = null, waiting = false, alive = true;
  const L = () => LESSONS[li];
  const wanted = (m, st) => !waiting && L().want.includes(bare(E.san(st, m)));
  const view = chessView({ onMove: play, allowMove: wanted });
  let text = '';
  view.names = { top: `Lesson ${li + 1} of ${LESSONS.length}`, bottom: 'You' };
  view.material = false;
  view.panel = () => [h('p', { class: 'big', style: 'font-weight:500' }, text)];
  view.actions = () => (waiting ? [btn(li === LESSONS.length - 1 ? 'Finish' : 'Next', advance, 'primary')] : []);

  function begin() {
    s = E.fromFen(L().fen);
    let last = null;
    if (L().pre) { last = E.moveFromSan(s, L().pre); E.make(s, last); }
    waiting = false; view.locked = false; view.busy = false; view.over = false;
    view.names.top = `Lesson ${li + 1} of ${LESSONS.length}`;
    text = L().say;
    view.set(E.cloneState(s), { last, animate: !!last });
    const m = E.moveFromSan(s, L().want[0]);
    view.hints = { from: E.mvFrom(m), to: E.mvTo(m) };
    view.say(L().title);
    view.refresh();
  }
  async function play(m) {
    E.make(s, m);
    waiting = true; view.locked = true; view.over = true;
    view.set(E.cloneState(s), { last: m, animate: true });
    text = L().done;
    view.say(L().title);
    await wait(animMs());
    if (alive) view.refresh();
  }
  function advance() {
    if (li + 1 < LESSONS.length) { li++; begin(); return; }
    store.data.chess.tutorialDone = true; store.save();
    finish();
  }
  function finish() {
    show(h('div', null,
      header('You know the rules'),
      h('div', { class: 'scroll stack' },
        h('div', { class: 'hero' }, h('h1', null, 'Ready.'), h('p', null, 'You play White or Black against the computer. White moves first.')),
        h('div', { class: 'card' }, h('h2', null, 'Not every game is won'),
          h('p', null, 'It is a draw if the player to move has no legal move but is not in check (stalemate), if the same position comes up three times, or if neither side can possibly give mate.')),
        h('div', { class: 'card' }, h('h2', null, 'What the pieces are worth'),
          h('p', null, 'Pawn 1, knight 3, bishop 3, rook 5, queen 9. Before each move, ask what your opponent just attacked.')),
        h('div', { class: 'card' }, h('h2', null, 'Three habits to start with'),
          h('p', null, 'Put pawns in the centre, bring out knights and bishops before the queen, and castle early.')),
        btn('Back to Chess', back, 'primary'))));
  }

  show(h('div', null, header('Tutorial', { back }), view.el), () => { alive = false; });
  begin();
}
