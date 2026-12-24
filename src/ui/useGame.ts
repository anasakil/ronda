import { useCallback, useEffect, useState } from 'react';
import { chooseCard, type Level } from '../game/ai';
import {
  deal, newGame, nextRound, pickup, play, type Config, type GameEvent, type GameState, type Seat, type Team,
} from '../game/engine';
import { playSound } from './sound';
import { load, save, type Record_, type Saved } from './storage';

export type CallName = 'ronda' | 'tringa' | 'missa' | 'c1' | 'c5' | 'c10' | 'king' | 'ace' | 'none';
export interface Call { key: number; names: CallName[]; team: Team; points: number }
export interface Bubble { seat: Seat; kind: 'ronda' | 'tringa' }
/** 'play': the card flies to the table. 'gather': what it takes slides under it. */
export interface Stage { id: string; at: 'play' | 'gather' }

interface View {
  game: GameState;
  level: Level;
  stage: Stage | null;
  calls: Call[];
  bubbles: Bubble[];
  /** Time to leave the last result on screen before the next step. */
  hold: number;
  /** What the last change was, so the table knows how to stagger cards. */
  motion: 'deal' | 'sweep' | 'none';
}

export const TIME = { deal: 75, fly: 400, gather: 90, sweep: 28, call: 1450 };
let callKey = 0;

function toCalls(events: GameEvent[], combos: GameState['combos']): Call[] {
  const calls: Call[] = [];
  const tringa = combos.some((c) => c?.kind === 'tringa');
  for (const e of events) {
    if (e.type === 'caida') calls.push({ key: ++callKey, names: [`c${e.points}`], team: e.team, points: e.points });
    if (e.type === 'missa') {
      const last = calls.at(-1);
      if (last) { last.names.push('missa'); last.points += 1; } else calls.push({ key: ++callKey, names: ['missa'], team: e.team, points: 1 });
    }
    if (e.type === 'lastCard') calls.push({ key: ++callKey, names: [e.reason === 'nothing' ? 'none' : e.reason], team: e.team, points: 5 });
    if (e.type === 'announcePoints') calls.push({ key: ++callKey, names: [tringa ? 'tringa' : 'ronda'], team: e.team, points: e.points });
  }
  return calls;
}

const fresh = (game: GameState, level: Level): View => ({ game, level, stage: null, calls: [], bubbles: [], hold: 0, motion: 'none' });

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
        wait = taken.length ? taken.length * TIME.gather + 330 : TIME.fly;
        step = () => {
          const { state, events } = play(game, stage.id);
          const calls = toCalls(events, game.combos);
          if (calls.length) playSound(calls.some((c) => c.points >= 5) ? 'big' : 'call');
          setView({ ...view, game: state, stage: null, calls, bubbles: [], hold: calls.length * TIME.call || (taken.length ? 260 : 0), motion: taken.length ? 'sweep' : 'none' });
        };
      }
    } else if (game.phase === 'deal') {
      wait = 420 + hold;
      step = () => {
        const { state, events } = deal(game);
        const bubbles = events.flatMap((e) => (e.type === 'announce' ? [{ seat: e.seat, kind: e.kind }] : []));
        const count = state.hands.flat().length;
        playSound('deal', count);
        setView({ ...view, game: state, calls: [], bubbles, hold: count * TIME.deal + 300 + (bubbles.length ? 900 : 0), motion: 'deal' });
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

  /** What a card of the player, or the card being played, would take. */
  const targets = (id: string | null): string[] => {
    const card = id && view ? view.game.hands.flat().find((c) => c.id === id) : null;
    return card && view ? pickup(view.game, card) : [];
  };

  return { view, start, resume, leave, goNextRound, playCard, targets };
}
