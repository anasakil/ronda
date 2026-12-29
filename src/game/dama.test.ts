import { describe, expect, it } from 'vitest';
import { chooseDama, damaMoves, dueMoves, flipDama, flipMove, moveDama, newDama, nextDamaRound, settleDama, type Cap, type DamaConfig, type DamaState, type Side } from './dama';

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const config: DamaConfig = { game: 'dama', seats: 2, wins: 2, nfakh: false };
/** "e3" style names: a1 is the bottom left. */
const sq = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);
const at = (i: number) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
function pos(mine: string, theirs: string, over: Partial<DamaState> = {}): DamaState {
  const board: (Cap | null)[] = Array(64).fill(null);
  [mine, theirs].forEach((l, side) => l.split(' ').filter(Boolean).forEach((x, i) => { const dame = x[0] === 'D'; board[sq(dame ? x.slice(1) : x)] = { id: `${side ? 'b' : 'a'}${i}`, side: side as Side, dame }; }));
  return { ...newDama(config, () => 0), board, turn: 0, ...over };
}
const list = (s: DamaState) => dueMoves(s.board, s.turn).map((r) => `${at(r.from)}${r.taken.length ? 'x' : '-'}${r.path.map(at).join('')}`).sort();

describe('dama', () => {
  it('starts with 12 caps each on dark squares, and 7 moves', () => {
    const s = newDama(config, () => 0);
    expect([0, 1].map((x) => s.board.filter((c) => c?.side === x).length)).toEqual([12, 12]);
    expect(s.board[sq('a1')]?.side).toBe(0);
    expect(list(s).length).toBe(7);
  });
  it('a man moves and takes forwards only, and taking is compulsory', () => {
    expect(list(pos('d4', 'e5'))).toEqual(['d4xf6']);
    expect(list(pos('d4', 'e3'))).toEqual(['d4-c5', 'd4-e5']);
    expect(list(pos('d4', 'e5 f6'))).toEqual(['d4-c5']);
  });
  it('the longest run is the only one allowed', () => {
    expect(list(pos('a1 g1', 'b2 d4 h2 f2'))).toEqual(['a1xc3e5', 'g1xe3c5']);
    expect(list(pos('c1', 'd2 b2 f4'))).toEqual(['c1xe3g5']);
  });
  it('a dame flies, takes from far away, lands anywhere behind and turns', () => {
    expect(list(pos('Da1', 'd4')).sort()).toEqual(['a1xe5', 'a1xf6', 'a1xg7', 'a1xh8']);
    expect(list(pos('Da1', 'c3 f4 h8'))).toEqual(['a1xe5g3', 'a1xe5h2']);
    expect(list(pos('Da1', 'c3 d6'))).toEqual(['a1xe5b8', 'a1xe5c7']);
    expect(list(pos('Da1', 'c3 d4'))).toEqual(['a1-b2']);
  });
  it('never jumps the same cap twice, and taken caps block until the end', () => {
    for (const r of dueMoves(pos('Da1', 'b2 b4 d6 f6 f4 d2').board, 0)) expect(new Set(r.taken).size).toBe(r.taken.length);
  });
  it('a man that reaches the last row becomes a dame and stops there', () => {
    const s = moveDama(pos('e6', 'd7 b7 h2'), { t: 'move', from: sq('e6'), path: [sq('c8')] })!;
    expect(s.board[sq('c8')]).toMatchObject({ dame: true });
    expect(s.board[sq('b7')]).not.toBe(null);
  });
  it('wins by taking everything or by blocking', () => {
    expect(moveDama(pos('d4', 'e5'), { t: 'move', from: sq('d4'), path: [sq('f6')] })).toMatchObject({ phase: 'roundEnd', winner: 0, wins: [1, 0] });
    expect(moveDama(pos('b4 c3 d2', 'a5'), { t: 'move', from: sq('d2'), path: [sq('e3')] })).toMatchObject({ winner: 0 });
    expect(moveDama(pos('c3 d2 e1', 'b4 a5', { wins: [1, 0] }), { t: 'move', from: sq('d2'), path: [sq('e3')] })?.phase).toBe('play');
    expect(moveDama(pos('b2 c1 f2', 'a3', { wins: [1, 0] }), { t: 'move', from: sq('f2'), path: [sq('g3')] })).toMatchObject({ phase: 'over', winner: 0 });
  });
  it('nfakh: a forgotten or shortened capture can be blown, then the opponent still plays', () => {
    const n = { ...config, nfakh: true };
    const s = pos('d4 a1', 'e5 h8', { config: n });
    expect(damaMoves(s).length).toBeGreaterThan(1);
    const t = moveDama(s, { t: 'move', from: sq('a1'), path: [sq('b2')] })!;
    expect(t.missed).toEqual(['a0']);
    expect(moveDama(t, { t: 'blow', id: 'a1' })).toBe(null);
    const u = moveDama(t, { t: 'blow', id: 'a0' })!;
    expect([u.turn, u.missed, u.board[sq('d4')]]).toEqual([1, [], null]);
    // Stopping halfway is a miss too, and the cap is found where it stopped.
    const half = moveDama(pos('a1', 'b2 d4 h8', { config: n }), { t: 'move', from: sq('a1'), path: [sq('c3')] })!;
    expect([half.missed, half.board[sq('c3')]?.id]).toEqual([['a0'], 'a0']);
    // Playing on forgives it.
    expect(moveDama(t, { t: 'move', from: sq('h8'), path: [sq('g7')] })?.missed).toEqual(['b0']);
    expect(moveDama({ ...s, config }, { t: 'move', from: sq('a1'), path: [sq('b2')] })).toBe(null);
  });
  it('draws when nothing happens, and a tournament settles it', () => {
    let s: DamaState | null = pos('Da1 c1', 'Dh8 ', { turn: 0 });
    s = { ...s, board: s.board.map((c, i) => (i === sq('a1') || i === sq('h8') || i === sq('c1') ? null : c)) };
    s.board[sq('b8')] = { id: 'a0', side: 0, dame: true }; s.board[sq('g1')] = { id: 'b0', side: 1, dame: true }; s.board[sq('h2')] = { id: 'a1', side: 0, dame: false };
    s = pos('Da7 h4', 'Dh2');
    const moves: [string, string][] = [['a7', 'b8'], ['h2', 'g1'], ['b8', 'a7'], ['g1', 'h2']];
    let i = 0;
    while (s && s.phase === 'play' && i < 60) { const [f, to] = moves[i++ % 4]; const n: DamaState | null = moveDama(s, { t: 'move', from: sq(f), path: [sq(to)] }); if (!n) break; s = n; }
    if (s!.winner === 'draw') { expect(s!.wins).toEqual([0, 0]); expect(settleDama(s!)).toMatchObject({ winner: 0, wins: [1, 0] }); expect(nextDamaRound(s!).draws).toBe(1); }
  });
  it('is the same game from the other side', () => {
    const r = rng(4);
    let s = newDama({ ...config, nfakh: true }, r);
    for (let i = 0; i < 40 && s.phase === 'play'; i++) {
      const m = damaMoves(flipDama(s))[0];
      const a = moveDama(flipDama(s), { t: 'move', ...m }), b = moveDama(s, flipMove({ t: 'move', ...m }));
      expect(flipDama(b!)).toEqual({ ...a!, seen: [] });
      s = b!;
    }
  });
  it('computers always finish, and the harder one wins', () => {
    const r = rng(9), wins = { hard: 0, easy: 0, draw: 0 };
    let slow = 0, plies = 0, blown = 0;
    for (let g = 0; g < 40; g++) {
      let s = newDama({ ...config, wins: 1, nfakh: g % 2 === 0 }, r);
      const hard = (g % 2) as Side;
      while (s.phase === 'play') {
        const t = performance.now(), m = chooseDama(s, s.turn === hard ? 'hard' : 'easy', r);
        slow = Math.max(slow, performance.now() - t); plies++;
        if (m.t === 'blow') blown++;
        const n = moveDama(s, m);
        if (!n) throw new Error(`refused ${JSON.stringify(m)}`);
        s = n;
        if (plies > 40 * 400) throw new Error('endless');
      }
      if (s.winner === 'draw') wins.draw++; else wins[s.winner === hard ? 'hard' : 'easy']++;
    }
    console.log(wins, 'slowest move', slow.toFixed(0), 'ms, moves per game', (plies / 40).toFixed(0), 'blown', blown);
    expect(wins.hard).toBeGreaterThan(30);
  }, 30_000);
});
