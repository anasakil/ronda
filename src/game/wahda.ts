import { shuffle, type Rng } from './cards';
import type { Level } from './ai';

/**
 * Wa7da rules engine and computer player: match the colour or the sign, and say "Wa7da!" on the last card.
 * No UI and no timers: every function takes a state and returns a new one. Everyone plays for themselves.
 */
export type Colour = 'blue' | 'saffron' | 'green' | 'red';
export type Sign = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'turn' | 'two' | 'any' | 'four';
export interface WCard { id: string; /** Null for the two cards that go with every colour. */ colour: Colour | null; sign: Sign }

export const COLOURS: Colour[] = ['blue', 'saffron', 'green', 'red'];
const SIGNS: Sign[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'turn', 'two', 'any', 'four'];
/** 108 cards. An id is colour, sign and copy: `blue-7-1`, `any-four-3`. */
export const WDECK: WCard[] = [
  ...COLOURS.flatMap((colour) => SIGNS.slice(0, 13).flatMap((sign) => (sign === '0' ? [1] : [1, 2]).map((n) => ({ id: `${colour}-${sign}-${n}`, colour, sign })))),
  ...(['any', 'four'] as const).flatMap((sign) => [1, 2, 3, 4].map((n) => ({ id: `any-${sign}-${n}`, colour: null, sign }))),
];

export interface WahdaConfig {
  game: 'wahda';
  seats: 2 | 3 | 4;
  hand: 5 | 7;
  /** Rounds to win. */
  wins: 1 | 3 | 5;
  /** House rule: answer a +2 or a +4 with another one, and they add up. */
  stack: boolean;
}
export interface WahdaState {
  config: WahdaConfig;
  phase: 'deal' | 'play' | 'roundEnd' | 'over';
  round: number;
  dealer: number;
  turn: number;
  /** 1 or -1: which way the turn goes. */
  dir: 1 | -1;
  /** The last card is the top one. */
  deck: WCard[];
  hands: WCard[][];
  /** The last card is the one to follow. */
  pile: WCard[];
  colour: Colour;
  /** Cards waiting for the player whose turn it is. */
  owed: number;
  /** The card just drawn by the player whose turn it is: they may play it or keep it. */
  drawn: string | null;
  /** Who is down to one card without having said it. They can be caught until the next move. */
  silent: number | null;
  wins: number[];
  winner: number | null;
}
export type WahdaMove = { t: 'play'; id: string; colour?: Colour; say?: boolean } | { t: 'draw' } | { t: 'pass' } | { t: 'say' } | { t: 'catch' };
export type WahdaEvent =
  | { type: 'plus'; seat: number; owed: number }
  | { type: 'skip'; seat: number }
  | { type: 'turn'; seat: number }
  | { type: 'colour'; seat: number; colour: Colour }
  | { type: 'drew'; seat: number; n: number }
  | { type: 'said'; seat: number }
  | { type: 'caught'; seat: number };
export interface WahdaStep { state: WahdaState; events: WahdaEvent[] }

export const isWahdaConfig = (c: object): c is WahdaConfig => 'game' in c && c.game === 'wahda';
export const isWahda = (g: { config: object } | null | undefined): g is WahdaState => !!g && isWahdaConfig(g.config);

/** Accepts only known values, whatever a browser sends. */
export function cleanWahdaConfig(b: Record<string, unknown>): WahdaConfig {
  const pick = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  return { game: 'wahda', seats: pick(b.seats, [2, 3, 4] as const, 2), hand: pick(b.hand, [5, 7] as const, 7), wins: pick(b.wins, [1, 3, 5] as const, 3), stack: b.stack === true };
}

function startRound(config: WahdaConfig, wins: number[], round: number, dealer: number, rng: Rng): WahdaState {
  const deck = shuffle(WDECK, rng);
  // The first card is always a number, so the round starts without an effect.
  const [first] = deck.splice(deck.findIndex((c) => c.sign.length === 1), 1);
  return {
    config, wins, round, dealer, phase: 'deal', turn: (dealer + 1) % config.seats, dir: 1, deck, pile: [first], colour: first.colour!,
    hands: Array.from({ length: config.seats }, () => []), owed: 0, drawn: null, silent: null, winner: null,
  };
}
export const newWahda = (config: WahdaConfig, rng: Rng = Math.random): WahdaState => startRound(config, Array(config.seats).fill(0), 1, Math.floor(rng() * config.seats), rng);
export function nextWahdaRound(s: WahdaState, rng: Rng = Math.random): WahdaState {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return startRound(s.config, s.wins, s.round + 1, (s.dealer + 1) % s.config.seats, rng);
}

