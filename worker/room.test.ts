import { describe, expect, it } from 'vitest';
import { DECK } from '../src/game/cards';
import type { ToClient } from '../src/online/protocol';
import { fill, reveal } from '../src/online/view';
import { allowed, fits, isHez, type HezState } from '../src/game/hez';
import { fillHez, prepareHez } from '../src/online/hezView';
import type { GameState } from '../src/game/engine';
import { LIMIT, Room } from './room';

function table(seats: 2 | 4, humans: number) {
  let now = 1000;
  const on = new Set<string>();
  const inbox: Record<string, ToClient[]> = {};
  const room = new Room(Room.create('ABCDE', { seats, target: 21, lastCard: true, firstFour: true }, 'normal', now), (t, m) => (inbox[t] ??= []).push(structuredClone(m)), (t) => on.has(t));
  const names = ['a', 'b', 'c', 'd'].slice(0, humans);
  for (const t of names) { on.add(t); room.hello(t, `Nom ${t}`, 1, now); }
  return {
    room, on, inbox, names,
    get now() { return now; },
    wait(ms: number) { const end = now + ms; while (room.s.due && room.s.due.at <= end) { now = room.s.due.at; if (!room.tick(now)) return false; } now = end; return true; },
  };
}

describe('room', () => {
  it('plays a whole match, never sends a hidden card, and every screen stays consistent', () => {
    for (const [seats, humans] of [[2, 2], [4, 3]] as const) {
      const T = table(seats, humans);
      T.room.message('b', { t: 'start' }, T.now);
      expect(T.room.s.game).toBe(null); // only the host starts
      T.room.message('a', { t: 'start' }, T.now);
      const screens: Record<string, GameState | null> = {};
      for (let i = 0; i < 4000 && T.room.s.game!.phase !== 'over'; i++) {
        const g = T.room.s.game as GameState;
        const who = T.room.s.chairs[g.turn].token;
        if (g.phase === 'play' && who) T.room.message(who, { t: 'play', id: g.hands[g.turn][0].id }, T.now);
        else if (g.phase === 'roundEnd') T.names.forEach((n) => T.room.message(n, { t: 'ready' }, T.now));
        else T.wait(Math.max(0, T.room.s.due!.at - T.now));
        for (const n of T.names) for (const m of T.inbox[n].splice(0)) {
          if (!('game' in m) || !m.game || isHez(m.game)) continue;
          const seat = T.room.s.chairs.findIndex((c) => c.token === n);
          expect(m.game.deck.every((c) => c.id === '?')).toBe(true);
          expect(m.game.hands.slice(1).flat().every((c) => c.id === '?')).toBe(true);
          expect(m.game.hands[0].every((c) => c.id !== '?')).toBe(true);
          let prev = screens[n] ?? null;
          if (m.t === 'play' && prev) { prev = reveal(prev, m.seat, m.id); expect(prev.hands[m.seat].some((c) => c.id === m.id)).toBe(true); }
          const full = fill(m.game, prev);
          const ids = [...full.deck, ...full.hands.flat(), ...full.table.map((x) => x.card), ...full.piles.flat()].map((c) => c.id);
          expect(new Set(ids).size).toBe(DECK.length);
          expect(m.game.scores[0]).toBe((T.room.s.game as GameState).scores[seat % 2]);
          screens[n] = full;
        }
      }
      expect(T.room.s.game!.phase).toBe('over');
    }
  });
  it('refuses a move out of turn or a card the player does not hold', () => {
    const T = table(2, 2);
    T.room.message('a', { t: 'start' }, T.now);
    T.wait(1500);
    const g = T.room.s.game as GameState;
    expect(g.phase).toBe('play');
    const [cur, other] = g.turn === 0 ? ['a', 'b'] : ['b', 'a'];
    T.room.message(other, { t: 'play', id: g.hands[1 - g.turn][0].id }, T.now);
    T.room.message(cur, { t: 'play', id: g.hands[1 - g.turn][0].id }, T.now);
    expect(T.room.s.game).toBe(g);
    expect(T.inbox[cur].at(-1)!.t).toBe('sync');
  });
  it('plays for a slow or absent player, and gives the chair back', () => {
    const T = table(2, 2);
    T.room.message('a', { t: 'start' }, T.now);
    T.wait(1500);
    const turn = T.room.s.game!.turn;
    T.wait(LIMIT.turn + 5000);
    expect(T.room.s.game!.turn).not.toBe(turn);
    const gone = T.room.s.chairs[T.room.s.game!.turn].token!;
    T.on.delete(gone); T.room.gone(gone, T.now);
    expect(T.room.s.due!.at - T.now).toBe(LIMIT.away);
    T.on.add(gone); T.room.hello(gone, 'Retour', 99, T.now);
    expect(T.room.s.due!.at - T.now).toBeGreaterThan(LIMIT.away);
    expect(T.room.s.chairs.map((c) => c.name)).toContain('Retour');
  });
  it('is full after the last chair, moves chairs, passes the host on, and closes when empty', () => {
    const T = table(4, 2);
    T.room.message('b', { t: 'sit', at: 2 }, T.now);
    expect(T.room.s.chairs.map((c) => c.token)).toEqual(['a', null, 'b', null]);
    T.room.message('b', { t: 'sit', at: 0 }, T.now);
    expect(T.room.s.chairs[0].token).toBe('a');
    T.room.message('a', { t: 'leave' }, T.now);
    expect(T.room.s.host).toBe('b');
    const F = table(2, 2);
    F.on.add('x');
    expect(F.room.hello('x', 'X', 0, F.now)).toBe(false);
    F.on.clear(); F.room.gone('a', F.now);
    expect(F.wait(LIMIT.empty + 1)).toBe(false);
  });
});

