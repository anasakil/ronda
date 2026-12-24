import { useEffect, useRef, type ReactNode } from 'react';
import { DECK } from '../game/cards';
import { Face } from './CardView';
import { CloseIcon } from './icons';
import type { Dict } from './i18n';

export function Sheet({ label, children, onClose, className = '' }: { label: string; children: ReactNode; onClose?: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} className={`sheet ${className}`}
      onCancel={(e) => { e.preventDefault(); onClose?.(); }}
      onClick={(e) => { if (e.target === ref.current) onClose?.(); }}>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}

const card = (id: string) => DECK.find((c) => c.id === id)!;

export function Rules({ t, onClose }: { t: Dict; onClose: () => void }) {
  return (
    <Sheet label={t.rules} onClose={onClose} className="rules">
      <header>
        <h2>{t.rules}</h2>
        <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
      </header>
      <h3>{t.r.goal}</h3>
      <p>{t.r.goalT}</p>
      <h3>{t.r.turn}</h3>
      <p>{t.r.turnT}</p>
      <figure>
        <div dir="ltr" className="example">
          <Face card={card('swords-06')} className="played" />
          {['cups-06', 'coins-07', 'clubs-10'].map((id) => <Face key={id} card={card(id)} className="hit" />)}
          <Face card={card('coins-12')} />
        </div>
        <figcaption>{t.r.ex}</figcaption>
      </figure>
      <h3>{t.r.pts}</h3>
      <ul>
        {t.r.list.map(([name, what, pts]) => (
          <li key={name}><strong>{name}</strong><span>{what}</span><b>{pts}</b></li>
        ))}
      </ul>
      <p>{t.r.calls}</p>
      <h3>{t.r.end}</h3>
      <p>{t.r.endT}</p>
      <p className="credit">{t.r.credit}</p>
    </Sheet>
  );
}
