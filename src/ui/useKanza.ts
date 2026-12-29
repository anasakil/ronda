import { useCallback, useEffect, useState } from 'react';
import type { Level } from '../game/ai';
import { chooseKanza, dealKanza, kanzaAllowed, kanzaDealTime, kanzaLook, KANZA_TIME, moveKanza, newKanza, nextKanzaRound, type KanzaConfig, type KanzaEvent, type KanzaMove, type KanzaState } from '../game/kanza';
import type { KanzaStage } from './kanzaLayout';
import { playSound } from './sound';
import { load, save, type Record_ } from './storage';

export interface KanzaView {
  game: KanzaState;
  level: Level;
  /** 'play': the card flies to the table. 'gather': the cards of the 15 come together. */
  stage: KanzaStage | null;
  events: KanzaEvent[];
  key: number;
  hold: number;
  motion: 'deal' | 'sweep' | 'still' | 'none';
}
export interface KanzaMatch { view: KanzaView | null; move: (m: KanzaMove) => void; goNextRound: () => void; leave: () => void }
export interface SavedKanza { game: KanzaState; level: Level }

let keys = 0;
export const freshKanza = (game: KanzaState, level: Level, p: Partial<KanzaView> = {}): KanzaView => ({ game, level, stage: null, events: [], key: ++keys, hold: 0, motion: 'none', ...p });
export const stageOf = (m: KanzaMove): KanzaStage => ({ id: m.id, take: m.take, at: 'play' });
/** The table once the cards of a move have reached their place. */
export const kanzaAfter = (level: Level, game: KanzaState, events: KanzaEvent[]) =>
  freshKanza(game, level, { events, motion: events.length ? 'sweep' : 'none', hold: (events.some((e) => e.type === 'take') ? KANZA_TIME.home : 0) + (events.some((e) => e.type === 'rest') ? KANZA_TIME.rest : 0) });

export function useKanza(paused: boolean) {
  const [view, setView] = useState<KanzaView | null>(null);
  const start = useCallback((config: KanzaConfig, level: Level) => setView(freshKanza(newKanza(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<SavedKanza | null>('match-kanza', null);
    if (saved) setView(freshKanza(saved.game, saved.level));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => (v?.game.phase === 'roundEnd' ? freshKanza(nextKanzaRound(v.game), v.level) : v)), []);
  const begin = (v: KanzaView, m: KanzaMove) => { playSound('card'); setView(freshKanza(v.game, v.level, { stage: stageOf(m) })); };
  const move = (m: KanzaMove) => { if (view && !view.stage && kanzaAllowed(view.game, 0, m)) begin(view, m); };

  useEffect(() => {
    if (!view) return;
    save('match-kanza', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0, r = load<Record_>('record-kanza', { won: 0, lost: 0 });
    save('record-kanza', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), view.hold + 500);
    return () => clearTimeout(timer);
  }, [view?.game]);

  // One timer at a time drives the whole match.
  useEffect(() => {
    if (!view || paused) return;
    const { game, stage, hold, level } = view;
    let wait = 0, step: (() => void) | null = null;
    if (stage) {
      if (stage.at === 'play' && stage.take.length) { wait = KANZA_TIME.fly; step = () => { playSound('call'); setView({ ...view, stage: { ...stage, at: 'gather' } }); }; }
      else {
        wait = stage.take.length ? kanzaLook(stage.take.length) : KANZA_TIME.fly;
        step = () => {
          const { state, events } = moveKanza(game, game.turn, { t: 'play', id: stage.id, take: stage.take });
          if (events.length) playSound('take');
          setView(kanzaAfter(level, state, events));
        };
      }
    } else if (game.phase === 'deal') {
      wait = 420 + hold;
      step = () => { const state = dealKanza(game); playSound('deal', state.hands.flat().length + (state.deal === 1 ? 4 : 0)); setView(freshKanza(state, level, { motion: 'deal', hold: kanzaDealTime(state) })); };
    } else if (game.phase === 'play' && game.turn !== 0) { wait = 680 + hold; step = () => begin(view, chooseKanza(game, level)); }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  return { view, start, resume, leave, goNextRound, move };
}
