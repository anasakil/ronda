import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DECK, SUITS, type Suit } from '../game/cards';
import { fits, mainSuit } from '../game/hez';
import { Avatar } from './Avatar';
import { Call } from './Call';
import { Back, Face } from './CardView';
import { hezLayout } from './hezLayout';
import { type Dict, type Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon, SuitIcon } from './icons';
import { Mover } from './motion';
import { at, avatarsOf, calm, EndActions, namesOf, Count, SeatFace, Talk, useHand, useKeys, useSize, Wins } from './parts';
import { Sheet } from './Sheet';
import { load, save } from './storage';
import type { HezMatch } from './useHez';
import type { Online } from './useOnline';

export function HezTable({ g, online, t, lang, sound, hints, oneTap, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: HezMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; oneTap: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!;
  const { game, events, motion } = view;
  const { config, hands, turn } = game;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const board = useMemo(() => (w ? hezLayout(game, w, h, motion === 'deal', view.drawn) : null), [view, w, h]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online);
  const names = namesOf(online, config.seats, t, lang);
  const hand = watching ? [] : hands[0];
  // A visitor sees the back of every hand.
  if (board && watching) for (const c of game.hands[0]) if (board.places[c.id]) board.places[c.id].face = false;
  const playing = game.phase === 'play';
  const myTurn = playing && turn === 0 && !watching && (!online || online.linked);
  const [seven, setSeven] = useState<string | null>(null);
  const [refused, setRefused] = useState('');
  const [learned, setLearned] = useState(() => load('learned', false) || !matchMedia('(pointer: coarse)').matches);
  const cards = useRef(new Map<string, HTMLElement>());

  const go = (id: string, suit?: Suit) => {
    if (!learned) { setLearned(true); save('learned', true); }
    setSeven(null); setPicked(null);
    g.move({ t: 'play', id, suit });
  };
  const play = (id: string) => {
    const card = hand.find((c) => c.id === id);
    if (!card || !myTurn) return;
    if (!fits(game, card)) {
      setPicked(null); setRefused(id);
      if (!calm()) cards.current.get(id)?.querySelector('.face')?.animate([0, -7, 7, -5, 5, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 300 });
      return;
    }
    if (card.rank === 7 && hand.length > 1) { setPicked(null); return setSeven(id); }
    go(id);
  };
  const { picked, setPicked, byTouch, setByTouch, dragId, handlers } = useHand({ mover, board: ref, dropLine: board?.dropLine ?? null, myTurn: myTurn && !seven, locked: false, oneTap, play });
  useEffect(() => { setPicked(null); setByTouch(false); setSeven(null); setRefused(''); }, [game]);
  useEffect(() => { if (!refused) return; const id = setTimeout(() => setRefused(''), 1600); return () => clearTimeout(id); }, [refused]);
  useKeys(myTurn && !modalOpen && !seven, hand.map((c) => c.id), play);

  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    const top = game.pile.at(-1)!.id;
    for (const [id, p] of Object.entries(board.places)) {
      const up = ((myTurn && picked === id) || seven === id) && dragId !== id && hand.some((c) => c.id === id);
      mover.send(id, up ? { ...p, y: p.y - 18, rot: 0, scale: p.scale * 1.04, delay: 0 } : p, { jump: resized || motion === 'still', raise: id === top ? 0.13 : 0 });
    }
  }, [board, picked, dragId, myTurn, seven]);

  const can = myTurn && hand.some((c) => fits(game, c));
  const mustDraw = myTurn && !can;
  const top = game.pile.at(-1)!;
  const called = top.rank === 7 && game.pile.length > 1;
  const myPlace = (game.out ?? []).indexOf(0) + 1;
  const status = game.phase === 'deal' ? t.dealing
    : playing && myPlace && !watching ? t.hez.done(myPlace)
    : myTurn ? (seven ? t.hez.choose : refused ? (game.owed ? t.hez.onlyTwo : t.hez.noFit) : byTouch && picked ? t.tapAgain
      : game.owed ? (can ? t.hez.answer : t.hez.take(game.owed)) : mustDraw ? t.hez.draw : !learned ? t.swipe : t.yourTurn)
      : playing ? t.turnOf(names[turn]) : '';
  const two = events.find((e) => e.type === 'two'), skip = events.find((e) => e.type === 'skip'), suit = events.find((e) => e.type === 'suit');

  return (
    <main className="game hez">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{t.hez.name}</strong><span>{t.hez.round(game.round)}</span></p>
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
              const mine = hand.some((c) => c.id === card.id);
              const up = mine && myTurn && picked === card.id && dragId !== card.id;
              const cls = ['card', p.stack && 'stack', dragId === card.id && 'drag', mine && 'mine', mine && myTurn && hints && !fits(game, card) && 'dim', up && fits(game, card) && 'lit',
                mine && view.drawn.includes(card.id) && 'new'].filter(Boolean).join(' ');
              return (
                <div key={card.id} ref={(el) => { mover.attach(card.id, el); if (el) cards.current.set(card.id, el); }} className={cls}
                  style={{ width: board.cw, height: board.ch, zIndex: dragId === card.id ? 250 : p.z }} {...(mine
                    ? { role: 'button', tabIndex: 0, 'aria-label': `${card.rank} ${t.suits[card.suit]}`, 'aria-disabled': !myTurn }
                    : { 'aria-hidden': !p.face })} {...handlers(card.id, mine)}>
                  <Face id={card.id} /><Back />
                </div>
              );
            })}

            <button className={`draw ${mustDraw ? 'must' : ''}`} style={{ ...at(board.deck), width: board.tw + 12, height: board.th + 12 }} disabled={!myTurn || !!seven} onClick={() => g.move({ t: 'draw' })}>
              <span>{game.owed && playing ? `+${game.owed}` : t.hez.pack}</span><span className="sr">{game.deck.length} {t.cards}</span>
            </button>
            {called && playing && <span key={game.pile.length} className={`called ${game.suit}`} style={at({ x: board.pile.x + board.tw / 2, y: board.pile.y - board.th / 2 + 6 })}><SuitIcon suit={game.suit} /><span className="sr">{t.suits[game.suit]}</span></span>}

            {board.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat ? 1 : 0} on={playing && turn === seat} online={online} t={t} p={p} size={board.avatar}>
                {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
                {seat > 0 && config.wins > 1 && <Wins n={game.wins[seat]} of={config.wins} label={t.hez.wins} />}
                {skip?.seat === seat && <span key={`s${view.key}`} className="bubble quick">{t.hez.skipped}</span>}
                {events.map((e) => e.type === 'last' && e.seat === seat && <span key={`l${view.key}`} className="bubble quick">{t.hez.oneLeft}</span>)}
                {events.map((e) => e.type === 'out' && e.seat === seat && <span key={`o${view.key}`} className="bubble quick">{t.hez.done(e.place)}</span>)}
                {events.map((e) => e.type === 'drew' && e.seat === seat && seat > 0 && <span key={`d${view.key}`} className="bubble quick">+{e.n}</span>)}
              </SeatFace>
            ))}
            {hands.map((x, seat) => seat > 0 && x.length > 0 && <Count key={seat} n={x.length} p={{ x: board.fans[seat].x, y: board.fans[seat].y + board.ch * 0.1 }} label={t.cards} />)}
            {config.wins > 1 && <span className="my-wins" style={at(board.wins)}><Wins n={game.wins[0]} of={config.wins} label={t.hez.wins} /></span>}
            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            {online && !watching && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba']} />}

            <div className="calls" style={{ top: board.center.y }} aria-live="polite">
              {playing && (two || skip || suit) && (
                <Call key={view.key} good={two ? two.seat !== 0 : skip ? skip.seat !== 0 : true} big={!!two && two.owed > 2} faces={two || skip ? [avatars[(two ?? skip)!.seat]] : []} icon={suit && <SuitIcon suit={suit.suit} />}
                  name={two || skip ? names[(two ?? skip)!.seat] : undefined} worth={two ? `+${two.owed}` : undefined}>
                  {two ? t.hez.two : skip ? t.hez.skip : t.suits[suit!.suit]}
                </Call>
              )}
            </div>

            {seven && (
              <>
                <button className="talk-away" tabIndex={-1} aria-hidden="true" onPointerDown={() => setSeven(null)} />
                <div className="suits" role="group" aria-label={t.hez.choose} style={at(board.center)} onKeyDown={(e) => { if (e.key === 'Escape') setSeven(null); }}>
                  {SUITS.map((x) => (
                    <button key={x} autoFocus={x === mainSuit(hand.filter((c) => c.id !== seven))} onClick={() => go(seven, x)}><SuitIcon suit={x} /><span dir="auto">{t.suits[x]}</span></button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <HezResults key={game.round} game={game} t={t} names={names} avatars={avatars} online={online}
          onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

/** The ranking at the end of a round. Wa7da uses it too. */
interface Ended { phase: string; round: number; config: { wins: number; last?: boolean }; hands: object[][]; wins: number[]; winner: number | null; out?: number[]; loser?: number | null }
export function HezResults({ game, t, names, avatars, online, onNext, onAgain, onHome }: {
  game: Ended; t: Dict; names: string[]; avatars: number[]; online?: Online; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), 1000); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const watching = !!online?.table?.watching;
  const over = game.phase === 'over', mine = game.winner === 0 && !watching;
  const loser = game.config.last ? game.loser ?? null : null;
  const title = over ? (watching ? t.watch.won(names[game.winner!]) : mine ? t.won : t.lost)
    : loser !== null ? (loser === 0 && !watching ? t.hez.lostRound : t.hez.lastTo(names[loser])) : mine ? t.hez.roundWon : t.hez.roundTo(names[game.winner!]);
  // Playing to the last, the round ranks everyone by the order they went out, and the loser comes last.
  const place = (i: number) => { const k = (game.out ?? []).indexOf(i); return k < 0 ? 99 : k; };
  const order = names.map((_, i) => i).sort(loser !== null ? (a, b) => place(a) - place(b) : (a, b) => game.wins[b] - game.wins[a] || game.hands[a].length - game.hands[b].length);
  return (
    <Sheet label={title} title={title} className={`results ${mine || (over && watching) ? 'win' : ''}`}>
      <ol className="ranks">
        {order.map((i) => (
          <li key={i} className={i === game.winner ? 'first' : i === loser ? 'loser' : ''}>
            <span className="portrait"><Avatar seat={avatars[i]} /></span>
            <span dir="auto"><strong>{names[i]}</strong><small>{i === loser ? t.hez.loser : game.hands[i].length ? t.hez.left(game.hands[i].length) : t.hez.empty}</small></span>
            {game.config.wins > 1 && <Wins n={game.wins[i]} of={game.config.wins} label={t.hez.wins} />}
          </li>
        ))}
      </ol>
      <EndActions online={online} over={over} t={t} onNext={onNext} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