describe('hez 2 room', () => {
  it('plays whole matches online without leaking a card, and every screen stays consistent', () => {
    for (const [seats, humans] of [[2, 2], [3, 2], [4, 3]] as const) {
      let now = 1000;
      const on = new Set<string>(), inbox: Record<string, ToClient[]> = {};
      const room = new Room(Room.create('HEZZZ', { game: 'hez', seats, hand: 5, wins: 3, joker: false }, 'hard', now), (t, m) => (inbox[t] ??= []).push(structuredClone(m)), (t) => on.has(t));
      const names = ['a', 'b', 'c'].slice(0, humans);
      for (const n of names) { on.add(n); room.hello(n, n, 0, now); }
      room.message('a', { t: 'start' }, now);
      const screens: Record<string, HezState> = {};
      const game = () => room.s.game as HezState;
      for (let i = 0; i < 6000 && game().phase !== 'over'; i++) {
        const g = game(), who = room.s.chairs[g.turn].token;
        if (g.phase === 'play' && who) {
          const other = names.find((n) => n !== who)!;
          room.message(other, { t: 'draw' }, now); // not their turn
          const bad = g.hands[g.turn].find((c) => !fits(g, c));
          if (bad) room.message(who, { t: 'play', id: bad.id, suit: 'cups' }, now); // does not fit
          expect(room.s.game).toBe(g);
          const c = g.hands[g.turn].find((x) => fits(g, x));
          if (c?.rank === 7 && g.hands[g.turn].length > 1) expect(allowed(g, { t: 'play', id: c.id })).toBe(false); // must name a suit
          room.message(who, c ? { t: 'play', id: c.id, suit: 'cups' } : { t: 'draw' }, now);
        } else if (g.phase === 'roundEnd') names.forEach((n) => room.message(n, { t: 'ready' }, now));
        else { now = room.s.due!.at; room.tick(now); }
        for (const n of names) for (const m of inbox[n].splice(0)) {
          if (!('game' in m) || !m.game || m.t === 'sync') continue;
          const v = m.game as HezState;
          expect([...v.deck, ...v.hands.slice(1).flat()].every((c) => c.id === '?')).toBe(true);
          let prev: HezState | null = screens[n] ?? null;
          if (m.t === 'hez' && m.move && prev) prev = prepareHez(prev, v, m.seat, m.move);
          const full = fillHez(v, m.t === 'round' ? null : prev);
          const ids = [...full.deck, ...full.hands.flat(), ...full.pile].map((c) => c.id);
          expect([ids.length, new Set(ids).size, ids.includes('?')]).toEqual([40, 40, false]);
          // A drawn card comes from the top of the pack, unless the pile was just shuffled.
          if (m.t === 'hez' && m.move?.t === 'draw' && prev && prev.pile.length === full.pile.length) {
            const had = new Set(prev.hands[m.seat].map((c) => c.id)), drawn = full.hands[m.seat].filter((c) => !had.has(c.id)).map((c) => c.id);
            expect([...drawn].sort()).toEqual(prev.deck.slice(prev.deck.length - drawn.length).map((c) => c.id).sort());
          }
          screens[n] = full;
        }
      }
      expect(game().phase).toBe('over');
      expect(Math.max(...game().wins)).toBe(3);
    }
  });
});
