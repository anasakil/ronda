import type { Level } from './ai';
import { DECK, shuffle, type Card, type Rank, type Rng } from './cards';

/**
 * Kanza 15: one card from the hand and one or two from the table make exactly 15, and all of them are taken.
 * No UI and no timers: every function takes a state and returns a new one.
 */
export const FIFTEEN = 15;
export interface KanzaConfig {
  game: 'kanza';
  seats: 2 | 3 | 4;
  /** Four players in two teams, partners face to face. */
  pairs: boolean;
  /** Points to reach over several packs, or 0 for a single pack. */
  target: 0 | 101 | 151;
}
export interface Laid { card: Card; slot: number }
export interface Count { gold: number; others: number; points: number }
export interface KanzaState {
  config: KanzaConfig;
  phase: 'deal' | 'play' | 'roundEnd' | 'over';
  round: number;
  dealer: number;
  turn: number;
  /** Which deal of the pack this is, from 1. */
  deal: number;
  /** The last card is the top one. */
  deck: Card[];
  hands: Card[][];
  table: Laid[];
  /** Cards taken, per side. */
  piles: Card[][];
  /** The side that made the last 15: it gets what is left on the table. */
  last: number | null;
  /** Points of the match, per side. They change only when a pack is finished. */
  wins: number[];
  count: Count[] | null;
  winner: number | null;
}
export interface KanzaMove { t: 'play'; id: string; /** Cards of the table, or none to put the card down. */ take: string[] }
export type KanzaEvent = { type: 'take'; seat: number; id: string; ids: string[] } | { type: 'rest'; side: number; n: number };
export interface KanzaStep { state: KanzaState; events: KanzaEvent[] }

export const isKanzaConfig = (c: object): c is KanzaConfig => 'game' in c && c.game === 'kanza';
export const isKanza = (g: { config: object } | null | undefined): g is KanzaState => !!g && isKanzaConfig(g.config);
/** Accepts only known values, whatever a browser sends. */
export function cleanKanzaConfig(b: Record<string, unknown>): KanzaConfig {
  const pick = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  const seats = pick(b.seats, [2, 3, 4] as const, 2);
  return { game: 'kanza', seats, pairs: seats === 4 && b.pairs === true, target: pick(b.target, [0, 101, 151] as const, 0) };
}

export const sides = (c: KanzaConfig) => (c.pairs ? 2 : c.seats);
export const sideOf = (c: KanzaConfig, seat: number) => (c.pairs ? seat % 2 : seat);
export const deals = (c: KanzaConfig) => (DECK.length - 4) / (3 * c.seats);
/** Gold counts for its number, with 10 for the ace. Every other card is worth 1. The pack holds 100 points. */
export const worth = (c: Card) => (c.suit === 'coins' ? (c.rank === 1 ? 10 : c.rank) : 1);
const sum = (cards: Card[]) => cards.reduce((n, c) => n + worth(c), 0);

/** Every way to make 15 with this number: one or two cards of the table. */
export function captures(table: Laid[], rank: Rank): string[][] {
  const need = FIFTEEN - rank, cards = table.map((x) => x.card), found: string[][] = [];
  cards.forEach((a, i) => {
    if (a.rank === need) found.push([a.id]);
    for (const b of cards.slice(i + 1)) if (a.rank + b.rank === need) found.push([a.id, b.id]);
  });
  return found;
}
const valueOf = (table: Laid[], ids: string[]) => sum(table.filter((x) => ids.includes(x.card.id)).map((x) => x.card));
/** The richest one first. */
export const ranked = (table: Laid[], rank: Rank) => captures(table, rank).sort((a, b) => valueOf(table, b) - valueOf(table, a));

function startPack(config: KanzaConfig, wins: number[], round: number, dealer: number, rng: Rng): KanzaState {
  const deck = shuffle(DECK, rng);
  return {
    config, wins, round, dealer, phase: 'deal', turn: (dealer + 1) % config.seats, deal: 0, deck, hands: Array.from({ length: config.seats }, () => []), table: [],
    piles: wins.map(() => []), last: null, count: null, winner: null,
  };
}
export const newKanza = (config: KanzaConfig, rng: Rng = Math.random) => startPack(config, Array(sides(config)).fill(0), 1, Math.floor(rng() * config.seats), rng);
export function nextKanzaRound(s: KanzaState, rng: Rng = Math.random): KanzaState {
  if (s.phase !== 'roundEnd') throw new Error('The pack is not finished');
  return startPack(s.config, s.wins, s.round + 1, (s.dealer + 1) % s.config.seats, rng);
}

export function dealKanza(s: KanzaState): KanzaState {
  if (s.phase !== 'deal') throw new Error('Not time to deal');
  const deck = [...s.deck];
  const hands = s.hands.map(() => deck.splice(-3).sort((a, b) => a.rank - b.rank));
  const table = s.deal ? s.table : deck.splice(-4).map((card, slot) => ({ card, slot }));
  return { ...s, phase: 'play', deal: s.deal + 1, deck, hands, table };
}

