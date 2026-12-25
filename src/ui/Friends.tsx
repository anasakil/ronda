import { useRef, useState } from 'react';
import { cleanCode, cleanName, CODE_LENGTH, FACES } from '../online/protocol';
import { Avatar } from './Avatar';
import { CloseIcon, CopyIcon, HomeIcon, PlusIcon, ShareIcon, SwapIcon } from './icons';
import type { Dict } from './i18n';
import { isKantConfig } from '../game/kant';
import { isHezConfig } from '../game/hez';
import { Choice, gameLine, PlayersChoice } from './Home';
import { Sheet } from './Sheet';
import type { Settings } from './storage';
import { createTable, type Online } from './useOnline';

/** Choose a name, then open a table or join one with its code. */
export function Friends({ t, settings, set, name, face, onFace, invite, onName, onJoin, onClose }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; name: string; face: number; onFace: (f: number) => void; invite: string; onName: (n: string) => void; onJoin: (code: string) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [code, setCode] = useState(invite);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ok = cleanName(draft).length > 0;
  const keep = () => { onName(cleanName(draft)); };
  const field = useRef<HTMLInputElement>(null);
  /** Says what is missing instead of leaving a grey button. */
  const named = () => { if (!ok) { setError(t.needName); field.current?.focus(); } return ok; };
  const open = async () => {
    if (!named()) return;
    setBusy(true); setError('');
    try { const c = await createTable(settings); keep(); onJoin(c); } catch { setError(t.on.openFailed); setBusy(false); }
  };
  const join = () => { if (named() && code.length === CODE_LENGTH) { keep(); onJoin(code); } };
  return (
    <Sheet label={t.on.friends} onClose={onClose} className="friends">
      <header>
        <h2>{invite ? t.on.invited : t.on.friends}</h2>
        <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
      </header>
      <label className="field" htmlFor="player-name">{t.on.name}
        <input ref={field} id="player-name" value={draft} maxLength={14} autoComplete="nickname" enterKeyHint="done" onChange={(e) => { setDraft(e.target.value); setError(''); }} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="faces" role="radiogroup" aria-label={t.on.face}>
        {Array.from({ length: FACES }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={i === face} aria-label={`${t.on.face} ${i + 1}`} onClick={() => onFace(i)}><span className="portrait"><Avatar seat={i} /></span></button>
        ))}
      </div>
      {!invite && (
        <>
          <div className="pick">
            <Choice label={t.game} value={settings.game} options={[['ronda', t.ronda], ['hez', t.hez.name], ['kant', t.kant.name]]} onChange={(game) => set({ game })} />
            <PlayersChoice t={t} settings={settings} set={set} />
          </div>
          <button className="primary" disabled={busy} onClick={open}>{busy ? t.on.opening : t.on.create}</button>
          <p className="hint">{gameLine(t, settings)}</p>
          <p className="or"><span>{t.on.or}</span></p>
        </>
      )}
      <form className="join" onSubmit={(e) => { e.preventDefault(); join(); }}>
        <label className="field" htmlFor="table-code">{t.on.code}
          <input id="table-code" dir="ltr" className="code" value={code} placeholder="•••••" autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(cleanCode(e.target.value))} />
        </label>
        <button className={invite ? 'primary' : 'secondary'} disabled={code.length !== CODE_LENGTH}>{t.on.join}</button>
      </form>
    </Sheet>
  );
}

/** The table before the match: who sits where, and how to invite. */
export function Lobby({ t, o }: { t: Dict; o: Online }) {
  const [copied, setCopied] = useState(false);
  const table = o.table;
  if (!table) return <main className="lobby"><p className="wait-note" role="status">{t.on.connecting}</p><button className="secondary" onClick={o.leave}>{t.home}</button></main>;
  const link = `${location.origin}${location.pathname}#${table.code}`;
  const { config } = table, hez = isHezConfig(config), kant = isKantConfig(config);
  const text = `${kant ? t.kant.invite : hez ? t.hez.invite : t.on.inviteText} ${link}`;
  const host = table.chairs[0].host;
  const chairs = [...table.chairs].sort((a, b) => a.at - b.at);
  const people = chairs.filter((c) => c.human).length;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(link);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* closed by the player */ }
  };
  const chair = (at: number) => {
    const c = chairs[at], me = c === table.chairs[0];
    return (
      <li key={at} className={`${c.human ? 'taken' : ''} ${me ? 'me' : ''} team${hez ? (me ? 0 : 1) : at % 2}`}>
        <span className="portrait">{c.human ? <Avatar seat={c.face} /> : <PlusIcon />}</span>
        <strong dir="auto">{c.human ? c.name : t.freeSeat}</strong>
        <small>{me ? t.you : c.human ? (c.connected ? (c.host ? t.on.host : t.on.here) : t.on.away) : t.orComputer}</small>
        {!c.human && !hez && config.seats === 4 && <button className="sit" onClick={() => o.send({ t: 'sit', at })}><SwapIcon />{t.on.sit}</button>}
      </li>
    );
  };
  return (
    <main className="lobby">
      <header><button className="icon" onClick={o.leave} aria-label={t.on.leave}><HomeIcon /></button><h1>{t.on.table}</h1><span className="which">{kant ? t.kant.name : hez ? t.hez.name : t.ronda}</span></header>
      <section className="ticket">
        <p>{t.on.code}</p>
        <output dir="ltr">{table.code}</output>
        <div className="actions">
          <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><ShareIcon />WhatsApp</a>
          <button className="secondary" onClick={share}><CopyIcon />{copied ? t.on.copied : t.on.share}</button>
        </div>
      </section>
      {!hez && config.seats === 4 ? (
        <div className="teams">
          {[0, 1].map((team) => <section key={team}><h2>{table.chairs[0].at % 2 === team ? t.us : t.them}</h2><ul>{[team, team + 2].map(chair)}</ul></section>)}
        </div>
      ) : <ul className={`duel n${config.seats}`}>{chairs.map((_, i) => chair(i))}</ul>}
      <div className="go">
        {host ? <button className="primary" onClick={() => o.send({ t: 'start' })}>{t.on.start}</button> : <p className="wait-note" role="status">{t.on.waitHost}</p>}
        <p className="hint">{people < config.seats ? t.on.fill : hez ? (config.wins === 1 ? t.hez.oneRound : t.hez.rounds(config.wins)) : `${config.target} ${t.points}`}</p>
      </div>
      {!o.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
    </main>
  );
}
