import { Face } from './CardView';
import { WahdaFace } from './wahdaArt';
import { MiniBoard } from './capArt';
import { MiniParchis } from './parchisArt';
import { GAMES, savedScore } from './games';
import { GearIcon, NextIcon, RulesIcon, TicketIcon } from './icons';
import { LANGS, type Dict } from './i18n';
import type { GameName, Settings } from './storage';

const ART: Record<Exclude<GameName, 'dama' | 'wahda' | 'parchis'>, string[]> = { ronda: ['cups-12', 'coins-12'], hez: ['swords-02', 'coins-02'], quinze: ['cups-03', 'clubs-05', 'coins-07'], kant: ['clubs-07', 'cups-07', 'coins-07'] };
const ARABIC: Record<GameName, string> = { ronda: 'روندا', hez: 'هز جوج', quinze: 'خمسطاش', wahda: 'وحدة', kant: 'كانت كوبي', dama: 'الضامة', parchis: 'البارتشي' };
const LATIN: Record<GameName, string> = { ronda: 'Ronda', hez: 'Hez 2', quinze: 'Khamstach', wahda: 'Wa7da', kant: 'Kant Copy', dama: 'Dama', parchis: 'Parchís' };
const WAHDA = ['saffron-7-1', 'any-any-1', 'blue-two-1'];
export const HOME_CARDS = Object.values(ART).flat();

/** The first screen is the choice itself: seven games, each with its own colour and its own pieces. */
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
            <button key={g} className={`tile ${g} ${g === 'wahda' && settings.lang === 'fr' ? 'long' : ''}`} onClick={() => onPick(g)}>
              <span className="tile-name"><b>{(g === 'wahda' || g === 'quinze') && settings.lang !== 'ar' ? t[g].name : LATIN[g]}</b><small lang="ar" dir="rtl">{ARABIC[g]}</small>
                {score && <span className="tile-score"><span className="sr">{t.resume} </span><span dir="ltr">{score.join(' – ')}</span></span>}</span>
              <span className="tile-art" dir="ltr" aria-hidden="true">
                {g === 'dama' ? <MiniBoard rows=".b.b.|b...b|...b.|a...a|.A.a." /> : g === 'parchis' ? <MiniParchis /> : g === 'wahda' ? WAHDA.map((id, i) => <WahdaFace key={id} id={id} style={{ '--i': i, '--n': WAHDA.length } as React.CSSProperties} />) : ART[g].map((id, i) => <Face key={id} id={id} style={{ '--i': i, '--n': ART[g].length } as React.CSSProperties} />)}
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
