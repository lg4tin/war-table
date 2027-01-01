// Pretext — in-app rules reference.
import { h, show, header } from '../lib.js';

const HTML = `
<h2>Aim</h2>
<p>Score more points than your opponent over <b>eight counts</b>. You score by standing on your <b>secret sites</b>.</p>

<h2>Setup</h2>
<p>Seven pieces each, all visible. Nine sites, lettered A to I. Each player is secretly dealt <b>three sites</b>; three belong to nobody. Your own sites are the filled squares. Your opponent sees nine identical sites.</p>

<h2>Your turn</h2>
<p><b>Slide one piece</b> up to three squares in a straight line (not diagonally). It cannot jump over or land on another piece.</p>
<p>The very first move of the game may slide at most two squares. This offsets the advantage of moving first.</p>

<h2>Capture</h2>
<p>A piece is removed when the enemy pieces next to it <b>outnumber its friends next to it by two</b>. Only the four squares sharing an edge count.</p>
<ul><li>Alone, a piece falls to two attackers.</li><li>With one friend beside it, it takes three.</li></ul>
<p>After you move, your captures happen first. Then any of your own pieces left outnumbered are removed, so you can move into danger only if your move captures its way out.</p>

<h2>Counts</h2>
<p>After every <b>three moves each</b> there is a count. You score <b>one point for each of your own sites you are standing on</b>.</p>
<p>Both players see only the totals, never which sites scored. The Counts button shows where everyone stood at every count and what they scored. That log is how you work out their sites, and how they work out yours.</p>

<h2>Accusing</h2>
<p><b>Once per game</b>, instead of moving, you may name one site as theirs.</p>
<ul><li><b>Right:</b> the site is burned and never scores for them again.</li><li><b>Wrong:</b> you lose 3 points.</li></ul>
<p>You can also simply stand on a site you believe is theirs: it cannot score while you are on it.</p>

<h2>End of the game</h2>
<p>The game ends after 24 moves each, on the eighth count. The higher score wins. If scores are level: the player standing on more sites wins; then the player with more pieces; then the player who moved second.</p>
<p>A player who loses every piece loses at once.</p>

<h2>Reading the board</h2>
<ul>
<li><b>Filled square in your colour</b>: one of your sites.</li>
<li><b>Dashed gold ring</b>: a site that could be anyone's.</li>
<li><b>Crossed out</b>: burned.</li>
<li>The <b>Theirs?</b> row is your notebook. Tap a letter to mark it as theirs, not theirs, or unknown. It changes nothing in the game.</li>
</ul>
`;

export function rulesScreen(back) {
  show(h('div', null, header('Rules', { back }), h('div', { class: 'scroll prose', html: HTML })));
}
