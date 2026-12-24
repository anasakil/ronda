import { useEffect, useState } from 'react';

export type DeckName = 'maroc' | 'classic';

const files = import.meta.glob<string>('../assets/cards/*/*.webp', { eager: true, query: '?url', import: 'default' });
export const cardUrl = (deck: DeckName, id: string): string => files[`../assets/cards/${deck}/${id}.webp`];

/** Decoded pictures are kept, so a card never blinks or loads while it is moving. */
const kept = new Map<string, HTMLImageElement>();
const loaded: Record<DeckName, number> = { maroc: 0, classic: 0 };
const started = new Set<DeckName>();
const watchers = new Set<() => void>();

export function loadDeck(deck: DeckName, first: string[] = []) {
  if (started.has(deck)) return;
  started.add(deck);
  const urls = Object.keys(files).filter((k) => k.includes(`/${deck}/`));
  const rank = (k: string) => (first.some((id) => k.endsWith(`/${id}.webp`)) ? 0 : 1);
  for (const key of urls.sort((a, b) => rank(a) - rank(b))) {
    const img = new Image();
    kept.set(files[key], img);
    const done = () => { loaded[deck]++; watchers.forEach((w) => w()); };
    img.src = files[key];
    // A missing picture must not block the game.
    img.decode().then(done, done);
  }
}

/** From 0 to 1. */
export function useDeck(deck: DeckName): number {
  const [, tick] = useState(0);
  useEffect(() => {
    const w = () => tick((n) => n + 1);
    watchers.add(w);
    loadDeck(deck);
    w();
    return () => { watchers.delete(w); };
  }, [deck]);
  return Math.min(1, loaded[deck] / 40);
}
