import { useEffect, useRef } from 'react';
import { isDamaConfig } from '../game/dama';
import { isHezConfig } from '../game/hez';
import { CUP_MAX, isLive, myMatch, type CupInfo, type CupMatch } from '../online/cup';
import type { AnyConfig } from '../online/protocol';
import { Avatar } from './Avatar';
import { Ticket } from './Friends';
import { rounds } from './Home';
import type { Dict } from './i18n';
import { CupIcon, EyeIcon, HomeIcon, Star } from './icons';
import type { CupLink } from './useCup';

const what = (t: Dict, c: AnyConfig) => (isDamaConfig(c) ? `${t.dama.name}, ${rounds(t, c.wins)}` : isHezConfig(c) ? `${t.hez.name}, ${rounds(t, c.wins)}` : `${t.ronda}, ${(c as { target: number }).target} ${t.points}`);
const nameOf = (c: CupInfo, i: number | null) => (i === null ? '' : c.players[i].name);

/** Other matches that can be watched now. */
export const liveMatches = (c: CupInfo) => c.rounds.flat().filter((m) => isLive(m) && !m.p.includes(c.me < 0 ? null : c.me));

export function CupPage({ t, link, onLeave, onEnter }: { t: Dict; link: CupLink; onLeave: () => void; onEnter: (table: string) => void }) {
  const { cup } = link;
  if (!cup) return <main className="lobby"><p className="wait-note" role="status">{t.on.connecting}</p><button className="secondary" onClick={onLeave}>{t.home}</button></main>;
  return (
    <main className={`lobby cup ${cup.status}`}>
      <header>
        <button className="icon" onClick={onLeave} aria-label={t.cup.leave}><HomeIcon /></button>
        <h1>{t.cup.name}</h1><span className="which">{what(t, cup.config)}</span>
      </header>
      {cup.status === 'lobby' ? <Gather t={t} cup={cup} link={link} /> : <Bracket t={t} cup={cup} link={link} onEnter={onEnter} />}
      {!link.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
    </main>
  );
}

function Gather({ t, cup, link }: { t: Dict; cup: CupInfo; link: CupLink }) {
  const host = cup.players[cup.me]?.host, here = cup.players.filter((p) => p.here).length;
  return (
    <>
      <Ticket t={t} code={cup.code} label={t.cup.code} text={t.cup.invite} />
      <section className="crowd" aria-label={t.cup.players(cup.players.length)}>
        <h2>{t.cup.players(cup.players.length)}{cup.visitors > 0 && <small><EyeIcon />{cup.visitors}</small>}</h2>
        <ul>
          {cup.players.map((p, i) => (
            <li key={i} className={`taken ${i === cup.me ? 'me' : ''} ${p.here ? '' : 'gone'}`}><span className="portrait"><Avatar seat={p.face} /></span><strong dir="auto">{p.name}</strong><small>{p.host ? t.on.host : p.here ? '' : t.on.away}</small></li>
          ))}
        </ul>
      </section>
      <div className="go">
        {cup.me < 0 ? (cup.players.length < CUP_MAX ? <button className="primary" onClick={() => link.send({ t: 'join' })}>{t.cup.join}</button> : <p className="wait-note">{t.cup.waitHost}</p>)
          : host ? <button className="primary" disabled={here < 2} onClick={() => link.send({ t: 'start' })}>{t.cup.start}</button>
            : <p className="wait-note" role="status">{t.cup.waitHost}</p>}
        <p className="hint">{here < 2 ? t.cup.need : t.cup.hint}</p>
      </div>
    </>
  );
}

function Bracket({ t, cup, link, onEnter }: { t: Dict; cup: CupInfo; link: CupLink; onEnter: (table: string) => void }) {
  const mine = myMatch(cup), me = cup.players[cup.me], champion = cup.champion === null ? null : cup.players[cup.champion];
  const round = cup.rounds.findIndex((r) => r.some((m) => m.winner === null));
  // On a phone the round being played is brought into view.
  const now = useRef<HTMLElement>(null);
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [round]);
  return (
    <>
      {champion ? (
        <section className="champion">
          <span className="crown"><Star /><span className="portrait"><Avatar seat={champion.face} /></span></span>
          <p>{cup.champion === cup.me ? t.cup.youWin : t.cup.champion}</p>
          <strong dir="auto">{champion.name}</strong>
          {me?.host && <button className="primary" onClick={() => link.send({ t: 'again' })}>{t.cup.again}</button>}
        </section>
      ) : mine ? (
        <section className="my-match"><p dir="auto">{t.cup.yours(nameOf(cup, mine.p.find((p) => p !== cup.me)!))}</p><button className="primary" onClick={() => onEnter(mine.table!)}>{t.cup.play}</button></section>
      ) : <p className="cup-note" role="status">{me ? (me.out ? t.cup.out : t.cup.through) : t.watch.you}</p>}
      <div className="bracket" style={{ '--rounds': cup.rounds.length } as React.CSSProperties}>
        {cup.rounds.map((ms, r) => (
          <section key={r} ref={r === round ? now : undefined} className={r === round ? 'now' : ''}>
            <h2>{t.cup.stage(cup.rounds.length - 1 - r)}</h2>
            <ul>{ms.map((m, i) => <Match key={i} t={t} cup={cup} m={m} onEnter={onEnter} />)}</ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Match({ t, cup, m, onEnter }: { t: Dict; cup: CupInfo; m: CupMatch; onEnter: (table: string) => void }) {
  const live = isLive(m), own = cup.me >= 0 && m.p.includes(cup.me), done = m.winner !== null;
  const forfeit = done && !m.bye && m.score[0] === 0 && m.score[1] === 0;
  return (
    <li className={`match ${live ? 'live' : ''} ${own ? 'own' : ''}`}>
      {m.p.map((p, k) => (m.bye && p === null ? null : (
        <div key={k} className={done ? (m.winner === p ? 'won' : 'lost') : ''}>
          <span className="portrait">{p !== null && <Avatar seat={cup.players[p].face} />}</span>
          <strong dir="auto">{p === null ? '…' : cup.players[p].name}</strong>
          {!m.bye && m.table && <b key={m.score[k]}>{m.score[k]}</b>}
        </div>
      )))}
      {m.bye ? <p>{t.cup.bye}</p> : forfeit ? <p>{t.cup.forfeit}</p> : live ? (
        <p><span className="live-dot">{t.cup.live}</span><button onClick={() => onEnter(m.table!)}>{own ? <><CupIcon />{t.play}</> : <><EyeIcon />{t.watch.open}</>}</button></p>
      ) : !done && <p>{t.cup.soon}</p>}
    </li>
  );
}
