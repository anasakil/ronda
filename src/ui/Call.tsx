import type { CSSProperties, ReactNode } from 'react';
import { Avatar } from './Avatar';
import { Star } from './icons';

/**
 * What has just happened, on a band across the middle of the table: who, what, and what it is worth.
 * Saffron when it is good for this player, red when it is not. Only opacity and transform move.
 */
export function Call({ good, big = false, wait = 0, last = 1200, faces = [], icon, name, children, worth }: {
  good: boolean; big?: boolean; wait?: number; last?: number; faces?: number[]; icon?: ReactNode; name?: string; children: ReactNode; worth?: string;
}) {
  return (
    <div className={`call ${good ? '' : 'bad'} ${big ? 'big' : ''}`} style={{ '--wait': `${wait}ms`, '--last': `${last}ms` } as CSSProperties}>
      <i className="band" />
      <div className="call-in">
        {icon ? <span className="call-icon">{icon}</span> : faces.length > 0 && <span className="call-faces">{faces.map((f, i) => <span key={i} className="portrait"><Avatar seat={f} /></span>)}</span>}
        <p dir="auto">{name && <small>{name}</small>}<strong>{children}</strong></p>
        {worth && <span className="worth"><Star /><b dir="ltr">{worth}</b></span>}
      </div>
    </div>
  );
}
