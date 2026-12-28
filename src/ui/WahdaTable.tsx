import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COLOURS, mainColour, refusal, wahdaFits, WAHDA_TIME, WDECK, type Colour } from '../game/wahda';
import { Call } from './Call';
import { Back } from './CardView';
import { HezResults } from './HezTable';
import { hezLayout } from './hezLayout';
import type { Dict, Lang } from './i18n';
import { CheckIcon, HomeIcon, MuteIcon, Rosette, RulesIcon, SoundIcon } from './icons';
import { Mover } from './motion';
import { at, avatarsOf, calm, namesOf, Count, SeatFace, Talk, useHand, useKeys, useSize, Wins } from './parts';
import { load, save } from './storage';
import type { Online } from './useOnline';
import type { WahdaMatch } from './useWahda';
import { ColourMark, Flow, Turn, WahdaFace } from './wahdaArt';

/** Only the top of the pack and of the pile is drawn: the rest cannot be seen. */
const PACK = 34, PILE = 5;

export function WahdaTable({ g, online, t, lang, sound, hints, oneTap, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: WahdaMatch; online?: Online; t: Dict; lang: Lang; sound: boolean; hints: boolean; oneTap: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const view = g.view!, w7 = t.wahda;
  const { game, events, motion } = view;
  const { config, hands, turn } = game;
  const [ref, { w, h }] = useSize();
  const [mover] = useState(() => new Mover(calm));
  useEffect(() => () => mover.stop(), [mover]);
  const board = useMemo(() => (w ? hezLayout(game, w, h, motion === 'deal', view.drawn, WAHDA_TIME) : null), [view, w, h]);
  const drawnCards = useMemo(() => new Set([...game.deck.slice(-PACK), ...game.pile.slice(-PILE), ...hands.flat()].map((c) => c.id)), [game]);

  const watching = !!online?.table?.watching;
  const avatars = avatarsOf(online), names = namesOf(online, config.seats, t, lang);
  const hand = watching ? [] : hands[0];
  // A visitor sees the back of every hand.
  if (board && watching) for (const c of hands[0]) if (board.places[c.id]) board.places[c.id].face = false;
  const playing = game.phase === 'play', here = !watching && (!online || online.linked);
  const myTurn = playing && turn === 0 && here;
  const [choosing, setChoosing] = useState<string | null>(null);
  const [refused, setRefused] = useState<ReturnType<typeof refusal>>(null);
  const [say, setSay] = useState(false);
  const [learned, setLearned] = useState(() => load('learned', false) || !matchMedia('(pointer: coarse)').matches);
  const cards = useRef(new Map<string, HTMLElement>());

  const go = (id: string, colour?: Colour) => {
    if (!learned) { setLearned(true); save('learned', true); }
    setChoosing(null); setPicked(null);
    g.move({ t: 'play', id, colour, say });
  };
  const play = (id: string) => {
    const card = hand.find((c) => c.id === id);
    if (!card || !myTurn) return;
    const no = refusal(game, card);
    if (no) {
      setPicked(null); setRefused(no);
      if (!calm()) cards.current.get(id)?.querySelector('.face')?.animate([0, -7, 7, -5, 5, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 300 });
      return;
    }
    if (!card.colour && hand.length > 1) { setPicked(null); return setChoosing(id); }
    go(id);
  };
  const { picked, setPicked, byTouch, setByTouch, dragId, handlers } = useHand({ mover, board: ref, dropLine: board?.dropLine ?? null, myTurn: myTurn && !choosing, locked: false, oneTap, play });
  useEffect(() => { setPicked(null); setByTouch(false); setChoosing(null); setRefused(null); }, [game]);
  useEffect(() => { setSay(false); }, [turn, hand.length]);
  useEffect(() => { if (!refused) return; const id = setTimeout(() => setRefused(null), 1900); return () => clearTimeout(id); }, [refused, game]);
  useKeys(myTurn && !modalOpen && !choosing, hand.map((c) => c.id), play);

  const size = useRef('');
  useLayoutEffect(() => {
    if (!board) return;
    const resized = size.current !== `${w}x${h}`;
    size.current = `${w}x${h}`;
    const top = game.pile.at(-1)!.id;
    for (const [id, p] of Object.entries(board.places)) {
      const up = ((myTurn && picked === id) || choosing === id) && dragId !== id && hand.some((c) => c.id === id);
      mover.send(id, up ? { ...p, y: p.y - 18, rot: 0, scale: p.scale * 1.04, delay: 0 } : p, { jump: resized || motion === 'still', raise: id === top ? 0.13 : 0 });
    }
  }, [board, picked, dragId, myTurn, choosing]);

  const can = myTurn && hand.some((c) => wahdaFits(game, c));
  const mustDraw = myTurn && !can && !game.drawn;
  // Nothing to decide: the cards come by themselves, once the call has been read.
  const forced = mustDraw && game.owed > 0 && !modalOpen;
  useEffect(() => { if (!forced) return; const id = setTimeout(() => g.move({ t: 'draw' }), 1500); return () => clearTimeout(id); }, [forced, game]);

  const top = game.pile.at(-1)!;
  const status = game.phase === 'deal' ? t.dealing
    : myTurn ? (choosing ? w7.choose : refused ? w7.refused[refused] : byTouch && picked ? t.tapAgain : game.owed ? (can ? w7.answer : t.hez.take(game.owed))
      : game.drawn ? w7.keepOrPlay : mustDraw ? t.hez.draw : !learned ? t.swipe : t.yourTurn)
      : playing ? t.turnOf(names[turn]) : '';
  const find = <T extends (typeof events)[number]['type']>(type: T) => events.find((e): e is Extract<(typeof events)[number], { type: T }> => e.type === type);
  const plus = find('plus'), skip = find('skip'), caught = find('caught'), around = find('turn'), colour = find('colour');
  const hit = plus ?? skip ?? caught;

  // The one thing to do besides playing a card: say it, say it late, or catch who did not.
  const late = playing && here && game.silent === 0, prey = playing && here && game.silent !== null && game.silent > 0;
  const ready = myTurn && hand.length === 2 && can && !choosing && !game.owed;
  const act = late ? { cls: 'late', label: w7.shout, on: () => g.move({ t: 'say' }) }
    : prey ? { cls: 'late', label: w7.catch(names[game.silent!]), on: () => g.move({ t: 'catch' }) }
      : ready ? { cls: say ? 'said' : hints ? 'now' : '', label: w7.shout, on: () => setSay(!say) } : null;

  return (
    <main className="game hez wahda">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <p className="title"><strong>{w7.name}</strong><span>{t.hez.round(game.round)}</span></p>
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {board && (
          <>
            <Rosette className={`rosette ${dragId && myTurn ? 'open' : ''}`} style={at(board.center)} />
            {config.seats > 2 && <Flow dir={game.dir} size={Math.min(w - 8, board.th * 1.62)} style={at(board.center)} />}
            {WDECK.map((card) => {
              const p = drawnCards.has(card.id) ? board.places[card.id] : undefined;
              if (!p) return null;
              const mine = hand.some((c) => c.id === card.id), fits = mine && myTurn && wahdaFits(game, card);
              const up = mine && myTurn && picked === card.id && dragId !== card.id;
              const cls = ['card', p.stack && 'stack', dragId === card.id && 'drag', mine && 'mine', mine && myTurn && hints && !fits && 'dim', up && fits && 'lit',
                mine && view.drawn.includes(card.id) && 'new'].filter(Boolean).join(' ');
              return (
                <div key={card.id} ref={(el) => { mover.attach(card.id, el); if (el) cards.current.set(card.id, el); }} className={cls}
                  style={{ width: board.cw, height: board.ch, zIndex: dragId === card.id ? 250 : p.z }} {...(mine
                    ? { role: 'button', tabIndex: 0, 'aria-label': `${card.colour ? `${w7.colours[card.colour]} ` : ''}${w7.signs[card.sign] ?? card.sign}`, 'aria-disabled': !myTurn }
                    : { 'aria-hidden': true })} {...handlers(card.id, mine)}>
                  {p.face && <WahdaFace id={card.id} />}<Back />
                </div>
              );
            })}

            <button className={`draw ${mustDraw ? 'must' : ''} ${myTurn && game.drawn ? 'keep' : ''}`} style={{ ...at(board.deck), width: board.tw + 12, height: board.th + 12 }} disabled={!myTurn || !!choosing}
              onClick={() => g.move({ t: game.drawn ? 'pass' : 'draw' })}>
              <span>{game.owed && playing ? `+${game.owed}` : myTurn && game.drawn ? w7.keep : t.hez.pack}</span><span className="sr">{game.deck.length} {t.cards}</span>
            </button>
            {!top.colour && playing && <span key={game.pile.length} className="called" style={at({ x: board.pile.x + board.tw / 2, y: board.pile.y - board.th / 2 + 6 })}><ColourMark colour={game.colour} /></span>}
            <span className="sr" role="status">{playing ? `${top.colour ? '' : `${w7.signs[top.sign]} `}${w7.colours[game.colour]} ${top.colour ? w7.signs[top.sign] ?? top.sign : ''}` : ''}</span>

            {board.seats.map((p, seat) => (
              <SeatFace key={seat} seat={seat} face={avatars[seat]} team={seat ? 1 : 0} on={playing && turn === seat} online={online} t={t} p={p} size={board.avatar}>
                {(seat > 0 || watching) && <span className="name" dir="auto">{names[seat]}</span>}
                {seat > 0 && config.wins > 1 && <Wins n={game.wins[seat]} of={config.wins} label={t.hez.wins} />}
                {events.map((e, i) => e.seat === seat && (e.type === 'said' ? <span key={`l${view.key}`} className="bubble quick shouted" dir="auto">{w7.shout}</span>
                  : e.type === 'drew' && seat > 0 ? <span key={`d${view.key}${i}`} className="bubble quick" dir="ltr">+{e.n}</span> : null))}
              </SeatFace>
            ))}
            {hands.map((x, seat) => seat > 0 && x.length > 0 && <Count key={seat} n={x.length} p={{ x: board.fans[seat].x, y: board.fans[seat].y + board.ch * 0.1 }} label={t.cards} />)}
            {config.wins > 1 && <span className="my-wins" style={at(board.wins)}><Wins n={game.wins[0]} of={config.wins} label={t.hez.wins} /></span>}
            {act ? (
              <button className={`shout-it ${act.cls}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" aria-pressed={act.cls === 'late' ? undefined : say} onClick={act.on}>{say && <CheckIcon />}<span>{act.label}</span></button>
            ) : <span className={`status ${myTurn ? 'on' : ''}`} style={{ ...at(board.status), maxWidth: board.statusWidth }} dir="auto" role="status">{status}</span>}
            {online && !watching && <Talk online={online} t={t} x={board.seats[0].x} y={board.seats[0].y - board.avatar / 2} skip={['darba', 'hez']} />}

            <div className="calls" style={{ top: board.center.y }} aria-live="polite">
              {playing && (hit || around || colour) && (
                <Call key={view.key} good={hit ? hit.seat !== 0 : true} big={!!plus && plus.owed > 2} faces={hit ? [avatars[hit.seat]] : []} name={hit ? names[hit.seat] : undefined}
                  icon={hit ? undefined : around ? <svg className="suit" viewBox="-80 -80 160 160" stroke="currentColor"><Turn /></svg> : <ColourMark colour={colour!.colour} />}
                  worth={plus ? `+${plus.owed}` : caught ? '+2' : undefined}>
                  {plus ? w7.take : skip ? t.hez.skip : caught ? w7.caught : around ? w7.turned : w7.colours[colour!.colour]}
                </Call>
              )}
            </div>

            {choosing && (
              <>
                <button className="talk-away" tabIndex={-1} aria-hidden="true" onPointerDown={() => setChoosing(null)} />
                <div className="suits" role="group" aria-label={w7.choose} style={at(board.center)} onKeyDown={(e) => { if (e.key === 'Escape') setChoosing(null); }}>
                  {COLOURS.map((x) => (
                    <button key={x} autoFocus={x === mainColour(hand.filter((c) => c.id !== choosing))} className={x} onClick={() => go(choosing, x)}><ColourMark colour={x} /><span dir="auto">{w7.colours[x]}</span></button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {online && !online.linked && <p className="offline" role="status">{t.on.reconnecting}</p>}
      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <HezResults key={game.round} game={game} t={t} names={names} avatars={avatars} online={online} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}
