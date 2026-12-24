import { describe, expect, it } from 'vitest';
import { chooseCard, type Level } from './ai';
import { DECK, type Card, type Rng } from './cards';
import { captureFor, deal, isValidOpening, newGame, nextRound, play, scoreCombos, comboOf, type GameState } from './engine';

const c = (id: string): Card => DECK.find((d) => d.id === id)!;
const t = (...ids: string[]) => ids.map((id, slot) => ({ card: c(id), slot }));
const seeded = (seed: number): Rng => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

function setup(over: Partial<GameState> & { hands: Card[][] }): GameState {
  return {
    config: { seats: over.hands.length as 2 | 4, target: 41 },
    phase: 'play', round: 1, dealer: over.hands.length - 1, turn: 0,
    deck: [c('clubs-01'), c('clubs-02')], table: [], piles: [[], []], scores: [0, 0],
    lastTaker: null, chain: null, summary: null, winner: null, ...over,
  };
}

describe('capture', () => {
  it('takes the match and the sequence, 7 then 10, and stops at a gap', () => {
    const table = t('cups-06', 'cups-07', 'cups-10', 'cups-12');
    expect(captureFor(6, table).map((x) => x.rank)).toEqual([6, 7, 10]);
    expect(captureFor(5, table)).toEqual([]);
  });
  it('rejects openings with a pair or four in a row', () => {
    expect(isValidOpening(['cups-06', 'cups-07', 'cups-10', 'cups-11'].map(c))).toBe(false);
    expect(isValidOpening(['cups-06', 'coins-06', 'cups-10', 'cups-11'].map(c))).toBe(false);
    expect(isValidOpening(['cups-01', 'cups-07', 'cups-10', 'cups-11'].map(c))).toBe(true);
  });
});

describe('scoring', () => {
  it('gives 1 for matching the previous card, plus 1 for clearing the table', () => {
    let s = setup({ hands: [[c('cups-05'), c('cups-01')], [c('coins-05'), c('coins-01')]] });
    s = play(s, 'cups-05').state;
    const r = play(s, 'coins-05');
    expect(r.events.map((e) => e.type)).toEqual(['caida', 'missa']);
    expect(r.state.scores).toEqual([0, 2]);
    expect(r.state.piles[1]).toHaveLength(2);
  });
  it('gives 5 then 10 when the same rank keeps coming, and moves the cards', () => {
    let s = setup({
      table: t('cups-01', 'cups-06'),
      hands: [[c('cups-05'), c('cups-02')], [c('coins-05'), c('coins-02')], [c('swords-05'), c('swords-02')], [c('clubs-05'), c('clubs-03')]],
    });
    for (const id of ['cups-05', 'coins-05', 'swords-05']) s = play(s, id).state;
    expect(s.scores).toEqual([5, 1]);
    expect(s.piles[0]).toHaveLength(4);
    expect(s.piles[1]).toHaveLength(0);
    s = play(s, 'clubs-05').state;
    expect(s.scores).toEqual([5, 11]);
    expect(s.piles[1]).toHaveLength(5);
  });
  it('does not score a match on a card taken from the table earlier', () => {
    const s = setup({ table: t('cups-05', 'cups-01'), hands: [[c('coins-05'), c('cups-02')], [c('swords-05'), c('coins-02')]] });
    const a = play(s, 'coins-05');
    expect(a.events).toEqual([]);
    expect(play(a.state, 'swords-05').state.table).toHaveLength(2);
  });
  it('gives no missa for the last card of the pack', () => {
    const s = setup({ deck: [], table: t('cups-05'), hands: [[c('coins-05')], []] });
    const r = play(s, 'coins-05');
    expect(r.events).toEqual([]);
    expect(r.state.phase).toBe('roundEnd');
  });
  it('gives all announcements to the best one and splits ties', () => {
    const r = (...ids: string[]) => comboOf(ids.map(c));
    expect(scoreCombos([r('cups-02', 'coins-02'), r('cups-05', 'coins-05')])).toEqual([0, 2]);
    expect(scoreCombos([r('cups-02', 'coins-02', 'clubs-02'), r('cups-12', 'coins-12')])).toEqual([6, 0]);
    expect(scoreCombos([r('cups-05', 'coins-05'), r('clubs-05', 'swords-05')])).toEqual([1, 1]);
    expect(scoreCombos([null, null])).toEqual([0, 0]);
  });
  it('ends the game the moment the target is reached', () => {
    const s = setup({ scores: [40, 0], table: t('cups-05'), hands: [[c('coins-05'), c('cups-01')], [c('cups-02')]] });
    const r = play(s, 'coins-05').state;
    expect(r.phase).toBe('over');
    expect(r.winner).toBe(0);
  });
});

function simulate(seats: 2 | 4, seed: number, levels: [Level, Level]): GameState {
  const rng = seeded(seed);
  let s = newGame({ seats, target: 41 }, rng);
  for (let guard = 0; s.phase !== 'over'; guard++) {
    if (guard > 5000) throw new Error('Game never ends');
    if (s.phase === 'deal') s = deal(s).state;
    else if (s.phase === 'roundEnd') {
      expect(s.piles[0].length + s.piles[1].length).toBe(40);
      s = nextRound(s, rng);
    } else s = play(s, chooseCard(s, levels[s.turn % 2], rng)).state;
    const ids = [...s.deck, ...s.hands.flat(), ...s.table.map((x) => x.card), ...s.piles.flat()].map((x) => x.id);
    expect(new Set(ids).size).toBe(40);
    expect(ids.length).toBe(40);
    expect(new Set(s.table.map((x) => x.card.rank)).size).toBe(s.table.length);
  }
  return s;
}

describe('full games', () => {
  it('always finish and never lose or copy a card', () => {
    for (let i = 0; i < 60; i++) simulate(i % 2 ? 4 : 2, i + 1, ['normal', 'normal']);
  });
  it('harder computer players win more often', () => {
    const rate = (a: Level, b: Level) => {
      let wins = 0;
      for (let i = 0; i < 200; i++) wins += simulate(2, i * 7 + 3, [a, b]).winner === 0 ? 1 : 0;
      return wins / 200;
    };
    const hardNormal = rate('hard', 'normal');
    const normalEasy = rate('normal', 'easy');
    console.log({ hardNormal, normalEasy });
    expect(hardNormal).toBeGreaterThan(0.5);
    expect(normalEasy).toBeGreaterThan(0.55);
  }, 60000);
});
