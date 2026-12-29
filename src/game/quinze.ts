import type { Level } from './ai';
import { DECK, shuffle, type Card, type Rng } from './cards';

/**
 * Quinze (fifteen): at most three cards each, as close to 15 as possible without passing it.
 * No UI and no timers: every function takes a state and returns a new one. Points only, no stakes.
 * The first card is a secret until the end; the ones asked for lie face up.
 */
export const GOAL = 15, MAX_CARDS = 3;
export interface QuinzeConfig { game: 'quinze'; seats: 2 | 3 | 4; /** Points to win. */ wins: 5 | 7 | 10 }
/** What a player has become: still to play, stopped, passed 15, or exactly 15. */
export type Done = null | 'stay' | 'out' | 'fifteen';
export interface QuinzeState {
  config: QuinzeConfig;
  phase: 'deal' | 'play' | 'roundEnd' | 'over';
  round: number;
  /** Plays last. */
  dealer: number;
  turn: number;
  /** The last card is the top one. */
  deck: Card[];
  hands: Card[][];
  done: Done[];
  /** Points of the match. */
  wins: number[];
  /** Who won the round: nobody when everyone passed 15, several when they are equal. */
  best: number[];
  winner: number | null;
}
export type QuinzeMove = { t: 'draw' } | { t: 'stay' };
export type QuinzeEvent = { type: 'drew' | 'stay' | 'out' | 'fifteen'; seat: number } | { type: 'end'; seat: number; points: number };
export interface QuinzeStep { state: QuinzeState; events: QuinzeEvent[] }

export const isQuinzeConfig = (c: object): c is QuinzeConfig => 'game' in c && c.game === 'quinze';
export const isQuinze = (g: { config: object } | null | undefined): g is QuinzeState => !!g && isQuinzeConfig(g.config);
/** Accepts only known values, whatever a browser sends. */
export function cleanQuinzeConfig(b: Record<string, unknown>): QuinzeConfig {
  const pick = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  return { game: 'quinze', seats: pick(b.seats, [2, 3, 4] as const, 2), wins: pick(b.wins, [5, 7, 10] as const, 5) };
}

/** A card is worth the number printed on it: 1 to 7, then 10, 11 and 12. */
export const total = (hand: Card[]) => hand.reduce((n, c) => n + c.rank, 0);

function startRound(config: QuinzeConfig, wins: number[], round: number, dealer: number, rng: Rng): QuinzeState {
  const n = config.seats;
  return { config, wins, round, dealer, phase: 'deal', turn: (dealer + 1) % n, deck: shuffle(DECK, rng), hands: Array.from({ length: n }, () => []), done: Array(n).fill(null), best: [], winner: null };
}
export const newQuinze = (config: QuinzeConfig, rng: Rng = Math.random) => startRound(config, Array(config.seats).fill(0), 1, Math.floor(rng() * config.seats), rng);
export function nextQuinzeRound(s: QuinzeState, rng: Rng = Math.random): QuinzeState {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return startRound(s.config, s.wins, s.round + 1, (s.dealer + 1) % s.config.seats, rng);
}
export function dealQuinze(s: QuinzeState): QuinzeState {
  if (s.phase !== 'deal') throw new Error('Not time to deal');
  const deck = [...s.deck];
  return { ...s, phase: 'play', hands: s.hands.map(() => [deck.pop()!]), deck };
}

export const quinzeAllowed = (s: QuinzeState, seat: number, m: QuinzeMove) => s.phase === 'play' && s.turn === seat && (m.t === 'draw' || m.t === 'stay');

