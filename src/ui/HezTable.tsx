import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DECK, SUITS, type Suit } from '../game/cards';
import { fits, mainSuit, type HezState } from '../game/hez';
import { Avatar } from './Avatar';
import { Back, Face } from './CardView';
import { hezLayout } from './hezLayout';
import { BOTS, type Dict, type Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon, Star, SuitIcon } from './icons';
import { Mover } from './motion';
import { at, calm, Count, SeatFace, Talk, useHand, useKeys, useSize } from './parts';
import { Sheet } from './Sheet';
import { load, save } from './storage';
import type { HezMatch } from './useHez';
import type { Online } from './useOnline';

const Wins = ({ n, of, label }: { n: number; of: number; label: string }) => (
  <span className="wins" role="img" aria-label={`${label} ${n}/${of}`}>{Array.from({ length: of }, (_, i) => <Star key={i} className={i < n ? 'won' : ''} />)}</span>
);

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

  const chairs = online?.table?.chairs;
  const avatars = chairs ? chairs.map((c) => c.face) : [0, 1, 2, 3];
  const names = Array.from({ length: config.seats }, (_, i) => {
    const c = chairs?.[i];
    return i === 0 ? t.you : c?.human ? c.name : BOTS[lang][c?.at ?? i] || t.on.computer;
  });
  const hand = hands[0];
  const playing = game.phase === 'play';
  const myTurn = playing && turn === 0 && (!online || online.linked);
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
  const status = game.phase === 'deal' ? t.dealing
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
                {seat > 0 && <span className="name" dir="auto">{names[seat]}</span>}
                {seat > 0 && config.wins > 1 && <Wins n={game.wins[seat]} of={config.wins} label={t.hez.wins} />}
                {skip?.seat === seat && <span key={`s${view.key}`} className="bubble quick">{t.hez.skipped}</span>}
                {events.map((e) => e.type === 'last' && e.seat === seat && <span key={`l${view.key}`} className="bubble quick">{t.hez.oneLeft}</span>)}
                {events.map((e) => e.type === 'drew' && e.seat === seat && seat > 0 && <span key={`d${view.key}`} className="bubble quick">+{e.n}</span>)}
              </SeatFace>
            ))}
            {hands.map((x, seat) => seat > 0 && x.length > 0 && <Count key={seat} n={x.length} p={{ x: board.fans[seat].x, y: board.fans[seat].y + board.ch * 0.1 }} label={t.cards} />)}
            {config.wins > 1 && <span className="my-wins" style={at(board.wins)}><Wins n={game.wins[0]} of={config.wins} label={t.hez.wins} /></span>}
            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            {online && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba']} />}

            <div className="calls" style={at(board.center)} aria-live="polite">
              {playing && (two || skip || suit) && (
                <div key={view.key} className={`call ${two?.seat === 0 || skip?.seat === 0 ? 'theirs' : ''} ${two && two.owed > 2 ? 'big' : ''}`}>
                  <span className="stamp"><Star />
                    <span className="call-text" dir="auto">
                      {two && <><small>{names[two.seat]}</small><strong>{t.hez.two}</strong><b>+{two.owed}</b></>}
                      {skip && <><small>{names[skip.seat]}</small><strong>{t.hez.skip}</strong></>}
                      {suit && <><SuitIcon suit={suit.suit} /><strong>{t.suits[suit.suit]}</strong></>}
                    </span>
                  </span>
                </div>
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
        <HezResults key={game.round} game={game} t={t} names={names} avatars={avatars} waiting={online?.waiting ? t.on.waitOthers : online && game.phase === 'over' && !chairs?.[0].host ? t.on.waitHost : ''}
          onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

function HezResults({ game, t, names, avatars, waiting, onNext, onAgain, onHome }: {
  game: HezState; t: Dict; names: string[]; avatars: number[]; waiting: string; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), 1000); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const over = game.phase === 'over', mine = game.winner === 0;
  const title = over ? (mine ? t.won : t.lost) : mine ? t.hez.roundWon : t.hez.roundTo(names[game.winner!]);
  const order = names.map((_, i) => i).sort((a, b) => game.wins[b] - game.wins[a] || game.hands[a].length - game.hands[b].length);
  return (
    <Sheet label={title} festive={over && mine} className={`results ${mine ? 'win' : ''}`}>
      <h2><Star className="medal" /><span dir="auto">{title}</span></h2>
      <ol className="ranks">
        {order.map((i) => (
          <li key={i} className={i === game.winner ? 'first' : ''}>
            <span className="portrait"><Avatar seat={avatars[i]} /></span>
            <span dir="auto"><strong>{names[i]}</strong><small>{game.hands[i].length ? t.hez.left(game.hands[i].length) : t.hez.empty}</small></span>
            {game.config.wins > 1 && <Wins n={game.wins[i]} of={game.config.wins} label={t.hez.wins} />}
          </li>
        ))}
      </ol>
      <div className="actions">
        {waiting ? <p className="wait-note" role="status">{waiting}</p> : <button className="primary" onClick={over ? onAgain : onNext}>{over ? t.again : t.nextRound}</button>}
        <button className="secondary" onClick={onHome}>{t.home}</button>
      </div>
    </Sheet>
  );
}
