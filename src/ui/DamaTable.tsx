import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { damaMoves, dark, DAMA_TIME, dueMoves, type DamaRun, type DamaState } from '../game/dama';
import { Avatar } from './Avatar';
import { CapFace } from './capArt';
import { damaLayout } from './damaLayout';
import type { Dict, Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon, Star } from './icons';
import { Mover } from './motion';
import type { Place } from './layout';
import { at, avatarsOf, calm, EndActions, namesOf, SeatFace, Talk, useHand, useSize, Wins } from './parts';
import { Sheet } from './Sheet';
import type { DamaMatch } from './useDama';
import type { Online } from './useOnline';

const IDS = ['a', 'b'].flatMap((s) => Array.from({ length: 12 }, (_, i) => s + i));
const SQUARES = Array.from({ length: 64 }, (_, i) => i);
const starts = (r: DamaRun, path: number[]) => path.every((p, i) => r.path[i] === p);

export function DamaTable({ g, online, t, lang, sound, hints, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: DamaMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!;
  const { game } = view, { config, board: caps } = game;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm, 280));
  useEffect(() => () => mover.stop(), [mover]);
  const lay = useMemo(() => (w ? damaLayout(w, h) : null), [w, h]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online), names = namesOf(online, 2, t, lang);
  const playing = game.phase === 'play';
  const myTurn = playing && game.turn === 0 && !watching && (!online || online.linked);
  // The same caps have the same names on both screens, whatever the colour each player sees.
  const known = caps.find((c) => c)!, swapped = (known.id[0] === 'a') !== (known.side === 0);
  const sideOf = (id: string) => ((id[0] === 'a') === swapped ? 1 : 0) as 0 | 1;
  const where = new Map(caps.flatMap((c, i) => (c ? [[c.id, i] as const] : [])));

  const due = useMemo(() => (myTurn ? dueMoves(caps, 0) : []), [game, myTurn]);
  const mustTake = !!due[0]?.taken.length;
  const moves = useMemo(() => {
    const all = myTurn ? damaMoves(game) : [];
    // A capture is played to its end: stopping halfway is never what a tap means.
    return all.filter((r) => !all.some((x) => x !== r && x.from === r.from && x.path.length > r.path.length && x.taken.length > 0 && starts(x, r.path)));
  }, [game, myTurn]);
  const [sel, setSel] = useState<{ id: string; path: number[] } | null>(null);
  const [note, setNote] = useState('');
  const elements = useRef(new Map<string, HTMLElement>());
  const from = sel ? where.get(sel.id) : undefined;
  const open = sel && from !== undefined ? moves.filter((r) => r.from === from && starts(r, sel.path)) : [];
  const ends = new Set(open.map((r) => r.path.at(-1)!));
  const via = new Set(open.flatMap((r) => r.path.slice(sel!.path.length)).filter((p) => !ends.has(p)));
  useEffect(() => { setSel(null); setNote(''); }, [game]);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(''), 1700); return () => clearTimeout(id); }, [note]);

  /** Taps or drops on a square: the whole run when there is no doubt, else one jump at a time. */
  const walked = useRef(0);
  const aim = (id: string, path: number[], square: number, carried = false): boolean => {
    const mine = moves.filter((r) => r.from === where.get(id) && starts(r, path) && r.path.includes(square, path.length));
    if (!mine.length) return false;
    const exact = mine.filter((r) => r.path.at(-1) === square);
    const run = exact[0] ?? (mine.length === 1 ? mine[0] : null);
    if (run) { walked.current = carried ? run.path.length : path.length; setSel(null); g.move({ t: 'move', from: run.from, path: run.path }); return true; }
    setSel({ id, path: mine[0].path.slice(0, mine[0].path.indexOf(square, path.length) + 1) });
    return true;
  };
  const drop = useRef<{ x: number; y: number } | null>(null);
  const track = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); drop.current = { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const squareAt = () => {
    const p = drop.current;
    if (!lay || !p) return -1;
    const c = Math.floor((p.x - lay.x) / lay.sq), r = Math.floor((p.y - lay.y) / lay.sq);
    return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c;
  };
  const pick = (id: string) => {
    if (!myTurn) return;
    const square = squareAt(), home = where.get(id);
    drop.current = null;
    setNote('');
    if (square >= 0 && square !== home) { if (!aim(id, [], square, true)) setSel(moves.some((r) => r.from === home) ? { id, path: [] } : null); return; }
    if (!moves.some((r) => r.from === home)) {
      setSel(null); setNote(mustTake ? t.dama.mustTake : t.dama.stuck);
      if (!calm()) elements.current.get(id)?.firstElementChild?.parentElement?.querySelectorAll('img').forEach((el) => el.animate([0, -5, 5, -3, 3, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 280 }));
      return;
    }
    setSel(sel?.id === id && !sel.path.length ? null : { id, path: [] });
  };
  const { dragId, handlers } = useHand({ mover, board: ref, dropLine: myTurn ? Infinity : null, myTurn, locked: !myTurn, oneTap: true, play: pick });

  // Where it may go is shown as soon as a cap leaves its square under the finger.
  useEffect(() => { if (dragId && moves.some((r) => r.from === where.get(dragId))) setSel({ id: dragId, path: [] }); }, [dragId]);

  const places = useMemo(() => {
    if (!lay) return null;
    const out: Record<string, Place> = {}, gone = [0, 0];
    for (const id of IDS) {
      const s = where.get(id);
      if (s !== undefined) out[id] = { ...lay.spot(s), rot: 0, scale: 1, face: caps[s]!.dame, z: 20, delay: 0 };
      else { const taker = 1 - sideOf(id); out[id] = { ...lay.tray(taker, gone[taker]++), rot: 0, scale: lay.trayScale, face: false, z: 10 + gone[taker], delay: 0 }; }
    }
    return out;
  }, [game, lay]);

  // Every move is shown jump by jump, and each cap that is taken leaves when it has been jumped.
  const size = useRef(''), shown = useRef(0), before = useRef(caps);
  useLayoutEffect(() => {
    if (!places || !lay) return;
    const fresh = shown.current !== view.key, jump = size.current !== `${w}x${h}` || (fresh && view.motion === 'still');
    const old = before.current;
    size.current = `${w}x${h}`; shown.current = view.key; before.current = caps;
    if (fresh && view.motion === 'deal') {
      IDS.forEach((id, i) => {
        const p = places[id], seat = sideOf(id);
        mover.send(id, { ...lay.seats[seat], rot: 0, scale: 0.2, face: false, z: 20, delay: 0 }, { jump: true });
        mover.send(id, { ...p, delay: 40 + (i % 12) * 22 }, { raise: 0.2, ms: 420 });
      });
      return;
    }
    const last = fresh && !jump && view.motion === 'move' ? game.last : null;
    const runner = last && caps[last.path.at(-1)!]?.id;
    // What our own finger, or an earlier tap, has already shown is not shown again.
    const from = last && last.path.length > walked.current ? walked.current : last ? last.path.length - 1 : 0;
    const carried = !!last && walked.current >= last.path.length;
    if (last) walked.current = 0;
    const { step } = DAMA_TIME;
    for (const id of IDS) {
      if (id === runner) continue;
      const i = last ? last.taken.findIndex((s) => old[s]?.id === id) : -1;
      mover.send(id, i >= 0 ? { ...places[id], delay: carried ? 30 + i * 50 : Math.max(0, i - from + 0.62) * step } : places[id], { jump, raise: i >= 0 ? 0.4 : 0, ms: 380 });
    }
    if (last && runner) {
      const stops = last.path.slice(from).map(lay.spot), n = stops.length;
      // A dame that crosses the board gets a little more time.
      const far = Math.min(90, (Math.abs((last.from >> 3) - (last.path[0] >> 3)) - 1) * 18);
      mover.send(runner, places[runner], carried ? { ms: 170 } : { raise: last.taken.length ? 0.28 : 0.1, ms: n * step + (last.taken.length ? 0 : far), via: stops.slice(0, -1) });
    }
  }, [view.key, game, lay]);
  // The chosen cap is lifted a little.
  const lifted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!places || !lay) return;
    const old = lifted.current;
    if (old && old !== sel?.id && where.has(old) && shown.current === view.key && myTurn) mover.send(old, places[old], { ms: 130 });
    if (sel && where.has(sel.id)) mover.send(sel.id, { ...places[sel.id], ...(sel.path.length ? lay.spot(sel.path.at(-1)!) : {}), scale: 1.12 }, { ms: sel.path.length ? DAMA_TIME.step : 130, raise: sel.path.length ? 0.2 : 0 });
    lifted.current = sel?.id ?? null;
  }, [sel, places]);

  const blow = () => {
    const missed = game.missed.map((id) => caps[where.get(id)!]!);
    if (missed.length) g.move({ t: 'blow', id: (missed.find((c) => c.dame) ?? missed[0]).id }); else setNote(t.dama.nothing);
  };
  const helped = hints && !config.nfakh && mustTake ? new Set(due.map((r) => caps[r.from]!.id)) : null;
  const status = myTurn ? note || (sel ? t.dama.where : !config.nfakh && mustTake ? t.dama.mustTake : t.yourTurn) : playing ? t.turnOf(names[game.turn]) : '';
  const run = view.motion === 'move' && game.last && game.last.taken.length > 2 ? game.last.taken.length : 0;
  const showing = Math.max(0, view.hold - 60);

  return (
    <main className="game dama">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{t.dama.name}</strong><span>{t.hez.round(game.round)}</span></p>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr" onPointerDownCapture={track} onPointerMoveCapture={track} onPointerUpCapture={track}>
        {lay && (
          <>
            <Rosette className="rosette" style={at({ x: w / 2, y: lay.y + lay.size / 2 })} />
            <div className="damier" style={{ left: lay.x - lay.frame, top: lay.y - lay.frame, width: lay.size + lay.frame * 2, height: lay.size + lay.frame * 2, padding: lay.frame }}>
              <div className="squares">
                {SQUARES.map((i) => <i key={i} className={`${dark(i) ? 'dark' : ''} ${game.last && (i === game.last.from || i === game.last.path.at(-1)) ? 'trace' : ''}`} />)}
              </div>
            </div>
            {[...via, ...ends].map((s) => (
              <button key={s} className={`target ${ends.has(s) ? '' : 'via'}`} style={{ ...at(lay.spot(s)), width: lay.sq, height: lay.sq }} aria-label={`${'abcdefgh'[s & 7]}${8 - (s >> 3)}`} onClick={() => aim(sel!.id, sel!.path, s)} />
            ))}
            {IDS.map((id) => {
              const s = where.get(id), side = sideOf(id), mine = s !== undefined && side === 0 && !watching;
              return (
                <div key={id} ref={(el) => { mover.attach(id, el); if (el) elements.current.set(id, el); }} className={['card cap', mine && 'mine', dragId === id && 'drag', sel?.id === id && 'picked', helped?.has(id) && !sel && 'must', s === undefined && 'out'].filter(Boolean).join(' ')}
                  style={{ width: lay.sq * 0.84, height: lay.sq * 0.84, zIndex: dragId === id ? 250 : view.motion === 'move' && game.last && s === game.last.path.at(-1) ? 60 : places![id].z }}
                  {...(mine ? { role: 'button', tabIndex: myTurn ? 0 : -1, 'aria-label': `${caps[s]!.dame ? t.dama.dame : t.dama.man} ${'abcdefgh'[s & 7]}${8 - (s >> 3)}`, 'aria-pressed': sel?.id === id, 'aria-disabled': !myTurn } : { 'aria-hidden': true })}
                  {...handlers(id, mine)} onKeyDown={(e) => { if (mine && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); drop.current = null; pick(id); } }}>
                  <i className="shade" /><CapFace side={side} dame={false} className="man" /><CapFace side={side} dame className="king" />
                </div>
              );
            })}

            {lay.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat} on={playing && game.turn === seat} online={online} t={t} p={p} size={lay.avatar}>
                <span className="name" dir="auto">{names[seat]}</span>
                {config.wins > 1 && <Wins n={game.wins[seat]} of={config.wins} label={t.hez.wins} />}
              </SeatFace>
            ))}
            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(config.nfakh || w > h ? lay.status : { ...lay.status, x: w / 2 + 12 }), maxWidth: lay.statusWidth }} dir="auto" role="status">{status}</span>
            {config.nfakh && !watching && <button className={`blow ${hints && myTurn && game.missed.length ? 'now' : ''}`} style={at(lay.blow)} disabled={!myTurn} dir="auto" onClick={blow}>{t.dama.blow}</button>}
            {online && !watching && <Talk online={online} t={t} x={lay.seats[0].x} y={lay.seats[0].y - lay.avatar / 2} skip={['darba', 'hez']} />}

            <div className="calls" style={at({ x: w / 2, y: lay.y + lay.size / 2 })} aria-live="polite">
              {view.blown !== null && <div key={`n${view.key}`} className={`call ${view.blown ? 'theirs' : ''}`}><span className="stamp"><Star /><span className="call-text" dir="auto"><small>{names[view.blown]}</small><strong>{t.dama.blow}</strong></span></span></div>}
              {run > 0 && <div key={`r${view.key}`} className={`call ${game.phase === 'play' ? (game.turn ? '' : 'theirs') : game.winner ? 'theirs' : ''}`} style={{ '--wait': `${showing}ms` } as React.CSSProperties}><span className="stamp"><Star /><span className="call-text" dir="auto"><small>{t.dama.run}</small><b>×{run}</b></span></span></div>}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <DamaResults key={game.round} wait={view.hold + 900} game={game} t={t} names={names} avatars={avatars} online={online} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

