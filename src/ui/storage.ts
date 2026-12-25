import type { HezConfig } from '../game/hez';
import type { KantConfig } from '../game/kant';
import type { GameState } from '../game/engine';
import type { Level } from '../game/ai';
import type { DeckName } from './deck';
import type { Lang } from './i18n';

export type GameName = 'ronda' | 'hez' | 'kant';
export type TableName = 'zarbia' | 'green';
export interface Settings { table: TableName; game: GameName; kantTarget: 3 | 5 | 7; hezSeats: 2 | 3 | 4; hezHand: 4 | 5 | 7; hezWins: 1 | 3 | 5; joker: boolean; lang: Lang; seats: 2 | 4; level: Level; target: 21 | 41; sound: boolean; deck: DeckName; lastCard: boolean; firstFour: boolean; hints: boolean; oneTap: boolean }
export interface Saved { game: GameState; level: Level }
export interface Record_ { won: number; lost: number }

/** Storage can be missing or blocked, so every access has a fallback. */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`ronda.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
export function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(`ronda.${key}`);
    else localStorage.setItem(`ronda.${key}`, JSON.stringify(value));
  } catch { /* playing still works without saving */ }
}

const browserLang = (): Lang => {
  const l = navigator.language.slice(0, 2);
  return l === 'ar' || l === 'en' ? l : 'fr';
};
export const loadSettings = (): Settings => ({
  table: 'zarbia', game: 'ronda', kantTarget: 5, hezSeats: 2, hezHand: 5, hezWins: 3, joker: false, lang: browserLang(), seats: 2, level: 'normal', target: 21, sound: true, deck: 'maroc', lastCard: true, firstFour: true, hints: true, oneTap: false, ...load('settings', {}),
});
export const hezConfig = (s: Settings): HezConfig => ({ game: 'hez', seats: s.hezSeats, hand: s.hezHand, wins: s.hezWins, joker: s.joker });
export const kantConfig = (s: Settings): KantConfig => ({ game: 'kant', seats: 4, target: s.kantTarget });
