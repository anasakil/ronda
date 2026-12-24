import { RANKS, rankIndex, type Card, type Rank, type Rng } from './cards';
import { captureFor, isLastDeal, nextSeat, teamOf, type GameState, type TableCard } from './engine';

export type Level = 'easy' | 'normal' | 'hard';

/**
 * Picks a card using only what the seat could really know: its hand, the
 * table, and the cards already taken. It never looks at other hands.
 */
export function chooseCard(s: GameState, level: Level, rng: Rng = Math.random): string {
  const hand = s.hands[s.turn];
  if (level === 'easy') {
    const taking = hand.filter((c) => captureFor(c.rank, s.table).length);
    const pool = taking.length && rng() < 0.6 ? taking : hand;
    return pool[Math.floor(rng() * pool.length)].id;
  }
  const noise = level === 'normal' ? 0.8 : 0.01;
  let best = hand[0];
  let bestValue = -Infinity;
  for (const card of hand) {
    const value = evaluate(s, card, level === 'hard') + rng() * noise;
    if (value > bestValue) [best, bestValue] = [card, value];
  }
  return best.id;
}

function evaluate(s: GameState, card: Card, counts: boolean): number {
  const seat = s.turn;
  const chained = s.chain?.rank === card.rank ? s.chain.count : 0;
  const taken = captureFor(card.rank, s.table);
  let value = 0;
  let after: TableCard[] = s.table;

  if (chained >= 2) {
    value += (chained === 2 ? 5 : 10) * 1.5 + 3;
  } else if (taken.length) {
    value += taken.length + 1 + (chained ? 1.5 : 0);
    after = s.table.filter((t) => !taken.includes(t.card));
    if (!after.length) value += 1.5;
  } else {
    after = [...s.table, { card, slot: -1 }];
  }

  // Dropping one of a pair sets a trap: if it is hit, we can answer for five.
  if (!taken.length && !chained && s.hands[seat].filter((c) => c.rank === card.rank).length > 1) value += 0.9;

  // The dealer keeps a 12 for the last card, and gets rid of an ace.
  if (s.config.lastCard && isLastDeal(s) && seat === s.dealer && s.hands[seat].length > 1) {
    if (card.rank === 12) value -= 2.5;
    if (card.rank === 1) value += 1.5;
  }

  // Taking late in the pack also decides who keeps the leftovers.
  if (isLastDeal(s) && (taken.length || chained >= 2)) value += after.length * 0.3;

  // What the next player could do with the table we leave.
  const next = nextSeat(s, seat);
  const lastOfDeal = s.hands[next].length === 0;
  if (lastOfDeal || teamOf(next) === teamOf(seat)) return value;

  const unseen = unseenByRank(s, seat);
  const total = Object.values(unseen).reduce((a, b) => a + b, 0) || 1;
  const holds = s.hands[next].length;
  let threat = 0;
  for (const rank of RANKS) {
    const left = counts ? unseen[rank] : 2;
    const chance = Math.min(1, (left / (counts ? total : 20)) * holds);
    if (!chance) continue;
    const loot = captureFor(rank, after);
    let cost = loot.length ? loot.length + 1 : 0;
    if (loot.length && loot.length === after.length) cost += 1.5;
    if (rank === card.rank) {
      if (!taken.length && !chained) cost += 1.5;
      else if (chained === 1) cost += 7;
    }
    threat += chance * cost;
  }
  return value - threat * 0.8;
}

function unseenByRank(s: GameState, seat: number): Record<Rank, number> {
  const out = Object.fromEntries(RANKS.map((r) => [r, 4])) as Record<Rank, number>;
  const seen = [...s.hands[seat], ...s.table.map((t) => t.card), ...s.piles[0], ...s.piles[1]];
  for (const c of seen) out[RANKS[rankIndex(c.rank)]]--;
  return out;
}