function DamaResults({ game, wait, t, names, avatars, online, onNext, onAgain, onHome }: {
  game: DamaState; wait: number; t: Dict; names: string[]; avatars: number[]; online?: Online; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), wait); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const over = game.phase === 'over', draw = game.winner === 'draw', watching = !!online?.table?.watching, mine = game.winner === 0 && !watching;
  const title = draw ? t.dama.draw : over ? (watching ? t.watch.won(names[game.winner as number]) : mine ? t.won : t.lost) : mine ? t.hez.roundWon : t.hez.roundTo(names[game.winner as number]);
  const order = game.wins[1] > game.wins[0] || (game.wins[1] === game.wins[0] && game.winner === 1) ? [1, 0] : [0, 1];
  const left = (side: number) => game.board.filter((c) => c?.side === side).length;
  return (
    <Sheet label={title} title={title} className={`results ${mine || (watching && over) ? 'win' : ''}`}>
      <ol className="ranks">
        {order.map((i) => (
          <li key={i} className={i === game.winner ? 'first' : ''}>
            <span className="portrait"><Avatar seat={avatars[i]} /></span>
            <span dir="auto"><strong>{names[i]}</strong><small>{left(i) ? (i !== game.winner && !draw ? t.dama.blocked(left(i)) : t.dama.left(left(i))) : t.dama.none}</small></span>
            {game.config.wins > 1 && <Wins n={game.wins[i]} of={game.config.wins} label={t.hez.wins} />}
          </li>
        ))}
      </ol>
      <EndActions online={online} over={over} t={t} onNext={onNext} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
