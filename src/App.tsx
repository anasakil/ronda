import border from './assets/rug/border.webp';
import field from './assets/rug/field.webp';
import medallion from './assets/rug/medallion.webp';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cleanCode, CODE_LENGTH, FACES } from './online/protocol';
import { Deck } from './ui/CardView';
import { loadDeck, useDeck } from './ui/deck';
import { Invite, Join, Lobby } from './ui/Friends';
import { DICTS } from './ui/i18n';
import { Home, HOME_CARDS } from './ui/Home';
import { SettingsPage } from './ui/Settings';
import { Star } from './ui/icons';
import { GameSheet } from './ui/GameRules';
import { Rules, Sheet } from './ui/Sheet';
import { setSound, unlockSound } from './ui/sound';
import { damaConfig, hezConfig, kantConfig, load, loadSettings, parchisConfig, pathFor, quinzeConfig, save, wahdaConfig, type Settings } from './ui/storage';
import { Table } from './ui/Table';
import { HezTable } from './ui/HezTable';
import { useHez } from './ui/useHez';
import { WahdaTable } from './ui/WahdaTable';
import { useWahda } from './ui/useWahda';
import { ParchisTable } from './ui/ParchisTable';
import { useParchis } from './ui/useParchis';
import { QuinzeTable } from './ui/QuinzeTable';
import { useQuinze } from './ui/useQuinze';
import { gameOf } from './ui/games';
import { KantTable } from './ui/KantTable';
import { useKant } from './ui/useKant';
import { DamaTable } from './ui/DamaTable';
import { useDama } from './ui/useDama';
import { CupPage, liveMatches } from './ui/Cup';
import { useCup } from './ui/useCup';
import { isCupCode, myMatch } from './online/cup';
import { After, Watchers, type AfterMatch } from './ui/parts';
import { useGame } from './ui/useGame';
import { serverReady, useOnline } from './ui/useOnline';

loadDeck(loadSettings().deck, HOME_CARDS);

const codeInLink = () => { const c = location.hash.slice(1); return c.length === CODE_LENGTH && cleanCode(c) === c.toUpperCase() ? c.toUpperCase() : ''; };
const setHash = (code: string) => history.replaceState(null, '', code ? `#${code}` : location.pathname + location.search);

