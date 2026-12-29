import { describe, expect, it } from 'vitest';
import type { Level } from './ai';
import { cardId, DECK, type Rank } from './cards';
import { chooseQuinze, cleanQuinzeConfig, dealQuinze, moveQuinze, newQuinze, nextQuinzeRound, quinzeAllowed, total, type QuinzeState } from './quinze';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const SUITS = ['coins', 'cups', 'swords', 'clubs'] as const;
/** Hands by rank, one suit per player; `next` is what the pack gives, in order. */
function table(hands: Rank[][], next: Rank[] = [], p: Partial<QuinzeState> = {}): QuinzeState {
  const held = hands.map((h, i) => h.map((r) => DECK.find((c) => c.id === cardId(SUITS[i], r))!));
  const used = new Set(held.flat().map((c) => c.id)), top = next.map((r) => { const c = DECK.find((x) => x.rank === r && !used.has(x.id))!; used.add(c.id); return c; });
  return { config: { game: 'quinze', seats: hands.length as 2 | 3 | 4, wins: 5 }, phase: 'play', round: 1, dealer: hands.length - 1, turn: 0, deck: [...DECK.filter((c) => !used.has(c.id)), ...top.reverse()], hands: held, done: hands.map(() => null), wins: hands.map(() => 0), best: [], winner: null, ...p };
}
const run = (s: QuinzeState, moves: string) => [...moves].reduce((x, m) => moveQuinze(x, x.turn, { t: m === 'd' ? 'draw' : 'stay' }).state, s);

describe('quinze', () => {
  it('counts the printed numbers', () => { expect(total(table([[7, 10, 12]]).hands[0])).toBe(29); });
  it('gives one card each, and never more than three', () => {
    const s = dealQuinze(newQuinze({ game: 'quinze', seats: 4, wins: 5 }, seeded(3)));
    expect(s.hands.map((h) => h.length)).toEqual([1, 1, 1, 1]);
    const t = run(table([[2], [3]], [3, 4]), 'dd');
    expect([t.hands[0].length, t.turn, t.done[0]]).toEqual([3, 1, 'stay']);
    expect(quinzeAllowed(t, 0, { t: 'draw' })).toBe(false);
  });
  it('gives the round to the closest to 15', () => {
    const s = run(table([[12], [10]], [3]), 'sds');
    expect([s.phase, s.best, s.wins]).toEqual(['roundEnd', [1], [0, 1]]);
  });
  it('gives 2 points for exactly 15, which ends the turn', () => {
    const s = run(table([[12], [10]], [3]), 'ds');
    expect([s.done[0], s.best, s.wins]).toEqual(['fifteen', [0], [2, 0]]);
  });
  it('puts out whoever passes 15, and nobody scores when all do', () => {
    const s = run(table([[12], [10], [4]], [7]), 'dss');
    expect([s.done[0], s.best]).toEqual(['out', [1]]);
    expect(run(table([[12], [10]], [7, 6]), 'dd').wins).toEqual([0, 0]);
  });
  it('shares a draw, and plays on when two reach the goal together', () => {
    const s = run(table([[12], [12]], [], { wins: [4, 4] }), 'ss');
    expect([s.best, s.wins, s.phase]).toEqual([[0, 1], [5, 5], 'roundEnd']);
    const w = run(table([[12], [11]], [], { wins: [4, 4] }), 'ss');
    expect([w.phase, w.winner]).toEqual(['over', 0]);
    expect(nextQuinzeRound(s).dealer).toBe(0);
  });
  it('cleans the settings a browser sends', () => { expect(cleanQuinzeConfig({ seats: 7, wins: 'x' })).toEqual({ game: 'quinze', seats: 2, wins: 5 }); });
  it('does not look at secret cards', () => {
    const a = table([[7], [2]]), b = { ...a, hands: [a.hands[0], [DECK.find((c) => c.id === cardId('cups', 12))!]] };
    for (let i = 1; i < 30; i++) expect(chooseQuinze(a, 'hard', seeded(i))).toEqual(chooseQuinze(b, 'hard', seeded(i)));
  });
  const match = (levels: Level[], rng: () => number) => {
    let s = newQuinze({ game: 'quinze', seats: levels.length as 2 | 3 | 4, wins: 5 }, rng), n = 0;
    while (s.phase !== 'over' && n++ < 5000) s = s.phase === 'deal' ? dealQuinze(s) : s.phase === 'roundEnd' ? nextQuinzeRound(s, rng) : moveQuinze(s, s.turn, chooseQuinze(s, levels[s.turn], rng)).state;
    return s;
  };
  it('always finishes a match', () => { for (let i = 1; i <= 40; i++) expect(match((['normal', 'easy', 'normal', 'easy'] as Level[]).slice(0, 2 + (i % 3)), seeded(i * 91)).phase).toBe('over'); });
  it('is stronger at the hard level', () => {
    let won = 0;
    for (let i = 1; i <= 300; i++) won += match(['hard', 'easy'], seeded(i * 131)).winner === 0 ? 1 : 0;
    expect(won).toBeGreaterThan(165);
  });
});
