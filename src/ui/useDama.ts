import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { DAMA_TIME, damaShown, moveDama, newDama, nextDamaRound, type DamaConfig, type DamaMove, type DamaState } from '../game/dama';
import { think } from './think';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface DamaView {
  game: DamaState;
  level: Level;
  /** Changes with every move that has to be shown. */
  key: number;
  hold: number;
  motion: 'deal' | 'still' | 'move';
  /** Seat that has just blown a cap away. */
  blown: number | null;
}
export interface DamaMatch { view: DamaView | null; move: (m: DamaMove) => void; goNextRound: () => void; leave: () => void }
export interface SavedDama { game: DamaState; level: Level }

let keys = 0;
export const freshDama = (game: DamaState, level: Level, p: Partial<DamaView> = {}): DamaView => ({ game, level, key: ++keys, hold: 0, motion: 'move', blown: null, ...p });
export const damaAfter = (v: DamaView, game: DamaState, m: DamaMove, seat: number): DamaView => freshDama(game, v.level, { hold: damaShown(game), blown: m.t === 'blow' ? seat : null });
export function damaSound(m: DamaMove, game: DamaState) {
  if (m.t === 'blow') return playSound('big');
  const n = game.last?.path.length ?? 1;
  for (let i = 0; i < n; i++) setTimeout(() => playSound(game.last?.taken.length ? 'clack' : 'cap'), (i + 0.82) * DAMA_TIME.step);
}

export function useDama(paused: boolean) {
  const [view, setView] = useState<DamaView | null>(null);
  const start = useCallback((config: DamaConfig, level: Level) => { playSound('deal', 14); setView(freshDama(newDama(config), level, { motion: 'deal', hold: DAMA_TIME.start })); }, []);
  const resume = useCallback(() => {
    const saved = load<SavedDama | null>('match-dama', null);
    if (saved) setView(freshDama(saved.game, saved.level, { motion: 'still' }));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => {
    playSound('deal', 14);
    setView((v) => (v?.game.phase === 'roundEnd' ? freshDama(nextDamaRound(v.game), v.level, { motion: 'deal', hold: DAMA_TIME.start }) : v));
  }, []);
  const apply = (v: DamaView, m: DamaMove) => {
    const game = moveDama(v.game, m);
    if (!game) return;
    damaSound(m, game);
    setView(damaAfter(v, game, m, v.game.turn));
  };
  const move = (m: DamaMove) => { if (view && view.game.turn === 0) apply(view, m); };

  useEffect(() => {
    if (!view) return;
    save('match-dama', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-dama', { won: 0, lost: 0 });
    save('record-dama', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), 700 + view.hold);
    return () => clearTimeout(timer);
  }, [view?.game]);

  // The computer thinks away from the screen, while our own move is still gliding.
  useEffect(() => {
    if (!view || paused || view.game.phase !== 'play' || view.game.turn === 0) return;
    let left = false, timer = 0;
    const ready = performance.now() + 260 + view.hold;
    void think(view.game, view.level).then((m) => { if (!left) timer = window.setTimeout(() => apply(view, m), Math.max(0, ready - performance.now())); });
    return () => { left = true; clearTimeout(timer); };
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