const order = (c: WCard) => (c.colour ? COLOURS.indexOf(c.colour) : 4) * 20 + SIGNS.indexOf(c.sign);
const sorted = (hand: WCard[]) => [...hand].sort((a, b) => order(a) - order(b) || (a.id < b.id ? -1 : 1));

export function dealWahda(prev: WahdaState): WahdaState {
  if (prev.phase !== 'deal') throw new Error('Not time to deal');
  const deck = [...prev.deck];
  const hands = prev.hands.map(() => sorted(deck.splice(-prev.config.hand)));
  return { ...prev, phase: 'play', deck, hands };
}

/** Why a card of the player whose turn it is cannot be played, or null when it can. */
export function refusal(s: WahdaState, card: WCard): 'owed' | 'drawn' | 'four' | 'fit' | null {
  if (s.owed) return s.config.stack && (card.sign === 'four' || (card.sign === 'two' && s.pile.at(-1)!.sign === 'two')) ? null : 'owed';
  if (s.drawn && card.id !== s.drawn) return 'drawn';
  if (card.sign === 'any') return null;
  if (card.sign === 'four') return s.hands[s.turn].some((c) => c.colour === s.colour) ? 'four' : null;
  return card.colour === s.colour || card.sign === s.pile.at(-1)!.sign ? null : 'fit';
}
export const wahdaFits = (s: WahdaState, card: WCard) => refusal(s, card) === null;

/** Whether this seat may do this now. Saying "Wa7da" and catching do not wait for a turn. */
export function wahdaAllowed(s: WahdaState, seat: number, m: WahdaMove): boolean {
  if (s.phase !== 'play') return false;
  if (m.t === 'say') return s.silent === seat;
  if (m.t === 'catch') return s.silent !== null && s.silent !== seat;
  if (s.turn !== seat) return false;
  if (m.t === 'draw') return !s.drawn;
  if (m.t === 'pass') return !!s.drawn;
  const hand = s.hands[seat], card = hand.find((c) => c.id === m.id);
  // A card for every colour must name one, unless it is the last of the hand.
  return m.t === 'play' && !!card && wahdaFits(s, card) && (card.colour !== null || hand.length === 1 || COLOURS.includes(m.colour as Colour));
}

const beside = (s: WahdaState, seat: number, steps = 1) => (seat + s.dir * steps + s.config.seats * 2) % s.config.seats;

/** Takes cards from the pack. When it is empty, the cards already played are shuffled. */
function take(s: WahdaState, seat: number, n: number, rng: Rng): WCard[] {
  let deck = [...s.deck], pile = s.pile;
  const got: WCard[] = [];
  while (got.length < n) {
    if (!deck.length) { deck = shuffle(pile.slice(0, -1), rng); pile = pile.slice(-1); }
    const card = deck.pop();
    if (!card) break; // every card is in someone's hand
    got.push(card);
  }
  Object.assign(s, { deck, pile });
  s.hands = s.hands.map((h, i) => (i === seat ? sorted([...h, ...got]) : h));
  return got;
}

