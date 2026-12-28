import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GOAL, HOME, LANE, parchisOptions, PARCHIS_TIME, square, squareNumber, type ParchisState } from '../game/parchis';
import { Avatar } from './Avatar';
import { Call } from './Call';
import type { Dict, Lang } from './i18n';
import { HomeIcon, MuteIcon, RulesIcon, SoundIcon } from './icons';
import { at, avatarsOf, calm, EndActions, namesOf, SeatFace, Talk, useSize, Wins } from './parts';
import { DieFace, N, ParchisBoard, pathOf, PCOLOUR_KEYS, PCOLOURS, pieceAt, seatAt } from './parchisArt';
import { Sheet } from './Sheet';
import type { Online } from './useOnline';
import type { ParchisMatch } from './useParchis';

type Pt = { x: number; y: number };
/** Where each piece stands, two pieces of one place side by side. */
function spots(game: ParchisState): Map<string, Pt> {
  const me = game.colours[0], groups = new Map<string, string[]>(), out = new Map<string, Pt>();
  game.pieces.forEach((list, seat) => list.forEach((p, piece) => {
    const c = game.colours[seat];
    const place = p === HOME || p === GOAL ? `${p}:${c}:${piece}` : p >= LANE ? `l${c}:${p}` : `t${square(c, p)}`;
    groups.set(place, [...(groups.get(place) ?? []), `${seat}:${piece}`]);
  }));
  for (const ids of groups.values()) ids.forEach((id, slot) => {
    const [seat, piece] = id.split(':').map(Number), p = game.pieces[seat][piece], c = game.colours[seat];
    out.set(id, pieceAt(c, p, me, p === HOME || p === GOAL ? piece : slot, p === HOME || p === GOAL ? 1 : ids.length));
  });
  return out;
}