export function kanzaAllowed(s: KanzaState, seat: number, m: KanzaMove): boolean {
  if (s.phase !== 'play' || s.turn !== seat || m.t !== 'play' || !Array.isArray(m.take)) return false;
  const card = s.hands[seat].find((c) => c.id === m.id);
  if (!card) return false;
  return !m.take.length || captures(s.table, card.rank).some((x) => x.length === m.take.length && x.every((id) => m.take.includes(id)));
}

export function moveKanza(prev: KanzaState, seat: number, m: KanzaMove): KanzaStep {
  if (!kanzaAllowed(prev, seat, m)) throw new Error('Move not allowed');
  const card = prev.hands[seat].find((c) => c.id === m.id)!, side = sideOf(prev.config, seat);
  const s: KanzaState = { ...prev, hands: prev.hands.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h)), turn: (seat + 1) % prev.config.seats };
  const events: KanzaEvent[] = [];
  const give = (cards: Card[], to: number) => { s.piles = s.piles.map((p, i) => (i === to ? [...p, ...cards] : p)); };
  if (m.take.length) {
    give([...prev.table.filter((x) => m.take.includes(x.card.id)).map((x) => x.card), card], side);
    s.table = prev.table.filter((x) => !m.take.includes(x.card.id));
    s.last = side;
    events.push({ type: 'take', seat, id: m.id, ids: m.take });
  } else {
    let slot = 0;
    while (prev.table.some((x) => x.slot === slot)) slot++;
    s.table = [...prev.table, { card, slot }];
  }
  if (s.hands.some((h) => h.length)) return { state: s, events };
  if (s.deck.length) { s.phase = 'deal'; return { state: s, events }; }

  // The pack is finished: what is left goes to whoever made the last 15.
  if (s.last !== null && s.table.length) {
    events.push({ type: 'rest', side: s.last, n: s.table.length });
    give(s.table.map((x) => x.card), s.last);
    s.table = [];
  }
  s.count = s.piles.map((p) => { const gold = sum(p.filter((c) => c.suit === 'coins')), points = sum(p); return { gold, others: points - gold, points }; });
  s.wins = s.wins.map((w, i) => w + s.count![i].points);
  // A draw at the top is settled by another pack.
  const high = Math.max(...s.wins), leaders = s.wins.flatMap((w, i) => (w === high ? [i] : []));
  s.winner = high >= s.config.target && leaders.length === 1 ? leaders[0] : null;
  s.phase = s.winner === null ? 'roundEnd' : 'over';
  return { state: s, events };
}

/** Uses only this player's hand, the table and the cards already taken, which everyone has seen. */
export function chooseKanza(s: KanzaState, level: Level, rng: Rng = Math.random): KanzaMove {
  const seat = s.turn, hand = s.hands[seat];
  const moves = hand.flatMap((c) => [[] as string[], ...captures(s.table, c.rank)].map((take) => ({ card: c, take })));
  if (level === 'easy') {
    const taking = moves.filter((m) => m.take.length), from = taking.length && rng() < 0.75 ? taking : moves.filter((m) => !m.take.length);
    const m = from[Math.floor(rng() * from.length)];
    return { t: 'play', id: m.card.id, take: m.take };
  }
  const seen = new Set([...hand, ...s.table.map((x) => x.card), ...s.piles.flat()].map((c) => c.id));
  const unseen = DECK.filter((c) => !seen.has(c.id));
  const next = s.hands[(seat + 1) % s.config.seats].length;
  const value = ({ card, take }: (typeof moves)[number]) => {
    const gain = take.length ? worth(card) + valueOf(s.table, take) : 0;
    const table = take.length ? s.table.filter((x) => !take.includes(x.card.id)) : [...s.table, { card, slot: 99 }];
    // What the next player may take from what is left: the best of the cards they may hold.
    let risk = 0;
    if (unseen.length && next) {
      const gains = unseen.map((c) => { const [best] = ranked(table, c.rank); return best ? worth(c) + valueOf(table, best) : 0; }).sort((a, b) => b - a);
      const p = Math.min(1, next / unseen.length);
      let left = 1;
      for (const g of gains) { risk += g * p * left; left *= 1 - p; }
    }
    // A gold card kept in hand can still be taken home later.
    return gain - risk * (level === 'hard' ? 0.85 : 0.4) - (take.length ? 0 : worth(card) * 0.15) + rng() * (level === 'hard' ? 0.05 : 2.5);
  };
  const best = moves.map((m) => [value(m), m] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  return { t: 'play', id: best.card.id, take: best.take };
}

/** Times in ms, shared by the browser and the server. `look` leaves the 15 on the table for a moment. */
export const KANZA_TIME = { deal: 75, fly: 400, gather: 90, look: 520, sweep: 30, home: 340, rest: 1500 };
export const kanzaDealTime = (s: KanzaState) => (s.hands.flat().length + (s.deal === 1 ? 4 : 0)) * KANZA_TIME.deal + 380;
/** How long the cards of a 15 lie together before they leave the table. */
export const kanzaLook = (taken: number) => taken * KANZA_TIME.gather + KANZA_TIME.look;
export function kanzaShown(events: KanzaEvent[]): number {
  const took = events.find((e) => e.type === 'take');
  return KANZA_TIME.fly + (took ? kanzaLook(took.ids.length) + KANZA_TIME.home : 0) + (events.some((e) => e.type === 'rest') ? KANZA_TIME.rest : 0);
}
