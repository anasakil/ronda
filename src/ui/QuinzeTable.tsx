import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GOAL, isOpen, MAX_CARDS, quinzeShown, QUINZE_TIME, total, type QuinzeState } from '../game/quinze';
import { Avatar } from './Avatar';
import { Call } from './Call';
import { Back, Face } from './CardView';
import type { Dict, Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon, Star } from './icons';
import { Mover } from './motion';
import { at, avatarsOf, calm, EndActions, namesOf, SeatFace, Talk, useSize } from './parts';
import { quinzeLayout } from './quinzeLayout';
import { Sheet } from './Sheet';
import type { Online } from './useOnline';
import type { QuinzeMatch } from './useQuinze';

const hidden = (id?: string) => !id || id === '?';

export function QuinzeTable({ g, online, t, lang, sound, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: QuinzeMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!, q = t.quinze;
  const { game, events, motion } = view;
  const { config, hands, done, turn } = game, n = config.seats;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const board = useMemo(() => (w ? quinzeLayout(n, w, h) : null), [n, w, h]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online), names = namesOf(online, n, t, lang);
  const playing = game.phase === 'play', ended = game.phase === 'roundEnd' || game.phase === 'over';
  const myTurn = playing && turn === 0 && !watching && (!online || online.linked);

  // The end is told in steps: the last card, the secret cards turned over, then the winner.
  const times = useMemo(() => quinzeShown(events), [events]);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!ended || motion === 'still' || !events.length) { setStage(ended ? 2 : 0); return; }
    setStage(0);
    const a = setTimeout(() => setStage(1), times.open), b = setTimeout(() => setStage(2), times.named);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [view.key]);
  // The sum changes when the card lands, not when it leaves the pack.
  const drawer = events[0]?.type === 'drew' && motion !== 'still' ? events[0].seat : -1;
  const [landed, setLanded] = useState(0);
  useEffect(() => { const id = setTimeout(() => setLanded(view.key), 400); return () => clearTimeout(id); }, [view.key]);
  const flying = (seat: number) => seat === drawer && landed !== view.key;
  const settled = ended && (motion === 'still' || !events.length);
  const shown = settled ? 2 : ended ? stage : 0;
  const open = (seat: number) => (seat === 0 && !watching) || done[seat] === 'out' || done[seat] === 'fifteen' || (ended && shown > 0);

  // A card that goes back to the pack keeps its face until it has turned over.
  const faces = useRef<Record<string, string>>({});
  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    for (let seat = 0; seat < n; seat++) for (let i = 0; i < MAX_CARDS; i++) {
      const card = hands[seat][i], place = board.slots[seat][i];
      // The cards of the others stay in the middle of their place; yours show how many are left to take.
      const slot = seat ? { ...place, x: board.slots[seat][1].x + (i - (hands[seat].length - 1) / 2) * (board.slots[seat][1].x - board.slots[seat][0].x) } : place;
      const last = events[0]?.type === 'drew' && events[0].seat === seat && i === hands[seat].length - 1;
      const order = ((seat - game.dealer - 1 + n) % n) * QUINZE_TIME.deal;
      mover.send(`${seat}-${i}`, card
        ? { ...slot, face: !hidden(card.id) && (i > 0 || open(seat)), delay: playing && !events.length ? order : 0 }
        : { ...board.deck, rot: 0, scale: board.th / board.ch, face: false, z: 0, delay: 0 }, { jump: resized || motion === 'still', raise: last || !events.length ? 0.12 : 0 });
    }
  }, [board, view.key, shown]);

  const sum = (seat: number) => {
    const hand = flying(seat) ? hands[seat].slice(0, -1) : hands[seat];
    if (!hand.length) return '';
    if ((flying(seat) ? seat === 0 && !watching : open(seat)) && !hand.some((c) => hidden(c.id))) return String(total(hand));
    return hand.length > 1 ? `? + ${total(hand.slice(1))}` : '?';
  };
  const status = game.phase === 'deal' ? t.dealing : myTurn ? q.more : playing ? t.turnOf(names[turn]) : '';
  const said = events.find((e) => e.type === 'out' || e.type === 'fifteen');
  const ends = events.flatMap((e) => (e.type === 'end' ? [e] : [])), first = ends[0];
  const pack = game.deck.length;

  return (
    <main className="game quinze">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{q.name}</strong><span>{q.first(config.wins)}</span></p>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {board && (
          <>
            <Rosette className="rosette" style={at(board.center)} />
            {board.slots[0].map((p, i) => <i key={i} className="slot" style={{ ...at(p), width: board.cw, height: board.ch }} />)}
            <span className="pack" style={{ ...at(board.deck), width: board.tw, height: board.th }} aria-hidden="true"><Back /><Back /><Back /></span>
            {hands.map((hand, seat) => Array.from({ length: MAX_CARDS }, (_, i) => {
              const key = `${seat}-${i}`, card = hand[i], id = card?.id;
              if (!hidden(id)) faces.current[key] = id!;
              const face = !hidden(id) ? id! : faces.current[key], best = ended && shown > 1 && game.best.includes(seat) && !!card;
              return (
                <div key={key} ref={(el) => mover.attach(key, el)} className={`card ${best ? 'lit' : ''} ${done[seat] === 'out' && card && !flying(seat) ? 'dim' : ''} ${seat ? '' : 'big'}`}
                  style={{ width: board.cw, height: board.ch, zIndex: card ? board.slots[seat][i].z : 20 + i }} aria-hidden={hidden(id) || !open(seat)}>
                  {face && <Face id={face} />}<Back />
                </div>
              );
            }))}

            {board.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat ? 1 : 0} on={playing && turn === seat} online={online} t={t} p={p} size={board.avatar}>
                {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
                <span className="wins pts"><Star className="won" /><b key={game.wins[seat]}>{game.wins[seat]}</b><span className="sr"> {t.points}</span></span>
                {events[0]?.type === 'stay' && events[0].seat === seat && seat > 0 && <span key={view.key} className="bubble quick" dir="auto">{q.stays}</span>}
              </SeatFace>
            ))}
            {hands.map((hand, seat) => seat > 0 && hand.length > 0 && (
              <span key={seat} className={`sum ${(!flying(seat) && done[seat]) || ''} ${ended && shown > 1 && game.best.includes(seat) ? 'best' : ''}`} style={at(board.sums[seat])}>{sum(seat)}</span>
            ))}
            {hands[0].length > 0 && <span className={`sum mine ${(!flying(0) && done[0]) || ''} ${ended && shown > 1 && game.best.includes(0) ? 'best' : ''}`} style={at(board.sums[0])}><b key={sum(0)}>{sum(0)}</b><small>/ {GOAL}</small></span>}

            <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            {!watching && (
              <div className={`hits ${board.stacked ? 'stacked' : ''}`} style={{ ...at(board.buttons), width: board.buttonsWidth }} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                <button className="hit" disabled={!myTurn} onClick={() => g.move({ t: 'draw' })}>{q.draw}</button>
                <button className="hit stay" disabled={!myTurn} onClick={() => g.move({ t: 'stay' })}>{q.stay}</button>
              </div>
            )}
            <span className="sr">{pack} {t.cards}</span>
            {online && !watching && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba', 'hez']} />}

            <div className="calls" style={{ top: board.center.y }} aria-live="polite">
              {said && motion !== 'still' && (
                <Call key={`s${view.key}`} good={(said.seat === 0) === (said.type === 'fifteen')} big={said.type === 'fifteen'} wait={QUINZE_TIME.card - 60} last={QUINZE_TIME.call} faces={[avatars[said.seat]]} name={names[said.seat]}>
                  {said.type === 'fifteen' ? '15 !' : q.out}
                </Call>
              )}
              {first && motion !== 'still' && (
                <Call key={`e${view.key}`} good={first.seat < 0 || watching || ends.some((e) => e.seat === 0)} wait={times.named} last={QUINZE_TIME.end} faces={ends.filter((e) => e.seat >= 0).slice(0, 3).map((e) => avatars[e.seat])}
                  name={first.seat < 0 ? undefined : ends.map((e) => names[e.seat]).join(', ')} worth={first.points ? `+${first.points}` : undefined}>
                  {first.seat < 0 ? q.nobody : ends.length > 1 ? q.equal : q.with(total(hands[first.seat]))}
                </Call>
              )}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {game.phase === 'over' && !modalOpen && <Results key={game.round} game={game} wait={motion === 'still' ? 400 : times.all} t={t} names={names} avatars={avatars} online={online} onAgain={onAgain} onHome={onHome} />}
    </main>
  );
}

function Results({ game, wait, t, names, avatars, online, onAgain, onHome }: { game: QuinzeState; wait: number; t: Dict; names: string[]; avatars: number[]; online?: Online; onAgain: () => void; onHome: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), wait); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const watching = !!online?.table?.watching, mine = game.winner === 0 && !watching;
  const title = watching ? t.watch.won(names[game.winner!]) : mine ? t.won : t.lost;
  const order = names.map((_, i) => i).sort((a, b) => game.wins[b] - game.wins[a]);
  return (
    <Sheet label={title} title={title} className={`results ${mine || watching ? 'win' : ''}`}>
      <ol className="ranks">
        {order.map((i) => (
          <li key={i} className={i === game.winner ? 'first' : ''}>
            <span className="portrait"><Avatar seat={avatars[i]} /></span>
            <span dir="auto"><strong>{names[i]}</strong><small>{isOpen(game, i) ? (game.done[i] === 'out' ? t.quinze.out : t.quinze.last(total(game.hands[i]))) : ''}</small></span>
            <b className="big-score">{game.wins[i]}</b>
          </li>
        ))}
      </ol>
      <EndActions online={online} over t={t} onNext={onAgain} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
