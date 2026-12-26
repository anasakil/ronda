import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Face } from './CardView';
import { MiniBoard } from './capArt';
import { CloseIcon, Star } from './icons';
import type { Dict } from './i18n';

export function Sheet({ label, children, onClose, className = '', festive = false }: { label: string; children: ReactNode; onClose?: () => void; className?: string; festive?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Focus goes to the panel itself: a ring on a button nobody touched looks like a mistake.
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={label} className={`sheet ${className}`}
      onCancel={(e) => { e.preventDefault(); onClose?.(); }}
      onClick={(e) => { if (e.target === ref.current) onClose?.(); }}>
      <div className="sheet-body">{children}</div>
      {festive && <div className="stars" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <Star key={i} />)}</div>}
    </dialog>
  );
}

export function Rules({ t, first, onClose }: { t: Dict; first: 'ronda' | 'hez' | 'kant' | 'dama'; onClose: () => void }) {
  const [game, setGame] = useState(first);
  const { intro, sections } = game === 'dama' ? t.dama : game === 'kant' ? t.kant : game === 'hez' ? t.hez : t;
  return (
    <Sheet label={t.rules} onClose={onClose} className="rules">
      <header>
        <div className="which-rules" role="radiogroup" aria-label={t.rules}>
          {([['ronda', t.ronda], ['hez', t.hez.name], ['kant', t.kant.name], ['dama', t.dama.name]] as const).map(([id, name]) => <button key={id} role="radio" aria-checked={game === id} onClick={() => { setGame(id); }}>{name}</button>)}
        </div>
        <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
      </header>
      <nav aria-label={t.rules} className="chips">
        {sections.map((s, i) => (
          <button key={s.title} onClick={() => document.getElementById(`rule${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{s.title}</button>
        ))}
      </nav>
      <p className="intro">{intro}</p>
      {sections.map((s, i) => (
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
          {s.boards && <div className="examples">{s.boards.map(([rows, caption]) => <figure key={caption} className="on-board"><MiniBoard rows={rows} /><figcaption>{caption}</figcaption></figure>)}</div>}
        </section>
      ))}
      {game !== 'dama' && <p className="credit">{t.credit}</p>}
    </Sheet>
  );
}
