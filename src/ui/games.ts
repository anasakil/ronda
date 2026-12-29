import { load, type GameName, type Record_, type Saved, type Settings } from './storage';
import type { Dict } from './i18n';
import type { SavedDama } from './useDama';
import type { SavedHez } from './useHez';
import type { SavedKant } from './useKant';
import type { SavedWahda } from './useWahda';
import type { SavedParchis } from './useParchis';
import { isDamaConfig } from '../game/dama';
import { isHezConfig } from '../game/hez';
import { isKantConfig } from '../game/kant';
import { isWahdaConfig } from '../game/wahda';
import { isParchisConfig } from '../game/parchis';
import type { SavedKanza } from './useKanza';
import { isKanzaConfig } from '../game/kanza';
import type { AnyConfig } from '../online/protocol';

export const GAMES: GameName[] = ['ronda', 'hez', 'kanza', 'wahda', 'kant', 'dama', 'parchis'];
/** Which game an open table plays. */
export const gameOf = (c: AnyConfig): GameName => (isDamaConfig(c) ? 'dama' : isKantConfig(c) ? 'kant' : isHezConfig(c) ? 'hez' : isWahdaConfig(c) ? 'wahda' : isParchisConfig(c) ? 'parchis' : isKanzaConfig(c) ? 'kanza' : 'ronda');
export const gameName = (t: Dict, g: GameName) => (g === 'ronda' ? t.ronda : t[g].name);
export const gameNames = (t: Dict) => GAMES.map((g) => [g, gameName(t, g)] as [Settings['game'], string]);
export const rounds = (t: Dict, n: number) => (n === 1 ? t.hez.oneRound : t.hez.rounds(n));

/** Score of the match left unfinished, if any. */
export function savedScore(game: GameName): number[] | null {
  if (game === 'dama') return load<SavedDama | null>('match-dama', null)?.game.wins ?? null;
  if (game === 'kant') return load<SavedKant | null>('match-kant', null)?.game.scores ?? null;
  if (game === 'hez') return load<SavedHez | null>('match-hez', null)?.game.wins ?? null;
  if (game === 'wahda') return load<SavedWahda | null>('match-wahda', null)?.game.wins ?? null;
  if (game === 'parchis') return load<SavedParchis | null>('match-parchis', null)?.game.wins ?? null;
  if (game === 'kanza') return load<SavedKanza | null>('match-kanza', null)?.game.wins ?? null;
  return load<Saved | null>('match', null)?.game.scores ?? null;
}
export const recordOf = (game: GameName) => load<Record_>(game === 'ronda' ? 'record' : `record-${game}`, { won: 0, lost: 0 });
