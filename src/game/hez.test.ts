import { describe, expect, it } from 'vitest';
import { DECK, type Suit } from './cards';
import { allowed, chooseHez, dealHez, fits, moveHez, newHez, nextHezRound, type HezConfig, type HezState } from './hez';

const card = (id: string) => DECK.find((c) => c.id === id)!;
const cards = (ids: string) => (ids ? ids.split(' ').map(card) : []);
function table(top: string, hands: string[], over: Partial<HezState> = {}, config: Partial<HezConfig> = {}): HezState {
  const h = hands.map(cards), used = new Set([top, ...h.flat().map((c) => c.id)]);
  return {
    config: { game: 'hez', seats: hands.length as 2, hand: 5, wins: 3, joker: false, ...config }, phase: 'play', round: 1, dealer: hands.length - 1, turn: 0,
    deck: DECK.filter((c) => !used.has(c.id)), hands: h, pile: [card(top)], suit: card(top).suit, owed: 0, wins: hands.map(() => 0), winner: null, ...over,
  };
}
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

describe('hez 2', () => {
  it('deals 5 cards each and turns one up', () => {
    const s = dealHez(newHez({ game: 'hez', seats: 4, hand: 5, wins: 3, joker: false }, rng(3)));
    expect(s.hands.map((h) => h.length)).toEqual([5, 5, 5, 5]);
    expect([s.pile.length, s.deck.length]).toEqual([1, 19]);
  });
  it('follows the suit or the number', () => {
    const s = table('coins-05', ['coins-03 cups-05 cups-04', 'cups-01']);
    expect(s.hands[0].map((c) => fits(s, c))).toEqual([true, true, false]);
    expect(() => moveHez(s, { t: 'play', id: 'cups-04' })).toThrow();
  });
  it('drawing takes one card and passes', () => {
    const { state } = moveHez(table('coins-05', ['cups-04', 'cups-01']), { t: 'draw' });
    expect([state.hands[0].length, state.turn]).toEqual([2, 1]);
  });
  it('2s pile up, only a 2 answers, and taking them costs the turn', () => {
    let s = table('coins-05', ['coins-02 cups-04', 'cups-02 cups-05', 'coins-06 swords-06 clubs-06']);
    s = moveHez(s, { t: 'play', id: 'coins-02' }).state;
    expect([s.owed, s.turn]).toEqual([2, 1]);
    s = moveHez(s, { t: 'play', id: 'cups-02' }).state;
    expect([s.owed, s.turn]).toEqual([4, 2]);
    expect(allowed(s, { t: 'play', id: 'coins-06' })).toBe(false);
    s = moveHez(s, { t: 'draw' }).state;
    expect([s.hands[2].length, s.owed, s.turn]).toEqual([7, 0, 0]);
    expect(fits(s, card('cups-04'))).toBe(true);
  });
  it('1 skips the next player, and gives the turn back with two', () => {
    expect(moveHez(table('coins-05', ['coins-01 cups-04', 'cups-02', 'cups-03']), { t: 'play', id: 'coins-01' }).state.turn).toBe(2);
    expect(moveHez(table('coins-05', ['coins-01 cups-04', 'cups-02']), { t: 'play', id: 'coins-01' }).state.turn).toBe(0);
  });
  it('7 calls a suit, and goes anywhere only as a joker', () => {
    const s = table('coins-05', ['coins-07 cups-07 cups-04', 'cups-02']);
    expect(allowed(s, { t: 'play', id: 'coins-07' })).toBe(false);
    expect(allowed(s, { t: 'play', id: 'coins-07', suit: 'x' as Suit })).toBe(false);
    expect(moveHez(s, { t: 'play', id: 'coins-07', suit: 'swords' }).state.suit).toBe('swords');
    expect(fits(s, card('cups-07'))).toBe(false);
    expect(fits({ ...s, config: { ...s.config, joker: true } }, card('cups-07'))).toBe(true);
  });
  it('an empty pack is remade from the pile, and the top card stays', () => {
    const s = table('coins-05', ['cups-04', 'cups-01'], { deck: [], pile: cards('swords-01 swords-03 coins-05') });
    const { state } = moveHez(s, { t: 'draw' });
    expect([state.hands[0].length, state.deck.length, state.pile.map((c) => c.id)]).toEqual([2, 1, ['coins-05']]);
  });
  it('the first empty hand wins the round, even with a 2 or a 7', () => {
    const { state } = moveHez(table('coins-05', ['coins-07', 'cups-02 cups-03']), { t: 'play', id: 'coins-07' });
    expect([state.phase, state.winner, state.wins]).toEqual(['roundEnd', 0, [1, 0]]);
    expect(moveHez(table('coins-05', ['coins-02', 'cups-02'], { wins: [2, 2] }), { t: 'play', id: 'coins-02' }).state.phase).toBe('over');
  });
  it('thousands of simulated moves always keep 40 cards, and harder computers win more', () => {
    const r = rng(11);
    const wins = [0, 0];
    for (let m = 0; m < 300; m++) {
      const seats = ([2, 3, 4] as const)[m % 3];
      let s = newHez({ game: 'hez', seats, hand: ([4, 5, 7] as const)[m % 3], wins: 1, joker: m % 2 === 0 }, r), n = 0;
      s = dealHez(s);
      while (s.phase === 'play' && n++ < 3000) {
        s = moveHez(s, chooseHez(s, 'normal', r), r).state;
        if (new Set([...s.deck, ...s.pile, ...s.hands.flat()].map((c) => c.id)).size !== 40) throw new Error('cards lost');
      }
      expect(s.phase).toBe('over');
    }
    for (let m = 0; m < 1500; m++) {
      let s = dealHez(newHez({ game: 'hez', seats: 2, hand: 5, wins: 1, joker: false }, r));
      while (s.phase === 'play') s = moveHez(s, chooseHez(s, s.turn ? 'easy' : 'hard', r), r).state;
      wins[s.winner!]++;
    }
    console.log('hard vs easy', wins);
    expect(wins[0]).toBeGreaterThan(wins[1] * 1.15);
    let s = newHez({ game: 'hez', seats: 2, hand: 5, wins: 3, joker: false }, r);
    s = dealHez(s);
    while (s.phase === 'play') s = moveHez(s, chooseHez(s, 'hard', r), r).state;
    expect(nextHezRound(s, r).round).toBe(2);
  });
});
