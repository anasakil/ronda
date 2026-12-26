import { useRef, useState } from 'react';
import { cleanCode, cleanName, CODE_LENGTH, FACES } from '../online/protocol';
import { Avatar } from './Avatar';
import { CloseIcon, CopyIcon, EyeIcon, HomeIcon, PlusIcon, ShareIcon, SwapIcon } from './icons';
import type { Dict } from './i18n';
import { isKantConfig } from '../game/kant';
import { isHezConfig } from '../game/hez';
import { isDamaConfig } from '../game/dama';
import { isCupCode } from '../online/cup';
import { Choice, gameLine, gameNames, PlayersChoice } from './Home';
import { EndActions } from './parts';
import { Sheet } from './Sheet';
import type { Settings } from './storage';
import { createTable, type Online } from './useOnline';

/** Choose a name, then open a table or join one with its code. */
export function Friends({ t, settings, set, name, face, onFace, invite, onName, onJoin, onClose }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; name: string; face: number; onFace: (f: number) => void; invite: string; onName: (n: string) => void; onJoin: (code: string, watch?: boolean) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [code, setCode] = useState(invite);
  const [cup, setCup] = useState(false);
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
    try { const c = await createTable(settings, cup); keep(); onJoin(c); } catch { setError(cup ? t.cup.failed : t.on.openFailed); setBusy(false); }
  };
  const join = (watch: boolean) => { if (named() && code.length === CODE_LENGTH) { keep(); onJoin(code, watch); } };
  const several = cup && settings.game === 'kant';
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
            <Choice label={t.cup.name} value={cup ? 1 : 0} options={[[0, t.cup.one], [1, t.cup.name]]} onChange={(v) => { setCup(v === 1); if (v === 1 && settings.game === 'kant') set({ game: 'dama' }); }} />
            <Choice label={t.game} value={settings.game} options={gameNames(t).filter(([g]) => !cup || g !== 'kant')} onChange={(game) => set({ game })} />
            {!cup && <PlayersChoice t={t} settings={settings} set={set} />}
          </div>
          <button className="primary" disabled={busy || several} onClick={open}>{busy ? t.on.opening : cup ? t.cup.create : t.on.create}</button>
          <p className="hint">{cup ? t.cup.hint : gameLine(t, settings)}</p>
          <p className="or"><span>{t.on.or}</span></p>
        </>
      )}
      <form className="join" onSubmit={(e) => { e.preventDefault(); join(false); }}>
        <label className="field" htmlFor="table-code">{t.on.code}
          <input id="table-code" dir="ltr" className="code" value={code} placeholder="•••••" autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(cleanCode(e.target.value))} />
        </label>
        <button className={invite ? 'primary' : 'secondary'} disabled={code.length !== CODE_LENGTH}>{code && isCupCode(code) ? t.cup.join : t.on.join}</button>
        {code.length === CODE_LENGTH && <button type="button" className="secondary look" onClick={() => join(true)}><EyeIcon />{t.watch.open}</button>}
      </form>
    </Sheet>
  );
}

/** The code, big enough to read aloud, and the ways to send it. */
export function Ticket({ t, code, label, text: line }: { t: Dict; code: string; label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}${location.pathname}#${code}`, text = `${line} ${link}`;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(link);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* closed by the player */ }
  };
  return (
    <section className="ticket">
      <p>{label}</p>
      <output dir="ltr">{code}</output>
      <div className="actions">
        <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><ShareIcon />WhatsApp</a>
        <button className="secondary" onClick={share}><CopyIcon />{copied ? t.on.copied : t.on.share}</button>
      </div>
    </section>
  );
}

/** The table before the match: who sits where, and how to invite. */
export function Lobby({ t, o }: { t: Dict; o: Online }) {
  const table = o.table;
  if (!table) return <main className="lobby"><p className="wait-note" role="status">{t.on.connecting}</p><button className="secondary" onClick={o.leave}>{t.home}</button></main>;
  const { config } = table, hez = isHezConfig(config), kant = isKantConfig(config), dama = isDamaConfig(config), each = hez || dama;
  const { watching } = table;
  const host = table.chairs[0].host && !watching;
  const chairs = [...table.chairs].sort((a, b) => a.at - b.at);
  const people = chairs.filter((c) => c.human).length;
  const chair = (at: number) => {
    const c = chairs[at], me = c === table.chairs[0] && !watching;
    return (
      <li key={at} className={`${c.human ? 'taken' : ''} ${me ? 'me' : ''} team${each ? (me ? 0 : 1) : at % 2}`}>
        <span className="portrait">{c.human ? <Avatar seat={c.face} /> : <PlusIcon />}</span>
        <strong dir="auto">{c.human ? c.name : t.freeSeat}</strong>
        <small>{me ? t.you : c.human ? (c.connected ? (c.host ? t.on.host : t.on.here) : t.on.away) : t.orComputer}</small>
        {!c.human && !each && !watching && config.seats === 4 && <button className="sit" onClick={() => o.send({ t: 'sit', at })}><SwapIcon />{t.on.sit}</button>}
      </li>
    );
  };
  return (
    <main className="lobby">
      <header><button className="icon" onClick={o.leave} aria-label={t.on.leave}><HomeIcon /></button><h1>{table.cup ? t.cup.name : watching ? t.watch.open : t.on.table}</h1><span className="which">{dama ? t.dama.name : kant ? t.kant.name : hez ? t.hez.name : t.ronda}</span></header>
      {table.cup ? (table.walkover !== null && <><p className="cup-note" role="status">{t.cup.walkover(table.chairs[table.walkover].name)}</p><EndActions online={o} over t={t} onNext={o.leave} onAgain={o.leave} onHome={o.leave} /></>) : <Ticket t={t} code={table.code} label={t.on.code} text={dama ? t.dama.invite : kant ? t.kant.invite : hez ? t.hez.invite : t.on.inviteText} />}
      {!each && config.seats === 4 ? (
        <div className="teams">
          {[0, 1].map((team) => <section key={team}><h2>{watching ? '' : table.chairs[0].at % 2 === team ? t.us : t.them}</h2><ul>{[team, team + 2].map(chair)}</ul></section>)}
        </div>
      ) : <ul className={`duel n${config.seats}`}>{chairs.map((_, i) => chair(i))}</ul>}
      <div className="go">
        {table.cup ? table.walkover === null && <p className="wait-note" role="status">{watching ? t.watch.waiting : t.cup.waitOther}</p>
          : watching && people < config.seats ? <button className="primary" onClick={() => o.send({ t: 'sit', at: 0 })}>{t.watch.sit}</button>
          : host ? <button className="primary" onClick={() => o.send({ t: 'start' })}>{t.on.start}</button> : <p className="wait-note" role="status">{t.on.waitHost}</p>}
        <p className="hint">{people < config.seats ? t.on.fill : hez || dama ? (config.wins === 1 ? t.hez.oneRound : t.hez.rounds(config.wins)) : `${(config as { target: number }).target} ${t.points}`}</p>
      </div>
      {!o.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
    </main>
  );
}
