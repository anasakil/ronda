export type Suit = 'coins' | 'cups' | 'swords' | 'clubs';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export const SUITS: Suit[] = ['coins', 'cups', 'swords', 'clubs'];
export const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

/** Position in the sequence. 7 is followed by 10, so ranks are compared by index. */
export const rankIndex = (rank: Rank): number => RANKS.indexOf(rank);

/** Ids match the image file names in src/assets/cards. */
export const cardId = (suit: Suit, rank: Rank): string => `${suit}-${String(rank).padStart(2, '0')}`;

export const DECK: Card[] = SUITS.flatMap((suit) =>
  RANKS.map((rank) => ({ id: cardId(suit, rank), suit, rank })),
);

export type Rng = () => number;

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
