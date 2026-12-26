import { isDamaConfig } from '../game/dama';
import { isHezConfig } from '../game/hez';
import { CUP_MAX, isLive, myMatch, playoff, reachable, standings, type CupInfo, type CupMatch } from '../online/cup';
import type { AnyConfig } from '../online/protocol';
import { Avatar } from './Avatar';
import { Ticket } from './Friends';
import type { Dict } from './i18n';
import { EyeIcon, HomeIcon, Star } from './icons';
import { RuleChips } from './GameRules';
import { Plan } from './Plan';
import type { CupLink } from './useCup';

const what = (t: Dict, c: AnyConfig) => (isDamaConfig(c) ? t.dama.name : isHezConfig(c) ? t.hez.name : t.ronda);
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
        <h1>{cup.kind === 'botola' ? t.cup.botola : t.cup.playoff}</h1><span className="which">{what(t, cup.config)}</span>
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
      <RuleChips t={t} config={cup.config} />
      <section className="crowd" aria-label={t.cup.players(cup.players.length)}>
        <h2>{t.cup.players(cup.players.length)}{cup.visitors > 0 && <small><EyeIcon />{cup.visitors}</small>}</h2>
        <ul>
          {cup.players.map((p, i) => (
            <li key={i} className={`taken ${i === cup.me ? 'me' : ''} ${p.here ? '' : 'gone'}`}><span className="portrait"><Avatar seat={p.face} /></span><strong dir="auto">{p.name}</strong><small>{p.host ? t.on.host : p.here ? '' : t.on.away}</small></li>
          ))}
        </ul>
      </section>
      <div className="go">
        {cup.me < 0 ? (cup.players.length < CUP_MAX[cup.kind] ? <button className="primary" onClick={() => link.send({ t: 'join' })}>{t.cup.join}</button> : <p className="wait-note">{t.cup.waitHost}</p>)
          : host ? <button className="primary" disabled={here < 2} onClick={() => link.send({ t: 'start' })}>{t.cup.start}</button>
            : <p className="wait-note" role="status">{t.cup.waitHost}</p>}
        <p className="hint">{here < 2 ? t.cup.need : cup.kind === 'botola' ? t.cup.drawnBotola : t.cup.drawn}</p>
      </div>
      {here >= 2 && cup.kind === 'playoff' && <Plan t={t} rounds={playoff(Array(here).fill(-1))} players={[]} me={-1} champion={null} />}
    </>
  );
}

function Bracket({ t, cup, link, onEnter }: { t: Dict; cup: CupInfo; link: CupLink; onEnter: (table: string) => void }) {
  const mine = myMatch(cup), me = cup.players[cup.me], champion = cup.champion === null ? null : cup.players[cup.champion];
  const round = cup.rounds.findIndex((r) => r.some((m, i) => m.winner === null && (reachable(cup.rounds, cup.rounds.indexOf(r), i, 0) || reachable(cup.rounds, cup.rounds.indexOf(r), i, 1))));
  const live = liveMatches(cup), league = cup.kind === 'botola';
  const left = cup.rounds.flat().some((m) => m.winner === null && m.p.includes(cup.me));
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
      ) : <p className="cup-note" role="status">{me ? (league ? (left ? t.cup.between : t.cup.done) : me.out ? t.cup.out : t.cup.through) : t.watch.you}</p>}
      {league ? <Standings t={t} cup={cup} /> : <>{round >= 0 && <h2 className="round-name">{t.cup.stage(cup.rounds.length - 1 - round)}</h2>}
        <Plan t={t} rounds={cup.rounds} players={cup.players} me={cup.me} champion={cup.champion} onEnter={onEnter} /></>}
      {live.length > 0 && <ul className="live-list">{live.map((m) => <Match key={m.table} t={t} cup={cup} m={m} onEnter={onEnter} />)}</ul>}
      {league && <Days t={t} cup={cup} />}
    </>
  );
}

/** A match being played, with full names and a big button. */
function Match({ t, cup, m, onEnter }: { t: Dict; cup: CupInfo; m: CupMatch; onEnter: (table: string) => void }) {
  return (
    <li className="match">
      {m.p.map((p, k) => <div key={k}><span className="portrait"><Avatar seat={cup.players[p!].face} /></span><strong dir="auto">{cup.players[p!].name}</strong><b key={m.score[k]}>{m.score[k]}</b></div>)}
      <p><span className="live-dot">{t.cup.live}</span><button onClick={() => onEnter(m.table!)}><EyeIcon />{t.watch.open}</button></p>
    </li>
  );
}

function Standings({ t, cup }: { t: Dict; cup: CupInfo }) {
  const rows = standings(cup.rounds, cup.players.length);
  return (
    <table className="standings">
      <caption>{t.cup.table}</caption>
      <thead><tr><th /><th />{t.cup.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => {
          const p = cup.players[r.player];
          return (
            <tr key={r.player} className={`${r.player === cup.me ? 'me' : ''} ${i === 0 && r.points ? 'first' : ''}`}>
              <td>{i + 1}</td><th scope="row"><span><span className="portrait"><Avatar seat={p.face} /></span><strong dir="auto">{p.name}</strong></span></th>
              <td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td><td dir="ltr">{r.diff > 0 ? `+${r.diff}` : r.diff}</td><td><b key={r.points}>{r.points}</b></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Every match of the league, day by day. */
function Days({ t, cup }: { t: Dict; cup: CupInfo }) {
  return (
    <div className="days">
      {cup.rounds.map((ms, d) => (
        <section key={d}>
          <h2>{t.cup.day(d + 1)}</h2>
          <ul>
            {ms.map((m, i) => (
              <li key={i} dir="ltr" className={`days-row ${m.p.includes(cup.me < 0 ? null : cup.me) ? 'me' : ''}`}>
                {m.p.map((p, k) => <span key={k} dir="auto" className={m.winner === null ? '' : m.winner === p ? 'won' : 'lost'}>{cup.players[p!].name}</span>)}
                <b className={isLive(m) ? 'live' : ''}>{m.table ? (m.winner !== null && m.score[0] === m.score[1] ? t.cup.forfeit : `${m.score[0]} – ${m.score[1]}`) : '–'}</b>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
