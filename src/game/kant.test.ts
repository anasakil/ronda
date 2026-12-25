import { describe, expect, it } from 'vitest';
import { DECK } from './cards';
import { afterKant, dealKant, hasFour, kantDue, moveKant, newKant, nextKantRound, planKant, stepKant, wasSwept, type Autos, type KantState } from './kant';
import type { Level } from './ai';

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const four = (rank: number) => DECK.filter((c) => c.rank === rank);
const mixed = (skip: number) => ['coins-01', 'cups-02', 'swords-03', 'clubs-04'].map((id) => DECK.find((c) => c.id === id)!).map((c, i) => DECK.find((d) => d.suit === c.suit && d.rank === [1, 2, 3, 4][(i + skip) % 4])!);
function table(hands: KantState['hands'], over: Partial<KantState> = {}): KantState {
  return { config: { game: 'kant', seats: 4, target: 5 }, phase: 'play', round: 1, dealer: 0, hands, table: [], deck: [], bin: [], votes: [false, false, false, false], signs: ['wink', 'kiss'], known: [[], [], [], []], scores: [0, 0], result: null, winner: null, ...over };
}
const all = (s: KantState) => new Set([...s.hands.flat(), ...s.table, ...s.deck, ...s.bin].map((c) => c.id)).size;

describe('kant copy', () => {
  it('deals four each and four on the table, with no three alike', () => {
    for (let i = 0; i < 200; i++) {
      const s = dealKant(newKant({ game: 'kant', seats: 4, target: 5 }, rng(i + 1)));
      expect([...s.hands, s.table].map((h) => h.length)).toEqual([4, 4, 4, 4, 4]);
      for (const h of [...s.hands, s.table]) expect(Math.max(...h.map((c) => h.filter((x) => x.rank === c.rank).length))).toBeLessThan(3);
      expect(s.signs[0]).not.toBe(s.signs[1]);
    }
  });
  it('swaps one card for one, and the slower player gets nothing', () => {
    const s = dealKant(newKant({ game: 'kant', seats: 4, target: 5 }, rng(5)));
    const take = s.table[2].id, a = moveKant(s, 1, { t: 'swap', give: s.hands[1][0].id, take })!;
    expect([a.hands[1][0].id, a.table[2].id, all(a)]).toEqual([take, s.hands[1][0].id, 40]);
    expect(moveKant(a, 0, { t: 'swap', give: a.hands[0][0].id, take })).toBe(null);
    expect(moveKant(a, 0, { t: 'swap', give: a.hands[2][0].id, take: a.table[0].id })).toBe(null);
  });
  it('new cards come when all four agree', () => {
    let s = dealKant(newKant({ game: 'kant', seats: 4, target: 5 }, rng(6)));
    const before = s.table;
    for (const seat of [0, 1, 2]) s = moveKant(s, seat, { t: 'vote' })!;
    expect(s.table).toBe(before);
    s = moveKant(s, 3, { t: 'vote' })!;
    expect(s.table.some((c) => before.includes(c))).toBe(false);
    for (let i = 0; i < 20; i++) { s = moveKant(s, 0, { t: 'sweep' })!; expect([all(s), s.table.length]).toEqual([40, 4]); }
  });
  it('counts kant, copy, doubles and mistakes', () => {
    const say = (hands: KantState['hands'], seat: number, call: 'kant' | 'copy') => moveKant(table(hands), seat, { t: 'call', call })!;
    expect(say([mixed(0), mixed(1), four(7), mixed(2)], 0, 'kant').scores).toEqual([1, 0]);
    expect(say([four(6), mixed(1), four(7), mixed(2)], 0, 'kant').scores).toEqual([2, 0]);
    expect(say([four(6), mixed(1), mixed(0), mixed(2)], 0, 'kant').scores).toEqual([0, 1]); // own four is for the partner to call
    expect(say([mixed(0), mixed(1), four(7), mixed(2)], 1, 'copy').scores).toEqual([0, 1]);
    expect(say([four(5), mixed(1), four(7), mixed(2)], 1, 'copy').scores).toEqual([0, 2]);
    expect(say([mixed(0), mixed(1), mixed(3), mixed(2)], 1, 'copy').scores).toEqual([1, 0]);
    expect(moveKant(table([mixed(0), mixed(1), four(7), mixed(2)], { scores: [4, 4] }), 0, { t: 'call', call: 'kant' })!).toMatchObject({ phase: 'over', winner: 0 });
  });
  it('computers finish whole matches in a playable time', () => {
    const r = rng(21), rounds: Record<string, number[]> = {}, wins = [0, 0];
    let kant = 0, copy = 0, wrong = 0;
    const match = (autos: Autos) => {
      let now = 0, s = newKant({ game: 'kant', seats: 4, target: 5 }, r);
      while (s.phase !== 'over') {
        s = dealKant(s.phase === 'roundEnd' ? nextKantRound(s, r) : s);
        const start = now;
        let plan = planKant(now, autos, r);
        while (s.phase === 'play') {
          now = kantDue(plan, autos)!;
          const step = stepKant(s, plan, now, autos, r)!;
          plan = step.plan;
          const next = step.move && moveKant(s, step.seat, step.move, r);
          if (next && step.move) { plan = afterKant(plan, next, step.seat, step.move, now, autos, wasSwept(s, next, step.move), r); s = next; }
          expect(all(s)).toBe(40);
          if (now - start > 600_000) throw new Error('endless round');
        }
        (rounds[String(autos[0])] ??= []).push((now - start) / 1000);
        if (!s.result!.ok) wrong++; else if (s.result!.call === 'kant') kant++; else copy++;
        expect(s.result!.fours.every((i) => hasFour(s.hands[i]))).toBe(true);
      }
      return s.winner!;
    };
    for (const l of ['easy', 'normal', 'hard'] as Level[]) for (let i = 0; i < 40; i++) match([l, l, l, l]);
    for (let i = 0; i < 100; i++) wins[match(['hard', 'easy', 'hard', 'easy'])]++;
    console.log(Object.entries(rounds).map(([k, v]) => `${k} ${(v.reduce((a, b) => a + b) / v.length).toFixed(0)}s`).join(', '), { kant, copy, wrong }, 'hard/easy', wins);
    expect(wins[0]).toBeGreaterThan(75);
  });
});
