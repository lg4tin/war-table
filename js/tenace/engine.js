// Tenace — pure rules engine. No DOM, no randomness except through a supplied rng.
//
// Map: 13 provinces in rows of 3, 2, 3, 2, 3. Each capital sits in the middle of its home row.
// Player 0 = South (the human), player 1 = North.
// Cards: 24, id = suit * 6 + (rank - 1). Hands are 24-bit masks.

export const NP = 13, NSUITS = 4, NRANKS = 6, NCARDS = 24, ALL_CARDS = (1 << NCARDS) - 1;
export const NONE = -1;
export const CAP = [11, 1];
export const isCap = (q) => q === 1 || q === 11;
export const RULES = {
  hands: 3, handSize: 10,
  scoring: 'cumulative', // 'cumulative': provinces are counted after every hand. 'final': only at the end.
  lastLead: 'second',     // who leads the last hand: 'second' (whoever did not lead the first), 'trailing' or 'alternate'
  neutral: 'winner',      // a neutral province goes to the trick 'winner', or only to the 'leader'
  settle: true,           // a province can be fought over only once in a hand
  fair: true, fairSum: 2, // deals are balanced (see fairPair)
  komi: 0,                // points the player who does not lead the first hand starts with
  tie: 'second',          // level scores: 'chain' (provinces now, provinces held, second player) or 'second'
};

