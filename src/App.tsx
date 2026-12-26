import border from './assets/rug/border.webp';
import field from './assets/rug/field.webp';
import medallion from './assets/rug/medallion.webp';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cleanCode, CODE_LENGTH, FACES } from './online/protocol';
import { Deck } from './ui/CardView';
import { loadDeck, useDeck } from './ui/deck';
import { Friends, Lobby } from './ui/Friends';
import { DICTS } from './ui/i18n';
import { FAN_CARDS, Home } from './ui/Home';
import { SettingsPage } from './ui/Settings';
import { Star } from './ui/icons';
import { Prepare } from './ui/GameRules';
import { Rules, Sheet } from './ui/Sheet';
import { setSound, unlockSound } from './ui/sound';
import { damaConfig, hezConfig, kantConfig, load, loadSettings, save, type Saved, type Settings } from './ui/storage';
import { Table } from './ui/Table';
import { HezTable } from './ui/HezTable';
import { useHez, type SavedHez } from './ui/useHez';
import { isHezConfig } from './game/hez';
import { KantTable } from './ui/KantTable';
import { useKant, type SavedKant } from './ui/useKant';
import { isKantConfig } from './game/kant';
import { DamaTable } from './ui/DamaTable';
import { useDama, type SavedDama } from './ui/useDama';
import { isDamaConfig } from './game/dama';
import { CupPage, liveMatches } from './ui/Cup';
import { useCup } from './ui/useCup';
import { isCupCode, myMatch } from './online/cup';
import { After, Watchers, type AfterMatch } from './ui/parts';
import { useGame } from './ui/useGame';
import { serverReady, useOnline } from './ui/useOnline';

loadDeck(loadSettings().deck, FAN_CARDS);

const codeInLink = () => { const c = location.hash.slice(1); return c.length === CODE_LENGTH && cleanCode(c) === c.toUpperCase() ? c.toUpperCase() : ''; };
const setHash = (code: string) => history.replaceState(null, '', code ? `#${code}` : location.pathname + location.search);

/** Asked for at once, so the rug is there before the first deal. */
const RUG = [field, medallion, border];

