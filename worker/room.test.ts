import { describe, expect, it } from 'vitest';
import { DECK } from '../src/game/cards';
import type { ToClient } from '../src/online/protocol';
import { fill, reveal } from '../src/online/view';
import { allowed, fits, isHez, type HezState } from '../src/game/hez';
import { dealKant, isKant, newKant, SIGNS, type KantMove, type KantState } from '../src/game/kant';
import { fillKant, kantFrom, prepareKant } from '../src/online/kantView';
import { fillHez, prepareHez } from '../src/online/hezView';
import type { GameState } from '../src/game/engine';
import { chooseDama, isDama, moveDama, type DamaState } from '../src/game/dama';
import type { AnyConfig, AnyGame } from '../src/online/protocol';
import { botola, CUP_MAX, myMatch, places, playoff, reachable, standings, type FromCup } from '../src/online/cup';
import { isWahda, wahdaFits, type WahdaMove, type WahdaState } from '../src/game/wahda';
import { fillWahda, prepareWahda } from '../src/online/wahdaView';
import { GOAL, isParchis, parchisOptions, type ParchisMove, type ParchisState } from '../src/game/parchis';
import { captures, isKanza, type KanzaState } from '../src/game/kanza';
import { fillKanza, prepareKanza } from '../src/online/kanzaView';
import { CupRoom } from './cup';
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
          if (!('game' in m) || !m.game || isHez(m.game) || isKant(m.game) || isDama(m.game) || isWahda(m.game) || isParchis(m.game) || isKanza(m.game)) continue;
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
    const turn = (T.room.s.game as GameState).turn;
    T.wait(LIMIT.turn + 5000);
    expect((T.room.s.game as GameState).turn).not.toBe(turn);
    const gone = T.room.s.chairs[(T.room.s.game as GameState).turn].token!;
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
    expect(F.room.hello('x', 'X', 0, F.now)).toBe(true); // everybody else may watch
    F.on.clear(); F.room.gone('x', F.now); F.room.gone('a', F.now);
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

