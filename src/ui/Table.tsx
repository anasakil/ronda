import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DECK } from '../game/cards';
import { teamOf, type GameState, type LogKey } from '../game/engine';
import { Avatar } from './Avatar';
import { Back, Face } from './CardView';
import { BOTS, type Dict, type Lang } from './i18n';
import { ChatIcon, HomeIcon, MuteIcon, RulesIcon, Rosette, SoundIcon, Star } from './icons';
import { layout } from './layout';
import { load, save } from './storage';
import { Mover } from './motion';
import { Sheet } from './Sheet';
import { Tally } from './Tally';
import { TIME } from '../game/calls';
import { PHRASES } from '../online/protocol';
import type { Match } from './useGame';
import type { Online } from './useOnline';

function useSize() {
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
const at = (p: { x: number; y: number }): CSSProperties => ({ left: p.x, top: p.y });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Table({ g, online, t, lang, sound, hints, oneTap, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: Match; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; oneTap: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const { game, stage, calls, bubbles, motion } = g.view!;
  const [ref, { w, h }] = useSize();
  const [picked, setPicked] = useState<string | null>(null);
  const [byTouch, setByTouch] = useState(false);
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const drag = useRef<Drag | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const targets = g.targets(stage?.id ?? null);
  const board = useMemo(
    () => (w ? layout(game, w, h, stage, targets, { deal: motion === 'deal' ? TIME.deal : 0, sweep: motion === 'sweep' ? TIME.sweep : 0, gather: TIME.gather }) : null),
    [game, stage, motion, w, h],
  );

  const four = game.config.seats === 4;
  const chairs = online?.table?.chairs;
  const avatars = chairs ? chairs.map((c) => c.face) : [0, 1, 2, 3];
  const names = chairs
    ? chairs.map((c, i) => (i === 0 ? t.you : c.human ? c.name : BOTS[lang][c.at] || t.on.computer))
    : BOTS[lang].map((n, i) => (i === 0 ? t.you : n));
  const [talk, setTalk] = useState(false);
  const teamNames = four ? [t.us, t.them] : [t.you, names[1]];
  const myTurn = game.phase === 'play' && game.turn === 0 && !stage && (!online || online.linked);
  const hand = game.hands[0];
  const preview = myTurn ? g.targets(picked) : [];

  useEffect(() => { setPicked(null); setByTouch(false); }, [game]);

  // A darba lands hard: the table takes the hit.
  useEffect(() => {
    if (!calls.some((c) => c.names.some((n) => n.startsWith('c')))) return;
    try { navigator.vibrate?.(calls[0].points >= 5 ? [30, 40, 60] : 25); } catch { /* not supported */ }
    if (calm()) return;
    const f = calls[0].points >= 5 ? 9 : 4;
    ref.current?.animate([{ transform: 'none' }, { transform: `translate(${-f}px, ${f / 2}px)` }, { transform: `translate(${f}px, ${-f / 2}px)` }, { transform: `translate(${-f / 2}px, 0)` }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }, [calls]);

  const [learned, setLearned] = useState(() => load('learned', false) || !matchMedia('(pointer: coarse)').matches);
  const play = (id: string) => { if (!learned) { setLearned(true); save('learned', true); } setPicked(null); g.playCard(id); };
  useEffect(() => {
    if (!myTurn || modalOpen) return;
    const onKey = (e: KeyboardEvent) => { const c = hand[Number(e.key) - 1]; if (c) play(c.id); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [myTurn, modalOpen, game]);

  // The card follows the finger directly, without waiting for React.
  const onDown = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || stage) return;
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
    const armed = board !== null && e.clientY - ref.current!.getBoundingClientRect().top < board.dropLine;
    setPicked(armed ? d.id : null);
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
    const over = board !== null && e.clientY - ref.current!.getBoundingClientRect().top < board.dropLine;
    const flick = d.vy < -0.55 && d.y - e.clientY > 24;
    setDragId(null);
    setPicked(null);
    // It keeps the speed of the finger: on to the table, or back to the hand.
    mover.release(d.id);
    if (!cancelled && myTurn && (over || flick)) play(d.id);
  };

  // Tell every card where it belongs now.
  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    for (const [id, p] of Object.entries(board.places)) {
      const up = myTurn && picked === id && dragId !== id && hand.some((c) => c.id === id);
      mover.send(id, up ? { ...p, y: p.y - 18, rot: 0, scale: p.scale * 1.04, delay: 0 } : p, { jump: resized || motion === 'still', raise: stage?.id === id && stage.at === 'play' ? 0.13 : 0 });
    }
  }, [board, picked, dragId, myTurn]);

  const canTake = hand.some((c) => g.targets(c.id).length > 0);
  const canDarba = game.chain !== null && hand.some((c) => c.rank === game.chain!.rank);
  const status = game.phase === 'deal' ? t.dealing
    : myTurn ? (byTouch && picked ? t.tapAgain : canDarba ? t.canDarba : !learned ? t.swipe : canTake ? t.yourTurn : t.nothing)
      : game.phase === 'play' && game.turn !== 0 ? t.turnOf(names[game.turn]) : '';
  const lastId = game.chain?.count === 1 && !stage ? game.chain.id : null;

  return (
    <main className="game">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <Score game={game} names={teamNames} target={t.target} />
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {board && (
          <>
            <Rosette className={`rosette ${dragId && myTurn ? 'open' : ''}`} style={at(board.center)} />

            {DECK.map((card) => {
              const p = board.places[card.id];
              if (!p) return null;
              const mine = stage?.id !== card.id && hand.some((c) => c.id === card.id);
              const up = mine && myTurn && picked === card.id && dragId !== card.id;
              const cls = ['card', p.stack && 'stack', (preview.includes(card.id) || (stage?.at === 'play' && targets.includes(card.id))) && 'lit',
                lastId === card.id && 'last', dragId === card.id && 'drag', stage?.id === card.id && 'played', mine && 'mine', hints && mine && myTurn && !dragId && g.targets(card.id).length > 0 && 'takes'].filter(Boolean).join(' ');
              const style: CSSProperties = { width: board.cw, height: board.ch, zIndex: dragId === card.id ? 250 : up ? 140 : p.z };
              return (
                // One element for the whole life of a card. Swapping tags here would restart it and lose its movement.
                <div key={card.id} ref={(el) => mover.attach(card.id, el)} className={cls} style={style} {...(mine
                  ? { role: 'button', tabIndex: 0, 'aria-label': `${card.rank} ${card.suit}`, 'aria-disabled': !myTurn }
                  : { 'aria-hidden': !p.face })}
                  onPointerDown={(e) => { if (mine) onDown(e, card.id); }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={(e) => onUp(e, true)}
                  onPointerEnter={(e) => { if (mine && e.pointerType === 'mouse' && !drag.current) { setPicked(card.id); setByTouch(false); } }}
                  onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !drag.current) setPicked(null); }}
                  onFocus={(e) => { if (e.target.matches(':focus-visible')) setPicked(card.id); }}
                  onKeyDown={(e) => { if (mine && myTurn && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(card.id); } }}>
                  <Face id={card.id} /><Back /><span className="tip" />
                </div>
              );
            })}

            {board.seats.map((p, seat) => p && (
              <div key={seat} className={`seat ${seat === 0 ? 'me' : ''} ${game.turn === seat && game.phase === 'play' ? 'on' : ''} team${teamOf(seat)} ${chairs && chairs[seat].human && !chairs[seat].connected ? 'away' : ''}`} style={{ ...at(p), '--size': `${board.avatar}px` } as CSSProperties}>
                <span className="portrait"><Avatar seat={avatars[seat]} /></span>
                {online?.timer && game.turn === seat && game.phase === 'play' && !stage && (
                  <svg key={online.timer.key} className="clock" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100" style={{ animationDuration: `${online.timer.ms}ms` }} /></svg>
                )}
                {online?.said[seat] && <span key={online.said[seat].key} className="bubble said" dir="auto">{t.on.phrases[online.said[seat].phrase]}</span>}
                {seat > 0 && <span className="name" dir="auto">{names[seat]}</span>}
                {game.dealer === seat && <span className="dealer" title={t.dealer}><span className="sr">{t.dealer}</span></span>}
                {bubbles.map((b) => b.seat === seat && <span key={b.kind} className="bubble">{t[b.kind]}</span>)}
              </div>
            ))}
            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            
            {talk && <button className="talk-away" tabIndex={-1} aria-hidden="true" onClick={() => setTalk(false)} />}
            {online && (
              <div className={`talk ${talk ? 'open' : ''}`} style={at({ x: board.seats[0].x, y: board.seats[0].y - board.avatar / 2 })} onKeyDown={(e) => { if (e.key === 'Escape') setTalk(false); }}>
                {talk && <div className="phrases">{PHRASES.map((p) => <button key={p} dir="auto" onClick={() => { online.send({ t: 'say', phrase: p }); setTalk(false); }}>{t.on.phrases[p]}</button>)}</div>}
                <button className="talk-open" aria-label={t.on.say} aria-expanded={talk} onClick={() => setTalk(!talk)}><ChatIcon /></button>
              </div>
            )}

            {game.deck.length > 0 && <Count n={game.deck.length} p={{ x: board.deck.x, y: board.deck.y + board.ch * board.pileScale[1] * 0.5 }} label={t.left} />}
            {game.piles.map((p, i) => p.length > 0 && <Count key={i} n={p.length} p={{ x: board.piles[i].x, y: board.piles[i].y + board.ch * board.pileScale[i] * 0.5 }} label={t.cards} />)}

            <div className="calls" style={at(board.center)} aria-live="polite">
              {calls.map((c, i) => (
                <div key={c.key} className={`call ${c.team ? 'theirs' : ''} ${c.points >= 5 ? 'big' : ''}`} style={{ '--at': `${i * TIME.call}ms` } as CSSProperties}>
                  {c.names.includes('missa') && <span className="ripple"><Star /><Star /></span>}
                  <span className="stamp">
                    <Star />
                    <span className="call-text" dir="auto">
                      <small>{teamNames[c.team]}</small>
                      <strong>{c.names.map((n) => <span key={n}>{t[n]}</span>)}</strong>
                      <b>+{c.points}</b>
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}

      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <Results key={`${game.round}${game.phase}`} wait={calls.length * TIME.call + 900} game={game} t={t} names={teamNames} avatars={avatars} waiting={online?.waiting ? t.on.waitOthers : online && game.phase === 'over' && !chairs?.[0].host ? t.on.waitHost : ''} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

const Count = ({ n, p, label }: { n: number; p: { x: number; y: number }; label: string }) => (
  <span className="count" style={at(p)}><span key={n}>{n}</span><span className="sr"> {label}</span></span>
);

function Score({ game, names, target }: { game: GameState; names: string[]; target: string }) {
  const side = (team: 0 | 1) => (
    <div className={`side ${teamOf(game.turn) === team && game.phase === 'play' ? 'on' : ''}`}>
      <span className="who"><span>{names[team]}</span><Tally n={game.scores[team]} /></span>
      <strong key={game.scores[team]}>{game.scores[team]}</strong>
    </div>
  );
  return (
    <div className="score">
      {side(0)}
      <span className="goal"><span className="sr">{target} </span>{game.config.target}</span>
      {side(1)}
    </div>
  );
}

/** Counts up, so the end of a round reads like cards being counted out. */
function Up({ to, from = 0, delay = 0 }: { to: number; from?: number; delay?: number }) {
  const [n, setN] = useState(calm() ? to : from);
  useEffect(() => {
    if (calm()) return;
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / 700));
      setN(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <>{n}</>;
}

function Results({ game, wait, t, names, avatars, waiting, onNext, onAgain, onHome }: {
  game: GameState; wait: number; t: Dict; names: string[]; avatars: number[]; waiting: string; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), wait); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const over = game.phase === 'over';
  const title = over ? (game.winner === 0 ? t.won : t.lost) : t.roundDone(game.round);
  const { summary } = game;
  return (
    <Sheet label={title} festive={over && game.winner === 0} className={`results ${over && game.winner === 0 ? 'win' : ''}`}>
      <h2><Star className="medal" /><span>{title}</span></h2>
      <table>
        <thead><tr><td />{names.map((n, i) => <th key={n} scope="col" className={over && game.winner === i ? 'won' : ''}><span className="portrait"><Avatar seat={avatars[i]} /></span>{n}</th>)}</tr></thead>
        <tbody>
          {([['darba', t.c1], ['missa', t.missa], ['ronda', t.rondaT], ['last', t.last]] as [LogKey, string][]).map(([key, text]) => {
            const row = game.log?.[key];
            return row && row.some((n) => n !== 0) ? <tr key={key}><th scope="row">{text}</th>{row.map((n, i) => <td key={i}>{n > 0 ? `+${n}` : n}</td>)}</tr> : null;
          })}
          {summary && (
            <>
                            <tr><th scope="row">{t.bonus}</th>{summary.points.map((n, i) => <td key={i}>{n ? <>+<Up to={n} delay={300} /></> : 0}<small>{summary.cards[i]} {t.cards}</small></td>)}</tr>
            </>
          )}
          <tr className="total"><th scope="row">{t.total}</th>{game.scores.map((n, i) => <td key={i}><Up from={n - (summary?.points[i] ?? 0)} to={n} delay={900} /><Tally n={n} /></td>)}</tr>
        </tbody>
      </table>
      <div className="actions">
        {waiting ? <p className="wait-note" role="status">{waiting}</p> : <button className="primary" onClick={over ? onAgain : onNext}>{over ? t.again : t.nextRound}</button>}
        <button className="secondary" onClick={onHome}>{t.home}</button>
      </div>
    </Sheet>
  );
}
