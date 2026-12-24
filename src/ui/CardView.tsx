import { createContext, useContext, type CSSProperties } from 'react';
import { cardUrl, type DeckName } from './deck';

export const Deck = createContext<DeckName>('maroc');

export function Face({ id, deck, className = '', style }: { id: string; deck?: DeckName; className?: string; style?: CSSProperties }) {
  const current = useContext(Deck);
  return (
    <span className={`face ${className}`} style={style}>
      <img src={cardUrl(deck ?? current, id)} alt="" draggable={false} decoding="sync" />
    </span>
  );
}
export const Back = () => <span className="face back" />;
