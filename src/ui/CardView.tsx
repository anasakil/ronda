import type { CSSProperties } from 'react';

export function Face({ id, className = '', style }: { id: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={`face ${className}`} style={style}>
      <img src={`./cards/${id}.webp`} alt="" draggable={false} />
    </span>
  );
}
export const Back = () => <span className="face back" />;
