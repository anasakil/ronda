import { isDamaConfig } from '../game/dama';
import { isHezConfig } from '../game/hez';
import { isWahdaConfig } from '../game/wahda';
import { isKantConfig } from '../game/kant';
import { isParchisConfig } from '../game/parchis';
import { isKanzaConfig } from '../game/kanza';
import type { AnyConfig } from '../online/protocol';
import { Choice, Pick, Toggle } from './controls';
import { gameName, recordOf, rounds, savedScore } from './games';
import type { Dict } from './i18n';
import { FriendsIcon, NextIcon } from './icons';
import { Sheet } from './Sheet';
import type { Settings } from './storage';

type Set = (p: Partial<Settings>) => void;

/** Everything that can be decided about the chosen game. The same list before a match, online and in the settings. */
export function GameRules({ t, settings: s, set, cup = false }: { t: Dict; settings: Settings; set: Set; cup?: boolean }) {
  const n = <T extends number>(...list: T[]) => list.map((x) => [x, String(x)] as [T, string]);
  return (
    <div className="rows">
      {s.game === 'ronda' && (
        <>
          {!cup && <Choice label={t.players} value={s.seats} options={[[2, t.duelShort], [4, t.teamsShort]]} onChange={(seats) => set({ seats })} />}
          <Choice label={t.pointsToWin} value={s.target} options={n(21, 41)} onChange={(target) => set({ target })} />
          <Toggle on={s.lastCard} onChange={(lastCard) => set({ lastCard })}>{t.optLast}</Toggle>
          {!cup && s.seats === 4 && <Toggle on={s.firstFour} onChange={(firstFour) => set({ firstFour })}>{t.optFour}</Toggle>}
        </>
      )}
      {s.game === 'hez' && (
        <>
          {!cup && <Choice label={t.players} value={s.hezSeats} options={n(2, 3, 4)} onChange={(hezSeats) => set({ hezSeats })} />}
          <Choice label={t.hez.target} value={s.hezWins} options={n(1, 3, 5)} onChange={(hezWins) => set({ hezWins })} />
          <Choice label={t.hez.start} value={s.hezHand} options={n(4, 5, 7)} onChange={(hezHand) => set({ hezHand })} />
          <Toggle on={s.joker} onChange={(joker) => set({ joker })}>{t.hez.joker}</Toggle>
          {!cup && s.hezSeats > 2 && <Toggle on={s.hezLast} onChange={(hezLast) => set({ hezLast })}>{t.hez.last}</Toggle>}
        </>
      )}
      {s.game === 'wahda' && (
        <>
          {!cup && <Choice label={t.players} value={s.wahdaSeats} options={n(2, 3, 4)} onChange={(wahdaSeats) => set({ wahdaSeats })} />}
          <Choice label={t.hez.target} value={s.wahdaWins} options={n(1, 3, 5)} onChange={(wahdaWins) => set({ wahdaWins })} />
          <Choice label={t.hez.start} value={s.wahdaHand} options={n(5, 7)} onChange={(wahdaHand) => set({ wahdaHand })} />
          <Toggle on={s.stack} onChange={(stack) => set({ stack })}>{t.wahda.stack}</Toggle>
        </>
      )}
      {s.game === 'parchis' && (
        <>
          {!cup && <Choice label={t.players} value={s.parchisSeats} options={n(2, 3, 4)} onChange={(parchisSeats) => set({ parchisSeats })} />}
          <Choice label={t.parchis.diceLabel} value={s.parchisDice} options={[[1, t.parchis.oneDie], [2, t.parchis.twoDice]]} onChange={(parchisDice) => set({ parchisDice })} />
          <Choice label={t.parchis.target} value={s.parchisWins} options={n(1, 2, 3)} onChange={(parchisWins) => set({ parchisWins })} />
        </>
      )}
      {s.game === 'kanza' && (
        <>
          {!cup && <Choice label={t.players} value={s.kanzaMode} options={[[2, '2'], [3, '3'], [4, '4'], ['pairs', t.teamsShort]]} onChange={(kanzaMode) => set({ kanzaMode })} />}
          <Choice label={t.kanza.length} value={s.kanzaTarget} options={[[0, t.kanza.once], [101, '101'], [151, '151']]} onChange={(kanzaTarget) => set({ kanzaTarget })} />
        </>
      )}
      {s.game === 'kant' && (
        <>
          <div className="row"><span>{t.players}</span><b>{t.teamsShort}</b></div>
          <Choice label={t.pointsToWin} value={s.kantTarget} options={n(3, 5, 7)} onChange={(kantTarget) => set({ kantTarget })} />
        </>
      )}
      {s.game === 'dama' && (
        <>
          <Pick label={t.dama.forget} value={s.nfakh ? 1 : 0} options={[[0, t.dama.must, t.dama.mustHelp], [1, t.dama.nfakh, t.dama.nfakhHelp]]} onChange={(v) => set({ nfakh: v === 1 })} />
          <Choice label={t.dama.target} value={s.damaWins} options={n(1, 2, 3)} onChange={(damaWins) => set({ damaWins })} />
        </>
      )}
      {!cup && <Choice label={t.computerLevel} value={s.level} options={[['easy', t.easy], ['normal', t.normal], ['hard', t.hard]]} onChange={(level) => set({ level })} />}
    </div>
  );
}

