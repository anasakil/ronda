import { DECK, rankIndex, shuffle, type Card, type Rank, type Rng } from './cards';

/**
 * Ronda rules engine. No UI, no timers, no DOM: every function takes a state
 * and returns a new one, so the same file can drive web and React Native.
 *
 * Seats run anticlockwise: 0 is the human, 1 is on their right.
 * With 4 seats, 0 and 2 play against 1 and 3.
 */
export type Seat = number;
export type Team = 0 | 1;

export interface Config {
  seats: 2 | 4;
  target: 21 | 41;
}

export interface TableCard {
  card: Card;
  /** Fixed place on the table, so cards never shift when others are taken. */
  slot: number;
}

export type Phase =
  | 'deal' // hands are empty, call deal()
  | 'play' // waiting for `turn`
  | 'roundEnd' // the pack is finished, call nextRound()
  | 'over';

export type GameEvent =
  | { type: 'announce'; kind: 'ronda' | 'tringa'; seat: Seat }
  | { type: 'announcePoints'; team: Team; points: number }
  | { type: 'caida'; seat: Seat; team: Team; points: 1 | 5 | 10 }
  | { type: 'missa'; seat: Seat; team: Team; points: 1 };

export interface RoundSummary {
  cards: [number, number];
  points: [number, number];
}

export interface GameState {
  config: Config;
  phase: Phase;
  round: number;
  dealer: Seat;
  turn: Seat;
  deck: Card[];
  hands: Card[][];
  table: TableCard[];
  piles: [Card[], Card[]];
  scores: [number, number];
  lastTaker: Team | null;
  /** The card played just before, and how many of its rank were played in a row. */
  chain: { rank: Rank; count: number; taken: string[] } | null;
  summary: RoundSummary | null;
  winner: Team | null;
}

export interface Step {
  state: GameState;
  events: GameEvent[];
}

export const TABLE_SLOTS = 10;
export const teamOf = (seat: Seat): Team => (seat % 2) as Team;
export const nextSeat = (s: Pick<GameState, 'config'>, seat: Seat): Seat => (seat + 1) % s.config.seats;

const freeSlot = (table: TableCard[]): number => {
  for (let i = 0; i < TABLE_SLOTS; i++) if (!table.some((t) => t.slot === i)) return i;
  throw new Error('Table is full');
};

/** Cards a rank would take: the match, then every following rank without a gap. */
export function captureFor(rank: Rank, table: readonly TableCard[]): Card[] {
  const byIndex = new Map(table.map((t) => [rankIndex(t.card.rank), t.card]));
  const taken: Card[] = [];
  for (let i = rankIndex(rank); byIndex.has(i); i++) taken.push(byIndex.get(i)!);
  return taken;
}

/** Four different ranks, and not four in a row. */
export function isValidOpening(cards: readonly Card[]): boolean {
  const idx = cards.map((c) => rankIndex(c.rank)).sort((a, b) => a - b);
  if (new Set(idx).size !== idx.length) return false;
  return !idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
}

function startRound(base: Pick<GameState, 'config' | 'scores' | 'round' | 'dealer'>, rng: Rng): GameState {
  let pack = shuffle(DECK, rng);
  while (!isValidOpening(pack.slice(0, 4))) pack = shuffle(DECK, rng);
  return {
    ...base,
    phase: 'deal',
    turn: nextSeat(base, base.dealer),
    deck: pack.slice(4),
    hands: Array.from({ length: base.config.seats }, () => []),
    table: pack.slice(0, 4).map((card, slot) => ({ card, slot })),
    piles: [[], []],
    lastTaker: null,
    chain: null,
    summary: null,
    winner: null,
  };
}

export function newGame(config: Config, rng: Rng = Math.random): GameState {
  const dealer = Math.floor(rng() * config.seats);
  return startRound({ config, scores: [0, 0], round: 1, dealer }, rng);
}

export function nextRound(s: GameState, rng: Rng = Math.random): GameState {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return startRound(
    { config: s.config, scores: s.scores, round: s.round + 1, dealer: nextSeat(s, s.dealer) },
    rng,
  );
}

/** Adds points and ends the game as soon as a team reaches the target. */
function award(s: GameState, team: Team, points: number): void {
  if (s.winner !== null || points <= 0) return;
  s.scores = [...s.scores];
  s.scores[team] += points;
  if (s.scores[team] >= s.config.target) {
    s.winner = team;
    s.phase = 'over';
  }
}

export type Combo = { kind: 'ronda' | 'tringa'; rank: Rank } | null;

export function comboOf(hand: readonly Card[]): Combo {
  for (const c of hand) {
    const n = hand.filter((h) => h.rank === c.rank).length;
    if (n === 3) return { kind: 'tringa', rank: c.rank };
    if (n === 2) return { kind: 'ronda', rank: c.rank };
  }
  return null;
}

