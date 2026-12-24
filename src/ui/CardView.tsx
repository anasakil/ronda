import type { CSSProperties } from 'react';
import type { Card } from '../game/cards';

const url = (id: string) => `./cards/${id}.webp`;

export function Face({ card, className = '', style }: { card: Card; className?: string; style?: CSSProperties }) {
  return (
    <span className={`face ${className}`} style={style}>
      <img src={url(card.id)} alt="" draggable={false} />
      <b>{card.rank}</b>
    </span>
  );
}
export const Back = () => <span className="face back" />;
