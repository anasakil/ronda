import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { chooseParchis, HOME, moveParchis, newParchis, nextParchisRound, parchisAllowed, parchisShown, PARCHIS_TIME, type ParchisConfig, type ParchisEvent, type ParchisMove, type ParchisState } from '../game/parchis';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface ParchisView {
  game: ParchisState;
  level: Level;
  /** What the last move caused, shown on the board. */
  events: ParchisEvent[];
  /** Changes with every step to show. */
  key: number;
  /** How long the last step takes to show. */
  hold: number;
  /** 'still' puts everything in place at once, after a refresh or a reconnection. */
  motion: 'move' | 'still';
}
export interface ParchisMatch { view: ParchisView | null; move: (m: ParchisMove) => void; goNextRound: () => void; leave: () => void }
export interface SavedParchis { game: ParchisState; level: Level }

let keys = 0;
export const freshParchis = (game: ParchisState, level: Level, p: Partial<ParchisView> = {}): ParchisView => ({ game, level, events: [], key: ++keys, hold: 0, motion: 'move', ...p });
export const parchisAfter = (level: Level, game: ParchisState, events: ParchisEvent[]): ParchisView => freshParchis(game, level, { events, hold: parchisShown(events) });

export function parchisSound(events: ParchisEvent[]) {
  let wait = 0;
  for (const e of events) {
    if (e.type === 'rolled') { playSound('clack'); setTimeout(() => playSound('cap'), 260); wait += PARCHIS_TIME.roll; }
    if (e.type === 'moved') {
      const n = e.from === HOME ? 1 : Math.min(14, e.to - e.from);
      for (let i = 0; i < n; i++) setTimeout(() => playSound('cap'), wait + (i + 0.8) * PARCHIS_TIME.step);
      wait += n * PARCHIS_TIME.step;
    }
    if (e.type === 'taken' || e.type === 'burnt') setTimeout(() => playSound('big'), wait + 60);
    if (e.type === 'goal') setTimeout(() => playSound('call'), wait + 60);
  }
}

export function useParchis(paused: boolean) {
  const [view, setView] = useState<ParchisView | null>(null);
  const start = useCallback((config: ParchisConfig, level: Level) => setView(freshParchis(newParchis(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedParchis | null>('match-parchis', null);
    if (saved) setView(freshParchis(saved.game, saved.level, { motion: 'still' }));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => (v?.game.phase === 'roundEnd' ? freshParchis(nextParchisRound(v.game), v.level) : v)), []);
  const apply = (v: ParchisView, seat: number, m: ParchisMove) => {
    const { state, events } = moveParchis(v.game, seat, m);
    parchisSound(events);
    setView(parchisAfter(v.level, state, events));
  };
  const move = (m: ParchisMove) => { if (view && parchisAllowed(view.game, 0, m)) apply(view, 0, m); };

  useEffect(() => {
    if (!view) return;
    save('match-parchis', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-parchis', { won: 0, lost: 0 });
    save('record-parchis', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), 600 + view.hold);
    return () => clearTimeout(timer);
  }, [view?.game]);

  // The computer throws and moves at the pace of a person, after what is on the board has been shown.
  useEffect(() => {
    if (!view || paused || view.game.phase !== 'play' || view.game.turn === 0) return;
    const { game, level, hold } = view;
    const m = chooseParchis(game, level);
    const timer = setTimeout(() => apply(view, game.turn, m), hold + (m.t === 'roll' ? 420 : 520));
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
