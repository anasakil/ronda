import { Face } from './CardView';
import { MiniBoard } from './capArt';
import { GAMES, savedScore } from './games';
import { GearIcon, NextIcon, RulesIcon, TicketIcon } from './icons';
import { LANGS, type Dict } from './i18n';
import type { GameName, Settings } from './storage';

const ART: Record<Exclude<GameName, 'dama'>, string[]> = { ronda: ['cups-12', 'coins-12'], hez: ['swords-02', 'coins-02'], kant: ['clubs-07', 'cups-07', 'coins-07'] };
const ARABIC: Record<GameName, string> = { ronda: 'روندا', hez: 'هز جوج', kant: 'كانت كوبي', dama: 'الضامة' };
const LATIN: Record<GameName, string> = { ronda: 'Ronda', hez: 'Hez 2', kant: 'Kant Copy', dama: 'Dama' };
export const HOME_CARDS = Object.values(ART).flat();

/** The first screen is the choice itself: four games, each with its own colour and its own pieces. */
export function Home({ t, settings, set, online, onPick, onJoin, onRules, onSettings }: {
  t: Dict; settings: Settings; set: (p: Partial<Settings>) => void; online: boolean | null;
  onPick: (g: GameName) => void; onJoin: () => void; onRules: () => void; onSettings: () => void;
}) {
  return (
    <main className="home">
      <header>
        <h1>{t.pickGame}</h1>
        <nav aria-label={t.language}>
          {LANGS.map(([l, name]) => <button key={l} lang={l} aria-label={name} aria-pressed={l === settings.lang} onClick={() => set({ lang: l })}>{l === 'ar' ? 'ع' : l.toUpperCase()}</button>)}
        </nav>
      </header>
      <div className="tiles">
        {GAMES.map((g) => {
          const score = savedScore(g);
          return (
            <button key={g} className={`tile ${g}`} onClick={() => onPick(g)}>
              <span className="tile-name"><b>{LATIN[g]}</b><small lang="ar" dir="rtl">{ARABIC[g]}</small>
                {score && <span className="tile-score"><span className="sr">{t.resume} </span><span dir="ltr">{score.join(' – ')}</span></span>}</span>
              <span className="tile-art" dir="ltr" aria-hidden="true">
                {g === 'dama' ? <MiniBoard rows=".b.b.|b...b|...b.|a...a|.A.a." /> : ART[g].map((id, i) => <Face key={id} id={id} style={{ '--i': i, '--n': ART[g].length } as React.CSSProperties} />)}
              </span>
            </button>
          );
        })}
      </div>
      <nav className="menu">
        {online !== false && <button className="wide" disabled={online === null} onClick={onJoin}><TicketIcon /><span>{t.joinCode}</span><NextIcon /></button>}
        <button onClick={onRules}><RulesIcon /><span>{t.rules}</span></button>
        <button onClick={onSettings}><GearIcon /><span>{t.settings}</span></button>
      </nav>
    </main>
  );
}
