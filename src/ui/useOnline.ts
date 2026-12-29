import { useCallback, useEffect, useRef, useState } from 'react';
import { afterPlay, dealTime, gatherTime, TIME, toCalls } from '../game/calls';
import { pickup, type GameState } from '../game/engine';
import type { Level } from '../game/ai';
import { hezShown, isHez, moveHez, type HezMove, allowed, hezDealTime, type HezState } from '../game/hez';
import { isKant, KANT_TIME, kantDealTime, moveKant, wasSwept, type KantMove } from '../game/kant';
import { fillKant, prepareKant } from '../online/kantView';
import { freshKant, kantAfter, kantSound, type KantMatch, type KantView } from './useKant';
import { isDama, moveDama, type DamaMove } from '../game/dama';
import { damaAfter, damaSound, freshDama, type DamaMatch, type DamaView } from './useDama';
import { isWahda, moveWahda, wahdaAllowed, wahdaDealTime, type WahdaMove } from '../game/wahda';
import { fillWahda, prepareWahda } from '../online/wahdaView';
import { freshWahda, wahdaAfter, wahdaSound, type WahdaMatch, type WahdaView } from './useWahda';
import { isParchis, parchisAllowed, type ParchisMove } from '../game/parchis';
import { freshParchis, parchisAfter, parchisSound, type ParchisMatch, type ParchisView } from './useParchis';
import { isKanza, kanzaAllowed, kanzaDealTime, kanzaLook, KANZA_TIME, type KanzaMove } from '../game/kanza';
import { fillKanza, prepareKanza } from '../online/kanzaView';
import { freshKanza, kanzaAfter, stageOf, type KanzaMatch, type KanzaView } from './useKanza';
import { fillHez, prepareHez } from '../online/hezView';
import { fill, reveal } from '../online/view';
import type { CupKind } from '../online/cup';
import type { Phrase, TableInfo, ToClient, ToServer } from '../online/protocol';
import { playSound } from './sound';
import { drawnIn, freshHez, hezSound, type HezMatch, type HezView } from './useHez';
import { appRoot, configOf, load, save, type Settings } from './storage';
import { fresh, targetsIn, type Match, type View } from './useGame';

/** A private key kept in this browser. It is what gives a player their chair back after a cut. */
function myToken(): string {
  let token = load<string>('token', '');
  if (!token) save('token', (token = crypto.randomUUID()));
  return token;
}
let fallback = '';
export const token = () => (fallback ||= myToken());

/** Online play only shows up when the page is served by the game server. */
export async function serverReady(): Promise<boolean> {
  try {
    const r = await fetch(`${appRoot()}api/health`, { signal: AbortSignal.timeout(4000) });
    return r.ok && ((await r.json()) as { ok?: boolean }).ok === true;
  } catch { return false; }
}
/** Opens a table, or a tournament. */
export async function createTable(s: Settings, cup: CupKind | null = null): Promise<string> {
  const r = await fetch(`${appRoot()}${cup ? 'api/cups' : 'api/tables'}`, { method: 'POST', body: JSON.stringify({ ...configOf(s, !!cup), kind: cup ?? undefined, level: s.level }) });
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as { code: string }).code;
}

export type Trouble = 'missing' | 'full' | 'replaced';
export interface Online extends Match {
  hez: HezMatch;
  wahda: WahdaMatch;
  parchis: ParchisMatch;
  kanza: KanzaMatch;
  kant: KantMatch;
  dama: DamaMatch;
  table: TableInfo | null;
  linked: boolean;
  trouble: Trouble | null;
  /** When the current player runs out of time, and how long the turn is. */
  timer: { key: number; ms: number } | null;
  said: Record<number, { key: number; phrase: Phrase }>;
  waiting: boolean;
  send: (msg: ToServer) => void;
}

