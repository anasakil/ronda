import { DECK, RANKS, shuffle, type Card, type Rank, type Rng } from './cards';
import type { Level } from './ai';

/**
 * Kant Copy rules engine and computer players. Two teams of two, no turns: everyone swaps
 * at the same time. Seats 0 and 2 play against 1 and 3. Pure functions, no clock of its own.
 */
export const SIGNS = ['wink', 'tongue', 'brow', 'grin', 'sleep', 'kiss'] as const;
export type Sign = (typeof SIGNS)[number];
export type KantCall = 'kant' | 'copy';
export interface KantConfig { game: 'kant'; seats: 4; target: 3 | 5 | 7 }

export interface KantResult {
  call: KantCall;
  by: number;
  ok: boolean;
  /** Team that gets the points. */
  team: 0 | 1;
  points: 1 | 2;
  /** Seats that really held four alike. */
  fours: number[];
}
export interface KantState {
  config: KantConfig;
  phase: 'deal' | 'play' | 'roundEnd' | 'over';
  round: number;
  dealer: number;
  hands: Card[][];
  table: Card[];
  /** The last card is the top one. */
  deck: Card[];
  /** Cards swept off the table. */
  bin: Card[];
  /** Who wants new cards on the table. */
  votes: boolean[];
  /** Secret sign of each team for this round. null: hidden from this player. */
  signs: [Sign | null, Sign | null];
  /** Cards everyone saw a player take and that they still hold. */
  known: string[][];
  scores: [number, number];
  result: KantResult | null;
  winner: 0 | 1 | null;
}

export type KantMove =
  | { t: 'swap'; give: string; take: string }
  | { t: 'vote' }
  | { t: 'sign'; sign: Sign }
  | { t: 'call'; call: KantCall }
  | { t: 'sweep' };

export const isKantConfig = (c: object): c is KantConfig => 'game' in c && c.game === 'kant';
export const isKant = (g: { config: object } | null | undefined): g is KantState => !!g && isKantConfig(g.config);
export const cleanKantConfig = (b: Record<string, unknown>): KantConfig => ({ game: 'kant', seats: 4, target: b.target === 3 || b.target === 7 ? b.target : 5 });

const most = (cards: readonly Card[]) => Math.max(0, ...RANKS.map((r) => cards.filter((c) => c.rank === r).length));
export const hasFour = (hand: readonly Card[]) => hand.length === 4 && most(hand) === 4;
const teamOf = (seat: number) => (seat % 2) as 0 | 1;

function startRound(config: KantConfig, scores: [number, number], round: number, dealer: number, rng: Rng): KantState {
  let pack = shuffle(DECK, rng);
  // Nobody starts with three alike, and neither does the table.
  while ([0, 4, 8, 12, 16].some((i) => most(pack.slice(i, i + 4)) > 2)) pack = shuffle(DECK, rng);
  const [a, b] = shuffle(SIGNS, rng);
  return {
    config, scores, round, dealer, phase: 'deal', hands: [[], [], [], []], table: [], deck: pack.reverse(), bin: [],
    votes: [false, false, false, false], signs: [a, b], known: [[], [], [], []], result: null, winner: null,
  };
}
export const newKant = (config: KantConfig, rng: Rng = Math.random) => startRound(config, [0, 0], 1, Math.floor(rng() * 4), rng);
export function nextKantRound(s: KantState, rng: Rng = Math.random) {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return startRound(s.config, s.scores, s.round + 1, (s.dealer + 1) % 4, rng);
}
export function dealKant(s: KantState): KantState {
  if (s.phase !== 'deal') throw new Error('Not time to deal');
  const deck = [...s.deck], take = () => deck.splice(-4).reverse();
  return { ...s, phase: 'play', hands: [take(), take(), take(), take()], table: take(), deck };
}

function sweep(s: KantState, rng: Rng): KantState {
  let deck = [...s.deck], bin = [...s.bin, ...s.table];
  if (deck.length < 4) { deck = [...shuffle(bin, rng), ...deck]; bin = []; }
  let table = deck.slice(-4);
  // Three alike on the table would hand out a kant: mix them back in.
  for (let i = 0; i < 20 && most(table) > 2; i++) { deck = shuffle(deck, rng); table = deck.slice(-4); }
  return { ...s, deck: deck.slice(0, -4), bin, table: table.reverse(), votes: [false, false, false, false] };
}

