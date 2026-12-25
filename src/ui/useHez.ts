import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { allowed, chooseHez, dealHez, hezDealTime, hezShown, moveHez, newHez, nextHezRound, type HezConfig, type HezEvent, type HezMove, type HezState } from '../game/hez';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface HezView {
  game: HezState;
  level: Level;
  /** What the last move caused, shown on the table. */
  events: HezEvent[];
  key: number;
  hold: number;
  motion: 'deal' | 'still' | 'none';
  /** Cards that were just drawn, in order. */
  drawn: string[];
}
export interface HezMatch {
  view: HezView | null;
  move: (m: HezMove) => void;
  goNextRound: () => void;
  leave: () => void;
}
export interface SavedHez { game: HezState; level: Level }

let keys = 0;
export const freshHez = (game: HezState, level: Level, p: Partial<HezView> = {}): HezView => ({ game, level, events: [], key: ++keys, hold: 0, motion: 'none', drawn: [], ...p });
export function drawnIn(prev: HezState, next: HezState, seat: number): string[] {
  const had = new Set(prev.hands[seat].map((c) => c.id));
  return next.hands[seat].filter((c) => !had.has(c.id)).map((c) => c.id);
}
export function hezSound(m: HezMove, events: HezEvent[], game: HezState) {
  if (m.t === 'draw') return playSound('deal', Math.max(1, (events.find((e) => e.type === 'drew')?.n ?? 1) * 2 - 1));
  playSound('card');
  if (game.phase !== 'play') return;
  const two = events.find((e) => e.type === 'two');
  if (two || events.some((e) => e.type === 'skip' || e.type === 'suit')) setTimeout(() => playSound(two && two.owed > 2 ? 'big' : 'call'), 260);
}

export function useHez(paused: boolean) {
  const [view, setView] = useState<HezView | null>(null);
  const start = useCallback((config: HezConfig, level: Level) => setView(freshHez(newHez(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedHez | null>('match-hez', null);
    if (saved) setView(freshHez(saved.game, saved.level));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => (v?.game.phase === 'roundEnd' ? freshHez(nextHezRound(v.game), v.level) : v)), []);

  const apply = (v: HezView, m: HezMove) => {
    const { state, events } = moveHez(v.game, m);
    hezSound(m, events, state);
    setView(freshHez(state, v.level, { events, hold: hezShown(events), drawn: m.t === 'draw' ? drawnIn(v.game, state, v.game.turn) : [] }));
  };
  const move = (m: HezMove) => { if (view && view.game.turn === 0 && allowed(view.game, m)) apply(view, m); };

  useEffect(() => {
    if (!view) return;
    save('match-hez', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0;
    const r = load<Record_>('record-hez', { won: 0, lost: 0 });
    save('record-hez', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), 600);
    return () => clearTimeout(timer);
  }, [view?.game]);

  useEffect(() => {
    if (!view || paused) return;
    const { game, hold, level } = view;
    let wait = 0, step: (() => void) | null = null;
    if (game.phase === 'deal') {
      wait = 420;
      step = () => {
        const state = dealHez(game);
        playSound('deal', state.hands.flat().length);
        setView(freshHez(state, level, { motion: 'deal', hold: hezDealTime(state) }));
      };
    } else if (game.phase === 'play' && game.turn !== 0) {
      wait = 650 + hold;
      step = () => apply(view, chooseHez(game, level));
    }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
