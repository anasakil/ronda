import { useRef, useState } from 'react';
import { cleanCode, cleanName, CODE_LENGTH, FACES } from '../online/protocol';
import { Avatar } from './Avatar';
import { CopyIcon, EyeIcon, HomeIcon, PlusIcon, ShareIcon, SwapIcon } from './icons';
import type { Dict } from './i18n';
import { isKantConfig } from '../game/kant';
import { isHezConfig } from '../game/hez';
import { isDamaConfig } from '../game/dama';
import { isCupCode, type CupKind } from '../online/cup';
import { RuleLine } from './GameRules';
import { Pick } from './controls';
import { gameName } from './games';
import { EndActions } from './parts';
import { Sheet } from './Sheet';
import type { Settings } from './storage';
import { createTable, type Online } from './useOnline';

interface Who { t: Dict; name: string; face: number; onFace: (f: number) => void; onName: (n: string) => void }

/** The player's name and portrait, asked for the same way everywhere. */
function useWho({ t, name, face, onFace, onName }: Who) {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const clean = cleanName(draft);
  /** Says what is missing instead of leaving a grey button. */
  const named = () => { if (clean) { onName(clean); return true; } setError(t.needName); field.current?.focus(); return false; };
  const form = (
    <>
      <label className="field" htmlFor="player-name"><span>{t.on.name}</span>
        <input ref={field} id="player-name" value={draft} maxLength={14} autoComplete="nickname" enterKeyHint="done" onChange={(e) => { setDraft(e.target.value); setError(''); }} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="faces" role="radiogroup" aria-label={t.on.face}>
        {Array.from({ length: FACES }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={i === face} aria-label={`${t.on.face} ${i + 1}`} onClick={() => onFace(i)}><span className="portrait"><Avatar seat={i} /></span></button>
        ))}
      </div>
    </>
  );
  return { form, named, setError };
}

/** The rules are set already: choose the format, say who you are, open the table. */
export function Invite({ settings, onJoin, onBack, onClose, ...who }: Who & { settings: Settings; onJoin: (code: string) => void; onBack: () => void; onClose: () => void }) {
  const { t } = who, { form, named, setError } = useWho(who);
  const [cup, setCup] = useState<CupKind | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (!named()) return;
    setBusy(true); setError('');
    try { onJoin(await createTable(settings, cup)); } catch { setError(cup ? t.cup.failed : t.on.openFailed); setBusy(false); }
  };
  return (
    <Sheet label={t.inviteFriends} title={t.inviteFriends} note={gameName(t, settings.game)} t={t} onBack={onBack} onClose={onClose} className="invite"
      foot={<button className="primary" disabled={busy} onClick={open}>{busy ? t.on.opening : cup === 'botola' ? t.cup.createBotola : cup ? t.cup.create : t.on.create}</button>}>
      {settings.game !== 'kant' && (
        <Pick label={t.format} value={cup ?? 'one'} options={[['one', t.cup.one, t.cup.oneHint], ['playoff', t.cup.playoff, t.cup.hint], ['botola', t.cup.botola, t.cup.botolaHint]]} onChange={(v) => setCup(v === 'one' ? null : v)} />
      )}
      {form}
    </Sheet>
  );
}

/** Come in with a code or a link, to play or to watch. */
export function Join({ invite, onJoin, onClose, ...who }: Who & { invite: string; onJoin: (code: string, watch: boolean) => void; onClose: () => void }) {
  const { t } = who, { form, named } = useWho(who);
  const [code, setCode] = useState(invite);
  const full = code.length === CODE_LENGTH;
  const join = (watch: boolean) => { if (full && named()) onJoin(code, watch); };
  return (
    <Sheet label={t.on.join} title={invite ? t.on.invited : t.joinCode} t={t} onClose={onClose} className="join"
      foot={<><button className="primary" disabled={!full} onClick={() => join(false)}>{full && isCupCode(code) ? t.cup.join : t.on.join}</button><button className="secondary" disabled={!full} onClick={() => join(true)}><EyeIcon />{t.watch.open}</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); join(false); }}>
        <label className="field" htmlFor="table-code"><span>{t.on.code}</span>
          <input id="table-code" dir="ltr" className="code" value={code} placeholder="•••••" autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(cleanCode(e.target.value))} />
        </label>
      </form>
      {form}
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
        {!c.human && !each && !watching && config.seats === 4 && <button className="sit" onClick={() => o.send({ t: 'sit', at })}><SwapIcon /><span className="sr">{t.on.sit}</span></button>}
      </li>
    );
  };
  return (
    <main className="lobby">
      <header><button className="icon" onClick={o.leave} aria-label={t.on.leave}><HomeIcon /></button><h1>{table.cup ? t.cup.name : watching ? t.watch.open : t.on.table}</h1><span className="which">{dama ? t.dama.name : kant ? t.kant.name : hez ? t.hez.name : t.ronda}</span></header>
      {table.cup ? (table.walkover !== null && <><p className="cup-note" role="status">{t.cup.walkover(table.chairs[table.walkover].name)}</p><EndActions online={o} over t={t} onNext={o.leave} onAgain={o.leave} onHome={o.leave} /></>) : <Ticket t={t} code={table.code} label={t.on.code} text={dama ? t.dama.invite : kant ? t.kant.invite : hez ? t.hez.invite : t.on.inviteText} />}
      <RuleLine t={t} config={config} />
      {!each && config.seats === 4 ? (
        <div className="teams">
          {[0, 1].map((team) => <section key={team}><h2>{watching ? '' : table.chairs[0].at % 2 === team ? t.us : t.them}</h2><ul className="seats">{[team, team + 2].map(chair)}</ul></section>)}
        </div>
      ) : <ul className="seats">{chairs.map((_, i) => chair(i))}</ul>}
      <div className="go">
        {table.cup ? table.walkover === null && <p className="wait-note" role="status">{watching ? t.watch.waiting : t.cup.waitOther}</p>
          : watching && people < config.seats ? <button className="primary" onClick={() => o.send({ t: 'sit', at: 0 })}>{t.watch.sit}</button>
          : host ? <button className="primary" onClick={() => o.send({ t: 'start' })}>{t.on.start}</button> : <p className="wait-note" role="status">{t.on.waitHost}</p>}
        {people < config.seats && !table.cup && <p className="hint">{t.on.fill}</p>}
      </div>
      {!o.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
    </main>
  );
}
