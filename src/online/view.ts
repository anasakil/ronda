import { DECK, type Card } from '../game/cards';
import { emptyLog, type GameEvent, type GameState, type Team } from '../game/engine';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
export const isHidden = (c: Card) => c.id === '?';

const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);
const swap = <T>(pair: [T, T], odd: boolean): [T, T] => (odd ? [pair[1], pair[0]] : pair);

/**
 * The match as one chair may see it: that chair becomes seat 0, and every card
 * the player could not know is blanked. This runs on the server, so hidden cards never leave it.
 */
export function viewFrom(s: GameState, seat: number): GameState {
  const n = s.config.seats;
  const odd = seat % 2 === 1;
  const rel = (x: number) => (x - seat + n) % n;
  const team = (t: Team): Team => (odd ? ((1 - t) as Team) : t);
  return {
    ...s,
    dealer: rel(s.dealer),
    turn: rel(s.turn),
    deck: s.deck.map(() => HIDDEN),
    hands: turn(s.hands, seat).map((h, i) => (i === 0 ? h : h.map(() => HIDDEN))),
    combos: turn(s.combos, seat).map((c) => c && { kind: c.kind, rank: 1, points: 0 }),
    piles: swap(s.piles, odd),
    scores: swap(s.scores, odd),
    lastTaker: s.lastTaker === null ? null : team(s.lastTaker),
    winner: s.winner === null ? null : team(s.winner),
    chain: s.chain && { ...s.chain, team: team(s.chain.team) },
    log: Object.fromEntries(Object.entries({ ...emptyLog(), ...s.log }).map(([k, v]) => [k, swap(v, odd)])) as GameState['log'],
    summary: s.summary && { cards: swap(s.summary.cards, odd), points: swap(s.summary.points, odd) },
  };
}

export function eventsFrom(events: GameEvent[], seat: number, seats: number): GameEvent[] {
  return events.map((e) => ({
    ...e,
    ...('seat' in e ? { seat: (e.seat - seat + seats) % seats } : {}),
    ...('team' in e ? { team: (seat % 2 ? 1 - e.team : e.team) as Team } : {}),
  }) as GameEvent);
}

/**
 * The screen draws 40 real cards. Blank places get cards the player has not seen,
 * face down, keeping the same card in the same place from one state to the next.
 */
export function fill(view: GameState, prev: GameState | null): GameState {
  const known = new Set([...view.hands.flat(), ...view.deck, ...view.table.map((t) => t.card), ...view.piles.flat()].map((c) => c.id));
  const spare = new Map(DECK.filter((c) => !known.has(c.id)).map((c) => [c.id, c]));
  const keep = (list: Card[], old: Card[] = []) => {
    let k = 0;
    return list.map((c) => {
      if (!isHidden(c)) return c;
      while (k < old.length && !spare.has(old[k].id)) k++;
      if (k >= old.length) return c;
      const card = old[k++];
      spare.delete(card.id);
      return card;
    });
  };
  const hands = view.hands.map((h, i) => keep(h, prev?.hands[i]));
  const deck = keep(view.deck, prev?.deck);
  const rest = [...spare.values()];
  const any = (c: Card) => (isHidden(c) ? rest.pop()! : c);
  return { ...view, hands: hands.map((h) => h.map(any)), deck: deck.map(any) };
}

/** Before a hidden hand plays a card, put that card in the hand. Both backs look the same, so nothing shows. */
export function reveal(s: GameState, seat: number, id: string): GameState {
  if (s.hands[seat].some((c) => c.id === id)) return s;
  const card = DECK.find((c) => c.id === id)!;
  const out = s.hands[seat][Math.floor(s.hands[seat].length / 2)];
  const put = (list: Card[]) => list.map((c) => (c.id === id ? out : c));
  return { ...s, deck: put(s.deck), hands: s.hands.map((h, i) => (i === seat ? h.map((c) => (c === out ? card : c)) : put(h))) };
}
