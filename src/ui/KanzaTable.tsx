import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DECK } from '../game/cards';
import { captures, deals, KANZA_TIME, ranked, sideOf, type KanzaState } from '../game/kanza';
import { Avatar } from './Avatar';
import { Call } from './Call';
import { Back, Face } from './CardView';
import type { Dict, Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon, Star } from './icons';
import { kanzaLayout } from './kanzaLayout';
import { Mover } from './motion';
import { at, avatarsOf, calm, Count, EndActions, namesOf, SeatFace, Talk, useHand, useKeys, useSize } from './parts';
import { Sheet } from './Sheet';
import { load, save } from './storage';
import type { KanzaMatch } from './useKanza';
import type { Online } from './useOnline';

export function KanzaTable({ g, online, t, lang, sound, hints, oneTap, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: KanzaMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; oneTap: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!, k = t.kanza;
  const { game, stage, events, motion } = view;
  const { config, hands, turn, table } = game;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const board = useMemo(() => (w ? kanzaLayout(game, w, h, stage, { deal: motion === 'deal' ? KANZA_TIME.deal : 0, gather: KANZA_TIME.gather, sweep: motion === 'sweep' ? KANZA_TIME.sweep : 0 }) : null), [game, stage, motion, w, h]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online), names = namesOf(online, config.seats, t, lang);
  const sideNames = config.pairs ? (watching ? [`${names[0]}, ${names[2]}`, `${names[1]}, ${names[3]}`] : [t.us, t.them]) : names;
  const facesOf = (side: number) => (config.pairs ? [avatars[side], avatars[side + 2]] : [avatars[side]]);
  const hand = watching ? [] : hands[0];
  // A visitor sees the back of every hand.
  if (board && watching) for (const c of hands[0]) if (board.places[c.id]) board.places[c.id].face = false;
  const myTurn = game.phase === 'play' && turn === 0 && !stage && !watching && (!online || online.linked);

  /** The card of the hand being thought about, and the cards of the table that go with it. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [take, setTake] = useState<string[]>([]);
  const [wrong, setWrong] = useState(false);
  const [learned, setLearned] = useState(() => load('learned-kanza', false));
  const rankOf = (id: string | null) => hand.find((c) => c.id === id)?.rank;
  const waysOf = (id: string | null) => { const r = rankOf(id); return r ? ranked(table, r) : []; };
  const pick = (id: string, first?: string[]) => { setChosen(id); setTake(first ?? waysOf(id)[0] ?? []); setWrong(false); };
  const send = (id: string, cards: string[]) => {
    if (!learned && cards.length) { setLearned(true); save('learned-kanza', true); }
    setChosen(null); setPicked(null);
    g.move({ t: 'play', id, take: cards });
  };
  const dragged = useRef<string | null>(null);
  // The first tap thinks, the second one plays. A throw plays at once, with the 15 that was lit.
  const play = (id: string) => {
    if (!myTurn) return;
    const ways = waysOf(id);
    if (dragged.current === id || chosen === id || (oneTap && ways.length < 2)) return send(id, chosen === id ? take : ways[0] ?? []);
    pick(id);
  };
  const { picked, setPicked, byTouch, dragId, handlers } = useHand({ mover, board: ref, dropLine: board?.dropLine ?? null, myTurn, locked: stage !== null, oneTap, play });
  dragged.current = dragId;
  useEffect(() => { if (byTouch && picked && !dragId && picked !== chosen) pick(picked); }, [picked, byTouch]);
  useEffect(() => { setChosen(null); setTake([]); setPicked(null); setWrong(false); }, [game, stage]);
  useEffect(() => { if (!wrong) return; const id = setTimeout(() => setWrong(false), 1700); return () => clearTimeout(id); }, [wrong]);
  useKeys(myTurn && !modalOpen, hand.map((c) => c.id), play);

  /** Touching a card of the table picks the 15 it belongs to. */
  const touch = (id: string) => {
    if (!myTurn) return;
    const from = chosen ?? hand.find((c) => waysOf(c.id).some((x) => x.includes(id)))?.id;
    const ways = from ? waysOf(from).filter((x) => x.includes(id)) : [];
    if (!from || !ways.length) { setWrong(true); return; }
    const now = from === chosen ? ways.findIndex((x) => x.every((c) => take.includes(c)) && x.length === take.length) : -1;
    // Again on the same card: the next possibility, or none.
    pick(from, now >= 0 ? (ways.length > 1 ? ways[(now + 1) % ways.length] : []) : ways[0]);
  };

  const active = dragId && myTurn ? dragId : chosen;
  const lit = stage ? stage.take : myTurn && dragId ? (dragId === chosen ? take : waysOf(dragId)[0] ?? []) : take;
  const could = useMemo(() => new Set(myTurn && hints && active ? waysOf(active).flat() : []), [active, myTurn, hints, game]);
  const makes = useMemo(() => new Set(myTurn && hints ? hand.filter((c) => captures(table, c.rank).length).map((c) => c.id) : []), [game, myTurn, hints]);

  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    for (const [id, p] of Object.entries(board.places)) {
      const up = myTurn && chosen === id && dragId !== id;
      mover.send(id, up ? { ...p, y: p.y - 7, rot: 0, scale: 1.03, delay: 0 } : p, { jump: resized || motion === 'still', raise: stage?.id === id && stage.at === 'play' ? 0.13 : 0 });
    }
  }, [board, chosen, dragId, myTurn]);

  const cardOf = (id: string) => DECK.find((c) => c.id === id)!;
  const sum = chosen && take.length ? [...take.map((id) => cardOf(id).rank), cardOf(chosen).rank].join(' + ') : '';
  const status = game.phase === 'deal' ? t.dealing
    : myTurn ? (wrong ? k.wrong : chosen ? (take.length ? k.ready : k.none) : !learned ? k.pick : t.yourTurn)
      : game.phase === 'play' && !stage ? t.turnOf(names[turn]) : '';
  const rest = events.find((e) => e.type === 'rest');
  const ended = game.phase === 'roundEnd' || game.phase === 'over';

  return (
    <main className="game kanza">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{k.name}</strong><span>{k.deal(Math.max(1, game.deal), deals(config))}</span></p>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {board && (
          <>
            <Rosette className={`rosette ${dragId && myTurn ? 'open' : ''}`} style={at(board.center)} />
            {board.piles.map((p, i) => <i key={i} className="slot" style={{ ...at(p), width: board.cw * board.small, height: board.ch * board.small }} />)}
            {DECK.map((card) => {
              const p = board.places[card.id];
              if (!p) return null;
              const mine = stage?.id !== card.id && hand.some((c) => c.id === card.id), laid = !stage && table.some((x) => x.card.id === card.id);
              const cls = ['card', p.stack && 'stack', dragId === card.id && 'drag', stage?.id === card.id && 'played', mine && 'mine', laid && myTurn && 'pickable',
                ((chosen === card.id && mine) || lit.includes(card.id)) && 'lit', mine && makes.has(card.id) && !dragId && 'takes', laid && could.has(card.id) && !lit.includes(card.id) && 'could', card.suit === 'coins' && laid && 'gold'].filter(Boolean).join(' ');
              return (
                <div key={card.id} ref={(el) => mover.attach(card.id, el)} className={cls} style={{ width: board.cw, height: board.ch, zIndex: dragId === card.id ? 250 : p.z }} {...(mine
                  ? { role: 'button', tabIndex: 0, 'aria-label': `${card.rank} ${t.suits[card.suit]}`, 'aria-disabled': !myTurn, 'aria-pressed': chosen === card.id, ...handlers(card.id, true) }
                  : laid ? { role: 'button', tabIndex: myTurn ? 0 : -1, 'aria-label': `${k.onTable} : ${card.rank} ${t.suits[card.suit]}`, 'aria-pressed': lit.includes(card.id), onClick: () => touch(card.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); touch(card.id); } } }
                    : { 'aria-hidden': true })}>
                  <Face id={card.id} /><Back /><span className="tip" />
                </div>
              );
            })}

            {board.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={sideOf(config, seat) ? 1 : 0} on={game.phase === 'play' && turn === seat} online={stage ? online && { ...online, timer: null } : online} t={t} p={p} size={board.avatar}>
                {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
              </SeatFace>
            ))}
            {game.piles.map((pile, i) => pile.length > 0 && <Count key={i} n={pile.length} p={{ x: board.piles[i].x, y: board.piles[i].y + board.ch * board.small * 0.5 }} label={k.taken} />)}
            {game.deck.length > 0 && <Count n={game.deck.length} p={{ x: board.deck.x, y: board.deck.y + board.ch * board.small * 0.5 }} label={t.left} />}

            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            {!watching && (
              <div className={`hits ${board.stacked ? 'stacked' : ''}`} style={{ ...at(board.buttons), width: board.buttonsWidth }} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                <button className="hit" disabled={!myTurn || !chosen || !take.length} onClick={() => chosen && send(chosen, take)}>{k.take}<small dir="ltr">{sum ? `${sum} = 15` : '= 15'}</small></button>
                <button className="hit stay" disabled={!myTurn || !chosen} onClick={() => chosen && send(chosen, [])}>{k.put}<small>{k.putHelp}</small></button>
              </div>
            )}
            {online && !watching && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba', 'hez']} />}
            {stage?.at === 'gather' && <span key={stage.id} className="fifteen" style={at(board.fifteen)}><Star /><b>15</b></span>}

            <div className="calls" style={{ top: board.center.y }} aria-live="polite">
              {rest?.type === 'rest' && motion !== 'still' && <Call key={view.key} good={rest.side === 0 || watching} wait={250} last={KANZA_TIME.rest} faces={facesOf(rest.side)} name={sideNames[rest.side]}>{k.rest(rest.n)}</Call>}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {ended && !modalOpen && <Results key={game.round} game={game} wait={motion === 'still' ? 400 : view.hold + 500} t={t} names={sideNames} facesOf={facesOf} online={online} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />}
    </main>
  );
}

