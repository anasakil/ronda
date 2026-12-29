import { describe, expect, it } from 'vitest';
import { fillKanza, kanzaFrom, prepareKanza } from '../online/kanzaView';
import type { Level } from './ai';
import { DECK, type Card } from './cards';
import { captures, chooseKanza, cleanKanzaConfig, dealKanza, deals, kanzaAllowed, moveKanza, newKanza, nextKanzaRound, worth, type KanzaConfig, type KanzaState } from './kanza';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const cards = (ids: string) => ids.split(' ').filter(Boolean).map((id) => DECK.find((c) => c.id === id)!);
const config: KanzaConfig = { game: 'kanza', seats: 2, pairs: false, target: 0 };
function board(hands: string[], table: string, p: Partial<KanzaState> = {}): KanzaState {
  const held = hands.map(cards), laid = cards(table), used = new Set([...held.flat(), ...laid].map((c) => c.id));
  return { config, phase: 'play', round: 1, dealer: 1, turn: 0, deal: 1, deck: DECK.filter((c) => !used.has(c.id)), hands: held, table: laid.map((card, slot) => ({ card, slot })), piles: hands.map(() => []), last: null, wins: hands.map(() => 0), count: null, winner: null, ...p };
}
const all = (s: KanzaState): Card[] => [...s.deck, ...s.hands.flat(), ...s.table.map((x) => x.card), ...s.piles.flat()];

describe('kanza 15', () => {
  it('holds 100 points, 70 of them in gold', () => {
    expect(DECK.reduce((n, c) => n + worth(c), 0)).toBe(100);
    expect(DECK.filter((c) => c.suit === 'coins').reduce((n, c) => n + worth(c), 0)).toBe(70);
  });
  it('makes 15 with one or two cards of the table, never three', () => {
    const t = board([], 'cups-05 cups-03 clubs-03 coins-02 cups-10 cups-01').table;
    expect(captures(t, 12)).toEqual([['cups-03'], ['clubs-03'], ['coins-02', 'cups-01']]);
    expect(captures(t, 7)).toEqual([['cups-05', 'cups-03'], ['cups-05', 'clubs-03']]);
    expect(captures(t, 4)).toEqual([['cups-10', 'cups-01']]);
  });
  it('takes the cards, or puts one down', () => {
    const s = board(['coins-07 cups-12', 'swords-01'], 'cups-05 clubs-03 swords-06');
    const take = moveKanza(s, 0, { t: 'play', id: 'coins-07', take: ['clubs-03', 'cups-05'] });
    expect(take.state.piles[0].map((c) => c.id).sort()).toEqual(['clubs-03', 'coins-07', 'cups-05']);
    expect(take.state.table).toHaveLength(1);
    expect(moveKanza(take.state, 1, { t: 'play', id: 'swords-01', take: [] }).state.table.map((x) => x.slot)).toEqual([2, 0]);
    expect(kanzaAllowed(s, 0, { t: 'play', id: 'coins-07', take: ['cups-05'] })).toBe(false);
    expect(kanzaAllowed(s, 0, { t: 'play', id: 'coins-07', take: ['cups-05', 'cups-05'] })).toBe(false);
    expect(kanzaAllowed(s, 1, { t: 'play', id: 'swords-01', take: [] })).toBe(false);
    // Taking is a choice.
    expect(kanzaAllowed(s, 0, { t: 'play', id: 'coins-07', take: [] })).toBe(true);
  });
  it('gives what is left to whoever made the last 15', () => {
    const s = board(['cups-12', ''], 'clubs-03 coins-01 swords-07', { deck: [] });
    const { state, events } = moveKanza(s, 0, { t: 'play', id: 'cups-12', take: ['clubs-03'] });
    expect(events.at(-1)).toEqual({ type: 'rest', side: 0, n: 2 });
    expect([state.phase, state.winner, state.count![0]]).toEqual(['over', 0, { gold: 10, others: 3, points: 13 }]);
  });
  it('plays another pack after a draw', () => {
    const s = board(['cups-02', ''], '', { deck: [], piles: [cards('cups-01'), cards('cups-03')] });
    const { state } = moveKanza(s, 0, { t: 'play', id: 'cups-02', take: [] });
    expect([state.phase, state.winner]).toEqual(['roundEnd', null]);
    expect(nextKanzaRound(state).wins).toEqual([1, 1]);
  });
  it('deals the whole pack in 6, 4 or 3 times', () => { expect(([2, 3, 4] as const).map((seats) => deals({ ...config, seats }))).toEqual([6, 4, 3]); });
  it('cleans the settings a browser sends', () => {
    expect(cleanKanzaConfig({ seats: 3, pairs: true, target: 'x' })).toEqual({ game: 'kanza', seats: 3, pairs: false, target: 0 });
    expect(cleanKanzaConfig({ seats: 4, pairs: true, target: 101 })).toEqual({ game: 'kanza', seats: 4, pairs: true, target: 101 });
  });
  const match = (c: KanzaConfig, levels: Level[], rng: () => number, look?: (before: KanzaState, after: KanzaState, seat: number, m: Parameters<typeof prepareKanza>[2] | null) => void) => {
    let s = newKanza(c, rng), n = 0;
    while (s.phase !== 'over' && n++ < 4000) {
      const before = s;
      if (s.phase === 'deal') { s = dealKanza(s); look?.(before, s, 0, null); }
      else if (s.phase === 'roundEnd') s = nextKanzaRound(s, rng);
      else { const seat = s.turn, m = chooseKanza(s, levels[seat % levels.length], rng); s = moveKanza(s, seat, m).state; look?.(before, s, seat, m); }
    }
    return s;
  };
  it('finishes every match with all the points counted, and each chair sees 40 different cards', () => {
    for (let i = 1; i <= 60; i++) {
      const seats = (2 + (i % 3)) as 2 | 3 | 4, c = { ...config, seats, pairs: seats === 4 && i % 2 === 0, target: ([0, 101, 151] as const)[i % 3] };
      let screen: KanzaState | null = null;
      const s = match(c, ['hard', 'normal', 'easy'], seeded(i * 77), (_, after, seat, m) => {
        const view = kanzaFrom(after, 0);
        if (m && screen) screen = prepareKanza(screen, seat, m);
        screen = fillKanza(view, after.deal === 1 && !m ? null : screen);
        expect(new Set(all(screen).map((x) => x.id)).size).toBe(40);
        expect(screen.hands[0]).toEqual(after.hands[0]);
      });
      expect(s.phase).toBe('over');
      expect(s.wins.reduce((a, b) => a + b, 0) % 100).toBe(0);
      expect(s.wins).toHaveLength(c.pairs ? 2 : seats);
    }
  });
  it('is stronger at each level', () => {
    const won = (a: Level, b: Level) => { let n = 0; for (let i = 1; i <= 200; i++) n += match(config, [a, b], seeded(i * 131)).winner === 0 ? 1 : 0; return n; };
    expect(won('hard', 'easy')).toBeGreaterThan(140);
    expect(won('normal', 'easy')).toBeGreaterThan(125);
    expect(won('hard', 'normal')).toBeGreaterThan(100);
  });
});