/** Asked for at once, so the rug is there before the first deal. */
const RUG = [field, medallion, border];

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [rules, setRules] = useState(false);
  const [tuning, setTuning] = useState(false);
  // null while checking: the button keeps its place, so nothing moves under the finger.
  const [online, setOnline] = useState<boolean | null>(() => (load('online', true) ? null : false));
  const [name, setName] = useState(() => load<string>('name', ''));
  const [face, setFace] = useState(() => { const f = load<number>('face', -1); if (f >= 0) return f; const any = Math.floor(Math.random() * FACES); save('face', any); return any; });
  const [invite, setInvite] = useState('');
  const [panel, setPanel] = useState<'game' | 'invite' | 'join' | null>(null);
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
  const w = useWahda(rules);
  const pa = useParchis(rules);
  const q = useQuinze(rules || ready < 1);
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
  // The address follows the language, so that a shared link opens in the same one.
  useEffect(() => {
    const path = pathFor(settings.lang);
    if (path !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', path);
  }, [settings.lang]);

  // A link opens the invitation; a refresh in the middle of a match goes straight back to the chair.
  useEffect(() => {
    const read = () => {
      const c = codeInLink();
      if (!c) return;
      if (load('name', '') && isCupCode(c) && load('cup', '') === c) { setWatch(load('watching', false)); setCupCode(c); }
      else if (load('table', '') === c && load('name', '')) { setWatch(load('watching', false)); setCode(c); }
      else { setInvite(c); setPanel('join'); }
    };
    void serverReady().then((ok) => { setOnline(ok); save('online', ok); if (ok) read(); });
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);

  const join = (c: string, look = false) => {
    unlockSound(); g.leave(); z.leave(); k.leave(); d.leave(); w.leave(); pa.leave(); q.leave(); setPanel(null); setInvite(''); setHash(c); setWatch(look); save('watching', look);
    if (isCupCode(c)) { save('cup', c); seen.current = ''; setCupCode(c); } else { save('table', c); setCode(c); }
  };
  const hez = settings.game === 'hez';
  const play = () => { unlockSound(); setPanel(null); if (settings.game === 'dama') d.start(damaConfig(settings), settings.level); else if (settings.game === 'wahda') w.start(wahdaConfig(settings), settings.level); else if (settings.game === 'parchis') pa.start(parchisConfig(settings), settings.level); else if (settings.game === 'quinze') q.start(quinzeConfig(settings), settings.level); else if (settings.game === 'kant') k.start(kantConfig(settings), settings.level); else if (hez) z.start(hezConfig(settings), settings.level); else g.start({ seats: settings.seats, target: settings.target, lastCard: settings.lastCard, firstFour: settings.firstFour }, settings.level); };
  const resume = () => { unlockSound(); setPanel(null); if (settings.game === 'dama') d.resume(); else if (settings.game === 'wahda') w.resume(); else if (settings.game === 'parchis') pa.resume(); else if (settings.game === 'quinze') q.resume(); else if (settings.game === 'kant') k.resume(); else if (hez) z.resume(); else g.resume(); };
  const who = { t, name, face, onFace: (f: number) => { setFace(f); save('face', f); }, onName: (n: string) => { setName(n); save('name', n); } };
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
      {(g.view || o.view || q.view || o.quinze.view || k.view || o.kant.view || z.view || o.hez.view) && ready < 1 ? (
        <main className="lobby loading" role="status"><Star /><p>{t.loading}</p><progress value={ready} aria-label={t.loading} /></main>
      ) : code && o.trouble ? (
        <main className="lobby"><p className="wait-note" role="alert">{t.on[o.trouble]}</p><button className="primary" onClick={close}>{t.home}</button></main>
      ) : cupCode && !code ? (
        link.trouble ? <main className="lobby"><p className="wait-note" role="alert">{link.trouble === 'missing' ? t.cup.missing : t.on.full}</p><button className="primary" onClick={closeCup}>{t.home}</button></main>
          : <CupPage t={t} link={link} onLeave={closeCup} onEnter={enter} />
      ) : code && o.dama.view ? (
        <DamaTable g={o.dama} {...common} {...online2} />
      ) : code && o.parchis.view ? (
        <ParchisTable g={o.parchis} {...common} {...online2} />
      ) : code && o.quinze.view ? (
        <QuinzeTable g={o.quinze} {...common} {...online2} />
      ) : code && o.wahda.view ? (
        <WahdaTable g={o.wahda} {...common} {...online2} />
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
      ) : pa.view ? (
        <ParchisTable g={pa} {...common} modalOpen={rules} onHome={pa.leave} onAgain={play} />
      ) : q.view ? (
        <QuinzeTable g={q} {...common} modalOpen={rules} onHome={q.leave} onAgain={play} />
      ) : w.view ? (
        <WahdaTable g={w} {...common} modalOpen={rules} onHome={w.leave} onAgain={play} />
      ) : k.view ? (
        <KantTable g={k} {...common} modalOpen={rules} onHome={k.leave} onAgain={play} />
      ) : z.view ? (
        <HezTable g={z} {...common} modalOpen={rules} onHome={z.leave} onAgain={play} />
      ) : g.view ? (
        <Table g={g} {...common} modalOpen={rules} onHome={g.leave} onAgain={play} />
      ) : tuning ? (
        <SettingsPage t={t} settings={settings} set={set} onBack={() => history.back()} />
      ) : (
        <Home t={t} settings={settings} set={set} online={online} onPick={(game) => { set({ game }); setPanel('game'); }} onJoin={() => setPanel('join')} onRules={() => setRules(true)}
          onSettings={() => { history.pushState({ settings: true }, ''); setTuning(true); }} />
      )}
      {code && o.table?.status === 'play' && <Watchers online={o} t={t} />}
      {code && watching && next && next !== code && o.table && <p className="your-match" role="alert"><span>{t.cup.ready}</span><button onClick={() => enter(next)}>{t.cup.play}</button></p>}
      {panel === 'game' && <GameSheet t={t} settings={settings} set={set} online={online} onStart={play} onResume={resume} onFriends={() => setPanel('invite')} onClose={() => setPanel(null)} />}
      {panel === 'invite' && <Invite {...who} settings={settings} onJoin={join} onBack={() => setPanel('game')} onClose={() => setPanel(null)} />}
      {panel === 'join' && !code && !cupCode && <Join {...who} key={invite} invite={invite} onJoin={join} onClose={() => { setPanel(null); if (invite) { setInvite(''); setHash(''); } }} />}
      {asking && (
        <Sheet label={t.on.leave} title={t.on.leave} t={t} onClose={() => setAsking(false)}
          foot={<><button className="primary" onClick={() => setAsking(false)}>{t.on.stay}</button><button className="secondary danger" onClick={o.leave}>{t.on.leave}</button></>}><p>{t.on.leaveAsk}</p></Sheet>
      )}
      {rules && <Rules t={t} first={code && o.table ? gameOf(o.table.config) : d.view ? 'dama' : pa.view ? 'parchis' : q.view ? 'quinze' : w.view ? 'wahda' : k.view ? 'kant' : z.view ? 'hez' : g.view ? 'ronda' : settings.game} onClose={() => setRules(false)} />}
    </Deck.Provider>
    </After.Provider>
  );
}