describe('wa7da room', () => {
  const open = (seats: 2 | 3 | 4, names: string[], wins: 1 | 3 = 3) => {
    const T = { now: 1000, inbox: {} as Record<string, ToClient[]>, room: null as unknown as Room };
    T.room = new Room(Room.create('WAHDA', { game: 'wahda', seats, hand: 7, wins, stack: seats !== 2 }, 'hard', T.now), (t, m) => (T.inbox[t] ??= []).push(structuredClone(m)), () => true);
    names.forEach((n, i) => T.room.hello(n, n, i, T.now));
    T.room.message('a', { t: 'start' }, T.now);
    return T;
  };
  const move = (T: ReturnType<typeof open>, who: string, m: WahdaMove) => T.room.message(who, { t: 'wahda', move: m }, T.now);
  it('plays whole matches online without leaking a card, and every screen stays consistent', () => {
    let caught = 0;
    for (const [seats, names] of [[2, ['a', 'b']], [3, ['a', 'b']], [4, ['a', 'b', 'c', 'd']]] as [2 | 3 | 4, string[]][]) {
      const T = open(seats, names), screens: Record<string, WahdaState | null> = {};
      for (let i = 0; i < 6000 && T.room.s.game!.phase !== 'over'; i++) {
        const g = T.room.s.game as WahdaState, who = T.room.s.chairs[g.turn].token;
        if (g.phase === 'play' && g.silent !== null && i % 3) { const other = names.find((n) => T.room.s.chairs.findIndex((c) => c.token === n) !== g.silent)!; move(T, other, { t: 'catch' }); caught++; }
        else if (g.phase === 'play' && who) {
          const c = g.hands[g.turn].find((x) => wahdaFits(g, x));
          move(T, who, c ? { t: 'play', id: c.id, colour: 'green', say: i % 2 === 0 } : { t: g.drawn ? 'pass' : 'draw' });
        } else if (g.phase === 'roundEnd') names.forEach((n) => T.room.message(n, { t: 'ready' }, T.now));
        else { T.now = Math.max(T.now, T.room.s.due!.at); T.room.tick(T.now); }
        for (const n of names) for (const m of T.inbox[n].splice(0)) {
          if (!('game' in m) || !m.game || !isWahda(m.game)) continue;
          expect(m.game.deck.every((c) => c.id === '?')).toBe(true);
          expect(m.game.hands.slice(1).flat().every((c) => c.id === '?')).toBe(true);
          if (m.game.turn !== 0) expect(m.game.drawn ?? '?').toBe('?');
          let prev = screens[n] ?? null;
          if (m.t === 'wahda' && m.move && prev) prev = prepareWahda(prev, m.game, m.seat, m.move);
          if (m.t === 'wahda' && m.move?.t === 'play' && prev) { const id = m.move.id; expect([...prev.hands[m.seat], ...prev.pile].some((c) => c.id === id)).toBe(true); }
          const full = fillWahda(m.game, prev);
          expect(new Set([...full.deck, ...full.hands.flat(), ...full.pile].map((c) => c.id)).size).toBe(108);
          screens[n] = full;
        }
      }
      expect(T.room.s.game!.phase).toBe('over');
    }
    // Random cards: one short match may hold no forgotten word, all three together do.
    expect(caught).toBeGreaterThan(0);
  });
  it('refuses a move out of turn, and quietly drops a late catch', () => {
    const T = open(2, ['a', 'b']);
    while (T.room.s.game!.phase !== 'play') { T.now = T.room.s.due!.at; T.room.tick(T.now); }
    const g = T.room.s.game as WahdaState, other = g.turn ? 'a' : 'b';
    T.inbox[other] = [];
    move(T, other, { t: 'catch' });
    expect(T.inbox[other]).toHaveLength(0);
    move(T, other, { t: 'draw' });
    expect(T.room.s.game).toBe(g);
    expect(T.inbox[other].at(-1)!.t).toBe('sync');
  });
});
describe('kant copy room', () => {
  it('plays real-time matches without leaking hands or signs, and every screen stays consistent', () => {
    for (const humans of [1, 3, 4]) {
      let now = 1000, seed = humans;
      const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
      const on = new Set<string>(), inbox: Record<string, ToClient[]> = {};
      const room = new Room(Room.create('KANTT', { game: 'kant', seats: 4, target: 3 }, 'hard', now), (t, m) => (inbox[t] ??= []).push(structuredClone(m)), (t) => on.has(t), rng);
      const names = ['a', 'b', 'c', 'd'].slice(0, humans);
      for (const n of names) { on.add(n); room.hello(n, n, 0, now); }
      room.message('a', { t: 'start' }, now);
      const screens: Record<string, KantState> = {};
      const game = () => room.s.game as KantState;
      for (let i = 0; i < 20000 && game().phase !== 'over'; i++) {
        const g = game();
        if (g.phase === 'roundEnd') names.forEach((n) => room.message(n, { t: 'ready' }, now));
        else if (g.phase === 'play' && rng() < 0.6) {
          const seat = Math.floor(rng() * humans), h = g.hands[seat], pair = h.find((c) => g.table.some((x) => x.rank === c.rank));
          const has = (k: number) => new Set(g.hands[k].map((c) => c.rank)).size === 1;
          const move: KantMove = has((seat + 2) % 4) ? { t: 'call', call: 'kant' } : has(seat) ? { t: 'sign', sign: SIGNS[Math.floor(rng() * 6)] }
            : pair ? { t: 'swap', give: h.find((c) => c.rank !== pair.rank)!.id, take: g.table.find((x) => x.rank === pair.rank)!.id } : { t: 'vote' };
          now += 200; if (room.s.due && room.s.due.at < now) room.tick(now); else room.message(names[seat], { t: 'kant', move }, now);
        } else { now = Math.max(now, room.s.due!.at); room.tick(now); }
        for (const n of names) for (const m of inbox[n].splice(0)) {
          if (!('game' in m) || !m.game || !isKant(m.game)) continue;
          const v = m.game, open = v.phase === 'roundEnd' || v.phase === 'over';
          expect(v.known.flat().length + v.deck.filter((c) => c.id !== '?').length + v.bin.filter((c) => c.id !== '?').length).toBe(0);
          if (!open) { expect(v.hands.slice(1).flat().every((c) => c.id === '?')).toBe(true); expect(v.signs[1]).toBe(null); expect(v.signs[0]).not.toBe(null); }
          const old = screens[n] ?? null;
          const m2 = m.t === 'kant' ? m : null;
          const ready = old && m2 ? prepareKant(old, v, m2.seat, m2.move) : m.t === 'round' ? null : old;
          const full = fillKant(v, ready, m2?.seat, m2?.move);
          const ids = [...full.deck, ...full.bin, ...full.table, ...full.hands.flat()].map((c) => c.id);
          expect([ids.length, new Set(ids).size, ids.includes('?')]).toEqual([40, 40, false]);
          // What the screen shows moving is exactly one card in and one card out.
          if (m2?.move?.t === 'swap' && ready) {
            const { give, take } = m2.move;
            expect(full.hands[m2.seat].map((c) => c.id)).toEqual(ready.hands[m2.seat].map((c) => (c.id === give ? take : c.id)));
          }
          if (m2?.move && m2.move.t !== 'swap' && old && ready) for (const k of [1, 2, 3]) if (!open) expect(full.hands[k].map((c) => c.id)).toEqual(ready.hands[k].map((c) => c.id));
          screens[n] = full;
        }
      }
      expect(game().phase).toBe('over');
      expect(Math.max(...game().scores)).toBeGreaterThanOrEqual(3);
    }
  });
  it('hides the other team, then shows it when the round is over', () => {
    const s = dealKant(newKant({ game: 'kant', seats: 4, target: 3 }));
    expect(kantFrom(s, 1).signs).toEqual([s.signs[1], null]);
    expect(kantFrom({ ...s, phase: 'roundEnd' }, 1).hands[1]).toEqual(s.hands[2]);
  });
});

