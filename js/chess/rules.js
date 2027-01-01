// Chess — in-app rules reference.
import { h, show, header } from '../lib.js';

const HTML = `
<h2>Aim</h2>
<p><b>Checkmate</b> the enemy king: attack it so that it has no way to escape.</p>

<h2>How the pieces move</h2>
<ul>
<li><b>Rook</b>: any distance in a straight line.</li>
<li><b>Bishop</b>: any distance diagonally.</li>
<li><b>Queen</b>: like a rook or a bishop.</li>
<li><b>Knight</b>: an L of two squares and one. It alone jumps over pieces.</li>
<li><b>King</b>: one square in any direction.</li>
<li><b>Pawn</b>: one square straight ahead, or two from its starting square. It captures one square diagonally forward.</li>
</ul>
<p>You capture by moving onto an enemy piece. Nothing but the knight can pass through another piece.</p>

<h2>Check</h2>
<p>A king under attack is in check. You must answer it at once by moving the king, blocking the line, or capturing the attacker. You may never make a move that leaves your own king attacked.</p>

<h2>Special moves</h2>
<ul>
<li><b>Castling</b>: the king moves two squares toward a rook, and the rook jumps to the other side of it. Allowed only if neither has moved, the squares between them are empty, and the king is not in check and does not cross or land on an attacked square. Tap the king, then the square two away.</li>
<li><b>En passant</b>: if an enemy pawn moves two squares and lands beside your pawn, you may capture it on your very next move as though it had moved one.</li>
<li><b>Promotion</b>: a pawn that reaches the far rank becomes a queen, rook, bishop or knight.</li>
</ul>

<h2>Draws</h2>
<ul>
<li><b>Stalemate</b>: the player to move has no legal move and is not in check.</li>
<li>The same position occurs <b>three times</b>.</li>
<li><b>Fifty moves</b> by each side pass with no capture and no pawn move.</li>
<li>Neither side has <b>enough pieces</b> left to give mate.</li>
</ul>
<p>In this app the last three are declared automatically.</p>

<h2>Rough values</h2>
<p>Pawn 1, knight 3, bishop 3, rook 5, queen 9. The number beside a name shows who is ahead, counted this way.</p>

<h2>Reading the board</h2>
<ul>
<li><b>Gold squares</b>: the last move, and the piece you have picked up.</li>
<li><b>Dots and rings</b>: where the picked-up piece can go.</li>
<li><b>Red square</b>: a king in check.</li>
<li>Moves are written in the usual notation: <b>Nf3</b> is a knight to f3, <b>x</b> a capture, <b>+</b> check, <b>#</b> mate, <b>O-O</b> castling.</li>
</ul>
`;

export function rulesScreen(back) {
  show(h('div', null, header('Rules', { back }), h('div', { class: 'scroll prose', html: HTML })));
}
