import { load, type GameName, type Record_, type Saved, type Settings } from './storage';
import type { Dict } from './i18n';
import type { SavedDama } from './useDama';
import type { SavedHez } from './useHez';
import type { SavedKant } from './useKant';

export const GAMES: GameName[] = ['ronda', 'hez', 'kant', 'dama'];
export const gameName = (t: Dict, g: GameName) => (g === 'dama' ? t.dama.name : g === 'kant' ? t.kant.name : g === 'hez' ? t.hez.name : t.ronda);
export const gameNames = (t: Dict) => GAMES.map((g) => [g, gameName(t, g)] as [Settings['game'], string]);
export const rounds = (t: Dict, n: number) => (n === 1 ? t.hez.oneRound : t.hez.rounds(n));

/** Score of the match left unfinished, if any. */
export function savedScore(game: GameName): number[] | null {
  if (game === 'dama') return load<SavedDama | null>('match-dama', null)?.game.wins ?? null;
  if (game === 'kant') return load<SavedKant | null>('match-kant', null)?.game.scores ?? null;
  if (game === 'hez') return load<SavedHez | null>('match-hez', null)?.game.wins ?? null;
  return load<Saved | null>('match', null)?.game.scores ?? null;
}
export const recordOf = (game: GameName) => load<Record_>(game === 'ronda' ? 'record' : `record-${game}`, { won: 0, lost: 0 });