/** A table of any game with the clock in hand. */
function anyTable(config: AnyConfig, cup?: { code: string; players: { token: string; name: string; face: number }[] }) {
  let now = 1000;
  const on = new Set<string>(), inbox: Record<string, ToClient[]> = {};
  const room = new Room(Room.create('ABCDE', config, 'normal', now, cup), (t, m) => (inbox[t] ??= []).push(structuredClone(m)), (t) => on.has(t));
  return {
    room, on, inbox, get now() { return now; },
    join(t: string, watch = false) { on.add(t); return room.hello(t, `Nom ${t}`, 1, now, watch); },
    step() { const at = room.s.due!.at; now = Math.max(now, at); return room.tick(now); },
    wait(ms: number) { const end = now + ms; while (room.s.due && room.s.due.at <= end) { now = Math.max(now, room.s.due.at); if (!room.tick(now)) return false; } now = end; return true; },
  };
}

describe('dama online', () => {
  it('both players see the same match from their own side, and wrong moves are refused', () => {
    const T = anyTable({ game: 'dama', seats: 2, wins: 1, nfakh: true });
    T.join('a'); T.join('b');
    T.room.message('a', { t: 'start' }, T.now);
    const screens: Record<string, DamaState> = {};
    const read = () => { for (const n of ['a', 'b']) for (const m of T.inbox[n].splice(0)) {
      if (!('game' in m) || !m.game || !isDama(m.game)) continue;
      if (m.t === 'dama' && screens[n]) expect({ ...moveDama(screens[n], m.move)!, seen: [], quiet: 0 }).toEqual({ ...m.game, seen: [], quiet: 0 });
      screens[n] = m.game;
    } };
    read();
    for (let i = 0; i < 500 && T.room.s.game!.phase === 'play'; i++) {
      const g = T.room.s.game as DamaState, who = ['a', 'b'][g.turn], other = ['b', 'a'][g.turn];
      const wrong = T.room.s.game;
      T.room.message(other, { t: 'dama', move: { t: 'move', from: 0, path: [9] } }, T.now);
      T.room.message(who, { t: 'dama', move: { t: 'move', from: 40, path: 'x' as unknown as number[] } }, T.now);
      expect(T.room.s.game).toBe(wrong);
      T.room.message(who, { t: 'dama', move: chooseDama(screens[who], i % 2 ? 'normal' : 'easy') }, T.now);
      expect(T.room.s.game).not.toBe(wrong);
      read();
    }
    expect(T.room.s.game!.phase).not.toBe('play');
  });
  it('the computer plays for somebody who is slow', () => {
    const T = anyTable({ game: 'dama', seats: 2, wins: 1, nfakh: false });
    T.join('a'); T.join('b'); T.room.message('a', { t: 'start' }, T.now);
    const { turn } = T.room.s.game as DamaState;
    T.wait(LIMIT.think + 2000);
    expect((T.room.s.game as DamaState).turn).toBe(1 - turn);
  });
});

