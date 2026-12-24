import type { GameState } from '../game/engine';
import type { Level } from '../game/ai';
import type { DeckName } from './deck';
import type { Lang } from './i18n';

export interface Settings { lang: Lang; seats: 2 | 4; level: Level; target: 21 | 41; sound: boolean; deck: DeckName; lastCard: boolean; firstFour: boolean; hints: boolean; oneTap: boolean }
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
  lang: browserLang(), seats: 2, level: 'normal', target: 21, sound: true, deck: 'maroc', lastCard: true, firstFour: true, hints: true, oneTap: false, ...load('settings', {}),
});