/** The rules of an open table in a few words, so that guests know them before they play. */
export function RuleLine({ t, config: c }: { t: Dict; config: AnyConfig }) {
  const list = isDamaConfig(c) ? [rounds(t, c.wins), c.nfakh ? t.dama.nfakh : t.dama.mustLong]
    : isHezConfig(c) ? [rounds(t, c.wins), `${c.hand} ${t.cards}`, ...(c.joker ? [t.hez.jokerShort] : []), ...(c.last && c.seats > 2 ? [t.hez.lastShort] : [])]
      : isWahdaConfig(c) ? [rounds(t, c.wins), `${c.hand} ${t.cards}`, ...(c.stack ? [t.wahda.stackShort] : [])]
      : isParchisConfig(c) ? [c.wins === 1 ? t.parchis.oneGame : t.parchis.games(c.wins), c.dice === 2 ? t.parchis.twoDice : t.parchis.oneDie]
      : isKanzaConfig(c) ? [c.target ? t.kanza.first(c.target) : t.kanza.onceLong]
      : isKantConfig(c) ? [`${c.target} ${t.points}`]
        : [`${c.target} ${t.points}`, ...(c.lastCard ? [t.lastShort] : []), ...(c.firstFour && c.seats === 4 ? [t.fourShort] : [])];
  return <p className="rule-line">{list.join(', ')}</p>;
}

/** What opens when a game is chosen: go on, or set the rules and start, alone or with friends. */
export function GameSheet({ t, settings, set, online, onResume, onStart, onFriends, onClose }: {
  t: Dict; settings: Settings; set: Set; online: boolean | null; onResume: () => void; onStart: () => void; onFriends: () => void; onClose: () => void;
}) {
  const { game } = settings, score = savedScore(game), record = recordOf(game);
  return (
    <Sheet label={gameName(t, game)} title={<span className="display">{gameName(t, game)}</span>} note={record.won + record.lost > 0 ? t.record(record.won, record.lost) : undefined} onClose={onClose} t={t}
      foot={<><button className="primary" onClick={onStart}>{score ? t.newGame : t.play}</button>{online !== false && <button className="secondary" disabled={online === null} onClick={onFriends}><FriendsIcon />{t.inviteFriends}</button>}</>}>
      {score && <button className="resume" onClick={onResume}><span>{t.resume}</span><b dir="ltr">{score.join(' – ')}</b><NextIcon /></button>}
      <GameRules t={t} settings={settings} set={set} />
    </Sheet>
  );
}