/** Score of the match left unfinished, if any. */
const savedScore = (game: Settings['game']): { seats: number; score: number[] } | null => {
  if (game === 'dama') { const s = load<SavedDama | null>('match-dama', null); return s && { seats: 2, score: s.game.wins }; }
  if (game === 'kant') { const s = load<SavedKant | null>('match-kant', null); return s && { seats: 4, score: s.game.scores }; }
  if (game === 'hez') { const s = load<SavedHez | null>('match-hez', null); return s && { seats: s.game.config.seats, score: s.game.wins }; }
  const s = load<Saved | null>('match', null);
  return s && { seats: s.game.config.seats, score: s.game.scores };
};

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [rules, setRules] = useState(false);
  const [tuning, setTuning] = useState(false);
  // null while checking: the button keeps its place, so nothing moves under the finger.
  const [online, setOnline] = useState<boolean | null>(() => (load('online', true) ? null : false));
  const [name, setName] = useState(() => load<string>('name', ''));
  const [face, setFace] = useState(() => { const f = load<number>('face', -1); if (f >= 0) return f; const any = Math.floor(Math.random() * FACES); save('face', any); return any; });
  const [invite, setInvite] = useState('');
  const [friends, setFriends] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [watch, setWatch] = useState(false);
  const [cupCode, setCupCode] = useState<string | null>(null);
  const t = DICTS[settings.lang];
  const ready = useDeck(settings.deck);
  const g = useGame(rules || ready < 1);
  const z = useHez(rules || ready < 1);
  const k = useKant(rules || ready < 1);
  const d = useDama(rules);
  // Leaving a tournament match goes back to the tournament, not home.
  const inCup = useRef(false);
  inCup.current = cupCode !== null;
  const close = useCallback(() => { setCode(null); setAsking(false); if (!inCup.current) { save('table', null); setHash(''); } }, []);
  const o = useOnline(code, name, face, close, watch);
  const link = useCup(cupCode, name, face, watch), { cup } = link;
  const closeCup = useCallback(() => { inCup.current = false; setCupCode(null); setCode(null); setAsking(false); save('cup', null); setHash(''); }, []);
  const enter = (table: string) => { seen.current = table; setAsking(false); setCode(table); };
  // The match of this player opens by itself, once. After leaving it, the board has a button to go back.
  const seen = useRef('');
  const next = cup && myMatch(cup)?.table;
  useEffect(() => { if (next && !code && next !== seen.current) enter(next); }, [next, code]);
  const set = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

  // The settings are a page: the back button and the back swipe of the phone leave it.
  useEffect(() => {
    const left = () => setTuning(false);
    addEventListener('popstate', left);
    return () => removeEventListener('popstate', left);
  }, []);
  useLayoutEffect(() => { document.documentElement.dataset.table = settings.table; if (settings.table === 'zarbia') RUG.forEach((src) => { new Image().src = src; }); }, [settings.table]);
  useEffect(() => {
    save('settings', settings);
    setSound(settings.sound);
    document.documentElement.lang = settings.lang === 'ar' ? 'ary' : settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
  }, [settings]);

  // A link opens the invitation; a refresh in the middle of a match goes straight back to the chair.
  useEffect(() => {
    const read = () => {
      const c = codeInLink();
      if (!c) return;
      if (load('name', '') && isCupCode(c) && load('cup', '') === c) { setWatch(load('watching', false)); setCupCode(c); }
      else if (load('table', '') === c && load('name', '')) { setWatch(load('watching', false)); setCode(c); }
      else { setInvite(c); setFriends(true); }
    };
    void serverReady().then((ok) => { setOnline(ok); save('online', ok); if (ok) read(); });
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);

  const join = (c: string, look = false) => {
    unlockSound(); g.leave(); z.leave(); k.leave(); d.leave(); setFriends(false); setInvite(''); setHash(c); setWatch(look); save('watching', look);
    if (isCupCode(c)) { save('cup', c); seen.current = ''; setCupCode(c); } else { save('table', c); setCode(c); }
  };
  const hez = settings.game === 'hez';
  const play = () => { unlockSound(); setPreparing(false); if (settings.game === 'dama') d.start(damaConfig(settings), settings.level); else if (settings.game === 'kant') k.start(kantConfig(settings), settings.level); else if (hez) z.start(hezConfig(settings), settings.level); else g.start({ seats: settings.seats, target: settings.target, lastCard: settings.lastCard, firstFour: settings.firstFour }, settings.level); };
  const common = { t, lang: settings.lang, sound: settings.sound, hints: settings.hints, oneTap: settings.oneTap, onSound: () => { unlockSound(); set({ sound: !settings.sound }); }, onRules: () => setRules(true) };

  const watching = !!o.table?.watching;
  const online2 = { online: o, modalOpen: rules || asking, onHome: () => (watching ? o.leave() : setAsking(true)), onAgain: () => o.send({ t: 'start' }) };
  // What comes after a tournament match: my next one, or somebody else's to watch.
  const live = cup ? liveMatches(cup).filter((m) => m.table !== code) : [];
  const after: AfterMatch | null = !cup ? null : {
    note: next && next !== code ? t.cup.ready : '',
    buttons: [
      ...(next && next !== code ? [{ label: t.cup.play, go: () => enter(next) }] : []),
      ...(next && next !== code ? [] : live.slice(0, 2).map((m) => ({ label: t.cup.see(cup.players[m.p[0]!].name, cup.players[m.p[1]!].name), go: () => enter(m.table!) }))),
      { label: t.cup.board, go: close },
    ],
  };

  return (
    <After.Provider value={after}>
    <Deck.Provider value={settings.deck}>
      {(g.view || o.view || k.view || o.kant.view || z.view || o.hez.view) && ready < 1 ? (
        <main className="lobby loading" role="status"><Star /><p>{t.loading}</p><progress value={ready} aria-label={t.loading} /></main>
      ) : code && o.trouble ? (
        <main className="lobby"><p className="wait-note" role="alert">{t.on[o.trouble]}</p><button className="primary" onClick={close}>{t.home}</button></main>
      ) : cupCode && !code ? (
        link.trouble ? <main className="lobby"><p className="wait-note" role="alert">{link.trouble === 'missing' ? t.cup.missing : t.on.full}</p><button className="primary" onClick={closeCup}>{t.home}</button></main>
          : <CupPage t={t} link={link} onLeave={closeCup} onEnter={enter} />
      ) : code && o.dama.view ? (
        <DamaTable g={o.dama} {...common} {...online2} />
      ) : code && o.kant.view ? (
        <KantTable g={o.kant} {...common} {...online2} />
      ) : code && o.hez.view ? (
        <HezTable g={o.hez} {...common} {...online2} />
      ) : code && o.view ? (
        <Table g={o} {...common} {...online2} />
      ) : code ? (
        <Lobby t={t} o={o} />
      ) : d.view ? (
        <DamaTable g={d} {...common} modalOpen={rules} onHome={d.leave} onAgain={play} />
      ) : k.view ? (
        <KantTable g={k} {...common} modalOpen={rules} onHome={k.leave} onAgain={play} />
      ) : z.view ? (
        <HezTable g={z} {...common} modalOpen={rules} onHome={z.leave} onAgain={play} />
      ) : g.view ? (
        <Table g={g} {...common} modalOpen={rules} onHome={g.leave} onAgain={play} />
      ) : tuning ? (
        <SettingsPage t={t} settings={settings} set={set} onBack={() => history.back()} />
      ) : (
        <Home t={t} settings={settings} set={set} score={savedScore(settings.game)} onSettings={() => { history.pushState({ settings: true }, ''); setTuning(true); }} online={online} onFriends={() => setFriends(true)}
          onPlay={() => setPreparing(true)} onResume={() => { unlockSound(); if (settings.game === 'dama') d.resume(); else if (settings.game === 'kant') k.resume(); else if (hez) z.resume(); else g.resume(); }} onRules={() => setRules(true)} />
      )}
      {code && o.table?.status === 'play' && <Watchers online={o} t={t} />}
      {code && watching && next && next !== code && o.table && <p className="your-match" role="alert"><span>{t.cup.ready}</span><button onClick={() => enter(next)}>{t.cup.play}</button></p>}
      {preparing && <Prepare t={t} settings={settings} set={set} onStart={play} onClose={() => setPreparing(false)} />}
      {friends && !code && !cupCode && (
        <Friends t={t} settings={settings} set={set} name={name} face={face} onFace={(f) => { setFace(f); save('face', f); }} invite={invite} onJoin={join} onName={(n) => { setName(n); save('name', n); }}
          onClose={() => { setFriends(false); if (invite) { setInvite(''); setHash(''); } }} />
      )}
      {asking && (
        <Sheet label={t.on.leave} onClose={() => setAsking(false)} className="ask">
          <p>{t.on.leaveAsk}</p>
          <div className="actions"><button className="primary" onClick={() => setAsking(false)}>{t.on.stay}</button><button className="secondary" onClick={o.leave}>{t.on.leave}</button></div>
        </Sheet>
      )}
      {rules && <Rules t={t} first={(d.view || (code && o.table && isDamaConfig(o.table.config))) ? 'dama' : (k.view || (code && o.table && isKantConfig(o.table.config))) ? 'kant' : (z.view || (code && o.table && isHezConfig(o.table.config))) ? 'hez' : g.view || code ? 'ronda' : settings.game} onClose={() => setRules(false)} />}
    </Deck.Provider>
    </After.Provider>
  );
}