/** The new state, or null when the move is not possible (for example, someone was faster). */
export function moveKant(s: KantState, seat: number, m: KantMove, rng: Rng = Math.random): KantState | null {
  if (s.phase !== 'play') return null;
  if (m.t === 'sweep') return sweep(s, rng);
  if (m.t === 'sign') return SIGNS.includes(m.sign) ? s : null;
  if (m.t === 'vote') {
    if (s.votes[seat]) return null;
    const votes = s.votes.map((v, i) => v || i === seat);
    return votes.every(Boolean) ? sweep(s, rng) : { ...s, votes };
  }
  if (m.t === 'swap') {
    const give = s.hands[seat].find((c) => c.id === m.give), take = s.table.find((c) => c.id === m.take);
    if (!give || !take) return null;
    return {
      ...s, votes: [false, false, false, false],
      hands: s.hands.map((h, i) => (i === seat ? h.map((c) => (c === give ? take : c)) : h)),
      table: s.table.map((c) => (c === take ? give : c)),
      known: s.known.map((k, i) => (i === seat ? [...k.filter((id) => id !== give.id), take.id] : k)),
    };
  }
  if (m.call !== 'kant' && m.call !== 'copy') return null;
  const fours = [0, 1, 2, 3].filter((i) => hasFour(s.hands[i]));
  const mine = teamOf(seat), other = (1 - mine) as 0 | 1;
  const ok = m.call === 'kant' ? fours.includes((seat + 2) % 4) : fours.some((i) => teamOf(i) === other);
  const side = m.call === 'kant' ? mine : other;
  const points = ok && fours.filter((i) => teamOf(i) === side).length === 2 ? 2 : 1;
  const team = ok ? mine : other;
  const scores: [number, number] = [...s.scores];
  scores[team] += points;
  const over = scores[team] >= s.config.target;
  return { ...s, scores, phase: over ? 'over' : 'roundEnd', winner: over ? team : null, result: { call: m.call, by: seat, ok, team, points, fours } };
}

/* ---------- Computer players and time ---------- */

/** What happens by itself, and when. Plain data, so the server can store it. */
export interface KantPlan {
  /** Next time each seat does something, if the computer plays it. */
  act: number[];
  /** New cards when nobody swaps. 0: stopped, nobody is playing. */
  sweepAt: number;
  quiet: number;
  react: { at: number; seat: number; call: KantCall }[];
}
/** Which seats the computer plays, and how well. null: a person. */
export type Autos = (Level | null)[];
export const KANT_TIME = { deal: 60, sweep: 13_000, shown: 1500 };
export const kantDealTime = 20 * KANT_TIME.deal + 500;

const PACE: Record<Level, [number, number]> = { easy: [3000, 2600], normal: [2400, 2100], hard: [1400, 1200] };
const wait = (level: Level | null, rng: Rng) => { const [a, b] = PACE[level ?? 'normal']; return a + rng() * b; };

export const planKant = (now: number, autos: Autos, rng: Rng = Math.random): KantPlan => ({
  act: autos.map((l) => now + 900 + wait(l, rng)), sweepAt: now + KANT_TIME.sweep, quiet: 0, react: [],
});
export const shiftPlan = (p: KantPlan, by: number): KantPlan => ({ ...p, act: p.act.map((t) => t + by), sweepAt: p.sweepAt && p.sweepAt + by, react: p.react.map((r) => ({ ...r, at: r.at + by })) });
export const kantDue = (p: KantPlan, autos: Autos): number | null => {
  const times = [...p.act.filter((_, i) => autos[i]), ...(p.sweepAt ? [p.sweepAt] : []), ...p.react.filter((r) => autos[r.seat]).map((r) => r.at)];
  return times.length ? Math.min(...times) : null;
};