describe('visitors', () => {
  const games: AnyConfig[] = [{ seats: 2, target: 21, lastCard: true, firstFour: true }, { seats: 4, target: 21, lastCard: true, firstFour: true }, { game: 'hez', seats: 3, hand: 5, wins: 1, joker: false }, { game: 'wahda', seats: 3, hand: 7, wins: 1, stack: true }, { game: 'kanza', seats: 4, pairs: true, target: 0 }, { game: 'kant', seats: 4, target: 3 }, { game: 'dama', seats: 2, wins: 1, nfakh: true }];
  it('see every match without a single hidden card, and cannot touch it', () => {
    for (const config of games) {
      const T = anyTable(config);
      const names = ['a', 'b', 'c', 'd'].slice(0, config.seats);
      names.forEach((n) => T.join(n));
      expect(T.join('v')).toBe(true); // full: a place on the bench
      expect(T.join('w', true)).toBe(true);
      T.inbox.v.length = 0;
      T.room.message('a', { t: 'start' }, T.now);
      names.slice(1).forEach((n) => { T.on.delete(n); T.room.gone(n, T.now); }); // the computer plays for them
      let seen = 0, screen: AnyGame | null = null;
      for (let i = 0; i < 4000 && T.room.s.game!.phase !== 'over'; i++) {
        const was = T.room.s.game;
        T.room.message('v', { t: 'play', id: 'coins-01' }, T.now);
        T.room.message('v', { t: 'draw' }, T.now);
        T.room.message('v', { t: 'kant', move: { t: 'vote' } }, T.now);
        T.room.message('v', { t: 'ready' }, T.now); T.room.message('v', { t: 'leave' }, T.now); T.room.message('v', { t: 'say', phrase: 'gg' }, T.now);
        expect(T.room.s.game).toBe(was);
        T.step();
        for (const m of T.inbox.v.splice(0)) {
          if (m.t === 'table') expect(m.table).toMatchObject({ watching: true, watchers: 2 });
          if (!('game' in m) || !m.game) continue;
          seen++;
          const g = m.game;
          if (isDama(g) || isParchis(g)) { screen = g; continue; }
          if (isKanza(g)) { expect([...g.deck, ...g.hands.flat()].every((c) => c.id === '?')).toBe(true); screen = g; continue; }
          if (isWahda(g)) {
            expect([...g.deck, ...g.hands.flat()].every((c) => c.id === '?')).toBe(true); expect(g.drawn ?? '?').toBe('?');
            const f = fillWahda(g, m.t === 'round' ? null : screen as WahdaState | null);
            expect(new Set([...f.deck, ...f.pile, ...f.hands.flat()].map((c) => c.id)).size).toBe(108); screen = f; continue;
          }
          expect(g.deck.every((c) => c.id === '?')).toBe(true);
          if (isKant(g)) { if (!g.result) { expect(g.hands.flat().every((c) => c.id === '?')).toBe(true); expect(g.signs).toEqual([null, null]); } screen = fillKant(g, screen as KantState | null); continue; }
          expect(g.hands.flat().every((c) => c.id === '?')).toBe(true);
          screen = isHez(g) ? fillHez(m.t === 'round' ? g : g, m.t === 'round' ? null : screen as HezState | null) : fill(g as GameState, m.t === 'round' ? null : screen as GameState | null);
          const s = screen as unknown as GameState | HezState;
          const ids = [...s.deck, ...s.hands.flat(), ...('pile' in s ? s.pile : [...s.table.map((x) => x.card), ...s.piles.flat()])].map((c) => c.id);
          expect(new Set(ids).size).toBe(DECK.length);
        }
      }
      expect(seen).toBeGreaterThan(5);
      expect(T.room.s.game!.phase).toBe('over');
      T.on.delete('w'); T.room.gone('w', T.now);
      expect(T.room.s.watchers!.length).toBe(1);
    }
  });
  it('can take a free chair before the match', () => {
    const T = anyTable(games[4]);
    T.join('a'); T.join('v', true);
    expect(T.room.s.chairs[1].token).toBe(null);
    T.room.message('v', { t: 'sit', at: 0 }, T.now);
    expect([T.room.s.chairs[1].token, T.room.s.watchers!.length]).toEqual(['v', 0]);
  });
});

