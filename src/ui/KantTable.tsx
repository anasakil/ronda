import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { DECK } from '../game/cards';
import { hasFour, SIGNS, type KantState } from '../game/kant';
import { Avatar } from './Avatar';
import { Back, Face } from './CardView';
import { type Dict, type Lang } from './i18n';
import { HomeIcon, MuteIcon, Rosette, RulesIcon, SignFace, SoundIcon, Star } from './icons';
import { kantLayout } from './kantLayout';
import { Mover } from './motion';
import { at, avatarsOf, calm, EndActions, namesOf, SeatFace, Talk, useHand, useSize } from './parts';
import { Sheet } from './Sheet';
import type { KantMatch } from './useKant';
import type { Online } from './useOnline';

export function KantTable({ g, online, t, lang, sound, hints, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: KantMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const { game, motion, signs, swap } = g.view!;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const board = useMemo(() => (w ? kantLayout(game, w, h, motion === 'deal') : null), [game, motion, w, h]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online);
  const names = namesOf(online, 4, t, lang);
  const sides = watching ? [`${names[0]}, ${names[2]}`, `${names[1]}, ${names[3]}`] : [t.us, t.them];
  const hand = watching ? [] : game.hands[0];
  // A visitor sees the back of every hand.
  if (board && watching && !game.result) for (const c of game.hands[0]) if (board.places[c.id]) board.places[c.id].face = false;
  const playing = game.phase === 'play' && (!online || online.linked), canPlay = playing && !watching;
  const four = playing && hasFour(hand);

  // One card of the hand and one of the table, in any order: that is a swap.
  const [mine, setMine] = useState<string | null>(null);
  const [theirs, setTheirs] = useState<string | null>(null);
  useEffect(() => {
    if (mine && !hand.some((c) => c.id === mine)) setMine(null);
    if (theirs && !game.table.some((c) => c.id === theirs)) setTheirs(null);
  }, [game]);
  const trade = (give: string, take: string) => { setMine(null); setTheirs(null); g.move({ t: 'swap', give, take }); };
  const drop = useRef<{ x: number; y: number } | null>(null);
  const near = () => {
    const p = drop.current;
    if (!board || !p || p.y > board.dropLine) return null;
    const d = board.slots.map((s) => Math.abs(s.x - p.x)), i = d.indexOf(Math.min(...d));
    return game.table[i]?.id ?? null;
  };
  const pickMine = (id: string) => {
    const onto = near();
    drop.current = null;
    if (onto) return trade(id, onto);
    if (theirs) return trade(id, theirs);
    setMine(mine === id ? null : id);
  };
  const pickTheirs = (id: string) => { if (!canPlay) return; if (mine) trade(mine, id); else setTheirs(theirs === id ? null : id); };
  const { picked, dragId, handlers } = useHand({ mover, board: ref, dropLine: board?.dropLine ?? null, myTurn: canPlay, locked: !canPlay, oneTap: true, play: pickMine });
  const [over, setOver] = useState<string | null>(null);
  const track = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    drop.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (dragId) setOver(near());
  };
  useEffect(() => { if (!dragId) setOver(null); }, [dragId]);

  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    for (const [id, p] of Object.entries(board.places)) {
      const up = playing && dragId !== id && (mine === id || theirs === id || (picked === id && !dragId && hand.some((c) => c.id === id)));
      mover.send(id, up ? { ...p, y: p.y - (mine === id || theirs === id ? 14 : 6), rot: 0, delay: 0 } : p, { jump: resized || motion === 'still' });
    }
  }, [board, picked, dragId, mine, theirs, playing]);

  const secret = game.signs[0];
  const votes = game.votes.filter(Boolean).length;
  const status = game.phase === 'deal' ? t.dealing : !playing ? '' : watching ? (votes ? t.kant.votes(votes) : t.kant.all) : four ? t.kant.youHave : mine ? t.kant.pickTable : theirs ? t.kant.pickHand : votes ? t.kant.votes(votes) : t.kant.swap;
  const { result } = game;

  return (
    <main className="game kant">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <div className="score">
          <div className="side"><span className="who"><span>{sides[0]}</span></span><strong key={`a${game.scores[0]}`}>{game.scores[0]}</strong></div>
          <span className="goal"><span className="sr">{t.target} </span>{game.config.target}</span>
          <div className="side"><span className="who"><span>{sides[1]}</span></span><strong key={`b${game.scores[1]}`}>{game.scores[1]}</strong></div>
        </div>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr" onPointerDownCapture={track} onPointerMoveCapture={track} onPointerUpCapture={track}>
        {board && (
          <>
            <Rosette className={`rosette ${dragId ? 'open' : ''}`} style={at(board.center)} />
            {DECK.map((card) => {
              const p = board.places[card.id];
              if (!p) return null;
              const own = hand.some((c) => c.id === card.id), middle = game.table.some((c) => c.id === card.id);
              const useful = hints && playing && middle && !four && hand.some((c) => c.rank === card.rank);
              const cls = ['card', p.stack && 'stack', dragId === card.id && 'drag', own && 'mine', middle && canPlay && 'pickable', (mine === card.id || theirs === card.id || over === card.id) && 'lit', useful && 'takes'].filter(Boolean).join(' ');
              const pick = middle && canPlay;
              return (
                <div key={card.id} ref={(el) => mover.attach(card.id, el)} className={cls} style={{ width: board.cw, height: board.ch, zIndex: dragId === card.id ? 250 : p.z }}
                  {...(own || middle ? { role: 'button', tabIndex: 0, 'aria-label': `${card.rank} ${t.suits[card.suit]}`, 'aria-disabled': !playing, 'aria-pressed': mine === card.id || theirs === card.id } : { 'aria-hidden': true })}
                  {...(pick ? { onClick: () => pickTheirs(card.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickTheirs(card.id); } } } : handlers(card.id, own))}>
                  <Face id={card.id} /><Back /><span className="tip" />
                </div>
              );
            })}

            {board.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat % 2} on={false} online={online} t={t} p={p} size={board.avatar}>
                {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
                {game.votes[seat] && playing && <span className="voted" title={t.kant.change}>✓</span>}
                {swap?.seat === seat && (seat > 0 || watching) && <span key={swap.key} className="did" aria-hidden="true" />}
                {signs[seat] && playing && <span key={signs[seat].key} className="sign-bubble" role="status" aria-label={`${names[seat]} : ${t.kant.signs[signs[seat].sign]}`}><SignFace sign={signs[seat].sign} /></span>}
              </SeatFace>
            ))}
            <span className={`status ${four ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>
            <button className="change" style={{ ...at(board.deck), width: Math.max(64, board.dw + 24), height: board.dh + 18 }} disabled={!canPlay || game.votes[0]} onClick={() => g.move({ t: 'vote' })}><span dir="auto">{t.kant.change}</span></button>

            {!watching && <>
            <div className={`signs ${four ? 'now' : ''}`} role="group" aria-label={t.kant.signsLabel} style={{ ...at(board.signs), width: board.signs.w, gridTemplateColumns: `repeat(${board.signs.cols}, 1fr)` }}>
              {SIGNS.map((x) => (
                <button key={x} className={x === secret ? 'secret' : ''} disabled={!playing} aria-label={`${t.kant.signs[x]}${x === secret ? `, ${t.kant.secret}` : ''}`} onClick={() => g.move({ t: 'sign', sign: x })}><SignFace sign={x} /></button>
              ))}
            </div>
            <div className="shouts" style={{ ...at(board.calls), width: board.calls.w, gridTemplateColumns: `repeat(${board.calls.cols}, 1fr)` }}>
              <button className="shout us" disabled={!playing} onClick={() => g.move({ t: 'call', call: 'kant' })}>Kant !<small>{t.kant.kantHelp}</small></button>
              <button className="shout them" disabled={!playing} onClick={() => g.move({ t: 'call', call: 'copy' })}>Copy !<small>{t.kant.copyHelp}</small></button>
            </div>
            </>}
            {online && !watching && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba', 'hez']} />}

            <div className="calls" style={at(board.center)} aria-live="assertive">
              {motion === 'deal' && playing && secret && (
                <div key={`r${game.round}`} className="call reveal"><span className="stamp"><Star /><span className="call-text" dir="auto"><small>{t.kant.yourSign}</small><SignFace sign={secret} /><strong>{t.kant.signs[secret]}</strong></span></span></div>
              )}
              {result && (
                <div key={`c${game.round}`} className={`call big ${result.by % 2 ? 'theirs' : ''}`}><span className="stamp"><Star /><span className="call-text" dir="auto"><small>{names[result.by]}</small><strong>{result.call === 'kant' ? 'Kant !' : 'Copy !'}</strong></span></span></div>
              )}
            </div>
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {result && !modalOpen && (
        <KantResults key={game.round} game={game} t={t} names={names} avatars={avatars} online={online}
          onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

function KantResults({ game, t, names, avatars, online, onNext, onAgain, onHome }: {
  game: KantState; t: Dict; names: string[]; avatars: number[]; online?: Online; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), 1700); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const watching = !!online?.table?.watching;
  const r = game.result!, over = game.phase === 'over', good = r.team === 0;
  const sides = watching ? [`${names[0]}, ${names[2]}`, `${names[1]}, ${names[3]}`] : [t.us, t.them];
  const title = watching ? (over ? t.watch.won(sides[game.winner!]) : `+${r.points} : ${sides[r.team]}`) : over ? (game.winner === 0 ? t.won : t.lost) : good ? t.kant.pointUs(r.points) : t.kant.pointThem(r.points);
  // The hands that decided it: the fours, or the hand that was wrongly called.
  const shown = r.ok ? r.fours.filter((i) => (r.call === 'kant') === (i % 2 === r.by % 2)) : r.call === 'kant' ? [(r.by + 2) % 4] : [(r.by + 1) % 4, (r.by + 3) % 4];
  return (
    <Sheet label={title} festive={over && game.winner === 0} className={`results ${good ? 'win' : ''}`}>
      <h2><Star className="medal" /><span dir="auto">{title}</span></h2>
      <p className="why" dir="auto">{t.kant.why(names[r.by], r.call === 'kant' ? 'Kant' : 'Copy', r.ok)}</p>
      <ul className="proof">
        {shown.map((i) => (
          <li key={i}><span className="portrait"><Avatar seat={avatars[i]} /></span><strong dir="auto">{names[i]}</strong><span className="cards" dir="ltr">{game.hands[i].map((c) => <Face key={c.id} id={c.id} />)}</span></li>
        ))}
      </ul>
      <p className="tally-line" dir="ltr"><span>{sides[0]}</span><b>{game.scores[0]}</b><i>–</i><b>{game.scores[1]}</b><span>{sides[1]}</span></p>
      <EndActions online={online} over={over} t={t} onNext={onNext} onAgain={onAgain} onHome={onHome} />
    </Sheet>
  );
}
