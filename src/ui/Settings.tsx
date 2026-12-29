import { useEffect, useRef, type ReactNode } from 'react';
import { Face } from './CardView';
import { Choice, Toggle } from './controls';
import { gameNames } from './games';
import { GameRules } from './GameRules';
import { LANGS, type Dict } from './i18n';
import { BackIcon } from './icons';
import type { Settings } from './storage';

const Group = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section>;

/** A page of its own. Every choice is saved at once, so there is nothing to confirm. */
export function SettingsPage({ t, settings, set, onBack }: { t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; onBack: () => void }) {
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); }, []);
  const hez = settings.game === 'hez' || settings.game === 'wahda', kant = settings.game === 'kant', dama = settings.game === 'dama', parchis = settings.game === 'parchis';
  return (
    <main className="settings-page">
      <header>
        <button className="icon go-back" onClick={onBack} aria-label={t.back}><BackIcon /></button>
        <h1 ref={top} tabIndex={-1}>{t.settings}</h1>
      </header>
      <div className="settings">
        <Group title={t.game}>
          <div className="tabs" role="radiogroup" aria-label={t.game}>
            {gameNames(t).map(([id, name]) => <button key={id} role="radio" aria-checked={settings.game === id} onClick={() => set({ game: id })}>{name}</button>)}
          </div>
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
          <div className="rows">
            <Choice label={t.language} value={settings.lang} options={LANGS.map(([l, name]) => [l, name])} onChange={(lang) => set({ lang })} />
            <Toggle on={settings.sound} onChange={(sound) => set({ sound })}>{t.sound}</Toggle>
            {!parchis && <Toggle on={settings.hints} onChange={(hints) => set({ hints })}>{dama ? t.dama.hints : kant ? t.kant.hints : hez ? t.hez.hints : settings.game === 'kanza' ? t.kanza.hints : t.hints}</Toggle>}
            {!kant && !dama && !parchis && <Toggle on={settings.oneTap} onChange={(oneTap) => set({ oneTap })}>{t.oneTap}</Toggle>}
          </div>
        </Group>
      </div>
    </main>
  );
}
