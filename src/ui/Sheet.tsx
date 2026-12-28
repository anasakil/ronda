import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Face } from './CardView';
import { WahdaFace } from './wahdaArt';
import type { GameName } from './storage';
import { MiniBoard } from './capArt';
import { gameNames } from './games';
import { BackIcon, CloseIcon } from './icons';
import type { Dict } from './i18n';

/**
 * Every panel of the app: from the bottom edge on a phone, in the middle on a wide screen.
 * The title and the buttons stay in place, only the content between them moves.
 */
export function Sheet({ label, title, note, foot, children, onClose, onBack, t, className = '' }: {
  label: string; title?: ReactNode; note?: ReactNode; foot?: ReactNode; children?: ReactNode; onClose?: () => void; onBack?: () => void; t?: Dict; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Focus goes to the panel itself: a ring on a button nobody touched looks like a mistake.
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={label} className={`sheet ${className}`}
      onCancel={(e) => { e.preventDefault(); onClose?.(); }}
      onClick={(e) => { if (e.target === ref.current) onClose?.(); }}>
      <div className="sheet-in">
        {title && (
          <header>
            {onBack && <button className="icon go-back" onClick={onBack} aria-label={t?.back}><BackIcon /></button>}
            <h2 dir="auto">{title}{note && <small>{note}</small>}</h2>
            {onClose && t && <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>}
          </header>
        )}
        {children && <div className="sheet-body">{children}</div>}
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  );
}

export function Rules({ t, first, onClose }: { t: Dict; first: GameName; onClose: () => void }) {
  const [game, setGame] = useState(first);
  const { intro, sections } = game === 'ronda' ? t : t[game];
  const Card = game === 'wahda' ? WahdaFace : Face;
  return (
    <Sheet label={t.rules} title={t.rules} t={t} onClose={onClose} className="rules">
      <div className="tabs" role="radiogroup" aria-label={t.game}>
        {gameNames(t).map(([id, name]) => <button key={id} role="radio" aria-checked={game === id} onClick={() => setGame(id)}>{name}</button>)}
      </div>
      <p className="intro">{intro}</p>
      {sections.map((s) => (
        <section key={s.title}>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
          {s.ex.length > 0 && (
            <div className="examples">
              {s.ex.map(([played, others, caption, points]) => (
                <figure key={caption}>
                  <div dir="ltr">
                    {played && <Card id={played} className="played" />}
                    {others.split(' ').map((id) => <Card key={id} id={id} className={played ? 'hit' : ''} />)}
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
      {game !== 'dama' && game !== 'wahda' && game !== 'parchis' && <p className="credit">{t.credit}</p>}
    </Sheet>
  );
}
