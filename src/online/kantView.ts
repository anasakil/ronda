import { DECK, type Card } from '../game/cards';
import { moveKant, type KantMove, type KantState } from '../game/kant';
import { isHidden } from './view';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** The match as one chair may see it: other hands and the other team's sign stay on the server until the round ends. */
export function kantFrom(s: KantState, seat: number): KantState {
  const odd = seat % 2 === 1, done = s.phase === 'roundEnd' || s.phase === 'over';
  const rel = (x: number) => (x - seat + 4) % 4;
  const team = (x: 0 | 1) => (odd ? 1 - x : x) as 0 | 1;
  const pair = <T>([a, b]: [T, T]): [T, T] => (odd ? [b, a] : [a, b]);
  const [ours, theirs] = pair(s.signs);
  return {
    ...s, dealer: rel(s.dealer), hands: turn(s.hands, seat).map((h, i) => (i && !done ? h.map(() => HIDDEN) : h)), deck: s.deck.map(() => HIDDEN), bin: s.bin.map(() => HIDDEN),
    votes: turn(s.votes, seat), known: [[], [], [], []], signs: [ours, done ? theirs : null], scores: pair(s.scores), winner: s.winner === null ? null : team(s.winner),
    result: s.result && { ...s.result, by: rel(s.result.by), team: team(s.result.team), fours: s.result.fours.map(rel) },
  };
}

function trade(s: KantState, a: string, b: string): KantState {
  if (a === b) return s;
  const [x, y] = [a, b].map((id) => DECK.find((c) => c.id === id)!);
  const put = (list: Card[]) => list.map((c) => (c.id === a ? y : c.id === b ? x : c));
  return { ...s, deck: put(s.deck), bin: put(s.bin), hands: s.hands.map((h, i) => (i ? put(h) : h)) };
}

/** Puts real cards under the blank backs, just before they are turned up. Nobody can see the difference. */
export function prepareKant(prev: KantState, next: KantState, seat: number, m: KantMove | null): KantState {
  let s = prev;
  const at = (card: string, zone: Card[], i: number) => { const old = zone[i]; if (old && old.id !== card && !zone.some((c) => c.id === card)) s = trade(s, card, old.id); };
  if (m?.t === 'swap' && seat) at(m.give, s.hands[seat], 1);
  if (next.phase !== prev.phase && next.result) next.hands.forEach((h, i) => { if (i) h.forEach((c, k) => { if (s.hands[i][k]?.id !== c.id) s = trade(s, c.id, s.hands[i][k].id); }); });
  if (m?.t === 'sweep' || (m?.t === 'vote' && next.table[0]?.id !== prev.table[0]?.id)) next.table.forEach((c, i) => {
    const top = s.deck.at(-1 - i);
    if (top && !prev.table.some((x) => x.id === c.id)) s = trade(s, c.id, top.id);
  });
  return s;
}

/** Gives every blank card an identity on screen, the same as before wherever possible. */
export function fillKant(view: KantState, prev: KantState | null, seat = 0, m: KantMove | null = null): KantState {
  // A card seen going into a hand stays that card, even though the server now hides it.
  const from = (prev && m?.t === 'swap' && moveKant({ ...prev, phase: 'play' }, seat, m)) || prev;
  const known = new Set([...view.hands.flat(), ...view.table].map((c) => c.id));
  const spare = new Map(DECK.filter((c) => !known.has(c.id)).map((c) => [c.id, c]));
  const keep = (list: Card[], old: Card[] = []) => list.map((c, i) => {
    if (!isHidden(c)) return c;
    const same = old[i];
    if (!same || !spare.has(same.id)) return c;
    spare.delete(same.id);
    return same;
  });
  const hands = view.hands.map((h, i) => keep(h, from?.hands[i]));
  const deck = keep(view.deck, from?.deck);
  const bin = keep(view.bin, [...(from?.bin ?? []), ...(from?.table ?? [])]);
  const rest = [...spare.values()];
  const any = (c: Card) => (isHidden(c) ? rest.pop()! : c);
  return { ...view, hands: hands.map((h) => h.map(any)), deck: deck.map(any), bin: bin.map(any) };
}
