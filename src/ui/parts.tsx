import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { PHRASES } from '../online/protocol';
import { Avatar } from './Avatar';
import { BOTS, type Dict, type Lang } from './i18n';
import { ChatIcon, EyeIcon, Star } from './icons';
import type { Mover } from './motion';
import type { Online } from './useOnline';

export const at = (p: { x: number; y: number }): CSSProperties => ({ left: p.x, top: p.y });
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

interface Drag { id: string; el: HTMLElement; x: number; y: number; lastX: number; lastY: number; at: number; vy: number; tilt: number; moved: boolean; from: number[] }

/** Tap, swipe, mouse and keyboard on the cards of the player. The same feel in every game. */
export function useHand({ mover, board, dropLine, myTurn, locked, oneTap, play }: {
  mover: Mover; board: RefObject<HTMLDivElement | null>; dropLine: number | null; myTurn: boolean; locked: boolean; oneTap: boolean; play: (id: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [byTouch, setByTouch] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const over = (y: number) => dropLine !== null && y - board.current!.getBoundingClientRect().top < dropLine;

  // The card follows the finger directly, without waiting for React.
  const onDown = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, el: e.currentTarget, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, at: e.timeStamp, vy: 0, tilt: 0, moved: false, from: mover.where(id) };
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 7) return;
      d.moved = true;
      setDragId(d.id);
    }
    const dt = Math.max(1, e.timeStamp - d.at);
    d.vy = d.vy * 0.5 + ((e.clientY - d.lastY) / dt) * 0.5;
    d.tilt = d.tilt * 0.82 + Math.max(-16, Math.min(16, ((e.clientX - d.lastX) / dt) * 14)) * 0.18;
    [d.lastX, d.lastY, d.at] = [e.clientX, e.clientY, e.timeStamp];
    mover.drag(d.id, d.from[0] + dx, d.from[1] + dy, d.tilt, dt);
    setPicked(over(e.clientY) ? d.id : null);
  };
  const onUp = (e: PointerEvent<HTMLElement>, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      if (cancelled || !myTurn) return;
      if (!oneTap && e.pointerType !== 'mouse' && picked !== d.id) { setPicked(d.id); setByTouch(true); } else play(d.id);
      return;
    }
    const flick = d.vy < -0.55 && d.y - e.clientY > 24;
    setDragId(null);
    setPicked(null);
    // It keeps the speed of the finger: on to the table, or back to the hand.
    mover.release(d.id);
    if (!cancelled && myTurn && (over(e.clientY) || flick)) play(d.id);
  };
  const handlers = (id: string, mine: boolean) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (mine) onDown(e, id); },
    onPointerMove: onMove,
    onPointerUp: (e: PointerEvent<HTMLElement>) => onUp(e),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => onUp(e, true),
    onPointerEnter: (e: PointerEvent<HTMLElement>) => { if (mine && e.pointerType === 'mouse' && !drag.current) { setPicked(id); setByTouch(false); } },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => { if (e.pointerType === 'mouse' && !drag.current) setPicked(null); },
    onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.target.matches(':focus-visible')) setPicked(id); },
    onKeyDown: (e: KeyboardEvent) => { if (mine && myTurn && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(id); } },
  });
  return { picked, setPicked, byTouch, setByTouch, dragId, isDragging: () => drag.current !== null, handlers };
}

/** Who sits here: portrait, time left, what they say. */
export function SeatFace({ seat, face, on, team, online, t, children, p, size }: {
  seat: number; face: number; on: boolean; team: number; online?: Online; t: Dict; children?: React.ReactNode; p: { x: number; y: number }; size: number;
}) {
  const chair = online?.table?.chairs[seat], said = online?.said[seat];
  return (
    <div className={`seat ${seat === 0 ? 'me' : ''} ${on ? 'on' : ''} team${team} ${chair?.human && !chair.connected ? 'away' : ''}`} style={{ ...at(p), '--size': `${size}px` } as CSSProperties}>
      <span className="portrait"><Avatar seat={face} /></span>
      {online?.timer && on && (
        <svg key={online.timer.key} className="clock" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100" style={{ animationDuration: `${online.timer.ms}ms` }} /></svg>
      )}
      {said && <span key={said.key} className="bubble said" dir="auto">{t.on.phrases[said.phrase]}</span>}
      {children}
    </div>
  );
}