export function moveWahda(prev: WahdaState, seat: number, m: WahdaMove, rng: Rng = Math.random): WahdaStep {
  if (!wahdaAllowed(prev, seat, m)) throw new Error('Move not allowed');
  const s: WahdaState = { ...prev, silent: null };
  const events: WahdaEvent[] = [];
  if (m.t === 'say') return { state: s, events: [{ type: 'said', seat }] };
  if (m.t === 'catch') {
    const late = prev.silent!;
    const got = take(s, late, 2, rng);
    return { state: s, events: [{ type: 'caught', seat: late }, { type: 'drew', seat: late, n: got.length }] };
  }
  if (m.t === 'pass') { s.drawn = null; s.turn = beside(s, seat); return { state: s, events }; }
  if (m.t === 'draw') {
    const got = take(s, seat, prev.owed || 1, rng);
    events.push({ type: 'drew', seat, n: got.length });
    s.owed = 0;
    // A card that fits may be played at once.
    s.drawn = !prev.owed && got.length && wahdaFits(s, got[0]) ? got[0].id : null;
    if (!s.drawn) s.turn = beside(s, seat);
    return { state: s, events };
  }

  const card = prev.hands[seat].find((c) => c.id === m.id)!;
  const left = prev.hands[seat].filter((c) => c !== card);
  s.hands = prev.hands.map((h, i) => (i === seat ? left : h));
  s.pile = [...prev.pile, card];
  s.colour = card.colour ?? m.colour ?? prev.colour;
  s.drawn = null;
  if (!left.length) {
    s.owed = 0;
    s.winner = seat;
    s.wins = s.wins.map((w, i) => (i === seat ? w + 1 : w));
    s.phase = s.wins[seat] >= s.config.wins ? 'over' : 'roundEnd';
    return { state: s, events };
  }
  if (card.sign === 'turn') s.dir = -prev.dir as 1 | -1;
  const next = beside(s, seat);
  s.turn = next;
  // With two players, turning around gives the turn back, like a skip.
  if (card.sign === 'skip' || (card.sign === 'turn' && s.config.seats === 2)) { s.turn = beside(s, seat, 2); events.push({ type: 'skip', seat: next }); }
  else if (card.sign === 'turn') events.push({ type: 'turn', seat });
  if (card.sign === 'two' || card.sign === 'four') { s.owed = prev.owed + (card.sign === 'two' ? 2 : 4); events.push({ type: 'plus', seat: next, owed: s.owed }); }
  if (!card.colour) events.push({ type: 'colour', seat, colour: s.colour });
  if (left.length === 1) { if (m.say) events.push({ type: 'said', seat }); else s.silent = seat; }
  return { state: s, events };
}

const count = (hand: WCard[], colour: Colour) => hand.filter((c) => c.colour === colour).length;
export const mainColour = (hand: WCard[]): Colour => [...COLOURS].sort((a, b) => count(hand, b) - count(hand, a))[0];

/** Uses only the player's own hand, the pile, and how many cards the others hold. */
export function chooseWahda(s: WahdaState, level: Level, rng: Rng = Math.random): WahdaMove {
  const seat = s.turn, hand = s.hands[seat];
  // Notices a forgotten "Wa7da", more or less often.
  if (s.silent !== null && s.silent !== seat && rng() < { easy: 0.35, normal: 0.75, hard: 1 }[level]) return { t: 'catch' };
  const can = hand.filter((c) => wahdaFits(s, c));
  if (!can.length) return s.drawn ? { t: 'pass' } : { t: 'draw' };
  const rest = (c: WCard) => hand.filter((x) => x !== c);
  const move = (c: WCard): WahdaMove => ({
    t: 'play', id: c.id,
    ...(c.colour ? {} : { colour: level === 'easy' ? COLOURS[Math.floor(rng() * 4)] : mainColour(rest(c)) }),
    ...(hand.length === 2 ? { say: rng() >= { easy: 0.4, normal: 0.18, hard: 0.05 }[level] } : {}),
  });
  if (level === 'easy') return move(can[Math.floor(rng() * can.length)]);

  const danger = s.hands[beside(s, seat)].length <= 2;
  const value = (c: WCard) => {
    const left = rest(c);
    if (!left.length) return 100;
    // Staying in a long colour keeps the next turn open.
    let v = c.colour ? count(left, c.colour) + left.filter((x) => x.sign === c.sign).length * 0.6 : 0;
    if (c.sign === 'any') v = danger ? 1 : -3; // the key to any door: keep it
    if (c.sign === 'four') v = danger ? 9 : -4;
    if (c.sign === 'two') v += danger ? 7 : 0.4;
    if (c.sign === 'skip' || c.sign === 'turn') v += danger ? 5 : s.config.seats === 2 ? 1.5 : 0.3;
    return v + rng() * (level === 'normal' ? 2.5 : 0.1);
  };
  return move(can.map((c) => [value(c), c] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1]);
}

/** Times in ms, shared by the browser and the server. `late` leaves a moment to say or to catch. */
export const WAHDA_TIME = { deal: 45, fly: 380, draw: 110, call: 1000, late: 900 };
export const wahdaDealTime = (s: WahdaState) => s.hands.flat().length * WAHDA_TIME.deal + 450;
export function wahdaShown(events: WahdaEvent[], s: WahdaState): number {
  const drew = events.find((e) => e.type === 'drew');
  const call = events.some((e) => e.type !== 'drew' && !(e.type === 'said' && events.length > 1));
  return WAHDA_TIME.fly + (drew ? drew.n * WAHDA_TIME.draw : 0) + (call ? WAHDA_TIME.call : 0) + (s.silent !== null ? WAHDA_TIME.late : 0);
}