describe('tournament', () => {
  it('with an odd number one goes straight through, never the same one twice', () => {
    for (let n = 2; n <= CUP_MAX.playoff; n++) {
      expect(places(n).filter(Boolean).length).toBe(n);
      const rounds = playoff(Array.from({ length: n }, (_, i) => i)), rests = Array(n).fill(0);
      let left = n;
      const below = (r: number, i: number): number[] => (r < 0 ? [] : r === 0 ? rounds[0][i].p.filter((p) => p !== null) as number[] : [...below(r - 1, i * 2), ...below(r - 1, i * 2 + 1)]);
      rounds.forEach((ms, r) => {
        const sides = ms.map((_, i) => [0, 1].filter((k) => reachable(rounds, r, i, k)).length);
        expect([sides.filter((x) => x === 2).length, sides.filter((x) => x === 1).length]).toEqual([Math.floor(left / 2), left % 2]);
        sides.forEach((x, i) => { if (x === 1) below(r, i).forEach((p) => rests[p]++); });
        left = Math.ceil(left / 2);
      });
      expect(Math.max(...rests)).toBeLessThanOrEqual(1);
    }
  });
  it('botola: everybody meets everybody once, nobody plays two matches at the same time', () => {
    for (let n = 2; n <= CUP_MAX.botola; n++) {
      const on = new Set<string>(), cup = new CupRoom(CupRoom.create('TABCD', { game: 'dama', seats: 2, wins: 1, nfakh: true }, 'normal', 'botola'), () => {}, () => [...on]);
      for (let i = 0; i <= CUP_MAX.botola; i++) if (i < n || n === CUP_MAX.botola) { on.add(`p${i}`); cup.hello(`p${i}`, `N${i}`, 0, false); }
      expect(cup.s.players.length).toBe(n);
      cup.message('p0', { t: 'start' }, { name: '', face: 0 });
      const pairs = new Set<string>();
      let k = 0;
      while (cup.s.status === 'play') {
        for (const m of cup.waiting()) { m.table = `X${k++}`; pairs.add([...m.p].sort().join()); }
        const live = cup.s.rounds.flat().filter((m) => m.table && m.winner === null), who = live.flatMap((m) => m.p);
        expect(new Set(who).size).toBe(who.length);
        const m = live[k % live.length];
        cup.result(m.table!, [2, 1], 0);
      }
      expect([pairs.size, k]).toEqual([(n * (n - 1)) / 2, (n * (n - 1)) / 2]);
      const rows = standings(cup.s.rounds, n);
      expect(rows.every((r) => r.played === n - 1)).toBe(true);
      expect(cup.s.champion).toBe(rows[0].player);
    }
  });
  it('equal points: the match between them decides first', () => {
    const [day] = botola([0, 1]), m = (a: number, b: number, w: number, s: [number, number]) => ({ ...day[0], p: [a, b] as [number, number], winner: w, score: s });
    expect(standings([[m(0, 1, 0, [2, 1]), m(1, 2, 1, [2, 0]), m(1, 3, 1, [2, 0]), m(0, 2, 0, [2, 1]), m(0, 3, 3, [0, 2]), m(2, 3, 2, [2, 0])]], 4).map((r) => r.player)).toEqual([0, 1, 2, 3]);
  });
  it('every number of players gives one champion, with a table for every match', () => {
    for (let n = 2; n <= CUP_MAX.playoff; n++) {
      const on = new Set<string>(), last: Record<string, FromCup> = {};
      const cup = new CupRoom(CupRoom.create('TABCD', { game: 'dama', seats: 2, wins: 1, nfakh: true }, 'normal'), (t, m) => { last[t] = m; }, () => [...on]);
      for (let i = 0; i < n; i++) { on.add(`p${i}`); cup.hello(`p${i}`, `Nom ${i}`, i % 5, false); }
      on.add('eye'); cup.hello('eye', 'Visiteur', 0, true);
      cup.message('p1', { t: 'start' }, { name: '', face: 0 });
      expect(cup.s.status).toBe('lobby'); // only the host starts
      cup.message('p0', { t: 'start' }, { name: '', face: 0 });
      let played = 0;
      while (cup.s.status === 'play') {
        const m = cup.waiting()[0];
        m.table = `X${played++}`;
        cup.tell();
        const info = last[cup.s.players[m.p[0]!].token];
        expect(info.t === 'cup' && myMatch(info.cup)?.table).toBe(m.table);
        cup.result(m.table, [1, 0], null);
        expect(m.winner).toBe(null);
        cup.result(m.table, [1, 2], 1);
        cup.result(m.table, [2, 1], 0); // old news changes nothing
        expect(m.winner).toBe(m.p[1]);
      }
      expect(played).toBe(n - 1);
      expect(cup.s.champion).not.toBe(null);
      const eye = last.eye;
      expect(eye.t === 'cup' && [eye.cup.me, eye.cup.visitors, eye.cup.players.filter((p) => !p.out).length]).toEqual([-1, 1, 1]);
      expect(JSON.stringify(eye)).not.toContain('"token"');
    }
  });
  const pair = { code: 'TABCD', players: [{ token: 'a', name: 'A', face: 0 }, { token: 'b', name: 'B', face: 1 }] };
  it('a match starts when both are there, and reports its score once', () => {
    const T = anyTable({ game: 'dama', seats: 2, wins: 2, nfakh: true }, pair);
    expect(T.join('z')).toBe(true);
    expect(T.room.s.watchers!.length).toBe(1); // chairs are reserved
    T.join('a'); T.join('b');
    T.wait(3000);
    expect(T.room.s.game?.phase).toBe('play');
    T.on.clear(); T.room.gone('a', T.now); T.room.gone('b', T.now);
    let reports = 0, final = null;
    for (let i = 0; i < 3000 && T.room.s.game!.phase !== 'over'; i++) { T.step(); const x = T.room.news(); if (x) { reports++; final = x.winner; T.room.told(x); } }
    expect(final).not.toBe(null);
    expect(reports).toBeLessThanOrEqual(3);
    expect(T.room.news()).toBe(null);
  });
  it('whoever comes goes through when the other does not', () => {
    const T = anyTable({ seats: 2, target: 21, lastCard: true, firstFour: true }, pair);
    T.join('b');
    T.wait(LIMIT.show + 10);
    expect(T.room.news()).toMatchObject({ winner: 1 });
    expect(T.inbox.b.at(-1)).toMatchObject({ t: 'table', table: { walkover: 0, cup: 'TABCD' } });
  });
});