/** Best combination takes the points of all. Equal best on both sides: split, rounded down. */
export function scoreCombos(combos: Combo[]): [number, number] {
  const strength = (c: Combo) => (c ? (c.kind === 'tringa' ? 100 : 0) + rankIndex(c.rank) : -1);
  const best = Math.max(...combos.map(strength));
  if (best < 0) return [0, 0];
  const pot = combos.reduce((sum, c) => sum + (c ? (c.kind === 'tringa' ? 5 : 1) : 0), 0);
  const teams = new Set(combos.flatMap((c, seat) => (strength(c) === best ? [teamOf(seat)] : [])));
  if (teams.size === 2) return [Math.floor(pot / 2), Math.floor(pot / 2)];
  return teams.has(0) ? [pot, 0] : [0, pot];
}

/** Gives three cards to each seat and settles ronda / tringa. */
export function deal(prev: GameState): Step {
  if (prev.phase !== 'deal') throw new Error('Not time to deal');
  const s: GameState = { ...prev, phase: 'play', chain: null, turn: nextSeat(prev, prev.dealer) };
  const n = s.config.seats;
  s.hands = Array.from({ length: n }, (_, i) => {
    const order = (i - s.turn + n) % n;
    return s.deck.slice(order * 3, order * 3 + 3).sort((a, b) => a.rank - b.rank);
  });
  s.deck = s.deck.slice(n * 3);

  const combos = s.hands.map(comboOf);
  const events: GameEvent[] = combos.flatMap((c, seat) =>
    c ? [{ type: 'announce' as const, kind: c.kind, seat }] : [],
  );
  const points = scoreCombos(combos);
  for (const team of [0, 1] as Team[]) {
    if (!points[team]) continue;
    events.push({ type: 'announcePoints', team, points: points[team] });
    award(s, team, points[team]);
  }
  return { state: s, events };
}

export const isLastDeal = (s: GameState): boolean => s.deck.length === 0;

export function play(prev: GameState, id: string): Step {
  if (prev.phase !== 'play') throw new Error('Not time to play');
  const seat = prev.turn;
  const card = prev.hands[seat].find((c) => c.id === id);
  if (!card) throw new Error(`Seat ${seat} does not hold ${id}`);

  const team = teamOf(seat);
  const events: GameEvent[] = [];
  const s: GameState = { ...prev, piles: [[...prev.piles[0]], [...prev.piles[1]]] };
  s.hands = prev.hands.map((h, i) => (i === seat ? h.filter((c) => c.id !== id) : h));

  const isFinalCard = isLastDeal(s) && s.hands.every((h) => h.length === 0);
  const streak = prev.chain?.rank === card.rank ? prev.chain : null;

  if (streak && streak.count >= 2) {
    // Third or fourth of the same rank in a row: take back the whole last capture.
    const back = [...s.piles[0], ...s.piles[1]].filter((c) => streak.taken.includes(c.id));
    s.piles = [
      s.piles[0].filter((c) => !streak.taken.includes(c.id)),
      s.piles[1].filter((c) => !streak.taken.includes(c.id)),
    ];
    s.piles[team].push(...back, card);
    s.lastTaker = team;
    s.chain = { rank: card.rank, count: streak.count + 1, taken: [...streak.taken, id] };
    const points = streak.count === 2 ? 5 : 10;
    events.push({ type: 'caida', seat, team, points });
    award(s, team, points);
  } else {
    const taken = captureFor(card.rank, prev.table);
    if (taken.length) {
      const ids = taken.map((c) => c.id);
      s.table = prev.table.filter((t) => !ids.includes(t.card.id));
      s.piles[team].push(...taken, card);
      s.lastTaker = team;
      // The 5 and 10 point calls need a third and fourth player in the chain.
      s.chain = streak && s.config.seats === 4 ? { rank: card.rank, count: 2, taken: [...ids, id] } : null;
      if (streak) {
        events.push({ type: 'caida', seat, team, points: 1 });
        award(s, team, 1);
      }
    } else {
      s.table = [...prev.table, { card, slot: freeSlot(prev.table) }];
      s.chain = { rank: card.rank, count: 1, taken: [] };
    }
  }

  // Clearing the table scores, except with the very last card of the pack.
  if (s.table.length === 0 && !isFinalCard) {
    events.push({ type: 'missa', seat, team, points: 1 });
    award(s, team, 1);
  }

  if (s.phase === 'over') return { state: s, events };

  s.turn = nextSeat(s, seat);
  if (s.hands.every((h) => h.length === 0)) {
    if (s.deck.length) s.phase = 'deal';
    else finishRound(s);
  }
  return { state: s, events };
}

function finishRound(s: GameState): void {
  if (s.lastTaker !== null) s.piles[s.lastTaker].push(...s.table.map((t) => t.card));
  s.table = [];
  s.phase = 'roundEnd';
  const cards: [number, number] = [s.piles[0].length, s.piles[1].length];
  const points: [number, number] = [Math.max(0, cards[0] - 20), Math.max(0, cards[1] - 20)];
  s.summary = { cards, points };
  award(s, 0, points[0]);
  award(s, 1, points[1]);
}
