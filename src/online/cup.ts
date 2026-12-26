import type { Level } from '../game/ai';
import type { AnyConfig } from './protocol';

/** A knockout tournament of 1 against 1 matches. Every match is a table of its own. */
export const CUP_MAX = 16;
export interface CupPlayer { name: string; face: number; here: boolean; host: boolean; out: boolean }
export interface CupMatch { table: string | null; p: [number | null, number | null]; score: [number, number]; winner: number | null; bye: boolean }
export interface CupInfo {
  code: string; config: AnyConfig; level: Level; status: 'lobby' | 'play' | 'over';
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
