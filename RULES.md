# Cordon — full rules

A two-sided game of hidden strengths, supply lines and territory. No dice, no cards: the only secret is which of your opponent's units is which.

## Board

- 37 hexes arranged as a hexagon, three hexes to a side plus the centre.
- Each side has a **depot** at its own tip of the board (South at the bottom, North at the top).
- Five **towns**: one in the centre, one on each flank of the middle row, and one directly in front of each depot.

## Setup

- Each side has 8 units with strengths 1, 2, 3, 4, 5, 6, 7 and 8.
- Units start on the 8 hexes within two steps of their own depot. The depot itself starts empty.
- Before play, each player secretly decides which unit gets which strength. All of a player's units look identical to the opponent.
- You start owning your depot and the 8 hexes your units stand on.

## Turn

Players alternate. On your turn you must move **one unit one step** to a neighbouring hex that is either empty or holds an enemy unit (an attack). You may not move onto your own units. If you have no legal move you pass.

**Opening double move.** The second player's first turn is two moves, made with two different units. After that, players alternate one move at a time. Each side gets 24 moves in total and the first player makes the last move of the game.

## Land

You **own** every hex one of your units was the last to stand on. Ownership stays when the unit moves away, and flips when an enemy unit enters.

## Supply

A hex is **in supply** for its owner if an unbroken chain of that player's hexes connects it to that player's depot. A unit standing on an unsupplied hex is **cut off**:

- it fights at strength 0,
- it gives no support,
- it may not enter (or attack into) the enemy depot.

Supply is checked at the moment it matters, so one enemy step onto your trail can cut off everything beyond it.

## Fighting

To attack, move into a hex holding an enemy unit. Each side totals:

- its unit's strength (0 if cut off), plus
- **+1 for each of its other supplied units adjacent to the defender's hex**.

If the attacker's total is **strictly higher**, the defender is destroyed and the attacker moves in. Otherwise (including ties) the attacker is destroyed and the defender stays.

## What is revealed

- The destroyed unit's strength is revealed to both players.
- The winner's strength stays hidden. Both players can deduce a **lower bound** for it from the result (for example, a unit that beat a 5 with equal support on both sides is at least a 6 if it attacked, or at least a 5 if it defended). Beating or being a cut-off unit proves nothing about strength.
- Support counts and supply are always public.

## Winning

1. **Depot.** Move a supplied unit into the enemy depot: you win at once.
2. **Elimination.** Destroy the last enemy unit: you win at once.
3. **Towns.** After 24 moves each (48 in total), each side counts the towns it owns *and has in supply*. More towns wins.
4. **Tie-break.** If towns are level, the side owning more supplied hexes wins. If that is level too, the game is a draw.

## Changes made after balance testing

The first draft was tested with about 10,000 AI-vs-AI games. Four things changed:

| Draft rule | Final rule | Why |
|---|---|---|
| 30 moves each | 24 moves each | With 30, three quarters of strong-vs-strong games ended by depot capture around move 20 and towns rarely mattered. |
| Any unit may take the depot | Only a supplied unit may | Depot raids dominated. Now a raider's own trail can be cut, which turns depot defence into a supply fight rather than a race. |
| Towns and land always count | Only supplied towns and land count | Keeps supply relevant to the scoring win, and makes cutting a trail late in the game a real resource. |
| Strict alternation from move one | The second player opens with a double move (two different units) | At the strongest level the first mover won 63.5% of 400 games, because it reached the centre first with support. Simpler fixes (closing towns for the first moves, restricting which unit may move first) either did nothing or handed the same edge to the second player. |

Results with the final rules:

| Level (mirror match) | Games | First mover wins |
|---|---|---|
| 2 Scout | 400 | 45.8% |
| 3 Captain | 400 | 48.5% |
| 4 Colonel | 300 | 52.9% |
| 5 Marshal | 360 | 49.4% |

- **How games end** (Colonel vs Colonel, 300 games): 40% by depot, 44% on towns or land, 16% by elimination, one draw. Average length 20 moves each.
- **Levels** are cleanly ordered: each level beats the one below it in 68–79% of games.
- **No dominant plan.** Four differently weighted play styles (rusher, turtle, land-grabber, hunter) score between 42% and 53% against the balanced style over 120 games each.
