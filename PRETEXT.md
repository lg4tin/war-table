# Pretext — rules

An open board with hidden objectives. Every piece is visible; what is hidden is *why* it is standing there.

## Aim

Score more points than your opponent over eight counts. You score by standing on your secret sites.

## Setup

- A 7×7 board. Seven pieces each, on the two home rows.
- Nine sites, lettered A to I, laid out symmetrically. No two are adjacent.
- Each player is secretly dealt three sites. The other three belong to nobody.

## A turn

Slide one piece up to three squares in a straight line (no diagonals). It cannot jump or land on another piece.

The very first move of the game may slide at most two squares.

## Capture

A piece is removed when the enemy pieces orthogonally next to it outnumber the friendly pieces next to it by two or more.

After a move, the mover's captures are resolved first (all at once). Then any of the mover's own pieces that are still outnumbered are removed.

## Counts

After every three moves each there is a count. Each player scores one point per own, unburned site they are standing on.

Only the totals are announced. Which pieces stood on which sites at each count is public, and stays available in the count log.

## Accusing

Once per game, instead of moving, a player may name one site as the opponent's.

- Right: the site is burned. It never scores again.
- Wrong: the accuser loses 3 points.

## End

The game ends after 24 moves each (eight counts). Higher score wins. If level: the player standing on more sites; then the player with more pieces; then the player who moved second. There are no draws.

A player who loses every piece loses immediately.

## What changed after balance testing, and why

Each row was tested with several hundred computer-vs-computer games.

| First draft | Problem found | Final rule |
| --- | --- | --- |
| Accuse as often as you like | Nearly every site got burned; total scores fell to about 5 and 15–33% of games were drawn | One accusation per player per game |
| Draw on level scores | 5–19% draws | Tie-break chain: sites held, pieces, second player |
| First move unrestricted | First player won 56% | First move of the game limited to two squares |
| Computer accused on a coin-flip | A 50/50 guess on move two is legal but reads as cheating, and made early games random | The computer only accuses when at least 80% (Colonel, Marshal), 90% (Captain) or 100% (Scout) of the hands consistent with the count log contain the site. Recruit never accuses |

Rejected alternatives for the first-move problem: first move of one square (first player fell to 40%), first move may not end on a site (43–46%), second player's double move (31–48%, too swingy), counting every four moves each (no better).

## Final figures (about 3,800 games)

| Match | Games | Stronger side wins | First mover wins |
| --- | --- | --- | --- |
| Scout v Recruit | 300 | 98.7% | 50.7% |
| Captain v Scout | 300 | 73.0% | 51.7% |
| Colonel v Captain | 300 | 73.0% | 46.3% |
| Marshal v Colonel | 200 | 61.5% | 50.5% |
| Scout v Scout | 400 | – | 45.8% |
| Captain v Captain | 400 | – | 45.5% |
| Colonel v Colonel | 400 | – | 49.3% |
| Marshal v Marshal | 400 | – | 51.8% |

- Every game lasts exactly 48 plies unless a side is wiped out (under 2% at Colonel level, never at Marshal).
- Average total score about 22; average winning margin about 3.
- 70–80% of games are decided on points, the rest on the tie-breaks.
- Playing styles against the balanced Colonel (200 games each): "sit on own sites" 38.5%, "block" 41.5%, "never hide" 51.5%, "hunt pieces" 52.0%. None dominates.
- Wrong accusations by the computer: about 1 game in 100.

Known limits: the second player has a small edge at the two middle levels (about 54–46). The hidden information usually resolves by the third or fourth count, after which the game is about position and blocking.

## The computer

It is given only what a player would see: the board, the scores, the count log and its own three sites. It samples hands for you that are consistent with the log, searches each with alpha-beta, and averages. Stronger levels search deeper and sample more; none is shown your sites.

## Puzzles

38 positions taken from computer games, in four kinds: capture, deduce-and-accuse, outscore at the coming count, and win the game. Each is checked by an exhaustive solver to have exactly one first move that works against every reply and every hand the opponent could hold (`npm run puzzles:pretext`).