describe('parchis room', () => {
  const open = (seats: 2 | 3 | 4, names: string[], wins: 1 | 2 = 1, dice: 1 | 2 = 1) => {
    let seed = seats * 7;
    const T = { now: 1000, inbox: {} as Record<string, ToClient[]>, room: null as unknown as Room };
    T.room = new Room(Room.create('PARCH', { game: 'parchis', seats, wins, dice }, 'hard', T.now), (t, m) => (T.inbox[t] ??= []).push(structuredClone(m)), () => true,
      () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; });
    names.forEach((n, i) => T.room.hello(n, n, i, T.now));
    T.room.message('a', { t: 'start' }, T.now);
    return T;
  };
  const move = (T: ReturnType<typeof open>, who: string, m: ParchisMove) => T.room.message(who, { t: 'parchis', move: m }, T.now);
  it('plays whole matches online, and every chair sees itself first on the same board', () => {
    for (const [seats, names, wins, dice] of [[2, ['a', 'b'], 2, 1], [3, ['a', 'b'], 1, 2], [4, ['a', 'b', 'c', 'd'], 1, 2]] as [2 | 3 | 4, string[], 1 | 2, 1 | 2][]) {
      const T = open(seats, names, wins, dice);
      const game = () => T.room.s.game as ParchisState;
      for (let i = 0; i < 20000 && game().phase !== 'over'; i++) {
        const g = game(), who = g.phase === 'play' ? T.room.s.chairs[g.turn].token : null;
        if (who) { const o = parchisOptions(g).at(-1); move(T, who, !o ? { t: 'roll' } : o.die === null ? { t: 'move', piece: o.piece } : { t: 'move', piece: o.piece, die: o.die }); }
        else if (g.phase === 'roundEnd') names.forEach((n) => T.room.message(n, { t: 'ready' }, T.now));
        else { T.now = Math.max(T.now, T.room.s.due!.at); T.room.tick(T.now); }
        for (const n of names) {
          // What a chair has been told last is what is on the board now.
          const m = T.inbox[n].splice(0).filter((x) => 'game' in x && x.game && isParchis(x.game)).at(-1);
          if (!m || !('game' in m) || !m.game || !isParchis(m.game)) continue;
          const seat = T.room.s.chairs.findIndex((c) => c.token === n), real = game();
          expect(m.game.pieces[0]).toEqual(real.pieces[seat]);
          expect(m.game.colours[0]).toBe(real.colours[seat]);
          expect(m.game.turn).toBe((real.turn - seat + seats) % seats);
        }
      }
      expect(game().phase).toBe('over');
      expect(game().pieces[game().winner!].every((p) => p === GOAL)).toBe(true);
      expect(Math.max(...game().wins)).toBe(wins);
    }
  });
  it('refuses a throw out of turn and shows the real board again', () => {
    const T = open(2, ['a', 'b']);
    const g = T.room.s.game as ParchisState, other = g.turn ? 'a' : 'b';
    T.inbox[other] = [];
    move(T, other, { t: 'roll' });
    expect(T.room.s.game).toBe(g);
    expect(T.inbox[other].at(-1)!.t).toBe('sync');
  });
});

