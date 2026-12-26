import { isDamaConfig } from '../game/dama';
import { isHezConfig } from '../game/hez';
import { isKantConfig } from '../game/kant';
import type { AnyConfig } from '../online/protocol';
import { Choice, gameNames, rounds } from './Home';
import type { Dict } from './i18n';
import { CloseIcon } from './icons';
import { Sheet } from './Sheet';
import type { Settings } from './storage';

type Set = (p: Partial<Settings>) => void;

/** Everything that can be decided about the chosen game. The same list before a match, online and in the settings. */
export function GameRules({ t, settings: s, set, cup = false }: { t: Dict; settings: Settings; set: Set; cup?: boolean }) {
  const toggle = (key: 'lastCard' | 'firstFour' | 'joker', text: string) => (
    <label>{text}<input type="checkbox" role="switch" checked={s[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  );
  const n = <T extends number>(list: readonly T[], text: (x: T) => string) => list.map((x) => [x, text(x)] as [T, string]);
  return (
    <div className="game-rules">
      {s.game === 'ronda' && (
        <>
          {!cup && <Choice label={t.players} value={s.seats} options={[[2, t.duel], [4, t.teams]]} onChange={(seats) => set({ seats })} />}
          <Choice label={t.target} value={s.target} options={n([21, 41] as const, (x) => `${x} ${t.points}`)} onChange={(target) => set({ target })} />
          <div className="toggles">{toggle('lastCard', t.optLast)}{!cup && s.seats === 4 && toggle('firstFour', t.optFour)}</div>
        </>
      )}
      {s.game === 'hez' && (
        <>
          {!cup && <Choice label={t.players} value={s.hezSeats} options={n([2, 3, 4] as const, t.hez.players)} onChange={(hezSeats) => set({ hezSeats })} />}
          <Choice label={t.hez.target} value={s.hezWins} options={n([1, 3, 5] as const, (x) => rounds(t, x))} onChange={(hezWins) => set({ hezWins })} />
          <Choice label={t.hez.start} value={s.hezHand} options={n([4, 5, 7] as const, (x) => `${x} ${t.cards}`)} onChange={(hezHand) => set({ hezHand })} />
          <div className="toggles">{toggle('joker', t.hez.joker)}</div>
        </>
      )}
      {s.game === 'kant' && (
        <>
          <p className="always">{t.kant.always}</p>
          <Choice label={t.target} value={s.kantTarget} options={n([3, 5, 7] as const, (x) => `${x} ${t.points}`)} onChange={(kantTarget) => set({ kantTarget })} />
        </>
      )}
      {s.game === 'dama' && (
        <>
          <div>
            <Choice label={t.dama.forget} value={s.nfakh ? 1 : 0} options={[[0, t.dama.must], [1, t.dama.nfakh]]} onChange={(v) => set({ nfakh: v === 1 })} />
            <p className="explain">{s.nfakh ? t.dama.nfakhHelp : t.dama.mustHelp}</p>
          </div>
          <Choice label={t.dama.target} value={s.damaWins} options={n([1, 2, 3] as const, (x) => rounds(t, x))} onChange={(damaWins) => set({ damaWins })} />
        </>
      )}
      {!cup && <Choice label={t.level} value={s.level} options={[['easy', t.easy], ['normal', t.normal], ['hard', t.hard]]} onChange={(level) => set({ level })} />}
    </div>
  );
}

/** The rules of an open table in a few words, so that guests know them before they play. */
export function RuleChips({ t, config: c }: { t: Dict; config: AnyConfig }) {
  const list = isDamaConfig(c) ? [rounds(t, c.wins), c.nfakh ? t.dama.nfakh : t.dama.mustLong]
    : isHezConfig(c) ? [rounds(t, c.wins), `${c.hand} ${t.cards}`, ...(c.joker ? [t.hez.jokerShort] : [])]
      : isKantConfig(c) ? [`${c.target} ${t.points}`]
        : [`${c.target} ${t.points}`, ...(c.lastCard ? [t.lastShort] : []), ...(c.firstFour && c.seats === 4 ? [t.fourShort] : [])];
  return <ul className="rule-chips" aria-label={t.matchRules}>{list.map((x) => <li key={x} className="rule">{x}</li>)}</ul>;
}

/** The step between choosing a game and playing it. */
export function Prepare({ t, settings, set, onStart, onClose }: { t: Dict; settings: Settings; set: Set; onStart: () => void; onClose: () => void }) {
  return (
    <Sheet label={t.matchRules} onClose={onClose} className="prep">
      <header>
        <h2>{gameNames(t).find(([g]) => g === settings.game)![1]}<small>{t.matchRules}</small></h2>
        <button className="icon" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
      </header>
      <GameRules t={t} settings={settings} set={set} />
      <button className="primary" onClick={onStart}>{t.on.start}</button>
    </Sheet>
  );
}
