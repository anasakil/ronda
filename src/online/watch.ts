import type { Card } from '../game/cards';
import { isDama } from '../game/dama';
import { isKant } from '../game/kant';
import type { AnyGame } from './protocol';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
/** What a visitor may see: the table, but nobody's cards and nobody's secret sign. */
export function blind<T extends AnyGame>(g: T): T {
  if (isDama(g)) return g;
  if (isKant(g) && (g.phase === 'roundEnd' || g.phase === 'over')) return g;
  return { ...g, hands: g.hands.map((h) => h.map(() => HIDDEN)), ...(isKant(g) ? { signs: [null, null] } : {}) };
}
