import type { HezConfig } from '../game/hez';
import type { WahdaConfig } from '../game/wahda';
import type { ParchisConfig } from '../game/parchis';
import type { KanzaConfig } from '../game/kanza';
import type { DamaConfig } from '../game/dama';
import type { KantConfig } from '../game/kant';
import type { GameState } from '../game/engine';
import type { Level } from '../game/ai';
import type { DeckName } from './deck';
import type { Lang } from './i18n';

export type GameName = 'ronda' | 'hez' | 'kant' | 'dama' | 'wahda' | 'parchis' | 'kanza';
export type TableName = 'zarbia' | 'green';
export interface Settings { damaWins: 1 | 2 | 3; nfakh: boolean; table: TableName; game: GameName; kantTarget: 3 | 5 | 7; hezSeats: 2 | 3 | 4; hezHand: 4 | 5 | 7; hezWins: 1 | 3 | 5; joker: boolean; hezLast: boolean; wahdaSeats: 2 | 3 | 4; wahdaHand: 5 | 7; wahdaWins: 1 | 3 | 5; stack: boolean; parchisSeats: 2 | 3 | 4; parchisWins: 1 | 2 | 3; parchisDice: 1 | 2; kanzaMode: 2 | 3 | 4 | 'pairs'; kanzaTarget: 0 | 101 | 151; lang: Lang; seats: 2 | 4; level: Level; target: 21 | 41; sound: boolean; deck: DeckName; lastCard: boolean; firstFour: boolean; hints: boolean; oneTap: boolean }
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
/** The language pages: French at the root, the others in their own folder, for search engines and shared links. */
export const LANG_DIRS: Partial<Record<Lang, string>> = { en: 'en', ar: 'ar' };
const pathRe = /\/(en|ar)\/?$/;
/** The language named by the address, if any. */
export const pathLang = (): Lang | null => (location.pathname.match(pathRe)?.[1] as Lang | undefined) ?? null;
/** The folder of the game itself, whatever language page is open. The server lives there. */
export const appRoot = () => `${location.origin}${location.pathname.replace(pathRe, '/').replace(/[^/]*$/, '')}`;
/** The address of a language page, keeping the code of a table after the #. */
export const pathFor = (lang: Lang) => `${appRoot().slice(location.origin.length)}${LANG_DIRS[lang] ? `${LANG_DIRS[lang]}/` : ''}${location.search}${location.hash}`;

const GAME_NAMES: GameName[] = ['ronda', 'hez', 'kant', 'dama', 'wahda', 'parchis', 'kanza'];
export const loadSettings = (): Settings => {
  const s: Settings = {
  table: 'zarbia', game: 'ronda', damaWins: 2, nfakh: true, kantTarget: 5, hezSeats: 2, hezHand: 5, hezWins: 3, joker: false, hezLast: false, wahdaSeats: 2, wahdaHand: 7, wahdaWins: 3, stack: false, parchisSeats: 4, parchisWins: 1, parchisDice: 1, kanzaMode: 2, kanzaTarget: 0, lang: browserLang(), seats: 2, level: 'normal', target: 21, sound: true, deck: 'maroc', lastCard: true, firstFour: true, hints: true, oneTap: false, ...load('settings', {}), ...(pathLang() ? { lang: pathLang()! } : {}),
};
  // A game that is no longer here must not stop the page from opening.
  return GAME_NAMES.includes(s.game) ? s : { ...s, game: 'ronda' };
};
export const hezConfig = (s: Settings): HezConfig => ({ game: 'hez', seats: s.hezSeats, hand: s.hezHand, wins: s.hezWins, joker: s.joker, last: s.hezLast });
export const wahdaConfig = (s: Settings): WahdaConfig => ({ game: 'wahda', seats: s.wahdaSeats, hand: s.wahdaHand, wins: s.wahdaWins, stack: s.stack });
export const parchisConfig = (s: Settings): ParchisConfig => ({ game: 'parchis', seats: s.parchisSeats, wins: s.parchisWins, dice: s.parchisDice });
export const kanzaConfig = (s: Settings): KanzaConfig => ({ game: 'kanza', seats: s.kanzaMode === 'pairs' ? 4 : s.kanzaMode, pairs: s.kanzaMode === 'pairs', target: s.kanzaTarget });
export const kantConfig = (s: Settings): KantConfig => ({ game: 'kant', seats: 4, target: s.kantTarget });
export const damaConfig = (s: Settings): DamaConfig => ({ game: 'dama', seats: 2, wins: s.damaWins, nfakh: s.nfakh });
/** Tournament matches are 1 against 1. Kant Copy needs four players, so it has none. */
export const configOf = (s: Settings, cup = false) => (s.game === 'dama' ? damaConfig(s) : s.game === 'kant' ? kantConfig(s) : s.game === 'wahda' ? { ...wahdaConfig(s), ...(cup ? { seats: 2 } : {}) } : s.game === 'kanza' ? { ...kanzaConfig(s), ...(cup ? { seats: 2 as const, pairs: false } : {}) } : s.game === 'parchis' ? { ...parchisConfig(s), ...(cup ? { seats: 2 as const } : {}) } : s.game === 'hez' ? { ...hezConfig(s), ...(cup ? { seats: 2 } : {}) } : { seats: cup ? 2 : s.seats, target: s.target, lastCard: s.lastCard, firstFour: s.firstFour });
