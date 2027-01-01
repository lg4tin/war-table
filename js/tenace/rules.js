// Tenace — in-app rules reference.
import { h, show, header } from '../lib.js';

const HTML = `
<h2>Aim</h2>
<p>Hold more <b>supplied provinces</b> than your opponent, counted at the end of each of <b>three hands</b>.</p>

<h2>The map</h2>
<p>Thirteen provinces. Each player has a capital that can never be attacked. Eight provinces have a terrain: <b>Wood, Peak, River or Field</b>, two of each. The three in the middle row are <b>open ground</b>.</p>

<h2>The cards</h2>
<p>24 cards: the four terrains, ranked 1 to 6. Each hand, both players are dealt 10. Four cards are left out and nobody sees them.</p>
<p>The deal is always balanced: both players get the <b>same number of 6s</b> and the <b>same number of 5s</b>, and hands of nearly equal total strength.</p>

<h2>A trick</h2>
<p>The leader <b>picks a province</b> and <b>plays a card</b>. The province must touch land the leader holds in supply, must not already be theirs, and must not have been fought over yet in this hand.</p>
<p>The other player replies with one card, and <b>must follow suit</b> if they can.</p>
<ul>
<li>The higher card of the suit led wins.</li>
<li>The province's own terrain is <b>trump there</b>: if you cannot follow suit, any card of that terrain wins.</li>
<li>On open ground there is no trump.</li>
</ul>
<p>The winner <b>takes the province</b> (or keeps it) and leads the next trick. If the leader has nowhere to attack, the lead passes.</p>

<h2>Once per hand</h2>
<p>A province that has been fought over is settled until the next deal: its symbol fades. So you choose not only what to play but which fights happen at all, and in what order.</p>

<h2>Supply</h2>
<p>A province counts only if an unbroken chain of your provinces links it to your capital. Cut-off provinces (dashed) score nothing, and you cannot attack from them.</p>

<h2>Scoring</h2>
<p>A hand ends when the cards run out or nobody can attack. Each player then scores <b>one point per supplied province</b>. The map stays as it is for the next hand.</p>
<p>After three hands the higher total wins. If the totals are level, the player who did <b>not</b> lead the first hand wins.</p>

<h2>Who leads</h2>
<p>One player leads the first hand. The other leads the second and third.</p>

<h2>Reading the table</h2>
<ul>
<li><b>Gold dashes</b>: provinces you can attack now.</li>
<li><b>Dotted outline</b>: the province being fought over.</li>
<li><b>Faded symbol</b>: already fought over this hand.</li>
<li><b>Dashed border</b>: cut off from its capital.</li>
<li><b>Cards</b> shows every card you have seen this hand, and which suits they have shown out of.</li>
</ul>
`;

export function rulesScreen(back) {
  show(h('div', null, header('Rules', { back }), h('div', { class: 'scroll prose', html: HTML })));
}