export function ParchisTable({ g, online, t, lang, sound, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: ParchisMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; oneTap: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!, p7 = t.parchis;
  const { game, events } = view;
  const { config, colours, turn } = game;
  const [ref, { w, h }] = useSize();
  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online), names = namesOf(online, config.seats, t, lang);
  const playing = game.phase === 'play', here = !watching && (!online || online.linked);
  const myTurn = playing && turn === 0 && here;
  const all = useMemo(() => (myTurn ? parchisOptions(game, 0) : []), [game, myTurn]);
  const canRoll = myTurn && !game.dice.length && !game.bonus;
  // With two dice, one of them is chosen first, then the piece. The one that can be played comes first.
  const [chosen, setChosen] = useState(0);
  useEffect(() => { setChosen(Math.max(0, game.dice.findIndex((_, i) => all.some((o) => o.die === i)))); }, [game]);
  const options = game.bonus ? all : all.filter((o) => o.die === chosen || o.die === -1 || game.dice.length < 2);
  const me = colours[0];

  // The board takes all the room it can; the die and what to do go under it, or beside it on a wide screen.
  const lay = useMemo(() => {
    if (!w) return null;
    // The bar takes the top of the screen.
    const top = 62, room = h - top, wide = w > room * 1.25;
    const side = Math.max(160, wide ? Math.min(room - 20, w - 240) : Math.min(w - 16, room - 150));
    const x = wide ? Math.max(8, (w - side - 220) / 2) : (w - side) / 2, y = top + (wide ? (room - side) / 2 : Math.max(10, (room - side - 140) / 2));
    const panel = wide ? { x: x + side + 110, y: h / 2 } : { x: w / 2, y: y + side + 70 };
    return { side, x, y, panel, wide, unit: side / N };
  }, [w, h]);
  const px = (p: Pt) => ({ x: (p.x / N) * lay!.side, y: (p.y / N) * lay!.side });

  const places = useMemo(() => spots(game), [game]);
  const pieces = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, Pt> | null>(null), shownKey = useRef(0), size = useRef('');
  useLayoutEffect(() => {
    if (!lay) return;
    const old = before.current, fresh = shownKey.current !== view.key, resized = size.current !== `${w}x${h}`;
    before.current = places; shownKey.current = view.key; size.current = `${w}x${h}`;
    if (!old || resized || !fresh || view.motion === 'still' || calm()) return;
    let wait = events.some((e) => e.type === 'rolled') ? PARCHIS_TIME.roll : 0;
    const done = new Set<string>();
    for (const e of events) {
      if (e.type === 'moved') {
        const id = `${e.seat}:${e.piece}`, el = pieces.current.get(id), from = old.get(id);
        if (!el || !from) continue;
        const c = colours[e.seat], path = e.to === GOAL ? [...pathOf(c, e.from, e.to - 1, me), places.get(id)!] : [...pathOf(c, e.from, e.to, me).slice(0, -1), places.get(id)!];
        // A long bonus run goes faster, square by square.
        const step = path.length > 12 ? PARCHIS_TIME.step * 0.6 : PARCHIS_TIME.step;
        const frames = [from, ...path].map(px).map((q, i, all) => ({ left: `${q.x}px`, top: `${q.y}px`, scale: i && i < all.length - 1 ? 1.12 : 1 }));
        el.animate(frames, { duration: Math.max(160, path.length * step), delay: wait, easing: 'linear', fill: 'backwards' });
        wait += path.length * step;
        done.add(id);
      }
      if (e.type === 'taken' || e.type === 'burnt') {
        const id = e.type === 'taken' ? `${e.seat}:${e.piece}` : e.piece === null ? '' : `${e.seat}:${e.piece}`, el = pieces.current.get(id), from = old.get(id);
        if (!el || !from) continue;
        const a = px(from), b = px(places.get(id)!);
        el.animate([{ left: `${a.x}px`, top: `${a.y}px`, scale: 1 }, { left: `${a.x}px`, top: `${a.y}px`, scale: 1.35, offset: 0.25 }, { left: `${b.x}px`, top: `${b.y}px`, scale: 1 }], { duration: PARCHIS_TIME.take, delay: wait, easing: 'ease-in-out', fill: 'backwards' });
        done.add(id);
      }
    }
    // Pieces that only make room for another one slide aside.
    for (const [id, p] of places) {
      const q = old.get(id), el = pieces.current.get(id);
      if (done.has(id) || !q || !el || (q.x === p.x && q.y === p.y)) continue;
      const a = px(q), b = px(p);
      el.animate([{ left: `${a.x}px`, top: `${a.y}px` }, { left: `${b.x}px`, top: `${b.y}px` }], { duration: 160, delay: wait, fill: 'backwards' });
    }
  }, [view.key, lay]);

  // One move only: it plays by itself, once it has been seen.
  useEffect(() => {
    if (!myTurn || all.length !== 1 || modalOpen) return;
    const o = all[0];
    const id = setTimeout(() => g.move(o.die === null ? { t: 'move', piece: o.piece } : { t: 'move', piece: o.piece, die: o.die }), view.hold + 750);
    return () => clearTimeout(id);
  }, [all, myTurn, modalOpen]);

  const find = <T extends (typeof events)[number]['type']>(type: T) => events.find((e): e is Extract<(typeof events)[number], { type: T }> => e.type === type);
  const rolled = find('rolled'), taken = find('taken'), goal = find('goal'), burnt = find('burnt'), lost = find('lost'), stuck = find('stuck');
  const faces = rolled?.faces ?? game.faces;
  const choosing = myTurn && !game.bonus && game.dice.length > 0;
  const again = !!game.faces && (game.faces.length === 1 ? game.faces[0] === 6 : game.faces[0] === game.faces[1]);
  const status = !playing ? ''
    : myTurn ? (game.bonus ? p7.bonus(game.bonus) : choosing ? (game.dice.length > 1 && all.some((o) => o.die !== chosen && o.die !== -1) ? p7.pickTwo : p7.pick(game.dice[chosen] ?? game.dice[0])) : canRoll ? (again ? (faces?.length === 2 ? p7.double : p7.again) : p7.roll) : '')
      : t.turnOf(names[turn]);
  const banner = taken ? { good: taken.seat !== 0 || watching, text: taken.seat === 0 && !watching ? p7.lostPiece : p7.took, worth: '+20', who: taken.by }
    : burnt ? { good: burnt.seat !== 0, text: p7.burnt, worth: undefined, who: burnt.seat }
      : goal ? { good: goal.seat === 0, text: p7.goal, worth: '+10', who: goal.seat }
        : lost ? { good: lost.seat !== 0, text: p7.lost, worth: undefined, who: lost.seat } : null;

  const inGoal = (seat: number) => game.pieces[seat].filter((p) => p === GOAL).length;
  const label = (seat: number, piece: number) => {
    const p = game.pieces[seat][piece];
    return `${p7.colours[PCOLOUR_KEYS[colours[seat]]]} ${piece + 1}: ${p === HOME ? p7.home : p === GOAL ? p7.inGoal : p >= LANE ? p7.inLane : p7.square(squareNumber(square(colours[seat], p)))}`;
  };

  return (
    <main className="game parchis">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{p7.name}</strong>{config.wins > 1 && <span>{t.hez.round(game.round)}</span>}</p>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {lay && (
          <>
            <div className="pwrap" style={{ left: lay.x, top: lay.y, width: lay.side, height: lay.side, '--u': `${lay.unit}px` } as React.CSSProperties}>
              <ParchisBoard me={me} colours={colours} active={playing ? colours[turn] : null} />
              {game.pieces.flatMap((list, seat) => list.map((p, piece) => {
                const id = `${seat}:${piece}`, spot = px(places.get(id)!);
                const option = options.find((o) => o.piece === piece || (o.from === HOME && p === HOME));
                const mine = seat === 0 && !watching, can = mine && !!option;
                return (
                  <button key={id} ref={(el) => { if (el) pieces.current.set(id, el); else pieces.current.delete(id); }} type="button"
                    className={`piece ${PCOLOUR_KEYS[colours[seat]]} ${can ? 'can' : ''} ${p === GOAL ? 'done' : ''}`}
                    style={{ left: spot.x, top: spot.y, '--c': PCOLOURS[colours[seat]] } as React.CSSProperties}
                    disabled={!can} aria-label={label(seat, piece)} tabIndex={can ? 0 : -1}
                    onClick={() => option && g.move(option.die === null ? { t: 'move', piece: option.piece } : { t: 'move', piece: option.piece, die: option.die })} />
                );
              }))}
              {colours.map((c, seat) => (
                <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat ? 1 : 0} on={playing && turn === seat} online={online} t={t} p={px(seatAt(c, me))} size={lay.unit * 2.3}>
                  {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
                  {config.wins > 1 && <Wins n={game.wins[seat]} of={config.wins} label={t.hez.wins} />}
                  {inGoal(seat) > 0 && <span className="in-goal" dir="ltr">{inGoal(seat)}/4</span>}
                </SeatFace>
              ))}
              {stuck && (() => {
                // Said towards the middle of the board, so that it never leaves the screen.
                const s0 = px(seatAt(colours[stuck.seat], me)), c = lay.side / 2;
                return <span key={`s${view.key}`} className="bubble quick pstuck" dir="auto" style={at({ x: s0.x + (c - s0.x) * 0.36, y: s0.y + (c - s0.y) * 0.36 })}>{p7.stuck}</span>;
              })()}
            </div>

            <div className={`pcontrols ${lay.wide ? 'wide' : ''}`} style={at(lay.panel)}>
              {choosing ? (
                <div className="dice" role="radiogroup" aria-label={p7.die}>
                  {game.dice.map((n, i) => (
                    <button key={`${view.key}${i}`} className={`die pick ${i === chosen ? 'chosen' : ''} ${rolled && !calm() ? 'rolling' : ''}`} role="radio" aria-checked={i === chosen} aria-label={p7.rolled(n)}
                      disabled={game.dice.length < 2} onClick={() => setChosen(i)} style={{ '--c': PCOLOURS[colours[turn]] } as React.CSSProperties}>
                      <DieFace n={n === 7 ? 6 : n} />{n === 7 && <b className="seven">7</b>}
                    </button>
                  ))}
                </div>
              ) : (
                <button key={rolled ? view.key : 'die'} className={`dice roll ${canRoll ? 'now' : ''} ${rolled && !calm() ? 'rolling' : ''}`} disabled={!canRoll} onClick={() => g.move({ t: 'roll' })}
                  aria-label={canRoll ? p7.roll : faces ? p7.rolled(faces.join(' + ')) : p7.die} style={{ '--c': PCOLOURS[colours[turn]] } as React.CSSProperties}>
                  {Array.from({ length: config.dice ?? 1 }, (_, i) => <span key={i} className="die"><DieFace n={faces?.[i] ?? 5} className={faces ? '' : 'blank'} /></span>)}
                </button>
              )}
              <span className={`status ${myTurn ? 'on' : ''}`} dir="auto" role="status">{status}</span>
            </div>
            {online && !watching && <Talk online={online} t={t} x={lay.x + px(seatAt(me, me)).x - lay.unit * 2.2} y={lay.y + px(seatAt(me, me)).y} skip={['darba', 'hez']} />}

            <div className="calls" style={{ top: lay.y + lay.side / 2 }} aria-live="polite">
              {playing && banner && (
                <Call key={view.key} good={banner.good} wait={rolled ? PARCHIS_TIME.roll : 0} faces={[avatars[banner.who]]} name={names[banner.who]} worth={banner.worth}>{banner.text}</Call>
              )}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <ParchisResults key={game.round} game={game} t={t} names={names} avatars={avatars} online={online} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

function ParchisResults({ game, t, names, avatars, online, onNext, onAgain, onHome }: {
  game: ParchisState; t: Dict; names: string[]; avatars: number[]; online?: Online; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), 1100); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const watching = !!online?.table?.watching;
  const over = game.phase === 'over', mine = game.winner === 0 && !watching;
  const title = over ? (watching ? t.watch.won(names[game.winner!]) : mine ? t.won : t.lost) : mine ? t.hez.roundWon : t.hez.roundTo(names[game.winner!]);
  const done = (i: number) => game.pieces[i].filter((p) => p === GOAL).length, gone = (i: number) => game.pieces[i].reduce((n, p) => n + Math.max(0, p), 0);
  const order = names.map((_, i) => i).sort((a, b) => (b === game.winner ? 1 : 0) - (a === game.winner ? 1 : 0) || done(b) - done(a) || gone(b) - gone(a));
  return (
    <Sheet label={title} title={title} className={`results ${mine || (over && watching) ? 'win' : ''}`}>
      <ol className="ranks">
        {order.map((i) => (
          <li key={i} className={i === game.winner ? 'first' : ''}>
            <span className="portrait"><Avatar seat={avatars[i]} /></span>
            <span dir="auto"><strong>{names[i]}</strong><small>{t.parchis.home4(done(i))}</small></span>
            {game.config.wins > 1 && <Wins n={game.wins[i]} of={game.config.wins} label={t.hez.wins} />}
          </li>
        ))}
      </ol>
      <EndActions online={online} over={over} t={t} onNext={onNext} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
