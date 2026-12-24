import { useEffect, useState } from 'react';
import { DICTS } from './ui/i18n';
import { Home } from './ui/Home';
import { Rules } from './ui/Sheet';
import { setSound, unlockSound } from './ui/sound';
import { load, loadSettings, save, type Saved, type Settings } from './ui/storage';
import { Table } from './ui/Table';
import { useGame } from './ui/useGame';

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [rules, setRules] = useState(false);
  const g = useGame(rules);
  const t = DICTS[settings.lang];
  const set = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

  useEffect(() => {
    save('settings', settings);
    setSound(settings.sound);
    document.documentElement.lang = settings.lang === 'ar' ? 'ary' : settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
  }, [settings]);

  const play = () => { unlockSound(); g.start({ seats: settings.seats, target: settings.target, lastCard: settings.lastCard, firstFour: settings.firstFour }, settings.level); };

  return (
    <>
      {g.view ? (
        <Table g={g} t={t} lang={settings.lang} sound={settings.sound} modalOpen={rules}
          onSound={() => { unlockSound(); set({ sound: !settings.sound }); }}
          onHome={g.leave} onRules={() => setRules(true)} onAgain={play} />
      ) : (
        <Home t={t} settings={settings} set={set} canResume={load<Saved | null>('match', null) !== null}
          onPlay={play} onResume={() => { unlockSound(); g.resume(); }} onRules={() => setRules(true)} />
      )}
      {rules && <Rules t={t} onClose={() => setRules(false)} />}
    </>
  );
}
