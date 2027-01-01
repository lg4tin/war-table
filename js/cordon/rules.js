// Cordon — in-app rules reference.
import { h, show, header } from '../lib.js';

const HTML = `
<h2>Aim</h2>
<p>Win by <b>taking the enemy depot</b>, by <b>destroying every enemy unit</b>, or by <b>holding more towns</b> when the game ends after 24 moves each.</p>

<h2>Setup</h2>
<p>Each side has 8 units with strengths 1 to 8. You choose secretly which unit gets which strength. To your opponent they all look the same.</p>

<h2>Your turn</h2>
<p>Move <b>one unit one step</b> to a neighbouring hex: an empty one, or one holding an enemy unit (an attack). You cannot pass.</p>
<p>To offset the advantage of moving first, <b>the second player's first turn is two moves</b>, made with two different units. After that, turns alternate one move at a time.</p>

<h2>Land</h2>
<p>You own every hex you were <b>last to stand on</b>. Owned hexes are tinted in your colour.</p>

<h2>Supply</h2>
<p>A unit is <b>in supply</b> when a chain of your own hexes links it to your depot. A unit that is cut off (dashed outline):</p>
<ul><li>fights at strength 0,</li><li>gives no support,</li><li>cannot enter the enemy depot.</li></ul>
<p>Towns and land that are cut off do not count for their owner.</p>

<h2>Fighting</h2>
<p>Each side adds its unit's strength and <b>+1 for each of its other supplied units touching the defender's hex</b>.</p>
<ul><li>Attacker's total higher: the defender is destroyed and the attacker moves in.</li><li>Otherwise (including a tie): the attacker is destroyed.</li></ul>
<p class="ex">Your 3 attacks with two of your units also touching the target: 3 + 2 = 5. The defender is a 4 with one friend touching it: 4 + 1 = 5. A tie, so your 3 is lost.</p>

<h2>What is revealed</h2>
<p>The <b>loser</b> of a fight is revealed. The <b>winner stays hidden</b>, but the result proves the least it could be, and both players learn that. Tap any enemy unit to see what it could still be.</p>

<h2>The depot</h2>
<p>Moving a supplied unit into the enemy depot wins immediately. You may stand on your own depot to guard it.</p>

<h2>End of the game</h2>
<p>After 24 moves each, count the towns each side holds in supply. More towns wins. If level, more land (supplied hexes) wins. If still level, it is a draw.</p>

<h2>Reading the board</h2>
<ul>
<li><b>Gold ring</b>: a town. <b>Square</b>: a depot.</li>
<li><b>?</b>: nothing known. <b>5+</b>: at least 5. <b>A plain number</b> on an enemy: deduced for certain.</li>
<li><b>Dashed outline</b>: cut off from supply.</li>
<li>The rows under the board show which strengths each side still has.</li>
</ul>
`;

export function rulesScreen(back) {
  show(h('div', null, header('Rules', { back }), h('div', { class: 'scroll prose', html: HTML })));
}