export const SUITS = ['Wood', 'Peak', 'River', 'Field'];
export const NAMES = ['Ash', 'North capital', 'Brant', 'Carrow', 'Dunmere', 'Eastmark', 'Fenwick', 'Garth', 'Holt', 'Ivel', 'Jarrow', 'South capital', 'Kell'];
export const LETTERS = ['A', '', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', '', 'K'];
// Terrain = the trump suit when a trick is fought there. -1 = open ground, no trump.
export const TERR = [0, -1, 1, 2, 3, -1, -1, -1, 3, 2, 1, -1, 0];
// Hex positions: [column in hex widths, row]. Half-turn symmetric.
export const POS = [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [0, 2], [1, 2], [2, 2], [0.5, 3], [1.5, 3], [0, 4], [1, 4], [2, 4]];
export const ADJ = POS.map(([x, y], i) => POS.map(([x2, y2], j) => (i !== j && ((y === y2 && Math.abs(x - x2) === 1) || (Math.abs(y - y2) === 1 && Math.abs(x - x2) === 0.5)) ? j : -1)).filter((j) => j >= 0));

export const suitOf = (c) => (c / NRANKS) | 0;
export const rankOf = (c) => (c % NRANKS) + 1;
export const cardId = (suit, rank) => suit * NRANKS + rank - 1;
export const SUIT_MASK = [0, 1, 2, 3].map((s) => ((1 << NRANKS) - 1) << (s * NRANKS));
export const cardName = (c) => `${SUITS[suitOf(c)]} ${rankOf(c)}`;
export function popcount(x) { let n = 0; while (x) { x &= x - 1; n++; } return n; }
export function cardsOf(mask) { const a = []; for (let c = 0; c < NCARDS; c++) if (mask & (1 << c)) a.push(c); return a; }
export const maskOf = (cards) => cards.reduce((m, c) => m | (1 << c), 0);

// Moves: province * 32 + card. A follower's move carries the province being fought over.
export const mv = (prov, card) => prov * 32 + card;
export const mvProv = (m) => m >> 5;
export const mvCard = (m) => m & 31;

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Total of the ranks in a hand, and how many cards of one rank it holds.
export function rankSum(mask) { let t = 0; for (let c = 0; c < NCARDS; c++) if (mask & (1 << c)) t += rankOf(c); return t; }
export function rankCount(mask, rank) { let n = 0; for (let su = 0; su < NSUITS; su++) if (mask & (1 << cardId(su, rank))) n++; return n; }
// A fair deal: both hands hold the same number of 6s and the same number of 5s,
// and their rank totals differ by at most RULES.fairSum.
export function fairPair(a, b) {
  if (!RULES.fair) return true;
  return rankCount(a, 6) === rankCount(b, 6) && rankCount(a, 5) === rankCount(b, 5) && Math.abs(rankSum(a) - rankSum(b)) <= RULES.fairSum;
}
export function deal(rng, handSize = RULES.handSize) {
  for (;;) {
    const d = Array.from({ length: NCARDS }, (_, i) => i);
    for (let i = NCARDS - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    const a = maskOf(d.slice(0, handSize)), b = maskOf(d.slice(handSize, 2 * handSize));
    if (fairPair(a, b)) return [a, b];
  }
}

function blank() {
  const owner = new Int8Array(NP).fill(-1);
  owner[CAP[0]] = 0; owner[CAP[1]] = 1;
  return {
    owner, hand: [0, 0], played: 0, fought: 0, shown: [0, 0], voids: [0, 0], score: [0, 0],
    handNo: 0, trick: 0, leader: 0, turn: 0, lead: null, first: 0,
    deals: null, hands: RULES.hands, winner: NONE, reason: '', over: false, log: [],
  };
}

export function newGame({ seed = 1, first = 0, deals = null, hands = RULES.hands } = {}) {
  const s = blank();
  const rng = mulberry32(seed);
  s.deals = deals || Array.from({ length: hands }, () => deal(rng));
  s.hands = hands;
  s.hand = s.deals[0].slice();
  s.first = first; s.leader = first; s.turn = first;
  s.score[1 - first] = RULES.komi;
  settleLead(s);
  return s;
}

// A position set up by hand (tests, puzzles, tutorial). With no `deals`, the game stops when the hand ends.
export function buildPosition({ owner = {}, hands, played = 0, fought = 0, shown = [0, 0], voids = [0, 0], score = [0, 0], handNo = 0, trick = null, leader = 0, lead = null, first = 0, total = RULES.hands, deals = null }) {
  const s = blank();
  for (const [p, o] of Object.entries(owner)) s.owner[+p] = o;
  s.hand = hands.slice(); s.played = played; s.fought = fought; s.shown = shown.slice(); s.voids = voids.slice(); s.score = score.slice();
  s.handNo = handNo; s.hands = total; s.first = first; s.leader = leader; s.deals = deals;
  s.lead = lead ? { prov: lead.prov, card: lead.card } : null;
  s.turn = lead ? 1 - leader : leader;
  s.trick = trick == null ? RULES.handSize - Math.max(popcount(hands[0]), popcount(hands[1])) : trick;
  return s;
}

export function cloneState(s) {
  return {
    ...s, owner: s.owner.slice(), hand: s.hand.slice(), shown: s.shown.slice(), voids: s.voids.slice(), score: s.score.slice(),
    lead: s.lead ? { ...s.lead } : null, log: s.log.slice(),
  };
}

// Bitmask of the provinces p holds that are linked to p's capital (capital included).
export function suppliedMask(owner, p) {
  let seen = 1 << CAP[p], stack = [CAP[p]];
  while (stack.length) {
    const a = stack.pop();
    for (const b of ADJ[a]) if (owner[b] === p && !(seen & (1 << b))) { seen |= 1 << b; stack.push(b); }
  }
  return seen;
}
// Provinces that count for p: supplied, capital excluded.
export const supplied = (s, p) => popcount(suppliedMask(s.owner, p)) - 1;
export function held(s, p) { let n = 0; for (let i = 0; i < NP; i++) if (s.owner[i] === p && i !== CAP[p]) n++; return n; }

// Provinces p may lead at: not p's, not a capital, touching p's supplied land.
export function targets(s, p) {
  const sup = suppliedMask(s.owner, p), out = [];
  for (let q = 0; q < NP; q++) {
    if (s.owner[q] === p || isCap(q) || (s.fought & (1 << q))) continue;
    if (ADJ[q].some((a) => sup & (1 << a))) out.push(q);
  }
  return out;
}

// If the leader has nowhere to lead, the lead passes (this needs one side to hold almost everything).
// Returns false when neither player can lead anywhere.
function settleLead(s) {
  if (targets(s, s.leader).length === 0) {
    if (targets(s, 1 - s.leader).length === 0) return false;
    s.leader = 1 - s.leader;
  }
  s.turn = s.leader;
  return true;
}

export function followable(s, p) {
  const inSuit = s.hand[p] & SUIT_MASK[suitOf(s.lead.card)];
  return inSuit || s.hand[p];
}

export function legalMoves(s) {
  if (s.winner !== NONE || s.over) return [];
  const p = s.turn, out = [];
  if (s.lead) {
    for (const c of cardsOf(followable(s, p))) out.push(mv(s.lead.prov, c));
  } else {
    const cards = cardsOf(s.hand[p]);
    for (const q of targets(s, p)) for (const c of cards) out.push(mv(q, c));
  }
  return out;
}
export const isLegal = (s, m) => legalMoves(s).includes(m);

// Who wins a trick fought at `prov`: true if the follower's card beats the leader's.
export function followerWins(prov, leadCard, followCard) {
  const ls = suitOf(leadCard), fs = suitOf(followCard);
  if (fs === ls) return followCard > leadCard;
  return fs === TERR[prov];
}

export function applyMove(s, m) {
  const p = s.turn, prov = mvProv(m), card = mvCard(m);
  s.hand[p] &= ~(1 << card);
  s.shown[p] |= 1 << card;
  if (!s.lead) {
    s.lead = { prov, card };
    s.turn = 1 - p;
    return { type: 'lead', player: p, prov, card };
  }
  const leadCard = s.lead.card, leader = s.leader;
  const fw = followerWins(prov, leadCard, card);
  const winner = fw ? p : leader;
  if (suitOf(card) !== suitOf(leadCard)) s.voids[p] |= 1 << suitOf(leadCard);
  const before = s.owner[prov];
  if (before !== -1 || winner === leader || RULES.neutral === 'winner') s.owner[prov] = winner;
  s.played |= (1 << leadCard) | (1 << card);
  if (RULES.settle) s.fought |= 1 << prov;
  s.lead = null;
  s.trick++;
  s.leader = winner;
  const ev = { type: 'trick', player: p, leader, prov, leadCard, card, winner, before, after: s.owner[prov], handEnd: null };
  s.log.push({ hand: s.handNo, leader, prov, leadCard, card, winner });
  if ((s.hand[0] === 0 && s.hand[1] === 0) || !settleLead(s)) endHand(s, ev);
  return ev;
}

function endHand(s, ev) {
  const count = [supplied(s, 0), supplied(s, 1)];
  const last = s.handNo === s.hands - 1;
  const delta = RULES.scoring === 'cumulative' || last ? count : [0, 0];
  s.score[0] += delta[0]; s.score[1] += delta[1];
  ev.handEnd = { hand: s.handNo, count, delta, last };
  s.handNo++;
  if (last) {
    if (s.score[0] !== s.score[1]) { s.winner = s.score[0] > s.score[1] ? 0 : 1; s.reason = 'score'; return; }
    if (RULES.tie === 'chain') {
      const tb = [[count[0], count[1], 'provinces'], [held(s, 0), held(s, 1), 'held']];
      for (const [a, b, why] of tb) if (a !== b) { s.winner = a > b ? 0 : 1; s.reason = why; return; }
    }
    s.winner = 1 - s.first; s.reason = 'second';
    return;
  }
  if (!s.deals) { s.over = true; return; } // a view, or a set-up position: the next deal is not known here
  s.hand = s.deals[s.handNo].slice();
  s.played = 0; s.voids = [0, 0]; s.trick = 0; s.fought = 0; s.shown = [0, 0];
  if (s.handNo === s.hands - 1 && RULES.lastLead === 'trailing' && s.score[0] !== s.score[1]) s.leader = s.score[0] < s.score[1] ? 0 : 1;
  else if (s.handNo === s.hands - 1 && RULES.lastLead === 'second') s.leader = 1 - s.first;
  else s.leader = (s.first + s.handNo) % 2;
  settleLead(s);
}

// What player p is allowed to know: everything except the other hand and the deals to come.
export function viewFor(s, p) {
  const v = cloneState(s);
  v.hand[1 - p] = 0;
  v.deals = null;
  v.view = p;
  return v;
}
// How many cards the player we cannot see is holding.
export function hiddenCount(v, p) {
  const mine = popcount(v.hand[p]);
  return v.lead && v.turn === p ? mine - 1 : v.lead ? mine + 1 : mine;
}
// Cards p has not seen: not in p's hand, not played, not on the table.
export function unseen(v, p) {
  return ALL_CARDS & ~v.hand[p] & ~v.played & ~(v.lead ? 1 << v.lead.card : 0);
}

export function render(s) {
  const o = (i) => (isCap(i) ? '*' : s.owner[i] === 0 ? 'S' : s.owner[i] === 1 ? 'N' : '.');
  const hand = (m) => [0, 1, 2, 3].map((su) => SUITS[su][0] + ':' + cardsOf(m & SUIT_MASK[su]).map(rankOf).join('')).join(' ');
  return [
    `${o(0)} ${o(1)} ${o(2)}`, ` ${o(3)} ${o(4)}`, `${o(5)} ${o(6)} ${o(7)}`, ` ${o(8)} ${o(9)}`, `${o(10)} ${o(11)} ${o(12)}`,
    `hand ${s.handNo + 1} trick ${s.trick + 1} leader ${s.leader} turn ${s.turn} score ${s.score} lead ${s.lead ? LETTERS[s.lead.prov] + ' ' + cardName(s.lead.card) : '-'}`,
    `S ${hand(s.hand[0])}`, `N ${hand(s.hand[1])}`,
  ].join('\n');
}