function Results({ game, wait, t, names, facesOf, online, onNext, onAgain, onHome }: {
  game: KanzaState; wait: number; t: Dict; names: string[]; facesOf: (side: number) => number[]; online?: Online; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), wait); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const k = t.kanza, watching = !!online?.table?.watching, over = game.phase === 'over', mine = game.winner === 0 && !watching;
  const { target } = game.config, sum = game.round > 1 || target > 0;
  const title = over ? (watching ? t.watch.won(names[game.winner!]) : mine ? t.won : t.lost) : target ? k.pack(game.round) : k.draw;
  const order = names.map((_, i) => i).sort((a, b) => game.wins[b] - game.wins[a]);
  return (
    <Sheet label={title} title={title} note={!over ? (target ? k.first(target) : k.drawNote) : undefined} className={`results ${mine || (over && watching) ? 'win' : ''}`}>
      <ol className="ranks">
        {order.map((i) => {
          const c = game.count![i];
          return (
            <li key={i} className={over && i === game.winner ? 'first' : ''}>
              <span className="portraits">{facesOf(i).map((f, j) => <span key={j} className="portrait"><Avatar seat={f} /></span>)}</span>
              <span dir="auto"><strong>{names[i]}</strong><small>{k.count(c.gold, c.others)}</small></span>
              <b className="big-score">{sum && <small dir="ltr">+{c.points}</small>}{game.wins[i]}</b>
            </li>
          );
        })}
      </ol>
      <EndActions online={online} over={over} t={t} onNext={onNext} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