export function Talk({ online, t, x, y, skip }: { online: Online; t: Dict; x: number; y: number; skip: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && <button className="talk-away" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)} />}
      <div className={`talk ${open ? 'open' : ''}`} style={at({ x, y })} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        {open && <div className="phrases">{PHRASES.filter((p) => !skip.includes(p)).map((p) => <button key={p} dir="auto" onClick={() => { online.send({ t: 'say', phrase: p }); setOpen(false); }}>{t.on.phrases[p]}</button>)}</div>}
        <button className="talk-open" aria-label={t.on.say} aria-expanded={open} onClick={() => setOpen(!open)}><ChatIcon /></button>
      </div>
    </>
  );
}

export const Count = ({ n, p, label }: { n: number; p: { x: number; y: number }; label: string }) => (
  <span className="count" style={at(p)}><span key={n}>{n}</span><span className="sr"> {label}</span></span>
);

/** Number keys play the cards of the hand from left to right. */
export function useKeys(on: boolean, ids: string[], play: (id: string) => void) {
  useEffect(() => {
    if (!on) return;
    const onKey = (e: globalThis.KeyboardEvent) => { const id = ids[Number(e.key) - 1]; if (id) play(id); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
}

export const avatarsOf = (online?: Online) => online?.table?.chairs.map((c) => c.face) ?? [0, 1, 2, 3];
/** Names around the table. A visitor has no chair, so nobody is "you". */
export function namesOf(online: Online | undefined, seats: number, t: Dict, lang: Lang): string[] {
  return Array.from({ length: seats }, (_, i) => {
    const c = online?.table?.chairs[i];
    if (i === 0 && !online?.table?.watching) return t.you;
    return c?.human ? c.name : BOTS[lang][c?.at ?? i] || t.on.computer;
  });
}

export const Wins = ({ n, of, label }: { n: number; of: number; label: string }) => (
  <span className="wins" role="img" aria-label={`${label} ${n}/${of}`}>{Array.from({ length: of }, (_, i) => <Star key={i} className={i < n ? 'won' : ''} />)}</span>
);

/** What a tournament offers once a match is over: the board, the next match, or another match to watch. */
export interface AfterMatch { note: string; buttons: { label: string; go: () => void }[] }
export const After = createContext<AfterMatch | null>(null);

/** The buttons under every result. */
export function EndActions({ online, over, t, onNext, onAgain, onHome }: { online?: Online; over: boolean; t: Dict; onNext: () => void; onAgain: () => void; onHome: () => void }) {
  const after = useContext(After), table = online?.table, watching = !!table?.watching;
  if (over && after) return (
    <div className="actions">
      {after.note && <p className="wait-note" role="status">{after.note}</p>}
      {after.buttons.map((b, i) => <button key={b.label} className={i ? 'secondary' : 'primary'} onClick={b.go}>{b.label}</button>)}
    </div>
  );
  const waiting = watching ? (over ? t.on.waitHost : t.watch.next) : online?.waiting ? t.on.waitOthers : online && over && !table?.chairs[0].host ? t.on.waitHost : '';
  return (
    <div className="actions">
      {waiting ? <p className="wait-note" role="status">{waiting}</p> : <button className="primary" onClick={over ? onAgain : onNext}>{over ? t.again : t.nextRound}</button>}
      <button className="secondary" onClick={onHome}>{watching ? t.watch.stop : t.home}</button>
    </div>
  );
}

/** Tells a visitor that they are watching, and players that they are being watched. */
export function Watchers({ online, t }: { online: Online; t: Dict }) {
  const table = online.table;
  if (!table || (!table.watching && !table.watchers)) return null;
  return <p className={`watchers ${table.watching ? 'me' : ''}`} role="status"><EyeIcon /><span>{table.watching ? t.watch.you : <span className="sr">{t.watch.count}</span>}</span><b>{table.watchers}</b></p>;
}
