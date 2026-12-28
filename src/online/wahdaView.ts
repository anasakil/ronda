import { WDECK, type WahdaEvent, type WahdaMove, type WahdaState, type WCard } from '../game/wahda';

export const W_HIDDEN: WCard = { id: '?', colour: null, sign: '0' };
const hidden = (c: WCard) => c.id === '?';
const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** The match as one chair may see it. Runs on the server, so hidden cards never leave it. */
export function wahdaFrom(s: WahdaState, seat: number): WahdaState {
  const n = s.config.seats, rel = (x: number) => (x - seat + n) % n;
  return {
    ...s, dealer: rel(s.dealer), turn: rel(s.turn), winner: s.winner === null ? null : rel(s.winner), silent: s.silent === null ? null : rel(s.silent), wins: turn(s.wins, seat),
    drawn: s.drawn && (s.turn === seat ? s.drawn : '?'),
    deck: s.deck.map(() => W_HIDDEN), hands: turn(s.hands, seat).map((h, i) => (i ? h.map(() => W_HIDDEN) : h)),
  };
}
export const wahdaEventsFrom = (events: WahdaEvent[], seat: number, n: number): WahdaEvent[] => events.map((e) => ({ ...e, seat: (e.seat - seat + n) % n }));

/** Gives the blank cards an identity on screen: the same one as before wherever possible. */
export function fillWahda(view: WahdaState, prev: WahdaState | null): WahdaState {
  const known = new Set([...view.hands.flat(), ...view.pile, ...view.deck].map((c) => c.id));
  const spare = new Map(WDECK.filter((c) => !known.has(c.id)).map((c) => [c.id, c]));
  const keep = (list: WCard[], old: WCard[] = []) => {
    const left = old.filter((c) => spare.has(c.id));
    return list.map((c) => {
      const card = hidden(c) ? left.shift() : undefined;
      if (card) spare.delete(card.id);
      return card ?? c;
    });
  };
  const hands = view.hands.map((h, i) => keep(h, prev?.hands[i]));
  const filled = { ...view, hands };
  // The pack is drawn from its end, so new places in a hand take the cards that lay on top.
  const top = (prev?.deck ?? []).filter((c) => spare.has(c.id));
  const take = (c: WCard) => { if (!hidden(c)) return c; const card = top.pop() ?? [...spare.values()].pop()!; spare.delete(card.id); return card; };
  filled.hands = hands.map((h) => h.map(take));
  const rest = [...spare.values()];
  filled.deck = keep(view.deck, prev?.deck).map((c) => { if (!hidden(c)) return c; let card = rest.pop()!; while (!spare.has(card.id)) card = rest.pop()!; return card; });
  return filled;
}

/** Exchanges two cards on screen. Both show their back, so nobody sees it. */
function swap(s: WahdaState, a: string, b: string): WahdaState {
  if (a === b) return s;
  const [x, y] = [a, b].map((id) => WDECK.find((c) => c.id === id)!);
  const put = (list: WCard[]) => list.map((c) => (c.id === a ? y : c.id === b ? x : c));
  return { ...s, deck: put(s.deck), hands: s.hands.map(put) };
}

/** Before a move is shown: the real card must leave from the place where it really was. */
export function prepareWahda(prev: WahdaState, next: WahdaState, seat: number, move: WahdaMove): WahdaState {
  let s = prev;
  if (move.t === 'play') {
    const hand = s.hands[seat], out = hand[Math.floor(hand.length / 2)];
    return !out || hand.some((c) => c.id === move.id) ? s : swap(s, move.id, out.id);
  }
  if (next.hands[0].some(hidden)) return s;
  const mine = new Set(s.hands[0].map((c) => c.id));
  next.hands[0].filter((c) => !mine.has(c.id) && !s.pile.some((p) => p.id === c.id)).forEach((c, i) => {
    const top = s.deck.at(-1 - i);
    if (top) s = swap(s, c.id, top.id);
  });
  return s;
}
