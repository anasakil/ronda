import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { chooseWahda, dealWahda, moveWahda, newWahda, nextWahdaRound, wahdaAllowed, wahdaDealTime, wahdaShown, type WahdaConfig, type WahdaEvent, type WahdaMove, type WahdaState } from '../game/wahda';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface WahdaView {
  game: WahdaState;
  level: Level;
  /** What the last move caused, shown on the table. */
  events: WahdaEvent[];
  key: number;
  hold: number;
  motion: 'deal' | 'still' | 'none';
  /** Cards that were just drawn, in order. */
  drawn: string[];
}
export interface WahdaMatch { view: WahdaView | null; move: (m: WahdaMove) => void; goNextRound: () => void; leave: () => void }
export interface SavedWahda { game: WahdaState; level: Level }

let keys = 0;
export const freshWahda = (game: WahdaState, level: Level, p: Partial<WahdaView> = {}): WahdaView => ({ game, level, events: [], key: ++keys, hold: 0, motion: 'none', drawn: [], ...p });
export function wahdaAfter(level: Level, prev: WahdaState, game: WahdaState, events: WahdaEvent[]): WahdaView {
  const had = new Set(prev.hands.flat().map((c) => c.id));
  const drew = events.some((e) => e.type === 'drew');
  return freshWahda(game, level, { events, hold: wahdaShown(events, game), drawn: drew ? game.hands.flat().filter((c) => !had.has(c.id)).map((c) => c.id) : [] });
}
export function wahdaSound(m: WahdaMove, events: WahdaEvent[], game: WahdaState) {
  const drew = events.find((e) => e.type === 'drew');
  if (drew) playSound('deal', Math.max(1, drew.n * 2 - 1));
  if (m.t === 'say' || m.t === 'catch') playSound(m.t === 'say' ? 'call' : 'big');
  if (m.t !== 'play') return;
  playSound('card');
  if (game.phase !== 'play' || !events.length) return;
  setTimeout(() => playSound(events.some((e) => e.type === 'plus' && e.owed > 2) ? 'big' : 'call'), 260);
}

export function useWahda(paused: boolean) {
  const [view, setView] = useState<WahdaView | null>(null);
  const start = useCallback((config: WahdaConfig, level: Level) => setView(freshWahda(newWahda(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedWahda | null>('match-wahda', null);
    if (saved) setView(freshWahda(saved.game, saved.level));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => (v?.game.phase === 'roundEnd' ? freshWahda(nextWahdaRound(v.game), v.level) : v)), []);
  const apply = (v: WahdaView, seat: number, m: WahdaMove) => {
    const { state, events } = moveWahda(v.game, seat, m);
    wahdaSound(m, events, state);
    setView(wahdaAfter(v.level, v.game, state, events));
  };
  const move = (m: WahdaMove) => { if (view && wahdaAllowed(view.game, 0, m)) apply(view, 0, m); };

  useEffect(() => {
    if (!view) return;
    save('match-wahda', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-wahda', { won: 0, lost: 0 });
    save('record-wahda', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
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
        const state = dealWahda(game);
        playSound('deal', state.hands.flat().length);
        setView(freshWahda(state, level, { motion: 'deal', hold: wahdaDealTime(state) }));
      };
    } else if (game.phase === 'play' && game.turn !== 0) {
      wait = 650 + hold;
      step = () => apply(view, game.turn, chooseWahda(game, level));
    }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