const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useOnline(code: string | null, name: string, face: number, onLeave: () => void, watch = false): Online {
  const [view, setView] = useState<View | null>(null);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [linked, setLinked] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [timer, setTimer] = useState<Online['timer']>(null);
  const [said, setSaid] = useState<Online['said']>({});
  const [waiting, setWaiting] = useState(false);
  const [hezView, setHez] = useState<HezView | null>(null);
  const nowHez = useRef<HezView | null>(null);
  const showHez = useCallback((v: HezView | null) => { nowHez.current = v; setHez(v); }, []);
  const [wahdaView, setWahda] = useState<WahdaView | null>(null);
  const nowWahda = useRef<WahdaView | null>(null);
  const showWahda = useCallback((v: WahdaView | null) => { nowWahda.current = v; setWahda(v); }, []);
  const [parchisView, setParchis] = useState<ParchisView | null>(null);
  const nowParchis = useRef<ParchisView | null>(null);
  const showParchis = useCallback((v: ParchisView | null) => { nowParchis.current = v; setParchis(v); }, []);
  const [kanzaView, setKanza] = useState<KanzaView | null>(null);
  const nowKanza = useRef<KanzaView | null>(null);
  const showKanza = useCallback((v: KanzaView | null) => { nowKanza.current = v; setKanza(v); }, []);
  const [kantView, setKant] = useState<KantView | null>(null);
  const nowKant = useRef<KantView | null>(null);
  /** Our own swap, shown before the server has confirmed it. */
  const swapping = useRef<KantMove | null>(null);
  const showKant = useCallback((v: KantView | null) => { nowKant.current = v; setKant(v); }, []);
  const [damaView, setDama] = useState<DamaView | null>(null);
  const nowDama = useRef<DamaView | null>(null);
  const showDama = useCallback((v: DamaView | null) => { nowDama.current = v; setDama(v); }, []);
  /** A visitor sees the first chair, but never plays for it. */
  const visitor = useRef(false);
  const socket = useRef<WebSocket | null>(null);
  const now = useRef<View | null>(null);
  const mine = useRef<{ id: string; at: number } | null>(null);
  const keys = useRef(0);

  const show = useCallback((v: View | null) => { now.current = v; setView(v); }, []);
  const send = useCallback((msg: ToServer) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg)); }, []);

  useEffect(() => {
    if (!code) return;
    let alive = true, tries = 0, retry = 0, beat = 0, run = 0;
    let queue: ToClient[] = [], busy = false;
    const level: Level = 'normal';
    const patch = (p: Partial<View>) => { if (now.current) show({ ...now.current, ...p }); };
    const clock = (ms: number | null) => setTimer(ms === null ? null : { key: ++keys.current, ms });

    /** Messages are played one after the other, each with its animation. */
    async function drain() {
      if (busy) return;
      busy = true;
      const me = run;
      const stale = () => !alive || me !== run;
      while (queue.length && !stale()) {
        const m = queue.shift()!;
        // Far behind (a tab that was asleep): skip to the latest state.
        const hurry = queue.length > 3;
        if (m.t === 'round') {
          setWaiting(false);
          swapping.current = null;
          if (isDama(m.game)) { playSound('deal', 14); showDama(freshDama(m.game, level, { motion: 'deal' })); await nap(600); if (stale()) return; clock(m.limit); }
          else if (isKant(m.game)) showKant(freshKant(fillKant(m.game, null), level));
          else if (isHez(m.game)) showHez(freshHez(fillHez(m.game, null), level));
          else if (isWahda(m.game)) showWahda(freshWahda(fillWahda(m.game, null), level));
          else if (isParchis(m.game)) showParchis(freshParchis(m.game, level));
          else if (isKanza(m.game)) { mine.current = null; showKanza(freshKanza(fillKanza(m.game, null), level)); }
          else show(fresh(fill(m.game, null), level));
          await nap(250);
        } else if (m.t === 'kanza') {
          clock(null);
          const before = nowKanza.current?.game ?? null;
          if (!m.move || !before) {
            const game = fillKanza(m.game, before);
            if (!hurry) playSound('deal', game.hands.flat().length + (game.deal === 1 ? 4 : 0));
            showKanza(freshKanza(game, level, { motion: hurry ? 'still' : 'deal' }));
            if (!hurry) await nap(kanzaDealTime(game) - 300);
          } else {
            const { move } = m, own = m.seat === 0 && mine.current?.id === move.id;
            // Our own card left at once: only wait for what is still on its way.
            const gone = own ? performance.now() - mine.current!.at : 0;
            if (m.seat === 0) mine.current = null;
            const ready = own ? before : prepareKanza(before, m.seat, move);
            if (!hurry) {
              if (!own) {
                if (ready !== before) { showKanza(freshKanza(ready, level, { motion: 'still' })); await nap(40); if (stale()) return; }
                playSound('card');
                showKanza(freshKanza(ready, level, { stage: stageOf(move) }));
              }
              await nap(Math.max(0, KANZA_TIME.fly - gone));
              if (stale()) return;
              if (move.take.length) {
                playSound('call');
                showKanza(freshKanza(ready, level, { stage: { ...stageOf(move), at: 'gather' } }));
                await nap(kanzaLook(move.take.length));
                if (stale()) return;
                playSound('take');
              }
            }
            const game = fillKanza(m.game, ready), next = hurry ? freshKanza(game, level, { motion: 'still' }) : kanzaAfter(level, game, m.events);
            showKanza(next);
            if (game.phase === 'over') setTimeout(() => playSound(visitor.current || game.winner === 0 ? 'win' : 'lose'), next.hold + 500);
            if (!hurry && !(game.phase === 'play' && game.turn === 0 && !visitor.current)) await nap(next.hold);
          }
          if (stale()) return;
          clock(m.limit);
        } else if (m.t === 'parchis') {
          clock(null);
          if (m.seat === 0 && mine.current?.id === 'parchis') mine.current = null;
          if (!hurry) parchisSound(m.events);
          showParchis(hurry ? freshParchis(m.game, level, { motion: 'still' }) : parchisAfter(level, m.game, m.events));
          const shown = nowParchis.current!.hold;
          if (m.game.phase === 'over') setTimeout(() => playSound(visitor.current || m.game.winner === 0 ? 'win' : 'lose'), 600 + shown);
          clock(m.limit);
          if (!hurry) await nap(shown);
        } else if (m.t === 'dama') {
          clock(null);
          const v = nowDama.current, own = mine.current?.id === 'dama' && m.seat === 0;
          if (own) mine.current = null;
          if (!v) continue;
          // Our own move is already on the board: only take over the server's copy.
          if (own) showDama({ ...v, game: m.game });
          else { if (!hurry) damaSound(m.move, m.game); showDama({ ...damaAfter(v, m.game, m.move, m.seat), ...(hurry ? { motion: 'still' as const } : {}) }); }
          const shown = nowDama.current!.hold;
          if (m.game.phase === 'over') setTimeout(() => playSound(visitor.current || m.game.winner === 0 ? 'win' : 'lose'), 700 + shown);
          clock(m.limit);
          if (!hurry && !own) await nap(m.game.turn === 0 && !visitor.current ? Math.max(0, shown - 100) : shown);
        } else if (m.t === 'kant') {
          const v = nowKant.current;
          if (!m.move || !v) {
            if (!hurry) playSound('deal', 20);
            showKant(freshKant(fillKant(m.game, v?.game ?? null), level, { motion: hurry ? 'still' : 'deal' }));
            if (!hurry) await nap(kantDealTime - 200);
            continue;
          }
          const own = m.seat === 0 && m.move.t === 'swap' && swapping.current?.t === 'swap' && swapping.current.give === m.move.give && swapping.current.take === m.move.take;
          if (own) swapping.current = null;
          const { t: kind } = m.move;
          const swept = wasSwept(v.game, m.game, m.move) && (kind === 'sweep' || m.game.table[0]?.id !== v.game.table[0]?.id);
          const ready = own ? v.game : prepareKant(v.game, m.game, m.seat, m.move);
          if (ready !== v.game && !hurry) { showKant({ ...v, game: ready, motion: 'still' }); await nap(25); if (stale()) return; }
          let game = own ? fillKant(m.game, ready) : fillKant(m.game, ready, m.seat, m.move);
          if (!own && !(m.seat === 0 && !visitor.current && kind === 'sign')) kantSound(m.move, swept, m.game);
          // Somebody else moved first: keep showing our swap if it is still possible.
          if (swapping.current) game = moveKant(game, 0, swapping.current) ?? game;
          showKant(own ? { ...nowKant.current!, game, motion: 'none' } : m.seat === 0 && !visitor.current && kind === 'sign' ? { ...nowKant.current!, game } : kantAfter(nowKant.current!, game, m.seat, m.move, hurry ? { motion: 'still' } : {}));
          if (m.game.phase !== 'play') { swapping.current = null; if (!hurry) await nap(KANT_TIME.shown); }
        } else if (m.t === 'wahda') {
          clock(null);
          const v = nowWahda.current, before = v?.game ?? null;
          if (!m.move) {
            // The cards we are about to get must come from the top of the pack.
            const ready = before && prepareWahda(before, m.game, 0, { t: 'draw' });
            if (ready && !hurry) { showWahda(freshWahda(ready, level, { motion: 'still' })); await nap(40); if (stale()) return; playSound('deal', m.game.hands.flat().length); }
            const game = fillWahda(m.game, ready);
            showWahda(freshWahda(game, level, { motion: hurry ? 'still' : 'deal' }));
            if (!hurry) await nap(wahdaDealTime(game) - 300);
            if (stale()) return;
          } else if (v && before) {
            const own = m.seat === 0 && m.move.t === 'play' && mine.current?.id === m.move.id;
            if (m.seat === 0 && m.move.t !== 'say' && m.move.t !== 'catch') mine.current = null;
            // Our own card is already on the pile: only put the server's copy underneath.
            if (own) showWahda({ ...v, game: fillWahda(m.game, before) });
            else {
              const ready = prepareWahda(before, m.game, m.seat, m.move);
              if (ready !== before && !hurry) { showWahda(freshWahda(ready, level, { motion: 'still' })); await nap(40); if (stale()) return; }
              if (!hurry) wahdaSound(m.move, m.events, m.game);
              const game = fillWahda(m.game, ready);
              showWahda(hurry ? freshWahda(game, level, { motion: 'still' }) : wahdaAfter(level, ready, game, m.events));
            }
            if (m.game.phase === 'over') setTimeout(() => playSound(visitor.current || m.game.winner === 0 ? 'win' : 'lose'), 600);
          }
          // The server leaves the time to look between two moves, and somebody may have to be quick here.
          clock(m.limit);
        } else if (m.t === 'hez') {
          clock(null);
          const before = nowHez.current?.game ?? null;
          if (!m.move) {
            const game = fillHez(m.game, before);
            if (!hurry) playSound('deal', game.hands.flat().length);
            showHez(freshHez(game, level, { motion: hurry ? 'still' : 'deal' }));
            if (!hurry) await nap(hezDealTime(game) - 300);
          } else if (before) {
            const own = m.move.t === 'play' && mine.current?.id === m.move.id;
            mine.current = null;
            // Our own card is already on the pile: only put the server's copy underneath.
            if (own) showHez({ ...nowHez.current!, game: fillHez(m.game, before) });
            else {
              const ready = prepareHez(before, m.game, m.seat, m.move);
              if (!hurry) { showHez(freshHez(ready, level, { motion: 'still' })); await nap(40); if (stale()) return; hezSound(m.move, m.events, m.game); }
              const game = fillHez(m.game, ready);
              showHez(freshHez(game, level, { events: hurry ? [] : m.events, motion: hurry ? 'still' : 'none', drawn: m.move.t === 'draw' ? drawnIn(ready, game, m.seat) : [] }));
            }
            if (m.game.phase === 'over') setTimeout(() => playSound(visitor.current || m.game.winner === 0 ? 'win' : 'lose'), 600);
            clock(m.limit);
            if (!hurry && !(m.game.phase === 'play' && m.game.turn === 0 && !visitor.current)) await nap(hezShown(m.events));
            continue;
          }
          if (stale()) return;
          clock(m.limit);
        } else if (m.t === 'deal') {
          const prev = now.current?.game ?? null;
          const game = fill(m.game, prev);
          const count = game.hands.flat().length;
          const bubbles = m.events.flatMap((e) => (e.type === 'announce' ? [{ seat: e.seat, kind: e.kind }] : []));
          if (!hurry) playSound('deal', count);
          show({ ...fresh(game, level), bubbles, motion: hurry ? 'still' : 'deal' });
          if (!hurry) await nap(dealTime(count, bubbles.length > 0));
          if (stale()) return;
          clock(m.limit);
        } else if (m.t === 'play' && now.current) {
          clock(null);
          const own = mine.current?.id === m.id ? mine.current : null;
          mine.current = null;
          const before: GameState = reveal(now.current.game, m.seat, m.id);
          const card = before.hands[m.seat].find((c) => c.id === m.id);
          const taken = card ? pickup(before, card) : [];
          if (card && !hurry) {
            if (!own) {
              show({ ...now.current, game: before, stage: null, calls: [], bubbles: [], motion: 'still' });
              await nap(40);
              if (stale()) return;
              playSound('card');
            }
            show({ ...now.current!, game: before, stage: { id: m.id, at: 'play' }, calls: [], bubbles: [], motion: 'none' });
            await nap(Math.max(0, TIME.fly - (own ? performance.now() - own.at : 0)));
            if (stale()) return;
            if (taken.length) {
              playSound('take');
              patch({ stage: { id: m.id, at: 'gather' } });
              await nap(gatherTime(taken.length) - TIME.fly);
              if (stale()) return;
            }
          }
          const calls = hurry ? [] : toCalls(m.events, before.combos);
          if (calls.length) playSound(calls.some((c) => c.points >= 5) ? 'big' : 'call');
          show({ ...fresh(fill(m.game, before), level), calls, motion: hurry ? 'still' : taken.length ? 'sweep' : 'none' });
          if (m.game.phase === 'over') setTimeout(() => playSound(visitor.current || m.game.winner === 0 ? 'win' : 'lose'), calls.length * TIME.call + 400);
          // Your own turn opens at once; only the other players' moves wait for the show.
          clock(m.limit);
          if (!hurry && !(m.game.phase === 'play' && m.game.turn === 0 && !visitor.current)) await nap(afterPlay(calls.length, taken.length));
        }
      }
      if (me === run) busy = false;
    }

    function connect() {
      const ws = new WebSocket(new URL(`./api/tables/${code}`, appRoot()).href.replace(/^http/, 'ws'));
      socket.current = ws;
      let pong = true;
      ws.onopen = () => {
        ws.send(JSON.stringify({ t: 'hello', token: token(), name, face, watch } satisfies ToServer));
        clearInterval(beat);
        beat = window.setInterval(() => { if (!pong) return ws.close(); pong = false; ws.send('ping'); }, 20_000);
      };
      ws.onmessage = (e) => {
        if (!alive || socket.current !== ws) return;
        if (e.data === 'pong') { pong = true; return; }
        const m = JSON.parse(e.data as string) as ToClient;
        if (m.t === 'error') { alive = false; clearInterval(beat); setTrouble(m.code); setLinked(false); return ws.close(); }
        if (m.t === 'table') { visitor.current = m.table.watching; return setTable(m.table); }
        if (m.t === 'say') {
          setSaid((s) => ({ ...s, [m.seat]: { key: ++keys.current, phrase: m.phrase } }));
          return playSound('call');
        }
        if (m.t === 'sync') {
          run++; queue = []; busy = false; tries = 0; mine.current = null;
          visitor.current = m.table.watching;
          setLinked(true); setTable(m.table); setWaiting(false);
          swapping.current = null;
          if (isDama(m.game)) showDama(freshDama(m.game, level, { motion: 'still' }));
          else if (isKant(m.game)) { const v = nowKant.current; showKant({ ...freshKant(fillKant(m.game, v?.game ?? null), level), signs: v?.signs ?? {}, motion: v ? 'none' : 'still' }); }
          else if (isHez(m.game)) { show(null); showHez(freshHez(fillHez(m.game, nowHez.current?.game ?? null), level, { motion: 'still' })); }
          else if (isWahda(m.game)) showWahda(freshWahda(fillWahda(m.game, nowWahda.current?.game ?? null), level, { motion: 'still' }));
          else if (isParchis(m.game)) showParchis(freshParchis(m.game, level, { motion: 'still' }));
          else if (isKanza(m.game)) showKanza(freshKanza(fillKanza(m.game, nowKanza.current?.game ?? null), level, { motion: 'still' }));
          else show(m.game ? { ...fresh(fill(m.game, now.current?.game ?? null), level), motion: 'still' } : null);
          return clock(m.limit);
        }
        queue.push(m);
        void drain();
      };
      ws.onclose = () => {
        clearInterval(beat);
        if (!alive || socket.current !== ws) return;
        setLinked(false);
        retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++));
      };
    }
    connect();
    const wake = () => { if (document.visibilityState === 'visible' && socket.current?.readyState === WebSocket.CLOSED) { clearTimeout(retry); connect(); } };
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive = false; run++;
      clearInterval(beat); clearTimeout(retry);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.close();
      socket.current = null;
      show(null); showHez(null); showKant(null); showDama(null); showWahda(null); showParchis(null); showKanza(null); setTable(null); setLinked(false); setTrouble(null); setTimer(null); setSaid({}); setWaiting(false);
    };
  }, [code]);

  const playCard = useCallback((id: string) => {
    const v = now.current;
    if (!v || v.game.phase !== 'play' || v.game.turn !== 0 || v.stage || socket.current?.readyState !== WebSocket.OPEN) return;
    playSound('card');
    mine.current = { id, at: performance.now() };
    setTimer(null);
    show({ ...v, stage: { id, at: 'play' }, calls: [], bubbles: [], motion: 'none' });
    send({ t: 'play', id });
  }, []);
  const moveHezNow = useCallback((m: HezMove) => {
    const v = nowHez.current;
    if (!v || v.game.turn !== 0 || mine.current || !allowed(v.game, m) || socket.current?.readyState !== WebSocket.OPEN) return;
    setTimer(null);
    mine.current = { id: m.t === 'play' ? m.id : 'draw', at: performance.now() };
    if (m.t === 'play') {
      // Shown at once. Nothing hidden is needed to know what our own card does.
      const { state, events } = moveHez(v.game, m);
      hezSound(m, events, state);
      showHez(freshHez(state as HezState, v.level, { events }));
    }
    send(m);
  }, []);
  const moveWahdaNow = useCallback((m: WahdaMove) => {
    const v = nowWahda.current;
    if (!v || visitor.current || !wahdaAllowed(v.game, 0, m) || socket.current?.readyState !== WebSocket.OPEN) return;
    if (m.t !== 'say' && m.t !== 'catch') {
      if (mine.current) return;
      setTimer(null);
      mine.current = { id: m.t === 'play' ? m.id : m.t, at: performance.now() };
    }
    if (m.t === 'play') {
      const { state, events } = moveWahda(v.game, 0, m);
      wahdaSound(m, events, state);
      showWahda(wahdaAfter(v.level, v.game, state, events));
    }
    send({ t: 'wahda', move: m });
  }, []);
  const moveKantNow = useCallback((m: KantMove) => {
    const v = nowKant.current;
    if (!v || v.game.phase !== 'play' || socket.current?.readyState !== WebSocket.OPEN) return;
    if (m.t === 'swap') {
      const game = swapping.current ? null : moveKant(v.game, 0, m);
      if (!game) return;
      swapping.current = m;
      kantSound(m, false, game);
      showKant(kantAfter(v, game, 0, m));
    }
    if (m.t === 'sign') { kantSound(m, false, v.game); showKant(kantAfter(v, v.game, 0, m)); }
    send({ t: 'kant', move: m });
  }, []);
  const moveDamaNow = useCallback((m: DamaMove) => {
    const v = nowDama.current;
    if (!v || visitor.current || v.game.turn !== 0 || mine.current || socket.current?.readyState !== WebSocket.OPEN) return;
    const game = moveDama(v.game, m);
    if (!game) return;
    setTimer(null);
    mine.current = { id: 'dama', at: performance.now() };
    damaSound(m, game);
    showDama(damaAfter(v, game, m, 0));
    send({ t: 'dama', move: m });
  }, []);
  const moveParchisNow = useCallback((m: ParchisMove) => {
    const v = nowParchis.current;
    if (!v || visitor.current || !parchisAllowed(v.game, 0, m) || mine.current || socket.current?.readyState !== WebSocket.OPEN) return;
    setTimer(null);
    mine.current = { id: 'parchis', at: performance.now() };
    send({ t: 'parchis', move: m });
  }, []);
  const moveKanzaNow = useCallback((m: KanzaMove) => {
    const v = nowKanza.current;
    if (!v || visitor.current || v.stage || !kanzaAllowed(v.game, 0, m) || mine.current || socket.current?.readyState !== WebSocket.OPEN) return;
    setTimer(null);
    mine.current = { id: m.id, at: performance.now() };
    playSound('card');
    showKanza(freshKanza(v.game, v.level, { stage: stageOf(m) }));
    send({ t: 'kanza', move: m });
  }, []);
  const goNextRound = useCallback(() => { setWaiting(true); send({ t: 'ready' }); }, []);
  const leave = useCallback(() => { send({ t: 'leave' }); onLeave(); }, [onLeave]);

  const hez: HezMatch = { view: hezView, move: moveHezNow, goNextRound, leave };
  const wahda: WahdaMatch = { view: wahdaView, move: moveWahdaNow, goNextRound, leave };
  const parchis: ParchisMatch = { view: parchisView, move: moveParchisNow, goNextRound, leave };
  const kanza: KanzaMatch = { view: kanzaView, move: moveKanzaNow, goNextRound, leave };
  const kant: KantMatch = { view: kantView, move: moveKantNow, goNextRound, leave };
  const dama: DamaMatch = { view: damaView, move: moveDamaNow, goNextRound, leave };
  return { dama, wahda, parchis, kanza, hez, kant, view, table, linked, trouble, timer, said, waiting, send, playCard, goNextRound, leave, targets: (id) => targetsIn(view, id) };
}
