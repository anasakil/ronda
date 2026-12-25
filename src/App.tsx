import border from './assets/rug/border.webp';
import field from './assets/rug/field.webp';
import medallion from './assets/rug/medallion.webp';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { cleanCode, CODE_LENGTH, FACES } from './online/protocol';
import { Deck } from './ui/CardView';
import { loadDeck, useDeck } from './ui/deck';
import { Friends, Lobby } from './ui/Friends';
import { DICTS } from './ui/i18n';
import { FAN_CARDS, Home } from './ui/Home';
import { SettingsPage } from './ui/Settings';
import { Star } from './ui/icons';
import { Rules, Sheet } from './ui/Sheet';
import { setSound, unlockSound } from './ui/sound';
import { hezConfig, kantConfig, load, loadSettings, save, type Saved, type Settings } from './ui/storage';
import { Table } from './ui/Table';
import { HezTable } from './ui/HezTable';
import { useHez, type SavedHez } from './ui/useHez';
import { isHezConfig } from './game/hez';
import { KantTable } from './ui/KantTable';
import { useKant, type SavedKant } from './ui/useKant';
import { isKantConfig } from './game/kant';
import { useGame } from './ui/useGame';
import { serverReady, useOnline } from './ui/useOnline';

loadDeck(loadSettings().deck, FAN_CARDS);

const codeInLink = () => { const c = location.hash.slice(1); return c.length === CODE_LENGTH && cleanCode(c) === c.toUpperCase() ? c.toUpperCase() : ''; };
const setHash = (code: string) => history.replaceState(null, '', code ? `#${code}` : location.pathname + location.search);

/** Asked for at once, so the rug is there before the first deal. */
const RUG = [field, medallion, border];

/** Score of the match left unfinished, if any. */
const savedScore = (game: Settings['game']): { seats: number; score: number[] } | null => {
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
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const t = DICTS[settings.lang];
  const ready = useDeck(settings.deck);
  const g = useGame(rules || ready < 1);
  const z = useHez(rules || ready < 1);
  const k = useKant(rules || ready < 1);
  const close = useCallback(() => { setCode(null); setAsking(false); save('table', null); setHash(''); }, []);
  const o = useOnline(code, name, face, close);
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
      if (load('table', '') === c && load('name', '')) setCode(c);
      else { setInvite(c); setFriends(true); }
    };
    void serverReady().then((ok) => { setOnline(ok); save('online', ok); if (ok) read(); });
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);

  const join = (c: string) => { unlockSound(); g.leave(); z.leave(); k.leave(); setFriends(false); setInvite(''); save('table', c); setHash(c); setCode(c); };
  const hez = settings.game === 'hez';
  const play = () => { unlockSound(); if (settings.game === 'kant') k.start(kantConfig(settings), settings.level); else if (hez) z.start(hezConfig(settings), settings.level); else g.start({ seats: settings.seats, target: settings.target, lastCard: settings.lastCard, firstFour: settings.firstFour }, settings.level); };
  const common = { t, lang: settings.lang, sound: settings.sound, hints: settings.hints, oneTap: settings.oneTap, onSound: () => { unlockSound(); set({ sound: !settings.sound }); }, onRules: () => setRules(true) };

  return (
    <Deck.Provider value={settings.deck}>
      {(g.view || o.view || k.view || o.kant.view || z.view || o.hez.view) && ready < 1 ? (
        <main className="lobby loading" role="status"><Star /><p>{t.loading}</p><progress value={ready} aria-label={t.loading} /></main>
      ) : code && o.trouble ? (
        <main className="lobby"><p className="wait-note" role="alert">{t.on[o.trouble]}</p><button className="primary" onClick={close}>{t.home}</button></main>
      ) : code && o.kant.view ? (
        <KantTable g={o.kant} online={o} {...common} modalOpen={rules || asking} onHome={() => setAsking(true)} onAgain={() => o.send({ t: 'start' })} />
      ) : code && o.hez.view ? (
        <HezTable g={o.hez} online={o} {...common} modalOpen={rules || asking} onHome={() => setAsking(true)} onAgain={() => o.send({ t: 'start' })} />
      ) : code && o.view ? (
        <Table g={o} online={o} {...common} modalOpen={rules || asking} onHome={() => setAsking(true)} onAgain={() => o.send({ t: 'start' })} />
      ) : code ? (
        <Lobby t={t} o={o} />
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
          onPlay={play} onResume={() => { unlockSound(); if (settings.game === 'kant') k.resume(); else if (hez) z.resume(); else g.resume(); }} onRules={() => setRules(true)} />
      )}
      {friends && !code && (
        <Friends t={t} settings={settings} set={set} name={name} face={face} onFace={(f) => { setFace(f); save('face', f); }} invite={invite} onJoin={join} onName={(n) => { setName(n); save('name', n); }}
          onClose={() => { setFriends(false); if (invite) { setInvite(''); setHash(''); } }} />
      )}
      {asking && (
        <Sheet label={t.on.leave} onClose={() => setAsking(false)} className="ask">
          <p>{t.on.leaveAsk}</p>
          <div className="actions"><button className="primary" onClick={() => setAsking(false)}>{t.on.stay}</button><button className="secondary" onClick={o.leave}>{t.on.leave}</button></div>
        </Sheet>
      )}
      {rules && <Rules t={t} first={(k.view || (code && o.table && isKantConfig(o.table.config))) ? 'kant' : (z.view || (code && o.table && isHezConfig(o.table.config))) ? 'hez' : g.view || code ? 'ronda' : settings.game} onClose={() => setRules(false)} />}
    </Deck.Provider>
  );
}
