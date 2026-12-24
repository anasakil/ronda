import { useCallback, useEffect, useState } from 'react';
import { chooseCard, type Level } from '../game/ai';
import {
  captureFor, deal, newGame, nextRound, play, type Config, type GameEvent, type GameState, type Seat, type Team,
} from '../game/engine';
import { playSound } from './sound';
import { load, save, type Record_, type Saved } from './storage';

export type CallName = 'ronda' | 'tringa' | 'missa' | 'c1' | 'c5' | 'c10';
export interface Call { key: number; names: CallName[]; team: Team; points: number }
export interface Bubble { seat: Seat; kind: 'ronda' | 'tringa' }

interface View {
  game: GameState;
  level: Level;
  /** Card shown on the table for a moment before the rules are applied. */
  staged: string | null;
  calls: Call[];
  bubbles: Bubble[];
  /** Time to leave the last result on screen before the next step. */
  hold: number;
}

export const DEAL_STEP = 80;
let callKey = 0;

function toCalls(events: GameEvent[]): Call[] {
  const kinds = events.filter((e) => e.type === 'announce').map((e) => e.kind);
  const calls: Call[] = [];
  for (const e of events) {
    if (e.type === 'announcePoints') {
      calls.push({ key: ++callKey, names: [kinds.includes('tringa') ? 'tringa' : 'ronda'], team: e.team, points: e.points });
    } else if (e.type === 'caida') {
      calls.push({ key: ++callKey, names: [`c${e.points}`], team: e.team, points: e.points });
    } else if (e.type === 'missa') {
      const last = calls.at(-1);
      if (last) { last.names.push('missa'); last.points += 1; }
      else calls.push({ key: ++callKey, names: ['missa'], team: e.team, points: 1 });
    }
  }
  return calls;
}

const fresh = (game: GameState, level: Level): View => ({ game, level, staged: null, calls: [], bubbles: [], hold: 0 });

export function useGame(paused: boolean) {
  const [view, setView] = useState<View | null>(null);

  const start = useCallback((config: Config, level: Level) => setView(fresh(newGame(config), level)), []);
  const resume = useCallback(() => {
    const saved = load<Saved | null>('game', null);
    if (saved) setView(fresh(saved.game, saved.level));
  }, []);
  const leave = useCallback(() => setView(null), []);
  const goNextRound = useCallback(() => setView((v) => v && fresh(nextRound(v.game), v.level)), []);
  const stage = useCallback((id: string) => {
    setView((v) => (v && v.game.phase === 'play' && !v.staged ? { ...v, staged: id, calls: [], bubbles: [] } : v));
  }, []);

  useEffect(() => {
    if (!view) return;
    save('game', view.game.phase === 'over' ? null : { game: view.game, level: view.level });
    if (view.game.phase !== 'over') return;
    const won = view.game.winner === 0;
    const r = load<Record_>('record', { won: 0, lost: 0 });
    save('record', { won: r.won + (won ? 1 : 0), lost: r.lost + (won ? 0 : 1) });
    playSound(won ? 'win' : 'lose');
  }, [view?.game]);

  // One timer at a time drives the whole match.
  useEffect(() => {
    if (!view || paused) return;
    const { game, staged, hold, level } = view;
    let wait = 0;
    let step: (() => void) | null = null;

    if (staged) {
      wait = 560;
      step = () => {
        const { state, events } = play(game, staged);
        const calls = toCalls(events);
        const took = state.piles[0].length + state.piles[1].length > game.piles[0].length + game.piles[1].length;
        if (calls.length) playSound(calls.some((c) => c.points >= 5) ? 'big' : 'call');
        if (took) playSound('take');
        setView({ ...view, game: state, staged: null, calls, bubbles: [], hold: calls.length ? 1300 : took ? 450 : 150 });
      };
    } else if (game.phase === 'deal') {
      wait = 450 + hold;
      step = () => {
        const { state, events } = deal(game);
        const calls = toCalls(events);
        const bubbles = events.filter((e) => e.type === 'announce').map(({ seat, kind }) => ({ seat, kind }));
        const time = game.config.seats * 3 * DEAL_STEP + 350;
        playSound('deal', game.config.seats * 3);
        setView({ ...view, game: state, calls, bubbles, hold: time + (calls.length ? 1500 : 0) });
      };
    } else if (game.phase === 'play' && game.turn !== 0) {
      wait = 650 + hold;
      step = () => {
        const id = chooseCard(game, level);
        playSound('card');
        setView({ ...view, staged: id, calls: [], bubbles: [] });
      };
    }
    if (!step) return;
    const timer = setTimeout(step, wait);
    return () => clearTimeout(timer);
  }, [view, paused]);

  const targets = (id: string | null): string[] => {
    if (!view || !id) return [];
    const { game } = view;
    const card = game.hands[game.turn]?.find((c) => c.id === id) ?? game.hands[0]?.find((c) => c.id === id);
    return card ? captureFor(card.rank, game.table).map((c) => c.id) : [];
  };

  return { view, start, resume, leave, goNextRound, stage, targets };
}
