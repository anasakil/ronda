import { useCallback, useEffect, useRef, useState } from 'react';
import type { Level } from '../game/ai';
import { afterKant, dealKant, kantDealTime, kantDue, moveKant, newKant, nextKantRound, planKant, shiftPlan, stepKant, wasSwept, type Autos, type KantConfig, type KantMove, type KantPlan, type KantState, type Sign } from '../game/kant';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface KantView {
  game: KantState;
  level: Level;
  /** The last sign of each seat, and when it was made. */
  signs: Record<number, { key: number; sign: Sign }>;
  /** Seat that swapped last. */
  swap: { key: number; seat: number } | null;
  motion: 'deal' | 'still' | 'none';
  plan: KantPlan | null;
}
export interface KantMatch {
  view: KantView | null;
  move: (m: KantMove) => void;
  goNextRound: () => void;
  leave: () => void;
}
export interface SavedKant { game: KantState; level: Level }

let keys = 0;
export const freshKant = (game: KantState, level: Level, p: Partial<KantView> = {}): KantView => ({ game, level, signs: {}, swap: null, motion: 'none', plan: null, ...p });
/** The screen after a move: the new state, plus the little things that show who did what. */
export const kantAfter = (v: KantView, game: KantState, seat: number, m: KantMove, p: Partial<KantView> = {}): KantView => ({
  ...v, game, motion: 'none', swap: m.t === 'swap' ? { key: ++keys, seat } : v.swap, signs: m.t === 'sign' ? { ...v.signs, [seat]: { key: ++keys, sign: m.sign } } : v.signs, ...p,
});
export function kantSound(m: KantMove, swept: boolean, after: KantState) {
  if (swept) return playSound('deal', 6);
  if (m.t === 'swap') playSound('card');
  if (m.t === 'sign') playSound('take');
  if (m.t === 'call') {
    playSound(after.result!.ok ? 'big' : 'call');
    if (after.phase === 'over') setTimeout(() => playSound(after.winner === 0 ? 'win' : 'lose'), 1700);
  }
}

export function useKant(paused: boolean) {
  const [view, setView] = useState<KantView | null>(null);
  const start = useCallback((config: KantConfig, level: Level) => setView(freshKant(newKant(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedKant | null>('match-kant', null);
    if (saved) setView(freshKant(saved.game, saved.level, { plan: saved.game.phase === 'play' ? planKant(performance.now(), [null, saved.level, saved.level, saved.level]) : null }));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => (v?.game.phase === 'roundEnd' ? freshKant(nextKantRound(v.game), v.level) : v)), []);
  const autos = (level: Level): Autos => [null, level, level, level];

  const apply = (v: KantView, plan: KantPlan, seat: number, m: KantMove): KantView | null => {
    const game = moveKant(v.game, seat, m);
    if (!game) return null;
    const swept = wasSwept(v.game, game, m);
    kantSound(m, swept, game);
    return kantAfter(v, game, seat, m, { plan: afterKant(plan, game, seat, m, performance.now(), autos(v.level), swept) });
  };
  const move = (m: KantMove) => { if (view?.plan && !paused) { const next = apply(view, view.plan, 0, m); if (next) setView(next); } };

  useEffect(() => {
    if (!view) return;
    save('match-kant', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-kant', { won: 0, lost: 0 });
    save('record-kant', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
  }, [view?.game]);

  // Reading the rules stops the clock for everyone.
  const stopped = useRef(0);
  useEffect(() => {
    if (paused) { stopped.current = performance.now(); return; }
    if (stopped.current) { const by = performance.now() - stopped.current; stopped.current = 0; setView((v) => v && { ...v, plan: v.plan && shiftPlan(v.plan, by) }); }
  }, [paused]);

  useEffect(() => {
    if (!view || paused) return;
    const { game, level, plan } = view, now = performance.now();
    let wait = 0, step: (() => void) | null = null;
    if (game.phase === 'deal') {
      wait = 420;
      step = () => { playSound('deal', 20); setView(freshKant(dealKant(game), level, { motion: 'deal', plan: planKant(performance.now() + kantDealTime, autos(level)) })); };
    } else if (game.phase === 'play' && plan) {
      const due = kantDue(plan, autos(level));
      if (due === null) return;
      wait = Math.max(0, due - now);
      step = () => {
        const s = stepKant(game, plan, performance.now(), autos(level));
        if (!s) return setView({ ...view });
        setView((s.move && apply(view, s.plan, s.seat, s.move)) || { ...view, plan: s.plan });
      };
    }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
