import type { Card } from '../game/cards';
import { isOpen, type QuinzeEvent, type QuinzeState } from '../game/quinze';

export const Q_HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);
/** The secret card of a hand, and the pack, never leave the server. */
const cover = (s: QuinzeState, seat: number) => s.hands[seat].map((c, i) => (i === 0 && !isOpen(s, seat) ? Q_HIDDEN : c));

/** The match as one chair may see it: itself first. */
export function quinzeFrom(s: QuinzeState, seat: number): QuinzeState {
  const n = s.config.seats, rel = (x: number) => (x - seat + n) % n;
  return {
    ...s, dealer: rel(s.dealer), turn: rel(s.turn), winner: s.winner === null ? null : rel(s.winner), best: s.best.map(rel), wins: turn(s.wins, seat), done: turn(s.done, seat),
    deck: s.deck.map(() => Q_HIDDEN), hands: turn(s.hands.map((h, i) => (i === seat ? h : cover(s, i))), seat),
  };
}
export const quinzeEventsFrom = (events: QuinzeEvent[], seat: number, n: number): QuinzeEvent[] => events.map((e) => ({ ...e, seat: e.seat < 0 ? -1 : (e.seat - seat + n) % n }));
/** For a visitor: the first chair keeps its secret too. */
export const blindQuinze = (s: QuinzeState): QuinzeState => ({ ...s, hands: s.hands.map((_, i) => cover(s, i)) });
