import type { GameEvent, GameState, Team } from './engine';

/** Animation times in ms. The online server uses them too, so turns wait for what players see. */
export const TIME = { deal: 75, fly: 400, gather: 90, sweep: 28, call: 1450 };

export type CallName = 'ronda' | 'tringa' | 'missa' | 'c1' | 'c5' | 'c10' | 'king' | 'ace' | 'none';
export interface Call { key: number; names: CallName[]; team: Team; points: number }
let callKey = 0;

/** Groups the events of one move into what is announced on the table. */
export function toCalls(events: GameEvent[], combos: GameState['combos']): Call[] {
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

export const gatherTime = (taken: number) => (taken ? TIME.fly + taken * TIME.gather + 330 : TIME.fly);
export const afterPlay = (calls: number, taken: number) => calls * TIME.call || (taken ? 260 : 0);
export const dealTime = (cards: number, announced: boolean) => cards * TIME.deal + 300 + (announced ? 900 : 0);
