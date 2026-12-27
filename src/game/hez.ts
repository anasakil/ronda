import { DECK, shuffle, SUITS, type Card, type Rng, type Suit } from './cards';
import type { Level } from './ai';

/**
 * Hez 2 (hez jouj) rules engine and computer player. Like the Ronda engine: no UI, no timers,
 * every function takes a state and returns a new one. Everyone plays for themselves.
 */
export interface HezConfig {
  game: 'hez';
  seats: 2 | 3 | 4;
  /** Cards each player starts with. */
  hand: 4 | 5 | 7;
  /** Rounds to win. */
  wins: 1 | 3 | 5;
  /** House rule: a 7 may be put on any card. */
  joker: boolean;
  /** House rule: the round goes on after the first empty hand, until only the loser holds cards. */
  last?: boolean;
}

export interface HezState {
  config: HezConfig;
  phase: 'deal' | 'play' | 'roundEnd' | 'over';
  round: number;
  dealer: number;
  turn: number;
  /** The last card is the top one. */
  deck: Card[];
  hands: Card[][];
  /** The last card is the one to follow. */
  pile: Card[];
  /** The suit to follow: the one of the top card, or the one called with a 7. */
  suit: Suit;
  /** Cards the 2s have piled up for the player whose turn it is. */
  owed: number;
  wins: number[];
  /** Who emptied their hand first in this round. */
  winner: number | null;
  /** Everyone who emptied their hand, in order. Missing in games saved before the rule existed. */
  out?: number[];
  /** Playing to the last: the one left holding cards. */
  loser?: number | null;
}

export type HezMove = { t: 'play'; id: string; suit?: Suit } | { t: 'draw' };
export type HezEvent =
  | { type: 'two'; seat: number; owed: number }
  | { type: 'skip'; seat: number }
  | { type: 'suit'; seat: number; suit: Suit }
  | { type: 'drew'; seat: number; n: number }
  | { type: 'last'; seat: number }
  | { type: 'out'; seat: number; place: number };
export interface HezStep { state: HezState; events: HezEvent[] }

type AnyGame = { config: object };
export const isHezConfig = (c: object): c is HezConfig => 'game' in c && c.game === 'hez';
export const isHez = (g: AnyGame | null | undefined): g is HezState => !!g && isHezConfig(g.config);

/** Accepts only known values, whatever a browser sends. */
export function cleanHezConfig(b: Record<string, unknown>): HezConfig {
  const pick = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  return { game: 'hez', seats: pick(b.seats, [2, 3, 4] as const, 2), hand: pick(b.hand, [4, 5, 7] as const, 5), wins: pick(b.wins, [1, 3, 5] as const, 3), joker: b.joker === true, last: b.last === true };
}

function startRound(config: HezConfig, wins: number[], round: number, dealer: number, rng: Rng): HezState {
  const pack = shuffle(DECK, rng);
  const first = pack.pop()!;
  // The first card only gives a suit and a number. It has no effect.
  return {
    config, wins, round, dealer, phase: 'deal', turn: (dealer + 1) % config.seats, deck: pack, pile: [first], suit: first.suit,
    hands: Array.from({ length: config.seats }, () => []), owed: 0, winner: null, out: [], loser: null,
  };
}
export const newHez = (config: HezConfig, rng: Rng = Math.random): HezState =>
  startRound(config, Array(config.seats).fill(0), 1, Math.floor(rng() * config.seats), rng);
export function nextHezRound(s: HezState, rng: Rng = Math.random): HezState {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return startRound(s.config, s.wins, s.round + 1, (s.dealer + 1) % s.config.seats, rng);
}

const bySuit = (a: Card, b: Card) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || a.rank - b.rank;

export function dealHez(prev: HezState): HezState {
  if (prev.phase !== 'deal') throw new Error('Not time to deal');
  const deck = [...prev.deck];
  const hands = prev.hands.map(() => deck.splice(-prev.config.hand).sort(bySuit));
  return { ...prev, phase: 'play', deck, hands };
}

export function fits(s: HezState, card: Card): boolean {
  if (s.owed) return card.rank === 2;
  return card.suit === s.suit || card.rank === s.pile.at(-1)!.rank || (s.config.joker && card.rank === 7);
}

/** Whether a move is allowed now. A 7 must name a suit, unless it is the last card of the hand. */
export function allowed(s: HezState, m: HezMove): boolean {
  if (s.phase !== 'play') return false;
  if (m.t === 'draw') return true;
  const hand = s.hands[s.turn], card = hand.find((c) => c.id === m.id);
  return !!card && fits(s, card) && (card.rank !== 7 || hand.length === 1 || SUITS.includes(m.suit as Suit));
}

/** Whether a seat still plays this round: someone who emptied their hand is out when playing to the last. */
export const inPlay = (s: HezState, seat: number) => !(s.out ?? []).includes(seat);
/** The next seat still in play after this one. */
export function after(s: HezState, seat: number): number {
  const n = s.config.seats;
  for (let i = 1; i < n; i++) if (inPlay(s, (seat + i) % n)) return (seat + i) % n;
  return seat;
}