/** Call after every move that went through. `g` is the state after it. */
export function afterKant(p: KantPlan, g: KantState, seat: number, m: KantMove, now: number, autos: Autos, swept: boolean, rng: Rng = Math.random): KantPlan {
  const person = m.t !== 'sweep' && !autos[seat];
  const next: KantPlan = { ...p, quiet: person ? 0 : p.quiet, sweepAt: p.sweepAt || (person ? now + KANT_TIME.sweep : 0) };
  if (m.t === 'swap') next.sweepAt = now + KANT_TIME.sweep;
  if (swept) {
    next.quiet = person ? 0 : p.quiet + 1;
    // A table everybody forgot about goes to sleep until someone touches it.
    next.sweepAt = next.quiet > 25 ? 0 : now + KANT_TIME.sweep;
    next.act = p.act.map((t, i) => Math.max(t, now + 500 + wait(autos[i], rng) * 0.6));
  }
  if (m.t === 'sign') {
    const partner = (seat + 2) % 4;
    if (m.sign === g.signs[teamOf(seat)]) next.react = [...next.react, { at: now + 500 + wait(autos[partner], rng) * 0.7, seat: partner, call: 'kant' }];
    // Opponents compare the sign with the cards they saw this player take.
    const held = most(DECK.filter((c) => g.known[seat].includes(c.id)));
    for (const i of [(seat + 1) % 4, (seat + 3) % 4]) {
      const level = autos[i];
      if (!level) continue;
      const chance = [0.01, 0.03, 0.14, 0.5, 0.95][held] * { easy: 0.35, normal: 0.75, hard: 1.1 }[level];
      if (rng() < chance) next.react = [...next.react, { at: now + 700 + wait(level, rng) * 0.7, seat: i, call: 'copy' }];
    }
  }
  return next;
}

function think(g: KantState, seat: number, level: Level, rng: Rng): KantMove | null {
  const hand = g.hands[seat], secret = g.signs[teamOf(seat)]!;
  const fake = () => ({ t: 'sign' as const, sign: SIGNS.filter((x) => x !== secret)[Math.floor(rng() * (SIGNS.length - 1))] });
  if (hasFour(hand)) return rng() < 0.75 ? { t: 'sign', sign: secret } : g.votes[seat] ? fake() : { t: 'vote' };
  if (rng() < { easy: 0.03, normal: 0.07, hard: 0.1 }[level]) return fake();
  const n = (r: Rank) => hand.filter((c) => c.rank === r).length, onTable = (r: Rank) => g.table.filter((c) => c.rank === r).length;
  const goal = [...new Set(hand.map((c) => c.rank))].map((r) => ({ r, v: n(r) * 2 + onTable(r) + rng() * 0.5 })).sort((a, b) => b.v - a.v)[0].r;
  const take = g.table.find((c) => c.rank === goal);
  if (take && !(level === 'easy' && rng() < 0.3)) {
    const give = hand.filter((c) => c.rank !== goal).sort((a, b) => n(a.rank) - n(b.rank))[0];
    return { t: 'swap', give: give.id, take: take.id };
  }
  return g.votes[seat] ? null : { t: 'vote' };
}

/** The next thing that is due, if any. The caller plays it, then calls afterKant. */
export function stepKant(g: KantState, p: KantPlan, now: number, autos: Autos, rng: Rng = Math.random): { seat: number; move: KantMove | null; plan: KantPlan } | null {
  const call = p.react.filter((r) => autos[r.seat] && r.at <= now).sort((a, b) => a.at - b.at)[0];
  if (call) return { seat: call.seat, move: { t: 'call', call: call.call }, plan: { ...p, react: p.react.filter((r) => r !== call) } };
  const seat = [0, 1, 2, 3].filter((i) => autos[i] && p.act[i] <= now).sort((a, b) => p.act[a] - p.act[b])[0];
  if (seat !== undefined) return { seat, move: think(g, seat, autos[seat]!, rng), plan: { ...p, act: p.act.map((t, i) => (i === seat ? now + wait(autos[i], rng) : t)) } };
  if (p.sweepAt && p.sweepAt <= now) return { seat: 0, move: { t: 'sweep' }, plan: p };
  return null;
}
/** New cards came: by a sweep, or by the last vote. */
export const wasSwept = (before: KantState, after: KantState, m: KantMove) => m.t === 'sweep' || (m.t === 'vote' && after.table !== before.table);
