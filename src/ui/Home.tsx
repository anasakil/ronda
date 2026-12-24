import { Face } from './CardView';
import { ChatIcon, CloseIcon, GearIcon, RulesIcon } from './icons';
import { Sheet } from './Sheet';
import { LANGS, type Dict } from './i18n';
import { load, type Record_, type Saved, type Settings } from './storage';
import { Tally } from './Tally';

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
export function Home({ t, settings, set, saved, online, onFriends, onPlay, onResume, onRules, onSettings }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; saved: Saved | null; online: boolean | null; onFriends: () => void;
  onPlay: () => void; onResume: () => void; onRules: () => void; onSettings: () => void;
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
        {saved && (
          <button className="resume" onClick={onResume}>
            <span>{t.resume}<small>{saved.game.config.seats === 4 ? t.teams : t.duel}</small></span>
            <b dir="ltr">{saved.game.scores[0]}<i>–</i>{saved.game.scores[1]}</b>
          </button>
        )}
        <Choice label={t.players} value={settings.seats} options={[[2, t.duel], [4, t.teams]]} onChange={(seats) => set({ seats })} />
        <div className="actions">
          <button className="primary" onClick={onPlay}>{saved ? t.newGame : t.play}</button>
          {online !== false && <button className="secondary friends-open" disabled={online === null} onClick={onFriends}><ChatIcon />{t.on.friends}</button>}
        </div>
        <button className="tune" onClick={onSettings} aria-label={t.settings}>
          <GearIcon /><span>{t[settings.level]}, {settings.target} {t.points}</span>
        </button>
        {record.won + record.lost > 0 && <p className="record"><span>{t.record(record.won, record.lost)}</span><Tally n={record.won} /></p>}
      </div>
    </main>
  );
}

export function SettingsSheet({ t, settings, set, onClose }: { t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; onClose: () => void }) {
  const toggle = (key: 'hints' | 'oneTap' | 'lastCard' | 'firstFour', text: string) => (
    <label>{text}<input type="checkbox" role="switch" checked={settings[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  );
  return (
    <Sheet label={t.settings} onClose={onClose} className="settings">
      <header><h2>{t.settings}</h2><button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button></header>
      <Choice label={t.level} value={settings.level} options={[['easy', t.easy], ['normal', t.normal], ['hard', t.hard]]} onChange={(level) => set({ level })} />
      <Choice label={t.target} value={settings.target} options={[[21, `21 ${t.points}`], [41, `41 ${t.points}`]]} onChange={(target) => set({ target })} />
      <fieldset className="decks">
        <legend>{t.deck}</legend>
        <div>
          {(['maroc', 'classic'] as const).map((d) => (
            <label key={d}>
              <input type="radio" name="deck" checked={settings.deck === d} onChange={() => set({ deck: d })} />
              <span><i dir="ltr">{['cups-12', 'coins-01', 'swords-04'].map((id) => <Face key={id} id={id} deck={d} />)}</i>{t[d]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="toggles"><legend>{t.comfort}</legend>{toggle('hints', t.hints)}{toggle('oneTap', t.oneTap)}</fieldset>
      <fieldset className="toggles"><legend>{t.tableRules}</legend>{toggle('lastCard', t.optLast)}{toggle('firstFour', t.optFour)}</fieldset>
      <button className="primary" onClick={onClose}>{t.done}</button>
    </Sheet>
  );
}
