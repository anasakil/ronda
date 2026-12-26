import type { Level } from '../game/ai';
import type { AnyConfig } from './protocol';

/** Tournaments of 1 against 1 matches: a playoff, or a botola where everybody meets everybody. Every match is a table of its own. */
export type CupKind = 'playoff' | 'botola';
/** A botola of 8 is already 28 matches. */
export const CUP_MAX: Record<CupKind, number> = { playoff: 16, botola: 8 };
export interface CupPlayer { name: string; face: number; here: boolean; host: boolean; out: boolean }
export interface CupMatch { table: string | null; p: [number | null, number | null]; score: [number, number]; winner: number | null; bye: boolean }
export interface CupInfo {
  code: string; kind: CupKind; config: AnyConfig; level: Level; status: 'lobby' | 'play' | 'over';
  /** Index of this browser's player, or -1 for a visitor. */
  me: number;
  players: CupPlayer[]; rounds: CupMatch[][]; champion: number | null; visitors: number;
}
export type ToCup =
  | { t: 'hello'; token: string; name: string; face: number; watch?: boolean }
  | { t: 'join' } | { t: 'start' } | { t: 'again' } | { t: 'leave' };
export type FromCup = { t: 'cup'; cup: CupInfo } | { t: 'error'; code: 'missing' | 'full' | 'replaced' };

/** The match this player should be at now, or null. */
export const myMatch = (c: CupInfo): CupMatch | null => (c.me < 0 ? null : c.rounds.flat().find((m) => m.table && m.winner === null && m.p.includes(c.me)) ?? null);
export const isLive = (m: CupMatch) => m.table !== null && m.winner === null;

/** Tournament codes start with T, table codes never do, so one box takes both. */
export const isCupCode = (code: string) => code[0] === 'T';

/**
 * Playoff places for n players, as leaves of a tree. true: somebody starts here.
 * As many as possible play in every round. With an odd number one goes straight to the next round,
 * and never the same one twice.
 */
export function places(n: number): boolean[] {
  let size = 2;
  while (size < n) size *= 2;
  // From the final down: how many are left in each round, and who has already had a free pass below them.
  let level = [{ alive: true, rested: false }, { alive: true, rested: false }];
  while (level.length < size) {
    const left = Math.ceil(n / (size / (level.length * 2)));
    const alone = left % 2 ? level.map((x) => x.alive && !x.rested).lastIndexOf(true) : -1;
    level = level.flatMap((x, i) => [{ alive: x.alive, rested: x.rested || i === alone }, { alive: x.alive && i !== alone, rested: x.rested }]);
  }
  return level.map((x) => x.alive);
}
/** Whether anybody can ever reach this side of a match. */
export function reachable(rounds: CupMatch[][], r: number, i: number, k: number): boolean {
  return r === 0 ? rounds[0][i].p[k] !== null : reachable(rounds, r - 1, i * 2 + k, 0) || reachable(rounds, r - 1, i * 2 + k, 1);
}
export const newMatch = (a: number | null, b: number | null): CupMatch => ({ table: null, p: [a, b], score: [0, 0], winner: null, bye: false });
/** The whole playoff tree, with free passes marked. `order` says which player gets which place. */
export function playoff(order: number[]): CupMatch[][] {
  let next = 0;
  const seat = places(order.length).map((x) => (x ? order[next++] : null));
  const rounds = [Array.from({ length: seat.length / 2 }, (_, i) => newMatch(seat[i * 2], seat[i * 2 + 1]))];
  for (let k = seat.length / 4; k >= 1; k /= 2) rounds.push(Array.from({ length: k }, () => newMatch(null, null)));
  rounds.forEach((ms, r) => ms.forEach((m, i) => { m.bye = !reachable(rounds, r, i, 0) || !reachable(rounds, r, i, 1); }));
  return rounds;
}
/** Everybody meets everybody once, everyone plays at most once a day. */
export function botola(order: number[]): CupMatch[][] {
  const ring: (number | null)[] = order.length % 2 ? [...order, null] : [...order], n = ring.length;
  return Array.from({ length: n - 1 }, () => {
    const day = Array.from({ length: n / 2 }, (_, i) => [ring[i], ring[n - 1 - i]]).filter((p) => p[0] !== null && p[1] !== null).map(([a, b]) => newMatch(a, b));
    ring.splice(1, 0, ring.pop()!);
    return day;
  });
}
export interface Row { player: number; played: number; won: number; lost: number; diff: number; points: number }
/** 3 points for a win. Equal points: the match between the two, then the score difference, then more wins by the score. */
export function standings(rounds: CupMatch[][], players: number): Row[] {
  const rows: Row[] = Array.from({ length: players }, (_, player) => ({ player, played: 0, won: 0, lost: 0, diff: 0, points: 0 }));
  const all = rounds.flat().filter((m) => m.winner !== null);
  for (const m of all) m.p.forEach((p, k) => {
    const row = rows[p!], won = m.winner === p;
    row.played++; row.diff += m.score[k] - m.score[1 - k];
    if (won) { row.won++; row.points += 3; } else row.lost++;
  });
  // Between more than two equal players only the matches among them count, so the order never goes round in circles.
  const among = (x: Row) => all.filter((m) => m.winner === x.player && m.p.every((p) => rows[p!].points === x.points)).length;
  return rows.map((x) => ({ x, a: among(x) })).sort((p, q) => q.x.points - p.x.points || q.a - p.a || q.x.diff - p.x.diff || p.x.player - q.x.player).map(({ x }) => x);
}
