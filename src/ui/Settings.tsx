import { useEffect, useRef, type ReactNode } from 'react';
import { Face } from './CardView';
import { Choice, gameNames } from './Home';
import { GameRules } from './GameRules';
import { LANGS, type Dict } from './i18n';
import { BackIcon } from './icons';
import type { Settings } from './storage';

const Group = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section>;

/** A page of its own. Every choice is saved at once, so there is nothing to confirm. */
export function SettingsPage({ t, settings, set, onBack }: { t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; onBack: () => void }) {
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); }, []);
  const hez = settings.game === 'hez', kant = settings.game === 'kant', dama = settings.game === 'dama';
  const toggle = (key: 'hints' | 'oneTap' | 'sound', text: string) => (
    <label>{text}<input type="checkbox" role="switch" checked={settings[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  );
  return (
    <main className="settings-page">
      <header>
        <button onClick={onBack}><BackIcon />{t.back}</button>
        <h1 ref={top} tabIndex={-1}>{t.settings}</h1>
      </header>
      <div className="settings">
        <Group title={t.game}>
          <Choice label={t.game} value={settings.game} options={gameNames(t)} onChange={(game) => set({ game })} />
          <GameRules t={t} settings={settings} set={set} />
        </Group>
        <Group title={t.look}>
          <fieldset className="decks tables">
            <legend>{t.table}</legend>
            <div>
              {(['zarbia', 'green'] as const).map((x) => (
                <label key={x}>
                  <input type="radio" name="table" checked={settings.table === x} onChange={() => set({ table: x })} />
                  <span><i className={`swatch ${x}`} />{t.tables[x]}</span>
                </label>
              ))}
            </div>
          </fieldset>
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
        </Group>
        <Group title={t.comfort}>
          <Choice label={t.language} value={settings.lang} options={LANGS.map(([l, name]) => [l, name])} onChange={(lang) => set({ lang })} />
          <div className="toggles">{toggle('sound', t.sound)}{toggle('hints', dama ? t.dama.hints : kant ? t.kant.hints : hez ? t.hez.hints : t.hints)}{!kant && !dama && toggle('oneTap', t.oneTap)}</div>
        </Group>
      </div>
    </main>
  );
}