export function moveQuinze(prev: QuinzeState, seat: number, m: QuinzeMove): QuinzeStep {
  if (!quinzeAllowed(prev, seat, m)) throw new Error('Move not allowed');
  const s: QuinzeState = { ...prev, done: [...prev.done] };
  const events: QuinzeEvent[] = [];
  if (m.t === 'draw') {
    s.deck = prev.deck.slice(0, -1);
    s.hands = prev.hands.map((h, i) => (i === seat ? [...h, prev.deck.at(-1)!] : h));
    events.push({ type: 'drew', seat });
    const sum = total(s.hands[seat]);
    // Passing 15, reaching it, or holding three cards ends the turn.
    s.done[seat] = sum > GOAL ? 'out' : sum === GOAL ? 'fifteen' : s.hands[seat].length >= MAX_CARDS ? 'stay' : null;
  } else s.done[seat] = 'stay';
  const now = s.done[seat];
  if (!now) return { state: s, events };
  events.push({ type: now, seat });

  const next = (seat + 1) % s.config.seats;
  if (s.done[next] === null) { s.turn = next; return { state: s, events }; }
  // Everyone has played.
  const sums = s.hands.map((h, i) => (s.done[i] === 'out' ? -1 : total(h))), top = Math.max(...sums);
  const points = top === GOAL ? 2 : 1;
  s.best = top < 0 ? [] : sums.flatMap((x, i) => (x === top ? [i] : []));
  s.wins = s.wins.map((w, i) => w + (s.best.includes(i) ? points : 0));
  const high = Math.max(...s.wins), leaders = s.wins.flatMap((w, i) => (w === high ? [i] : []));
  // Two players who get there together play on until one is ahead.
  s.winner = high >= s.config.wins && leaders.length === 1 ? leaders[0] : null;
  s.phase = s.winner === null ? 'roundEnd' : 'over';
  events.push(...(s.best.length ? s.best : [-1]).map((x) => ({ type: 'end' as const, seat: x, points: x < 0 ? 0 : points })));
  return { state: s, events };
}

/** Whether a hand is no longer secret for the others. */
export const isOpen = (s: QuinzeState, seat: number) => s.phase === 'roundEnd' || s.phase === 'over' || s.done[seat] === 'out' || s.done[seat] === 'fifteen';

/** Uses only what this player can see: their own cards and those lying face up. */
export function chooseQuinze(s: QuinzeState, level: Level, rng: Rng = Math.random): QuinzeMove {
  const me = s.turn, n = s.config.seats, mine = total(s.hands[me]);
  if (level === 'easy') return { t: mine >= 6 + Math.floor(rng() * 9) ? 'stay' : 'draw' };
  const seen = new Set(s.hands.flatMap((h, i) => (i === me || isOpen(s, i) ? h : h.slice(1))).map((c) => c.id));
  const unseen = DECK.filter((c) => !seen.has(c.id)).map((c) => c.rank as number);
  /** What a sensible player does: a card up to 10, no more from 11. */
  const finish = (sum: number, cards: number, draw: () => number, floor = 11) => {
    while (cards < MAX_CARDS && sum < floor && sum < GOAL) { sum += draw(); cards++; }
    return sum > GOAL ? -1 : sum;
  };
  const worth = { draw: 0, stay: 0 };
  for (let k = level === 'hard' ? 400 : 50; k > 0; k--) {
    const pool = shuffle(unseen, rng), draw = () => pool.pop()!;
    const others = s.hands.flatMap((h, i) => {
      if (i === me) return [];
      if (isOpen(s, i)) return [s.done[i] === 'out' ? -1 : total(h)];
      const up = total(h.slice(1));
      let first = draw();
      // Whoever stopped did not pass 15, and rarely stopped low.
      for (let tries = 0; s.done[i] === 'stay' && tries < 8 && (up + first > GOAL || (h.length < MAX_CARDS && up + first < 9)); tries++) first = draw();
      return [s.done[i] === 'stay' ? Math.min(GOAL - 1, up + first) : finish(up + first, h.length, draw)];
    });
    const gain = (sum: number) => {
      const top = Math.max(sum, ...others), points = top === GOAL ? 2 : 1;
      return top < 0 ? 0 : (sum === top ? points : 0) - (others.filter((x) => x === top).length * points) / (n - 1);
    };
    const card = draw();
    worth.stay += gain(mine);
    worth.draw += gain(mine + card > GOAL ? -1 : finish(mine + card, s.hands[me].length + 1, draw));
  }
  return { t: worth.draw > worth.stay ? 'draw' : 'stay' };
}

/** Times in ms, shared by the browser and the server. */
export const QUINZE_TIME = { deal: 140, card: 620, stay: 260, call: 950, turn: 520, end: 1700 };
export const quinzeDealTime = (s: QuinzeState) => s.config.seats * QUINZE_TIME.deal + 480;
/** When the last cards are turned over, and when the winner is named. */
export function quinzeShown(events: QuinzeEvent[]) {
  const said = events.some((e) => e.type === 'out' || e.type === 'fifteen');
  const open = (events.some((e) => e.type === 'drew') ? QUINZE_TIME.card : QUINZE_TIME.stay) + (said ? QUINZE_TIME.call : 0);
  const ended = events.some((e) => e.type === 'end');
  return { open, named: open + QUINZE_TIME.turn, all: open + (ended ? QUINZE_TIME.turn + QUINZE_TIME.end : 0) };
}
