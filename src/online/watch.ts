import type { Card } from '../game/cards';
import { isDama } from '../game/dama';
import { isKant } from '../game/kant';
import { isWahda } from '../game/wahda';
import { isParchis } from '../game/parchis';
import { W_HIDDEN } from './wahdaView';
import { isQuinze } from '../game/quinze';
import { blindQuinze } from './quinzeView';
import type { AnyGame } from './protocol';

const HIDDEN: Card = { id: '?', suit: 'coins', rank: 1 };
/** What a visitor may see: the table, but nobody's cards and nobody's secret sign. */
export function blind<T extends AnyGame>(g: T): T {
  if (isDama(g) || isParchis(g)) return g;
  if (isQuinze(g)) return blindQuinze(g) as T;
  if (isWahda(g)) return { ...g, drawn: g.drawn && '?', hands: g.hands.map((h) => h.map(() => W_HIDDEN)) };
  if (isKant(g) && (g.phase === 'roundEnd' || g.phase === 'over')) return g;
  return { ...g, hands: g.hands.map((h) => h.map(() => HIDDEN)), ...(isKant(g) ? { signs: [null, null] } : {}) };
}
