import { describe, expect, it } from 'vitest';
import { fillWahda, prepareWahda, wahdaFrom } from '../online/wahdaView';
import type { Level } from './ai';
import { chooseWahda, cleanWahdaConfig, dealWahda, moveWahda, newWahda, nextWahdaRound, refusal, wahdaAllowed, WDECK, type WahdaConfig, type WahdaState } from './wahda';

const cards = (ids: string) => ids.split(' ').filter(Boolean).map((id) => WDECK.find((c) => c.id === id)!);
const config: WahdaConfig = { game: 'wahda', seats: 3, hand: 7, wins: 3, stack: false };
function table(top: string, hands: string[], p: Partial<WahdaState> = {}, c: Partial<WahdaConfig> = {}): WahdaState {
  const pile = cards(top), held = hands.map(cards), used = new Set([...pile, ...held.flat()].map((x) => x.id));
  return { config: { ...config, seats: hands.length as 2 | 3 | 4, ...c }, phase: 'play', round: 1, dealer: 0, turn: 0, dir: 1, deck: WDECK.filter((x) => !used.has(x.id)), hands: held, pile, colour: pile.at(-1)!.colour ?? 'blue', owed: 0, drawn: null, silent: null, wins: hands.map(() => 0), winner: null, ...p };
}
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const other = 'green-1-1 green-3-1 green-4-1';