describe('kanza room', () => {
  it('plays whole matches online without leaking a card, and every screen stays consistent', () => {
    for (const [seats, pairs, names, target] of [[2, false, ['a', 'b'], 101], [3, false, ['a', 'b'], 0], [4, true, ['a', 'b', 'c', 'd'], 0]] as [2 | 3 | 4, boolean, string[], 0 | 101][]) {
      const inbox: Record<string, ToClient[]> = {}, screens: Record<string, KanzaState | null> = {};
      let now = 1000;
      const room = new Room(Room.create('KANZA', { game: 'kanza', seats, pairs, target }, 'hard', now), (t, m) => (inbox[t] ??= []).push(structuredClone(m)), () => true);
      names.forEach((n, i) => room.hello(n, n, i, now));
      room.message('a', { t: 'start' }, now);
      for (let i = 0; i < 4000 && room.s.game!.phase !== 'over'; i++) {
        const g = room.s.game as KanzaState, who = g.phase === 'play' ? room.s.chairs[g.turn].token : null;
        if (who) {
          const other = names.find((n) => n !== who)!, card = g.hands[g.turn].at(-1)!;
          room.message(other, { t: 'kanza', move: { t: 'play', id: card.id, take: [] } }, now);
          expect(room.s.game).toBe(g);
          room.message(who, { t: 'kanza', move: { t: 'play', id: card.id, take: captures(g.table, card.rank)[0] ?? [] } }, now);
        } else if (g.phase === 'roundEnd') names.forEach((n) => room.message(n, { t: 'ready' }, now));
        else { now = Math.max(now, room.s.due!.at); room.tick(now); }
        for (const n of names) for (const m of inbox[n].splice(0)) {
          if (!('game' in m) || !m.game || !isKanza(m.game)) continue;
          const v = m.game;
          expect([...v.deck, ...v.hands.slice(1).flat()].every((c) => c.id === '?')).toBe(true);
          expect(v.hands[0].every((c) => c.id !== '?')).toBe(true);
          let prev = m.t === 'round' ? null : screens[n] ?? null;
          if (m.t === 'kanza' && m.move && prev) { const id = m.move.id; prev = prepareKanza(prev, m.seat, m.move); expect(prev.hands[m.seat].some((c) => c.id === id)).toBe(true); }
          const full = fillKanza(v, prev);
          expect(new Set([...full.deck, ...full.hands.flat(), ...full.table.map((x) => x.card), ...full.piles.flat()].map((c) => c.id)).size).toBe(40);
          screens[n] = full;
        }
      }
      expect(room.s.game!.phase).toBe('over');
    }
  });
});
