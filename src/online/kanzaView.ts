import { DECK, type Card } from '../game/cards';
import { sideOf, type KanzaEvent, type KanzaMove, type KanzaState } from '../game/kanza';
import { isHidden } from './view';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** The match as one chair may see it: itself first, its side first. Runs on the server, so hidden cards never leave it. */
export function kanzaFrom(s: KanzaState, seat: number): KanzaState {
  const n = s.config.seats, m = s.wins.length, mine = sideOf(s.config, seat);
  const rel = (x: number) => (x - seat + n) % n, side = (x: number | null) => (x === null ? null : (x - mine + m) % m);
  return {
    ...s, dealer: rel(s.dealer), turn: rel(s.turn), last: side(s.last), winner: side(s.winner), wins: turn(s.wins, mine), piles: turn(s.piles, mine), count: s.count && turn(s.count, mine),
    deck: s.deck.map(() => HIDDEN), hands: turn(s.hands, seat).map((h, i) => (i ? h.map(() => HIDDEN) : h)),
  };
}
export function kanzaEventsFrom(events: KanzaEvent[], seat: number, s: KanzaState): KanzaEvent[] {
  const n = s.config.seats, m = s.wins.length, mine = sideOf(s.config, seat);
  return events.map((e) => (e.type === 'rest' ? { ...e, side: (e.side - mine + m) % m } : { ...e, seat: (e.seat - seat + n) % n }));
}

/** Gives the blank cards an identity on screen: the same one as before wherever possible. */
export function fillKanza(view: KanzaState, prev: KanzaState | null): KanzaState {
  const known = new Set([...view.hands.flat(), ...view.table.map((x) => x.card), ...view.piles.flat()].map((c) => c.id));
  const spare = new Map(DECK.filter((c) => !known.has(c.id)).map((c) => [c.id, c]));
  const keep = (list: Card[], old: Card[] = []) => {
    const left = old.filter((c) => spare.has(c.id));
    return list.map((c) => { const card = isHidden(c) ? left.shift() : undefined; if (card) spare.delete(card.id); return card ?? c; });
  };
  const hands = view.hands.map((h, i) => keep(h, prev?.hands[i]));
  const deck = keep(view.deck, prev?.deck), rest = [...spare.values()];
  // Cards still without a name were in the pack before, so they can be any of those left.
  const lost = [...hands.flat(), ...deck].filter(isHidden).length;
  if (lost > rest.length) return fillKanza(view, null);
  const any = (c: Card) => (isHidden(c) ? rest.pop()! : c);
  return { ...view, hands: hands.map((h) => h.map(any)), deck: deck.map(any) };
}

/** Before a move is shown: the real card must leave from the hand where it was. Both show their back, so nobody sees the exchange. */
export function prepareKanza(prev: KanzaState, seat: number, move: KanzaMove): KanzaState {
  const hand = prev.hands[seat], out = hand[Math.floor(hand.length / 2)];
  if (!out || hand.some((c) => c.id === move.id)) return prev;
  const real = DECK.find((c) => c.id === move.id)!;
  const put = (list: Card[]) => list.map((c) => (c.id === out.id ? real : c.id === real.id ? out : c));
  return { ...prev, deck: put(prev.deck), hands: prev.hands.map(put) };
}