export function moveHez(prev: HezState, m: HezMove, rng: Rng = Math.random): HezStep {
  if (!allowed(prev, m)) throw new Error('Move not allowed');
  const seat = prev.turn;
  const next = after(prev, seat);
  const events: HezEvent[] = [];
  const s: HezState = { ...prev, hands: [...prev.hands], turn: next };

  if (m.t === 'draw') {
    let deck = [...prev.deck], pile = prev.pile;
    const got: Card[] = [];
    for (let i = 0; i < (prev.owed || 1); i++) {
      if (!deck.length) { deck = shuffle(pile.slice(0, -1), rng); pile = pile.slice(-1); }
      const card = deck.pop();
      if (!card) break; // every card is in someone's hand
      got.push(card);
    }
    Object.assign(s, { deck, pile, owed: 0 });
    s.hands[seat] = [...prev.hands[seat], ...got].sort(bySuit);
    events.push({ type: 'drew', seat, n: got.length });
    return { state: s, events };
  }

  const card = prev.hands[seat].find((c) => c.id === m.id)!;
  s.hands[seat] = prev.hands[seat].filter((c) => c !== card);
  s.pile = [...prev.pile, card];
  s.suit = card.suit;
  if (!s.hands[seat].length) {
    const first = s.winner === null;
    if (first) {
      s.winner = seat;
      s.wins = s.wins.map((w, i) => (i === seat ? w + 1 : w));
    }
    const out = [...(prev.out ?? []), seat];
    const left = s.hands.map((_, i) => i).filter((i) => !out.includes(i));
    if (!s.config.last || left.length <= 1) {
      s.owed = 0;
      s.out = out;
      s.loser = s.config.last ? (left[0] ?? null) : null;
      s.phase = s.wins.some((w) => w >= s.config.wins) ? 'over' : 'roundEnd';
      return { state: s, events };
    }
    // Playing to the last: the others go on, and this card still has its effect.
    s.out = out;
    events.push({ type: 'out', seat, place: out.length });
  }
  const to = after(s, seat);
  s.turn = to;
  if (card.rank === 2) { s.owed = prev.owed + 2; events.push({ type: 'two', seat: to, owed: s.owed }); }
  if (card.rank === 1) { s.turn = after(s, to); events.push({ type: 'skip', seat: to }); }
  if (card.rank === 7 && m.suit) { s.suit = m.suit; events.push({ type: 'suit', seat, suit: s.suit }); }
  if (s.hands[seat].length === 1) events.push({ type: 'last', seat });
  return { state: s, events };
}

const count = (hand: Card[], suit: Suit) => hand.filter((c) => c.suit === suit).length;
export const mainSuit = (hand: Card[]): Suit => [...SUITS].sort((a, b) => count(hand, b) - count(hand, a))[0];

/** Uses only the player's own hand, the pile, and how many cards the others hold. */
export function chooseHez(s: HezState, level: Level, rng: Rng = Math.random): HezMove {
  const hand = s.hands[s.turn];
  const can = hand.filter((c) => fits(s, c));
  if (!can.length) return { t: 'draw' };
  const rest = (c: Card) => hand.filter((x) => x !== c);
  const move = (c: Card): HezMove => ({ t: 'play', id: c.id, ...(c.rank === 7 ? { suit: level === 'easy' ? SUITS[Math.floor(rng() * 4)] : mainSuit(rest(c)) } : {}) });
  if (level === 'easy') return move(can[Math.floor(rng() * can.length)]);

  const danger = s.hands[after(s, s.turn)].length <= 2;
  const value = (c: Card) => {
    const left = rest(c);
    if (!left.length) return 100;
    // Staying in a long suit keeps the next turn open.
    let v = count(left, c.suit) + left.filter((x) => x.rank === c.rank).length * 0.6;
    if (c.rank === 7) v = danger ? 1 : -2; // the key to any door: keep it
    if (c.rank === 2) v += danger ? 6 : -0.8;
    if (c.rank === 1) v += danger ? 4 : s.config.seats - (s.out ?? []).length === 2 ? (left.some((x) => x.suit === c.suit || x.rank === 1) ? 2.5 : -2) : 0;
    return v + rng() * (level === 'normal' ? 2.5 : 0.1);
  };
  return move(can.map((c) => [value(c), c] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1]);
}

/** Times in ms, shared by the browser and the server. */
export const HEZ_TIME = { deal: 55, fly: 380, draw: 110, call: 1000 };
export const hezDealTime = (s: HezState) => s.hands.flat().length * HEZ_TIME.deal + 450;
export const hezShown = (events: HezEvent[]) => {
  const drew = events.find((e) => e.type === 'drew');
  return HEZ_TIME.fly + (drew ? drew.n * HEZ_TIME.draw : events.some((e) => e.type !== 'last') ? HEZ_TIME.call : 0);
};
