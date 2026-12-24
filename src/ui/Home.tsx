import { Face } from './CardView';
import { ChatIcon, ChevronIcon, RulesIcon } from './icons';
import { LANGS, type Dict } from './i18n';
import { load, type Record_, type Settings } from './storage';

const FAN = ['clubs-03', 'swords-11', 'coins-01', 'cups-10', 'coins-12'];

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="segments" style={{ '--n': options.length, '--i': options.findIndex(([v]) => v === value) } as React.CSSProperties}>
        {options.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={label} checked={v === value} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const FAN_CARDS = FAN;
export function Home({ t, settings, set, canResume, online, onFriends, onPlay, onResume, onRules }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; canResume: boolean; online: boolean | null; onFriends: () => void;
  onPlay: () => void; onResume: () => void; onRules: () => void;
}) {
  const record = load<Record_>('record', { won: 0, lost: 0 });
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
        {FAN.map((id, i) => <Face key={id} id={id} style={{ '--i': i - 2 } as React.CSSProperties} />)}
      </div>
      <div className="setup">
        <h1 dir="ltr"><span>Ronda</span> <span lang="ar">روندا</span></h1>
        <Choice label={t.players} value={settings.seats} options={[[2, t.duel], [4, t.teams]]} onChange={(seats) => set({ seats })} />
        <Choice label={t.level} value={settings.level} options={[['easy', t.easy], ['normal', t.normal], ['hard', t.hard]]} onChange={(level) => set({ level })} />
        <Choice label={t.target} value={settings.target} options={[[21, `21 ${t.points}`], [41, `41 ${t.points}`]]} onChange={(target) => set({ target })} />
        <fieldset className="decks">
          <legend>{t.deck}</legend>
          <div>
            {(['maroc', 'classic'] as const).map((d) => (
              <label key={d}>
                <input type="radio" name="deck" checked={settings.deck === d} onChange={() => set({ deck: d })} />
                <span><i dir="ltr">{['cups-12', 'coins-01'].map((id) => <Face key={id} id={id} deck={d} />)}</i>{t[d]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <details>
          <summary>{t.tableRules}<ChevronIcon /></summary>
          <label>{t.optLast}<input type="checkbox" role="switch" checked={settings.lastCard} onChange={(e) => set({ lastCard: e.target.checked })} /></label>
          <label>{t.optFour}<input type="checkbox" role="switch" checked={settings.firstFour} onChange={(e) => set({ firstFour: e.target.checked })} /></label>
        </details>
        <div className={`actions ${canResume ? 'three' : ''}`}>
          {canResume && <button className="primary" onClick={onResume}>{t.resume}</button>}
          <button className={canResume ? 'secondary' : 'primary'} onClick={onPlay}>{canResume ? t.newGame : t.play}</button>
          {online !== false && <button className="secondary friends-open" disabled={online === null} onClick={onFriends}><ChatIcon />{t.on.withFriends}</button>}
        </div>
        {record.won + record.lost > 0 && <p className="record">{t.record(record.won, record.lost)}</p>}
      </div>
    </main>
  );
}
