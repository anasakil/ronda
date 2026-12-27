import { DECK, type Card } from '../game/cards';
import type { HezEvent, HezMove, HezState } from '../game/hez';
import { isHidden } from './view';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** The match as one chair may see it. Runs on the server, so hidden cards never leave it. */
export function hezFrom(s: HezState, seat: number): HezState {
  const n = s.config.seats, rel = (x: number) => (x - seat + n) % n;
  return {
    ...s, dealer: rel(s.dealer), turn: rel(s.turn), winner: s.winner === null ? null : rel(s.winner), wins: turn(s.wins, seat),
    out: (s.out ?? []).map(rel), loser: s.loser == null ? null : rel(s.loser),
    deck: s.deck.map(() => HIDDEN), hands: turn(s.hands, seat).map((h, i) => (i ? h.map(() => HIDDEN) : h)),
  };
}
export const hezEventsFrom = (events: HezEvent[], seat: number, n: number): HezEvent[] => events.map((e) => ({ ...e, seat: (e.seat - seat + n) % n }));

/** Gives the blank cards an identity on screen: the same one as before wherever possible. */
export function fillHez(view: HezState, prev: HezState | null): HezState {
  const known = new Set([...view.hands.flat(), ...view.pile, ...view.deck].map((c) => c.id));
  const spare = new Map(DECK.filter((c) => !known.has(c.id)).map((c) => [c.id, c]));
  const keep = (list: Card[], old: Card[] = []) => {
    const left = old.filter((c) => spare.has(c.id));
    return list.map((c) => {
      const card = isHidden(c) ? left.shift() : undefined;
      if (card) spare.delete(card.id);
      return card ?? c;
    });
  };
  const hands = view.hands.map((h, i) => keep(h, prev?.hands[i]));
  const deck = keep(view.deck, prev?.deck);
  const rest = [...spare.values()];
  const any = (c: Card) => (isHidden(c) ? rest.pop()! : c);
  return { ...view, hands: hands.map((h) => h.map(any)), deck: deck.map(any) };
}

/** Exchanges two cards on screen. Both show their back, so nobody sees it. */
function swap(s: HezState, a: string, b: string): HezState {
  if (a === b) return s;
  const [x, y] = [a, b].map((id) => DECK.find((c) => c.id === id)!);
  const put = (list: Card[]) => list.map((c) => (c.id === a ? y : c.id === b ? x : c));
  return { ...s, deck: put(s.deck), hands: s.hands.map(put) };
}

/** Before a move is shown: the real card must leave from the place where it really was. */
export function prepareHez(prev: HezState, next: HezState, seat: number, move: HezMove): HezState {
  let s = prev;
  if (move.t === 'play') {
    const hand = s.hands[seat];
    const out = hand[Math.floor(hand.length / 2)];
    return !out || hand.some((c) => c.id === move.id) ? s : swap(s, move.id, out.id);
  }
  if (seat !== 0 || next.hands[0].some(isHidden)) return s;
  const mine = new Set(s.hands[0].map((c) => c.id));
  next.hands[0].filter((c) => !mine.has(c.id) && !s.pile.some((p) => p.id === c.id)).forEach((c, i) => {
    const top = s.deck.at(-1 - i);
    if (top) s = swap(s, c.id, top.id);
  });
  return s;
}
