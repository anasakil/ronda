import { useId } from 'react';
import { Face } from './CardView';
import { MiniBoard } from './capArt';
import { ChatIcon, GearIcon, RulesIcon } from './icons';
import { LANGS, type Dict } from './i18n';
import { load, type Record_, type Settings } from './storage';
import { Tally } from './Tally';

const FAN = ['clubs-03', 'swords-11', 'coins-01', 'cups-10', 'coins-12'];
const KANT_FAN = ['swords-11', 'coins-07', 'cups-07', 'swords-07', 'clubs-07'];
const HEZ_FAN = ['coins-01', 'cups-11', 'swords-02', 'clubs-02', 'coins-07'];

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  const name = useId(); // the same choice can be on screen twice, on the page and in a sheet
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="segments" style={{ '--n': options.length, '--i': options.findIndex(([v]) => v === value) } as React.CSSProperties}>
        {options.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const FAN_CARDS = [...new Set([...FAN, ...HEZ_FAN, ...KANT_FAN])];
export const gameNames = (t: Dict): [Settings['game'], string][] => [['ronda', t.ronda], ['hez', t.hez.name], ['kant', t.kant.name], ['dama', t.dama.name]];
export const rounds = (t: Dict, n: number) => (n === 1 ? t.hez.oneRound : t.hez.rounds(n));
/** One line that says what will be played. */
export const gameLine = (t: Dict, s: Settings) => (s.game === 'kant' ? `${s.kantTarget} ${t.points}` : s.game === 'hez' ? rounds(t, s.hezWins) : s.game === 'dama' ? `${rounds(t, s.damaWins)}, ${t.duel}` : `${s.target} ${t.points}`);

export function PlayersChoice({ t, settings, set }: { t: Dict; settings: Settings; set: (p: Partial<Settings>) => void }) {
  if (settings.game === 'kant') return <p className="always">{t.kant.always}</p>;
  if (settings.game === 'dama') return <Choice label={t.dama.target} value={settings.damaWins} options={([1, 2, 3] as const).map((n) => [n, rounds(t, n)])} onChange={(damaWins) => set({ damaWins })} />;
  return settings.game === 'hez'
    ? <Choice label={t.players} value={settings.hezSeats} options={([2, 3, 4] as const).map((n) => [n, t.hez.players(n)])} onChange={(hezSeats) => set({ hezSeats })} />
    : <Choice label={t.players} value={settings.seats} options={[[2, t.duel], [4, t.teams]]} onChange={(seats) => set({ seats })} />;
}

export function Home({ t, settings, set, score, online, onFriends, onPlay, onResume, onRules, onSettings }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; score: { seats: number; score: number[] } | null; online: boolean | null; onFriends: () => void;
  onPlay: () => void; onResume: () => void; onRules: () => void; onSettings: () => void;
}) {
  const hez = settings.game === 'hez', kant = settings.game === 'kant', dama = settings.game === 'dama';
  const record = load<Record_>(dama ? 'record-dama' : kant ? 'record-kant' : hez ? 'record-hez' : 'record', { won: 0, lost: 0 });
  return (
    <main className="home">
      <header>
        <nav aria-label={t.language}>
          {LANGS.map(([l, name]) => (
            <button key={l} lang={l} aria-pressed={l === settings.lang} onClick={() => set({ lang: l })}>{name}</button>
          ))}
        </nav>
        <button className="help" onClick={onRules}><RulesIcon />{t.rules}</button>
      </header>
      <div className="fan" dir="ltr" aria-hidden="true">
        {dama ? <MiniBoard rows=".b.b.b|b.b...|...b..|..a...|.a.A.a|a.a.a." /> : (kant ? KANT_FAN : hez ? HEZ_FAN : FAN).map((id, i) => <Face key={id} id={id} style={{ '--i': i - 2 } as React.CSSProperties} />)}
      </div>
      <div className="setup">
        <h1 className="sr">{dama ? t.dama.name : kant ? t.kant.name : hez ? t.hez.name : 'Ronda'}</h1>
        <div className="games" dir="ltr" role="radiogroup" aria-label={t.game}>
          {([['ronda', 'Ronda', 'روندا'], ['hez', 'Hez 2', 'هز جوج'], ['kant', 'Kant Copy', 'كانت كوبي'], ['dama', 'Dama', 'الضامة']] as const).map(([id, name, ar]) => (
            <button key={id} role="radio" aria-checked={settings.game === id} onClick={() => set({ game: id })}>{name}<span lang="ar">{ar}</span></button>
          ))}
        </div>
        {score && (
          <button className="resume" onClick={onResume}>
            <span>{t.resume}<small>{dama ? t.duel : hez ? t.hez.players(score.seats) : score.seats === 4 ? t.teams : t.duel}</small></span>
            <b dir="ltr">{score.score.map((n, i) => <span key={i}>{i > 0 && <i>–</i>}{n}</span>)}</b>
          </button>
        )}
        <PlayersChoice t={t} settings={settings} set={set} />
        <div className="actions">
          <button className="primary" onClick={onPlay}>{score ? t.newGame : t.play}</button>
          {online !== false && <button className="secondary friends-open" disabled={online === null} onClick={onFriends}><ChatIcon />{t.on.friends}</button>}
        </div>
        <button className="tune" onClick={onSettings}>
          <GearIcon /><b>{t.settings}</b><span>{t[settings.level]}, {gameLine(t, settings)}</span>
        </button>
        {record.won + record.lost > 0 && <p className="record"><span>{t.record(record.won, record.lost)}</span><Tally n={record.won} /></p>}
      </div>
    </main>
  );
}
