import { useCallback, useEffect, useState } from 'react';
import { chooseCard, type Level } from '../game/ai';
import {
  deal, newGame, nextRound, pickup, play, type Config, type GameState, type Seat,
} from '../game/engine';
import { afterPlay, dealTime, gatherTime, TIME, toCalls, type Call } from '../game/calls';
import { playSound } from './sound';
import { load, save, type Record_, type Saved } from './storage';

export interface Bubble { seat: Seat; kind: 'ronda' | 'tringa' }
/** 'play': the card flies to the table. 'gather': what it takes slides under it. */
export interface Stage { id: string; at: 'play' | 'gather' }

export interface View {
  game: GameState;
  level: Level;
  stage: Stage | null;
  calls: Call[];
  bubbles: Bubble[];
  /** Time to leave the last result on screen before the next step. */
  hold: number;
  /** What the last change was, so the table knows how to stagger cards. */
  motion: 'deal' | 'sweep' | 'still' | 'none';
}

export const fresh = (game: GameState, level: Level): View => ({ game, level, stage: null, calls: [], bubbles: [], hold: 0, motion: 'none' });

/** What the table needs, whether the match runs here or on the server. */
export interface Match {
  view: View | null;
  leave: () => void;
  goNextRound: () => void;
  playCard: (id: string) => void;
  targets: (id: string | null) => string[];
}

/** What a card of the player, or the card being played, would take. */
export function targetsIn(view: View | null, id: string | null): string[] {
  const card = id && view ? view.game.hands.flat().find((c) => c.id === id) : null;
  return card && view ? pickup(view.game, card) : [];
}

export function useGame(paused: boolean) {
  const [view, setView] = useState<View | null>(null);

  const start = useCallback((config: Config, level: Level) => setView(fresh(newGame(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<Saved | null>('match', null);
    if (saved) setView(fresh(saved.game, saved.level));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => v && fresh(nextRound(v.game), v.level)), []);
  const playCard = useCallback((id: string) => {
    playSound('card');
    setView((v) => (v && v.game.phase === 'play' && !v.stage ? { ...v, stage: { id, at: 'play' }, calls: [], bubbles: [], motion: 'none' } : v));
  }, []);

  useEffect(() => {
    if (!view) return;
    save('match', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0;
    const r = load<Record_>('record', { won: 0, lost: 0 });
    save('record', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    const timer = setTimeout(() => playSound(won ? 'win' : 'lose'), 900);
    return () => clearTimeout(timer);
  }, [view?.game]);

  // One timer at a time drives the whole match.
  useEffect(() => {
    if (!view || paused) return;
    const { game, stage, hold, level } = view;
    let wait = 0;
    let step: (() => void) | null = null;

    if (stage) {
      const card = game.hands[game.turn].find((c) => c.id === stage.id)!;
      const taken = pickup(game, card);
      if (stage.at === 'play' && taken.length) {
        wait = TIME.fly;
        step = () => { playSound('take'); setView({ ...view, stage: { id: stage.id, at: 'gather' } }); };
      } else {
        wait = taken.length ? gatherTime(taken.length) - TIME.fly : TIME.fly;
        step = () => {
          const { state, events } = play(game, stage.id);
          const calls = toCalls(events, game.combos);
          if (calls.length) playSound(calls.some((c) => c.points >= 5) ? 'big' : 'call');
          setView({ ...view, game: state, stage: null, calls, bubbles: [], hold: afterPlay(calls.length, taken.length), motion: taken.length ? 'sweep' : 'none' });
        };
      }
    } else if (game.phase === 'deal') {
      wait = 420 + hold;
      step = () => {
        const { state, events } = deal(game);
        const bubbles = events.flatMap((e) => (e.type === 'announce' ? [{ seat: e.seat, kind: e.kind }] : []));
        const count = state.hands.flat().length;
        playSound('deal', count);
        setView({ ...view, game: state, calls: [], bubbles, hold: dealTime(count, bubbles.length > 0), motion: 'deal' });
      };
    } else if (game.phase === 'play' && game.turn !== 0) {
      wait = 620 + hold;
      step = () => {
        const id = chooseCard(game, level);
        playSound('card');
        setView({ ...view, stage: { id, at: 'play' }, calls: [], bubbles: [], motion: 'none' });
      };
    }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  const targets = (id: string | null) => targetsIn(view, id);

  return { view, start, resume, leave, goNextRound, playCard, targets };
}
