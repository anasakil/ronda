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
  /** Dealer's last card (l9a3a): +5 with a 12, otherwise 5 to the others with a 1 or nothing. */
  lastCard: boolean;
  /** Four players: the first deal is four cards each with an empty table. */
  firstFour: boolean;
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
  | { type: 'missa'; seat: Seat; team: Team; points: 1 }
  | { type: 'lastCard'; reason: 'king' | 'ace' | 'nothing'; team: Team; points: 5 };

/** What earned points in this round, per team. */
export type LogKey = 'darba' | 'missa' | 'ronda' | 'last';
export type RoundLog = Record<LogKey, [number, number]>;
export const emptyLog = (): RoundLog => ({ darba: [0, 0], missa: [0, 0], ronda: [0, 0], last: [0, 0] });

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
  chain: { rank: Rank; count: number; id: string; taken: string[]; team: Team; points: number } | null;
  /** What each seat announced on this deal. Settled when the hands are empty. */
  combos: Combo[];
  summary: RoundSummary | null;
  log: RoundLog;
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
  const open = !(base.config.firstFour && base.config.seats === 4);
  let pack = shuffle(DECK, rng);
  while (open && !isValidOpening(pack.slice(0, 4))) pack = shuffle(DECK, rng);
  return {
    ...base,
    phase: 'deal',
    turn: nextSeat(base, base.dealer),
    deck: open ? pack.slice(4) : pack,
    hands: Array.from({ length: base.config.seats }, () => []),
    table: pack.slice(0, open ? 4 : 0).map((card, slot) => ({ card, slot })),
    piles: [[], []],
    lastTaker: null,
    chain: null,
    combos: [],
    log: emptyLog(),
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

function award(s: GameState, team: Team, points: number, why?: LogKey): void {
  if (why) {
    // Matches saved by an older version have no log yet.
    s.log = { ...emptyLog(), ...s.log };
    s.log[why] = [...s.log[why]];
    s.log[why][team] += points;
  }
  s.scores = [...s.scores];
  s.scores[team] = Math.max(0, s.scores[team] + points);
}

/** The highest score at or above the target wins. A tie plays on. */
function checkWinner(s: GameState): void {
  const [a, b] = s.scores;
  if (Math.max(a, b) < s.config.target || a === b) return;
  s.winner = a > b ? 0 : 1;
  s.phase = 'over';
}

export type Combo = { kind: 'ronda' | 'tringa'; rank: Rank; points: number } | null;

/** One pair is a ronda, three alike a tringa. In a four-card hand, two pairs or four alike count as two rondas. */
export function comboOf(hand: readonly Card[]): Combo {
  const count = new Map<Rank, number>();
  for (const c of hand) count.set(c.rank, (count.get(c.rank) ?? 0) + 1);
  const three = [...count].find(([, n]) => n === 3);
  if (three) return { kind: 'tringa', rank: three[0], points: 5 };
  const pairs = [...count].filter(([, n]) => n === 2 || n === 4).sort((a, b) => b[0] - a[0]);
  if (!pairs.length) return null;
  return { kind: 'ronda', rank: pairs[0][0], points: pairs.reduce((sum, [, n]) => sum + n / 2, 0) };
}

/** Best announcement takes the points of all. Equal best on both sides: split, rounded down. */
export function scoreCombos(combos: Combo[]): [number, number] {
  const strength = (c: Combo) => (c ? (c.kind === 'tringa' ? 100 : 0) + rankIndex(c.rank) : -1);
  const best = Math.max(-1, ...combos.map(strength));
  if (best < 0) return [0, 0];
  const pot = combos.reduce((sum, c) => sum + (c?.points ?? 0), 0);
  const teams = new Set(combos.flatMap((c, seat) => (strength(c) === best ? [teamOf(seat)] : [])));
  if (teams.size === 2) return [Math.floor(pot / 2), Math.floor(pot / 2)];
  return teams.has(0) ? [pot, 0] : [0, pot];
}

/** Gives the next cards and announces ronda / tringa. The points wait until the hands are played. */
export function deal(prev: GameState): Step {
  if (prev.phase !== 'deal') throw new Error('Not time to deal');
  const s: GameState = { ...prev, phase: 'play', chain: null, turn: nextSeat(prev, prev.dealer) };
  const n = s.config.seats;
  const each = s.deck.length === DECK.length ? 4 : 3;
  s.hands = Array.from({ length: n }, (_, i) => {
    const order = (i - s.turn + n) % n;
    return s.deck.slice(order * each, (order + 1) * each).sort((a, b) => a.rank - b.rank);
  });
  s.deck = s.deck.slice(n * each);
  s.combos = s.hands.map(comboOf);
  const events: GameEvent[] = s.combos.flatMap((c, seat) => (c ? [{ type: 'announce' as const, kind: c.kind, seat }] : []));
  return { state: s, events };
}

/** Ids a card would pick up if it were played now, including a darba answer that takes a pile back. */
export function pickup(s: GameState, card: Card): string[] {
  if (s.chain && s.chain.rank === card.rank && s.chain.count >= 2) return s.chain.taken;
  return captureFor(card.rank, s.table).map((c) => c.id);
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
  const answered = streak !== null && streak.count >= 2;
  const taken = pickup(prev, card);

  if (taken.length) {
    if (answered) {
      // The answer takes back everything the last darba won, and cancels its points.
      const back = [...s.piles[0], ...s.piles[1]].filter((c) => taken.includes(c.id));
      s.piles = [s.piles[0].filter((c) => !taken.includes(c.id)), s.piles[1].filter((c) => !taken.includes(c.id))];
      s.piles[team].push(...back, card);
      award(s, streak.team, -streak.points, 'darba');
    } else {
      s.table = prev.table.filter((t) => !taken.includes(t.card.id));
      s.piles[team].push(...prev.table.filter((t) => taken.includes(t.card.id)).map((t) => t.card), card);
    }
    s.lastTaker = team;
    s.chain = null;
    if (streak) {
      const points = ([1, 5, 10] as const)[streak.count - 1];
      s.chain = { rank: card.rank, count: streak.count + 1, id, taken: [...taken, id], team, points };
      events.push({ type: 'caida', seat, team, points });
      award(s, team, points, 'darba');
    }
  } else {
    s.table = [...prev.table, { card, slot: freeSlot(prev.table) }];
    s.chain = { rank: card.rank, count: 1, id, taken: [], team, points: 0 };
  }

  // Clearing the table scores, except with the very last card of the pack.
  if (s.table.length === 0 && taken.length && !isFinalCard) {
    events.push({ type: 'missa', seat, team, points: 1 });
    award(s, team, 1, 'missa');
  }
  if (isFinalCard && s.config.lastCard) {
    const reason = !taken.length ? 'nothing' : card.rank === 12 ? 'king' : card.rank === 1 ? 'ace' : null;
    if (reason) {
      const to = reason === 'king' ? team : ((1 - team) as Team);
      events.push({ type: 'lastCard', reason, team: to, points: 5 });
      award(s, to, 5, 'last');
    }
  }

  s.turn = nextSeat(s, seat);
  if (s.hands.every((h) => h.length === 0)) {
    const combo = scoreCombos(s.combos);
    for (const t of [0, 1] as Team[]) {
      if (!combo[t]) continue;
      events.push({ type: 'announcePoints', team: t, points: combo[t] });
      award(s, t, combo[t], 'ronda');
    }
    s.combos = [];
    if (s.deck.length) s.phase = 'deal';
    else finishRound(s);
  }

  // A win reached with a darba waits one turn: the next player may still answer it.
  const canAnswer = s.phase === 'play' && s.chain !== null && s.chain.count >= 2 && s.chain.count < 4 && s.hands[s.turn].length > 0;
  if (!canAnswer) checkWinner(s);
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
