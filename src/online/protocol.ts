import type { Level } from '../game/ai';
import type { Config, GameEvent, GameState, Seat } from '../game/engine';

export const PHRASES = ['salam', 'mezyan', 'hhh', 'zreb', 'darba', 'gg'] as const;
export type Phrase = (typeof PHRASES)[number];

/** seat numbers sent to a player are always counted from their own chair, which is 0. */
export interface Chair {
  /** Chair number on the real table: picks the avatar and the computer's name. */
  at: number;
  /** Avatar the player chose. */
  face: number;
  /** Empty for the computer. */
  name: string;
  human: boolean;
  connected: boolean;
  host: boolean;
}
export interface TableInfo { code: string; config: Config; level: Level; status: 'lobby' | 'play'; chairs: Chair[] }

export type ToServer =
  | { t: 'hello'; token: string; name: string; face: number }
  | { t: 'sit'; at: number }
  | { t: 'start' }
  | { t: 'play'; id: string }
  | { t: 'ready' }
  | { t: 'say'; phrase: Phrase }
  | { t: 'leave' };

/** limit: ms a person has for this turn, or null when nobody is being timed. */
export type ToClient =
  | { t: 'table'; table: TableInfo }
  | { t: 'sync'; table: TableInfo; game: GameState | null; limit: number | null }
  | { t: 'round'; game: GameState }
  | { t: 'deal'; game: GameState; events: GameEvent[]; limit: number | null }
  | { t: 'play'; seat: Seat; id: string; game: GameState; events: GameEvent[]; limit: number | null }
  | { t: 'say'; seat: Seat; phrase: Phrase }
  | { t: 'error'; code: 'missing' | 'full' | 'replaced' };

export const FACES = 5;
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
export const cleanCode = (s: string) => [...s.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, CODE_LENGTH);
export const cleanName = (s: string) => s.replace(/[\u0000-\u001f\u007f<>\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
