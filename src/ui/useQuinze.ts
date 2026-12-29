import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { chooseQuinze, dealQuinze, moveQuinze, newQuinze, nextQuinzeRound, quinzeAllowed, quinzeDealTime, quinzeShown, type QuinzeConfig, type QuinzeEvent, type QuinzeMove, type QuinzeState } from '../game/quinze';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface QuinzeView {
  game: QuinzeState;
  level: Level;
  /** What the last move caused, shown on the table. */
  events: QuinzeEvent[];
  key: number;
  hold: number;
  /** 'still' puts everything in place at once, after a refresh or a reconnection. */
  motion: 'move' | 'still';
}
export interface QuinzeMatch { view: QuinzeView | null; move: (m: QuinzeMove) => void; leave: () => void }
export interface SavedQuinze { game: QuinzeState; level: Level }

let keys = 0;
export const freshQuinze = (game: QuinzeState, level: Level, p: Partial<QuinzeView> = {}): QuinzeView => ({ game, level, events: [], key: ++keys, hold: 0, motion: 'move', ...p });
export const quinzeAfter = (level: Level, game: QuinzeState, events: QuinzeEvent[]) => freshQuinze(game, level, { events, hold: quinzeShown(events).all });
export function quinzeSound(events: QuinzeEvent[]) {
  const t = quinzeShown(events);
  for (const e of events) {
    if (e.type === 'drew') playSound('card');
    if (e.type === 'stay' && !events.some((x) => x.type === 'drew')) playSound('clack');
    if (e.type === 'fifteen') setTimeout(() => playSound('big'), 520);
    if (e.type === 'out') setTimeout(() => playSound('call'), 520);
  }
  if (!events.some((e) => e.type === 'end')) return;
  setTimeout(() => playSound('deal', 2), t.open);
  setTimeout(() => playSound('call'), t.named);
}

export function useQuinze(paused: boolean) {
  const [view, setView] = useState<QuinzeView | null>(null);
  const start = useCallback((config: QuinzeConfig, level: Level) => setView(freshQuinze(newQuinze(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedQuinze | null>('match-quinze', null);
    if (saved) setView(freshQuinze(saved.game, saved.level, { motion: 'still' }));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const apply = (v: QuinzeView, seat: number, m: QuinzeMove) => {
    const { state, events } = moveQuinze(v.game, seat, m);
    quinzeSound(events);
    setView(quinzeAfter(v.level, state, events));
  };
  const move = (m: QuinzeMove) => { if (view && quinzeAllowed(view.game, 0, m)) apply(view, 0, m); };

  useEffect(() => {
    if (!view) return;
    save('match-quinze', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-quinze', { won: 0, lost: 0 });
    save('record-quinze', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), view.hold);
    return () => clearTimeout(timer);
  }, [view?.game]);

  // Rounds are short, so the next one starts by itself.
  useEffect(() => {
    if (!view || paused) return;
    const { game, hold, level } = view;
    let wait = 0, step: (() => void) | null = null;
    if (game.phase === 'deal') {
      wait = 560;
      step = () => { const state = dealQuinze(game); playSound('deal', state.hands.length); setView(freshQuinze(state, level, { hold: quinzeDealTime(state) })); };
    } else if (game.phase === 'roundEnd') { wait = hold + 250; step = () => setView(freshQuinze(nextQuinzeRound(game), level)); }
    else if (game.phase === 'play' && game.turn !== 0) { wait = hold + 720; step = () => apply(view, game.turn, chooseQuinze(game, level)); }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, move };
}
