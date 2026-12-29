import type { Suit } from '../game/cards';
import type { Level } from '../game/ai';
import type { DamaConfig, DamaMove, DamaState } from '../game/dama';
import type { HezConfig, HezEvent, HezMove, HezState } from '../game/hez';
import type { KantConfig, KantMove, KantState } from '../game/kant';
import type { WahdaConfig, WahdaEvent, WahdaMove, WahdaState } from '../game/wahda';
import type { ParchisConfig, ParchisEvent, ParchisMove, ParchisState } from '../game/parchis';
import type { QuinzeConfig, QuinzeEvent, QuinzeMove, QuinzeState } from '../game/quinze';
import type { Config, GameEvent, GameState, Seat } from '../game/engine';

export type AnyConfig = Config | HezConfig | KantConfig | DamaConfig | WahdaConfig | ParchisConfig | QuinzeConfig;
export type AnyGame = GameState | HezState | KantState | DamaState | WahdaState | ParchisState | QuinzeState;

export const PHRASES = ['salam', 'mezyan', 'hhh', 'zreb', 'darba', 'hez', 'gg'] as const;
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
export interface TableInfo { code: string; config: AnyConfig; level: Level; status: 'lobby' | 'play'; chairs: Chair[]; /** A visitor sees the table from the first chair, without the cards. */ watching: boolean; watchers: number; /** Tournament this match belongs to. */ cup: string | null; /** Won without playing: the chair of the winner. */ walkover: number | null }

export type ToServer =
  | { t: 'hello'; token: string; name: string; face: number; watch?: boolean }
  | { t: 'sit'; at: number }
  | { t: 'start' }
  | { t: 'play'; id: string; suit?: Suit }
  | { t: 'draw' }
  | { t: 'dama'; move: DamaMove }
  | { t: 'kant'; move: KantMove }
  | { t: 'wahda'; move: WahdaMove }
  | { t: 'parchis'; move: ParchisMove }
  | { t: 'quinze'; move: QuinzeMove }
  | { t: 'ready' }
  | { t: 'say'; phrase: Phrase }
  | { t: 'leave' };

/** limit: ms a person has for this turn, or null when nobody is being timed. */
export type ToClient =
  | { t: 'table'; table: TableInfo }
  | { t: 'sync'; table: TableInfo; game: AnyGame | null; limit: number | null }
  | { t: 'round'; game: AnyGame; limit: number | null }
  | { t: 'dama'; seat: Seat; move: DamaMove; game: DamaState; limit: number | null }
  /** Hez 2: the deal when there is no move. */
  | { t: 'hez'; seat: Seat; move: HezMove | null; game: HezState; events: HezEvent[]; limit: number | null }
  /** Wa7da: the deal when there is no move. */
  | { t: 'wahda'; seat: Seat; move: WahdaMove | null; game: WahdaState; events: WahdaEvent[]; limit: number | null }
  | { t: 'parchis'; seat: Seat; move: ParchisMove; game: ParchisState; events: ParchisEvent[]; limit: number | null }
  /** Quinze: the deal when there is no move. */
  | { t: 'quinze'; seat: Seat; move: QuinzeMove | null; game: QuinzeState; events: QuinzeEvent[]; limit: number | null }
  /** Kant Copy: the deal when there is no move. */
  | { t: 'kant'; seat: Seat; move: KantMove | null; game: KantState }
  | { t: 'deal'; game: GameState; events: GameEvent[]; limit: number | null }
  | { t: 'play'; seat: Seat; id: string; game: GameState; events: GameEvent[]; limit: number | null }
  | { t: 'say'; seat: Seat; phrase: Phrase }
  | { t: 'error'; code: 'missing' | 'full' | 'replaced' };

export const FACES = 5;
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
export const cleanCode = (s: string) => [...s.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, CODE_LENGTH);
export const cleanName = (s: string) => s.replace(/[\u0000-\u001f\u007f<>\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
