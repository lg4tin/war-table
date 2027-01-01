# Tenace — rules

A trick-taking game fought over a map. Cards decide each battle; the ground it is fought on decides the trump.

## Aim

Hold more supplied provinces than your opponent, counted at the end of each of three hands.

## The map

Thirteen hexagonal provinces in rows of 3, 2, 3, 2, 3. Each player's capital is the middle of their home row and can never be attacked. Eight provinces have a terrain (Wood, Peak, River, Field; two of each). The three in the middle row are open ground.

## The cards

24 cards: four suits named after the terrains, ranks 1 to 6. Each hand both players are dealt 10; four cards are left out unseen.

The deal is balanced: both hands hold the same number of 6s and the same number of 5s, and their rank totals differ by at most 2.

## A trick

1. The leader picks a province and plays a card. The province must touch land the leader holds in supply, must not be the leader's already, and must not have been fought over in this hand.
2. The other player plays a card, following suit if able.
3. The higher card of the suit led wins, unless the follower could not follow and played the province's terrain suit, which is trump there. Open ground has no trump.
4. The winner takes (or keeps) the province and leads next. If the leader has nowhere to attack, the lead passes.

## Supply

A province counts only if a chain of its owner's provinces links it to their capital. Cut-off provinces score nothing and cannot be attacked from.

## Scoring and end

A hand ends when the cards run out or nobody can attack. Each player scores one point per supplied province. The map carries over to the next hand.

One player leads the first hand; the other leads the second and third. After three hands the higher total wins. Level totals go to the player who did not lead the first hand.

## What changed after balance testing, and why

Each row was tested with several hundred to a few thousand computer-vs-computer games. Games were played in mirrored pairs (the same deals twice, seats swapped), which shows how much the deal alone decides: 50% of pairs won by the same seat means the deal is irrelevant, 100% means it is everything.

| First draft | Problem found | Final rule |
| --- | --- | --- |
| 11 provinces; each capital touched 2 | One side was completely cut off at the end of 30–35% of games; average margin 9 points out of 21 | 13 provinces; each capital touches 4 |
| A province could be attacked again and again | Nine tricks in ten flipped a province, so only the last few mattered. The same seat won both mirrored games 71–77% of the time and a stronger computer level had no edge (50%) | A province is fought over once per hand |
| Plain random deal | Still deal-driven after the fix above (70–76%) | Balanced deal. Same-seat wins fell to 58–64% and the stronger level's edge rose from 52% to 60% |
| Trailing player leads the last hand; ties broken by provinces held | First leader won 58% at the stronger levels | The second player leads hands two and three, and wins level totals |

Tried and rejected: scoring only after the last hand (first leader won 27%); a neutral province going only to the attacker (more shut-outs); a head start of 1 point (first leader 38–46% at the weaker levels) or 2 points (41%).

## Final figures (about 10,000 games under the final rules)

| Match | Games | Stronger side wins |
| --- | --- | --- |
| Scout v Recruit | 400 | 71.5% |
| Captain v Scout | 500 | 69.2% |
| Colonel v Captain | 500 | 60.0% |
| Marshal v Colonel | 600 | 58.7% |

| Level, both sides | Games | First leader wins |
| --- | --- | --- |
| Recruit | 400 | 47.0% |
| Scout | 400 | 41.3% |
| Captain | 500 | 46.2% |
| Colonel | 1,600 | 50.6% |
| Marshal | 820 | 52.2% |

- A hand lasts 9.3 tricks on average; a game is three hands.
- Average total score 27; average winning margin 4. About 6% of games are level and go to the second player.
- Four playing styles against the standard Colonel (400 games each): ignore the future (49.8%), grab cut-off provinces (48.0%), fight for the lead (48.8%), hoard high cards (52.0%). None dominates.
- One side ends the last hand with nothing supplied in about 9% of games.

Known limits: this is a card game, so the deal still matters (same seat wins both mirrored games about 60% of the time) and a better player wins less often than in Cordon or Pretext. Scout does noticeably better when it does not lead first.

## The computer

It is given what a player would see: the map, the scores, every card played, who has shown out of which suit, and its own hand. It deals the unseen cards into your hand at random many times (from Captain up, only in ways that fit the voids you have shown and the balanced deal), searches each with alpha-beta, and averages. Stronger levels sample more hands, search deeper and play out the end of each hand exactly. None is shown your cards.

## Puzzles

36 endings taken from computer games. In 22 the opposing hand is shown; in 14 it is hidden and the answer must work against every hand that fits what has been seen. Each is proved by an exhaustive solver to have exactly one best first play (`npm run puzzles:tenace`).
