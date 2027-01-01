# Chess

The standard game, unchanged: all the usual moves, castling, en passant, promotion to any piece, check, checkmate and stalemate. Draws by threefold repetition, the fifty-move rule and insufficient material are declared automatically. The rules reference is in the app.

Nothing here was invented, so there was no rule balancing to do. What was measured is how the computer levels compare.

## The rules engine

`js/chess/engine.js` is checked against the published move counts ("perft") for six standard test positions, to depth 3 or 4, which exercises every special rule. `npm test` runs them.

## The computer

Alpha-beta search with iterative deepening, a transposition table, quiescence search (captures are followed to the end), null-move pruning and a hand-written evaluation: material, piece placement, passed, doubled and isolated pawns, king safety early and king activity late. There is no opening book; the first four moves are chosen with a little randomness so that games differ.

Chess has no hidden information, so a stronger level cannot cheat. It only looks further and slips less.

| Level | Looks ahead | Slips |
| --- | --- | --- |
| 1 Recruit | 1 move, and does not follow captures through | plays a random move 30% of the time |
| 2 Scout | 1 move, following captures through | random move 24% of the time |
| 3 Sergeant | the same | random move 9% of the time |
| 4 Captain | 2 moves | random move 3% of the time |
| 5 Major | 2 or 3 moves | none |
| 6 Colonel | 5 moves | none |
| 7 Marshal | as far as 1.2 million positions allow, usually 7 to 9 moves | none |

## Level against level (about 1,300 computer games)

| Match | Games | Stronger side scores |
| --- | --- | --- |
| Scout v Recruit | 200 | 89% |
| Sergeant v Scout | 200 | 91% |
| Captain v Sergeant | 200 | 97% |
| Major v Captain | 200 | 89% |
| Colonel v Major | 200 | 98% |
| Marshal v Colonel | 80 | 97.5% |

A score counts a draw as half a win. The steps are steep, and that is the nature of chess programs: one extra move of lookahead wins almost every game against the same program without it. This is why chess has seven levels where the other games have five. A first attempt with five levels gave steps of 97 to 99%.

With both sides at the same level White does better, as in chess generally: 49% to 40% at Scout (200 games), 53% to 18% with 28% drawn at Colonel (60 games).

Games between equal levels last 55 to 75 moves each. Marshal takes about 0.4 seconds a move on a laptop (0.6 at most); expect a few times that on a phone.

## Puzzles

36 positions taken from computer-vs-computer games: 8 mates in one, 14 in two, 14 in three. Each is proved by an exhaustive search (`npm run puzzles:chess`) to have a forced mate in exactly that many moves and exactly one first move that achieves it. In the app the defence always chooses the reply that holds out longest. Later moves may have more than one solution; any of them is accepted.

The positions come from games between weak levels, so some are lopsided or untidy compared with composed problems.
