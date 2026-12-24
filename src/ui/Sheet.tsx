import { useEffect, useRef, type ReactNode } from 'react';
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

export function Rules({ t, onClose }: { t: Dict; onClose: () => void }) {
  return (
    <Sheet label={t.rules} onClose={onClose} className="rules">
      <header>
        <h2>{t.rules}</h2>
        <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
      </header>
      <nav aria-label={t.rules} className="chips">
        {t.sections.map((s, i) => (
          <button key={s.title} onClick={() => document.getElementById(`rule${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{s.title}</button>
        ))}
      </nav>
      <p className="intro">{t.intro}</p>
      {t.sections.map((s, i) => (
        <section key={s.title} id={`rule${i}`}>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
          {s.ex.length > 0 && (
            <div className="examples">
              {s.ex.map(([played, others, caption, points]) => (
                <figure key={caption}>
                  <div dir="ltr">
                    {played && <Face id={played} className="played" />}
                    {others.split(' ').map((id) => <Face key={id} id={id} className={played ? 'hit' : ''} />)}
                  </div>
                  {points && <b dir="ltr">{points}</b>}
                  <figcaption>{caption}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      ))}
      <p className="credit">{t.credit}</p>
    </Sheet>
  );
}
