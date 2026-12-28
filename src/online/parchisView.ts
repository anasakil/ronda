import type { ParchisEvent, ParchisState } from '../game/parchis';

const turn = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** The match as one chair sees it: itself first. Nothing is hidden in parchís, the board is the same for everyone. */
export function parchisFrom(s: ParchisState, seat: number): ParchisState {
  const n = s.config.seats, rel = (x: number) => (x - seat + n) % n;
  return {
    ...s, turn: rel(s.turn), first: rel(s.first), winner: s.winner === null ? null : rel(s.winner),
    colours: turn(s.colours, seat), pieces: turn(s.pieces, seat).map((p) => [...p]), wins: turn(s.wins, seat),
  };
}
export const parchisEventsFrom = (events: ParchisEvent[], seat: number, n: number): ParchisEvent[] =>
  events.map((e) => ({ ...e, seat: (e.seat - seat + n) % n, ...('by' in e ? { by: (e.by - seat + n) % n } : {}) }));
