import { describe, expect, it } from 'vitest';
import { parchisFrom } from '../online/parchisView';
import type { Level } from './ai';
import {
  chooseParchis, cleanParchisConfig, GOAL, HOME, isSafe, LANE, moveParchis, newParchis, nextParchisRound, parchisAllowed, parchisOptions, square, squareNumber,
  type ParchisConfig, type ParchisState,
} from './parchis';

const config: ParchisConfig = { game: 'parchis', seats: 2, wins: 1 };
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
/** A die that shows these faces, one after the other. */
const dice = (...faces: number[]) => () => (faces.shift()! - 1) / 6 + 0.01;
function table(pieces: number[][], p: Partial<ParchisState> = {}, c: Partial<ParchisConfig> = {}): ParchisState {
  const s = newParchis({ ...config, seats: pieces.length as 2 | 3 | 4, ...c }, () => 0);
  return { ...s, pieces, ...p };
}
const roll = (s: ParchisState, ...faces: number[]) => moveParchis(s, s.turn, { t: 'roll' }, dice(...faces));
/** How far a piece of this colour must have gone to stand on this square. In a game of two, the other seat plays colour 2. */
const rel = (colour: number, sq: number) => (sq - square(colour, 0) + 68) % 68;

describe('parchis', () => {
  it('has 12 safe squares, among them every exit and the square before every lane', () => {
    const safe = Array.from({ length: 68 }, (_, i) => i).filter(isSafe);
    expect(safe).toHaveLength(12);
    for (const c of [0, 1, 2, 3]) { expect(isSafe(square(c, 0))).toBe(true); expect(isSafe(square(c, 63))).toBe(true); }
    expect(square(0, 63)).toBe((square(0, 0) + 63) % 68);
  });
  it('cleans what a stranger sends', () => {
    expect(cleanParchisConfig({ seats: 9, wins: 7, dice: 5 })).toEqual({ game: 'parchis', seats: 2, wins: 1, dice: 1 });
    expect(cleanParchisConfig({ seats: 4, wins: 3, dice: 2 })).toEqual({ game: 'parchis', seats: 4, wins: 3, dice: 2 });
  });
  it('a 5 brings a piece out, and must when it can', () => {
    let s = table([[HOME, HOME, HOME, 20], [HOME, HOME, HOME, HOME]]);
    s = roll(s, 5).state;
    expect(parchisOptions(s).map((o) => [o.piece, o.to])).toEqual([[0, 0]]);
    s = moveParchis(s, 0, { t: 'move', piece: 0 }).state;
    expect(s.pieces[0]).toEqual([0, HOME, HOME, 20]);
    expect(s.turn).toBe(1);
  });
  it('no move hands the die on; a 6 throws again, and counts 7 once every piece is out', () => {
    const stuck = roll(table([[HOME, HOME, HOME, HOME], [HOME, HOME, HOME, HOME]]), 3);
    expect(stuck.events.map((e) => e.type)).toEqual(['rolled', 'stuck']);
    expect([stuck.state.turn, stuck.state.dice]).toEqual([1, []]);
    let s = roll(table([[10, 20, 30, 40], [HOME, HOME, HOME, HOME]]), 6).state;
    expect(s.dice).toEqual([7]);
    s = moveParchis(s, 0, { t: 'move', piece: 0 }).state;
    expect([s.pieces[0][0], s.turn, s.dice]).toEqual([17, 0, []]);
    expect(roll(table([[HOME, 20, 30, 40], [HOME, HOME, HOME, HOME]]), 6).state.dice).toEqual([6]);
  });
  it('three 6s send the last piece home, unless it is in its lane', () => {
    let s = table([[10, 20, 30, 40], [HOME, HOME, HOME, HOME]]);
    s = moveParchis(roll(s, 6).state, 0, { t: 'move', piece: 1 }).state;
    s = moveParchis(roll(s, 6).state, 0, { t: 'move', piece: 1 }).state;
    const third = roll(s, 6);
    expect(third.events.at(-1)).toEqual({ type: 'burnt', seat: 0, piece: 1 });
    expect([third.state.pieces[0][1], third.state.turn]).toEqual([HOME, 1]);
    let safe = table([[10, 55, 30, 40], [HOME, HOME, HOME, HOME]]);
    safe = moveParchis(roll(safe, 6).state, 0, { t: 'move', piece: 1 }).state;
    safe = moveParchis(roll(safe, 6).state, 0, { t: 'move', piece: 0 }).state;
    expect(safe.pieces[0]).toEqual([17, 62, 30, 40]);
    safe = { ...safe, pieces: [[17, 66, 30, 40], safe.pieces[1]], last: 1 };
    expect(roll(safe, 6).state.pieces[0][1]).toBe(66);
  });
  it('takes a lone piece off a plain square and plays 20 more; a safe square is shared', () => {
    const at = 21, foe = rel(2, square(0, at + 4));
    let s = table([[at, HOME, HOME, HOME], [foe, HOME, HOME, HOME]]);
    expect(isSafe(square(0, at + 4))).toBe(false);
    const step = moveParchis(roll(s, 4).state, 0, { t: 'move', piece: 0 });
    expect(step.events.map((e) => e.type)).toEqual(['moved', 'taken']);
    s = step.state;
    expect([s.pieces[1][0], s.bonus, s.turn]).toEqual([HOME, 20, 0]);
    s = moveParchis(s, 0, { t: 'move', piece: 0 }).state;
    expect([s.pieces[0][0], s.bonus, s.turn]).toEqual([at + 24, 0, 1]);
    // On a safe square nobody is taken.
    const safeAt = 4, other = rel(2, square(0, safeAt + 3));
    expect(isSafe(square(0, safeAt + 3))).toBe(true);
    const shared = moveParchis(roll(table([[safeAt, HOME, HOME, HOME], [other, HOME, HOME, HOME]]), 3).state, 0, { t: 'move', piece: 0 }).state;
    expect([shared.pieces[1][0], shared.bonus]).toEqual([other, 0]);
  });
  it('two pieces make a wall that nobody passes, and a 6 must open it', () => {
    const wall = rel(0, square(2, 10));
    let s = table([[wall - 2, 50, HOME, HOME], [10, 10, HOME, HOME]]);
    s = roll(s, 4).state;
    expect(parchisOptions(s).map((o) => o.piece)).toEqual([1]);
    const mine = table([[HOME, HOME, HOME, HOME], [10, 10, 30, HOME]], { turn: 1 });
    const six = roll(mine, 6).state;
    expect(parchisOptions(six).map((o) => o.piece)).toEqual([0, 1]);
  });
  it('a piece out of home breaks a wall on its exit when there is another colour in it, never its own', () => {
    const exit = rel(2, square(0, 0));
    const foes = roll(table([[HOME, HOME, HOME, HOME], [exit, exit, HOME, HOME]]), 5).state;
    expect(parchisOptions(foes).map((o) => o.takes)).toEqual([{ seat: 1, piece: 1 }]);
    const own = roll(table([[HOME, 0, 0, 30], [HOME, HOME, HOME, HOME]]), 5).state;
    expect(parchisOptions(own).map((o) => [o.piece, o.to])).toEqual([[1, 5], [2, 5], [3, 35]]);
    const mixed = table([[HOME, 0, HOME, HOME], [exit, HOME, HOME, HOME]]);
    const out = moveParchis(roll(mixed, 5).state, 0, { t: 'move', piece: 0 });
    expect(out.events.map((e) => e.type)).toEqual(['moved', 'taken']);
    expect([out.state.pieces[1][0], out.state.bonus]).toEqual([HOME, 20]);
  });
  it('needs the exact number for the goal, which gives 10, and the last piece in wins', () => {
    let s = table([[68, GOAL, GOAL, 20], [HOME, HOME, HOME, HOME]]);
    s = roll(s, 5).state;
    expect(parchisOptions(s).map((o) => o.piece)).toEqual([3]);
    s = roll(table([[68, GOAL, GOAL, 20], [HOME, HOME, HOME, HOME]]), 3).state;
    const goal = moveParchis(s, 0, { t: 'move', piece: 0 });
    expect(goal.events.map((e) => e.type)).toEqual(['moved', 'goal']);
    expect([goal.state.bonus, goal.state.pieces[0][3]]).toEqual([10, 20]);
    const end = moveParchis(roll(table([[GOAL, GOAL, GOAL, 69], [HOME, HOME, HOME, HOME]]), 2).state, 0, { t: 'move', piece: 3 }).state;
    expect([end.phase, end.winner, end.wins]).toEqual(['over', 0, [1, 0]]);
  });
  it('a bonus nobody can play is lost', () => {
    const s = table([[67, GOAL, GOAL, GOAL - 3], [HOME, HOME, HOME, HOME]]);
    const goal = moveParchis(roll(s, 3).state, 0, { t: 'move', piece: 3 });
    expect(goal.events.map((e) => e.type)).toEqual(['moved', 'goal', 'lost']);
    expect([goal.state.bonus, goal.state.turn]).toEqual([0, 1]);
  });
  it('refuses moves out of turn and out of order', () => {
    const s = table([[10, HOME, HOME, HOME], [HOME, HOME, HOME, HOME]]);
    expect(parchisAllowed(s, 1, { t: 'roll' })).toBe(false);
    expect(parchisAllowed(s, 0, { t: 'move', piece: 0 })).toBe(false);
    expect(parchisAllowed(roll(s, 2).state, 0, { t: 'roll' })).toBe(false);
  });
  it('every chair sees itself first, with the same board', () => {
    const s = table([[10, HOME, HOME, HOME], [HOME, 5, HOME, HOME], [HOME, HOME, 2, HOME]], { turn: 2, wins: [0, 1, 0] });
    const v = parchisFrom(s, 2);
    expect(v.pieces[0]).toEqual(s.pieces[2]);
    expect(v.colours).toEqual([2, 0, 1]);
    expect([v.turn, v.wins]).toEqual([0, [0, 0, 1]]);
  });
  it('numbers the squares as a real board: yellow comes out on 5 and enters its lane after 68', () => {
    expect([squareNumber(square(0, 0)), squareNumber(square(0, 63)), squareNumber(square(1, 0)), squareNumber(square(2, 0)), squareNumber(square(3, 0))]).toEqual([5, 68, 22, 39, 56]);
    expect(new Set(Array.from({ length: 68 }, (_, i) => squareNumber(i))).size).toBe(68);
  });
  describe('with two dice', () => {
    const two = (pieces: number[][], p: Partial<ParchisState> = {}) => table(pieces, p, { dice: 2 });
    it('plays each die on its own, with any piece, in any order', () => {
      let s = roll(two([[10, 30, HOME, HOME], [HOME, HOME, HOME, HOME]]), 2, 4).state;
      expect(s.dice).toEqual([2, 4]);
      expect(parchisOptions(s).map((o) => [o.piece, o.die, o.to])).toEqual([[0, 0, 12], [1, 0, 32], [0, 1, 14], [1, 1, 34]]);
      s = moveParchis(s, 0, { t: 'move', piece: 1, die: 1 }).state;
      expect([s.pieces[0], s.dice, s.turn]).toEqual([[10, 34, HOME, HOME], [2], 0]);
      s = moveParchis(s, 0, { t: 'move', piece: 1, die: 0 }).state;
      expect([s.pieces[0], s.dice, s.turn]).toEqual([[10, 36, HOME, HOME], [], 1]);
    });
    it('a 5, or both dice adding up to 5, must bring a piece out', () => {
      const five = roll(two([[HOME, HOME, 20, HOME], [HOME, HOME, HOME, HOME]]), 3, 5).state;
      expect(parchisOptions(five).map((o) => [o.die, o.to])).toEqual([[1, 0]]);
      const sum = roll(two([[HOME, HOME, 20, HOME], [HOME, HOME, HOME, HOME]]), 1, 4).state;
      expect(parchisOptions(sum).map((o) => [o.die, o.to])).toEqual([[-1, 0]]);
      const out = moveParchis(sum, 0, { t: 'move', piece: 0, die: -1 }).state;
      expect([out.pieces[0][0], out.dice, out.turn]).toEqual([0, [], 1]);
    });
    it('a double plays again, must open a wall, and three in a row send the last piece home', () => {
      let s = roll(two([[10, 10, 40, HOME], [HOME, HOME, HOME, HOME]]), 3, 3).state;
      expect(new Set(parchisOptions(s).map((o) => o.piece))).toEqual(new Set([0, 1]));
      s = moveParchis(s, 0, { t: 'move', piece: 0, die: 0 }).state;
      s = moveParchis(s, 0, { t: 'move', piece: 2, die: 0 }).state;
      expect([s.turn, s.dice, s.again]).toEqual([0, [], 1]);
      s = moveParchis(roll(s, 2, 2).state, 0, { t: 'move', piece: 2, die: 0 }).state;
      s = moveParchis(s, 0, { t: 'move', piece: 2, die: 0 }).state;
      const third = roll(s, 4, 4);
      expect(third.events.at(-1)).toEqual({ type: 'burnt', seat: 0, piece: 2 });
      expect([third.state.pieces[0][2], third.state.turn]).toEqual([HOME, 1]);
    });
    it('a number nobody can use is lost, and the turn goes on', () => {
      const s = roll(two([[GOAL, GOAL, GOAL, 69], [HOME, HOME, HOME, HOME]]), 6, 1).state;
      expect(parchisOptions(s).map((o) => [o.die, o.to])).toEqual([[1, 70]]);
      const after = moveParchis(s, 0, { t: 'move', piece: 3, die: 1 }).state;
      expect([after.dice, after.turn]).toEqual([[], 1]);
    });
  });
  it('a thousand simulated games always end, by the rules, at every level', () => {
    const levels: Level[] = ['easy', 'normal', 'hard'];
    for (let m = 0; m < 150; m++) {
      const r = seeded(m + 1), seats = ([2, 3, 4] as const)[m % 3];
      let s = newParchis({ game: 'parchis', seats, wins: 1, dice: m % 2 ? 2 : 1 }, r), n = 0;
      while (s.phase === 'play') {
        const move = chooseParchis(s, levels[(s.turn + m) % 3], r);
        expect(parchisAllowed(s, s.turn, move)).toBe(true);
        s = moveParchis(s, s.turn, move, r).state;
        for (const list of s.pieces) for (const p of list) expect(p === HOME || (p >= 0 && p <= GOAL)).toBe(true);
        // Never more than two pieces on a square of the track.
        const count = new Map<number, number>();
        s.pieces.forEach((list, seat) => list.forEach((p) => { if (p >= 0 && p < LANE) { const q = square(s.colours[seat], p); count.set(q, (count.get(q) ?? 0) + 1); } }));
        expect(Math.max(0, ...count.values())).toBeLessThanOrEqual(2);
        expect(++n).toBeLessThan(6000);
      }
      expect(s.phase).toBe('over');
      expect(s.pieces[s.winner!].every((p) => p === GOAL)).toBe(true);
    }
  });
  it('a match of several games goes on to the next one', () => {
    const s = { ...table([[GOAL, GOAL, GOAL, 69], [HOME, HOME, HOME, HOME]], {}, { wins: 2 }) };
    const end = moveParchis(roll(s, 2).state, 0, { t: 'move', piece: 3 }).state;
    expect(end.phase).toBe('roundEnd');
    const next = nextParchisRound(end);
    expect([next.round, next.first, next.wins, next.pieces[0]]).toEqual([2, 1, [1, 0], [HOME, HOME, HOME, HOME]]);
  });
});