describe('wa7da', () => {
  it('has 108 cards, all different', () => {
    expect(WDECK).toHaveLength(108);
    expect(new Set(WDECK.map((c) => c.id)).size).toBe(108);
  });
  it('starts with a number card and deals every hand', () => {
    for (let i = 1; i < 60; i++) {
      const s = dealWahda(newWahda({ ...config, seats: 4 }, seeded(i)));
      expect(s.pile[0].sign).toMatch(/^\d$/);
      expect(s.hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
      expect(s.deck).toHaveLength(79);
    }
  });
  it('follows the colour or the sign', () => {
    const s = table('blue-5-1', ['blue-9-1 red-5-1 red-6-1 any-any-1 any-four-1', other, other]);
    expect(s.hands[0].map((c) => refusal(s, c))).toEqual([null, null, 'fit', null, 'four']);
    const free = table('blue-5-1', ['red-6-1 any-four-1', other, other]);
    expect(refusal(free, free.hands[0][1])).toBeNull();
  });
  it('skips, turns around, and gives the turn back when there are two players', () => {
    const s = table('blue-5-1', ['blue-skip-1 blue-turn-1 red-1-1', other, 'red-2-1 red-3-1']);
    expect(moveWahda(s, 0, { t: 'play', id: 'blue-skip-1' }).state.turn).toBe(2);
    const back = moveWahda(s, 0, { t: 'play', id: 'blue-turn-1' }).state;
    expect([back.turn, back.dir]).toEqual([2, -1]);
    const two = table('blue-5-1', ['blue-turn-1 red-1-1 red-2-1', other]);
    expect(moveWahda(two, 0, { t: 'play', id: 'blue-turn-1' }).state.turn).toBe(0);
  });
  it('makes the next player take cards and lose the turn', () => {
    const s = moveWahda(table('blue-5-1', ['any-four-1 red-1-1 red-2-1', 'red-two-1 any-four-2', other]), 0, { t: 'play', id: 'any-four-1', colour: 'red' }).state;
    expect([s.turn, s.owed, s.colour]).toEqual([1, 4, 'red']);
    expect(wahdaAllowed(s, 1, { t: 'play', id: 'red-two-1' })).toBe(false);
    const { state } = moveWahda(s, 1, { t: 'draw' });
    expect([state.hands[1].length, state.turn, state.owed]).toEqual([6, 2, 0]);
  });
  it('adds them up when the house rule is on', () => {
    const s = table('blue-two-1', ['red-two-1 any-four-1 red-1-1', other, other], { owed: 2 }, { stack: true });
    expect(moveWahda(s, 0, { t: 'play', id: 'red-two-1' }).state.owed).toBe(4);
    const four = moveWahda(s, 0, { t: 'play', id: 'any-four-1', colour: 'red' }).state;
    expect(four.owed).toBe(6);
    expect(refusal({ ...four, hands: [[], cards('red-two-2'), []] }, cards('red-two-2')[0])).toBe('owed');
  });
  it('lets a drawn card be played or kept', () => {
    const s = table('blue-5-1', ['red-1-1 red-2-1', other, other]);
    s.deck = [...s.deck.filter((c) => c.id !== 'blue-9-2'), ...cards('blue-9-2')];
    const { state } = moveWahda(s, 0, { t: 'draw' });
    expect([state.turn, state.drawn]).toEqual([0, 'blue-9-2']);
    expect(wahdaAllowed(state, 0, { t: 'draw' })).toBe(false);
    expect(moveWahda(state, 0, { t: 'pass' }).state.turn).toBe(1);
    expect(moveWahda(state, 0, { t: 'play', id: 'blue-9-2' }).state.turn).toBe(1);
    s.deck = [...s.deck, ...cards('green-9-2')];
    expect(moveWahda(s, 0, { t: 'draw' }).state.turn).toBe(1);
  });
  it('catches whoever forgets to say it, until the next move', () => {
    const s = table('blue-5-1', ['blue-1-1 red-2-1', other, other]);
    const quiet = moveWahda(s, 0, { t: 'play', id: 'blue-1-1' }).state;
    expect(quiet.silent).toBe(0);
    expect(wahdaAllowed(quiet, 0, { t: 'catch' })).toBe(false);
    const caught = moveWahda(quiet, 2, { t: 'catch' }).state;
    expect([caught.hands[0].length, caught.turn, caught.silent]).toEqual([3, 1, null]);
    expect(moveWahda(quiet, 0, { t: 'say' }).state.silent).toBeNull();
    expect(moveWahda(quiet, 1, { t: 'draw' }).state.silent).toBeNull();
    expect(moveWahda(s, 0, { t: 'play', id: 'blue-1-1', say: true }).state.silent).toBeNull();
  });
  it('cleans the settings a browser sends', () => {
    expect(cleanWahdaConfig({ seats: 9, hand: 'x', wins: 5, stack: 1 })).toEqual({ game: 'wahda', seats: 2, hand: 7, wins: 5, stack: false });
  });
  it('plays whole matches at every level, and every chair always sees 108 different cards', () => {
    for (let i = 1; i <= 90; i++) {
      const rng = seeded(i * 77), level = (['easy', 'normal', 'hard'] as Level[])[i % 3];
      let s = newWahda({ ...config, seats: (2 + (i % 3)) as 2 | 3 | 4, stack: i % 2 === 0, wins: 1 }, rng);
      s = dealWahda(s);
      let screen = fillWahda(wahdaFrom(s, 0), null), moves = 0;
      while (s.phase === 'play' && moves++ < 3000) {
        const seat = s.turn, m = chooseWahda(s, level, rng), before = s;
        s = moveWahda(s, seat, m, rng).state;
        const view = wahdaFrom(s, 0), ready = prepareWahda(screen, view, seat, m);
        screen = fillWahda(view, ready);
        const all = [...screen.deck, ...screen.pile, ...screen.hands.flat()].map((c) => c.id);
        expect(new Set(all).size).toBe(108);
        expect(screen.hands[0].map((c) => c.id)).toEqual(s.hands[0].map((c) => c.id));
        // Nobody else's card changes its place in a hand without a move.
        if (m.t !== 'play' && s.deck.length < before.deck.length) for (let k = 1; k < s.config.seats; k++) expect(ready.hands[k].every((c) => screen.hands[k].some((x) => x.id === c.id))).toBe(true);
      }
      expect(s.phase).toBe('over');
    }
    expect(() => nextWahdaRound(newWahda(config))).toThrow();
  });
  it('is stronger at the hard level', () => {
    let won = 0;
    for (let i = 1; i <= 400; i++) {
      const rng = seeded(i * 131);
      let s = dealWahda(newWahda({ ...config, seats: 2, wins: 1 }, rng));
      while (s.phase === 'play') s = moveWahda(s, s.turn, chooseWahda(s, s.turn ? 'easy' : 'hard', rng), rng).state;
      won += s.winner === 0 ? 1 : 0;
    }
    expect(won).toBeGreaterThan(220);
  });
});
