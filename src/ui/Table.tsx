import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DECK } from '../game/cards';
import { teamOf, type GameState } from '../game/engine';
import { Back, Face } from './CardView';
import { BOTS, type Dict, type Lang } from './i18n';
import { HomeIcon, MuteIcon, RulesIcon, SoundIcon, Star } from './icons';
import { layout } from './layout';
import { Sheet } from './Sheet';
import { playSound } from './sound';
import { DEAL_STEP, type useGame } from './useGame';

type Game = ReturnType<typeof useGame>;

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

export function Table({ g, t, lang, sound, onSound, onHome, onRules, onAgain, modalOpen }: {
  g: Game; t: Dict; lang: Lang; sound: boolean; modalOpen: boolean;
  onSound: () => void; onHome: () => void; onRules: () => void; onAgain: () => void;
}) {
  const { game, staged, calls, bubbles, hold } = g.view!;
  const [ref, { w, h }] = useSize();
  const [picked, setPicked] = useState<string | null>(null);
  const [touchPick, setTouchPick] = useState(false);

  // Cards leave the pack one by one only right after a deal.
  const dealt = game.hands.every((x) => x.length === 3);
  const targets = g.targets(staged);
  const board = useMemo(
    () => (w ? layout(game, w, h, dealt ? DEAL_STEP : 0, staged, targets) : null),
    [game, staged, w, h],
  );

  const four = game.config.seats === 4;
  const names = BOTS[lang].map((n, i) => (i === 0 ? t.you : n));
  const teamNames = four ? [t.us, t.them] : [t.you, names[1]];
  const myTurn = game.phase === 'play' && game.turn === 0 && !staged;
  const preview = myTurn ? g.targets(picked) : [];

  useEffect(() => { setPicked(null); setTouchPick(false); }, [game]);

  const playCard = (id: string) => { playSound('card'); setPicked(null); g.stage(id); };
  useEffect(() => {
    if (!myTurn || modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const c = game.hands[0][Number(e.key) - 1];
      if (c) playCard(c.id);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [myTurn, modalOpen, game]);

  const status = game.phase === 'deal' ? t.dealing
    : myTurn ? (touchPick && picked ? t.tapAgain : t.yourTurn)
      : game.phase === 'play' ? t.turnOf(names[staged || game.turn !== 0 ? game.turn : 0]) : '';

  const seatPos = (seat: number): CSSProperties => {
    if (!board) return {};
    const { rows, tableCenter, ch } = board;
    if (seat === 0) return { left: w / 2, top: rows.bottom - (h < 520 ? 0 : 7) };
    if ((!four || seat === 2) && h < 520) return { left: w / 2 - board.cw * 1.1 - 36, top: rows.top };
    if (!four || seat === 2) return { left: w / 2, top: rows.top + ch * 0.3 + 12 };
    const x = Math.max(rows.edge / 2 + 8, 44);
    return { left: seat === 1 ? w - x : x, top: tableCenter.y + ch * 0.72 + 10 };
  };

  return (
    <main className="game">
      <header className="bar">
        <button className="icon" onClick={onHome} aria-label={t.home}><HomeIcon /></button>
        <Score game={game} names={teamNames} />
        <div className="bar-end">
          <button className="icon" onClick={onSound} aria-label={sound ? t.soundOn : t.soundOff}>{sound ? <SoundIcon /> : <MuteIcon />}</button>
          <button className="icon" onClick={onRules} aria-label={t.rules}><RulesIcon /></button>
        </div>
      </header>

      <div className="board" ref={ref} dir="ltr">
        {board && (
          <>
            <span className="rosette" style={{ left: board.tableCenter.x, top: board.tableCenter.y }}><Star /><Star /></span>

            {DECK.map((card) => {
              const p = board.places[card.id];
              if (!p) return null;
              const mine = game.hands[0].some((c) => c.id === card.id) && staged !== card.id;
              const up = mine && myTurn && picked === card.id;
              const lit = preview.includes(card.id) || targets.includes(card.id);
              const style: CSSProperties = {
                width: board.cw, height: board.ch, zIndex: p.z,
                transform: `translate(${p.x - board.cw / 2}px, ${p.y - board.ch / 2 - (up ? 12 : 0)}px) rotate(${up ? 0 : p.rot}deg) scale(${p.scale})`,
                transitionDelay: `${p.delay}ms`,
              };
              const inner = (
                <span className={`flip ${p.face ? 'up' : ''}`} style={{ transitionDelay: `${p.delay}ms` }}>
                  <Face card={card} /><Back />
                </span>
              );
              const cls = `card ${p.stack ? 'stack' : ''} ${lit ? 'lit' : ''} ${mine && !myTurn ? 'wait' : ''}`;
              if (!mine) return <div key={card.id} className={cls} style={style} aria-hidden={!p.face}>{inner}</div>;
              return (
                <button key={card.id} className={`${cls} mine`} style={style} aria-label={`${card.rank} ${card.suit}`} aria-disabled={!myTurn}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setPicked(card.id); setTouchPick(false); } }}
                  onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null); }}
                  onFocus={(e) => { if (e.target.matches(':focus-visible')) setPicked(card.id); }}
                  onClick={(e) => {
                    if (!myTurn) return;
                    const touch = (e.nativeEvent as PointerEvent).pointerType === 'touch';
                    if (touch && picked !== card.id) { setPicked(card.id); setTouchPick(true); } else playCard(card.id);
                  }}>
                  {inner}
                </button>
              );
            })}

            {names.map((name, seat) => seat > 0 && seat < game.config.seats && (
              <span key={seat} className={`seat ${game.turn === seat && game.phase === 'play' ? 'on' : ''}`} style={seatPos(seat)} dir="auto">{name}</span>
            ))}
            <span className={`seat me ${myTurn ? 'on' : ''}`} style={seatPos(0)} dir="auto" role="status">{status}</span>
            {bubbles.map((b) => (
              <span key={b.seat} className="bubble" style={{ ...seatPos(b.seat), animationDelay: '900ms' }}>{t[b.kind]}</span>
            ))}

            {game.deck.length > 0 && <Count n={game.deck.length} x={board.places[game.deck[0].id].x} y={board.rows.top} label={t.left} />}
            {game.piles.map((p, i) => p.length > 0 && (
              <Count key={i} n={p.length} x={board.places[p[0].id].x} y={i ? board.rows.top : board.rows.bottom} label={t.cards} />
            ))}

            <div className="calls" style={{ left: board.tableCenter.x, top: board.tableCenter.y }} aria-live="polite">
              {calls.map((c) => (
                <div key={c.key} className={`call ${c.team ? 'theirs' : ''} ${c.points >= 5 ? 'big' : ''}`}
                  style={{ animationDelay: hold > 1400 ? `${hold - 1500}ms` : '0ms' }}>
                  <Star />
                  <span className="call-text" dir="auto">
                    <small>{teamNames[c.team]}</small>
                    <strong>{c.names.map((n) => t[n]).join(' + ')}</strong>
                    <b>+{c.points}</b>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {(game.phase === 'roundEnd' || game.phase === 'over') && !modalOpen && (
        <Results game={game} t={t} names={teamNames} onNext={g.goNextRound} onAgain={onAgain} onHome={onHome} />
      )}
    </main>
  );
}

const Count = ({ n, x, y, label }: { n: number; x: number; y: number; label: string }) => (
  <span className="count" style={{ left: x, top: y }}>{n}<span className="sr"> {label}</span></span>
);

function Score({ game, names }: { game: GameState; names: string[] }) {
  return (
    <dl className="score">
      {game.scores.map((n, team) => (
        <div key={team} className={teamOf(game.turn) === team && game.phase === 'play' ? 'on' : ''}>
          <dt>{names[team]}</dt>
          <dd><span key={n}>{n}</span><i>/{game.config.target}</i></dd>
          <div className="track"><i style={{ transform: `scaleX(${Math.min(1, n / game.config.target)})` }} /></div>
        </div>
      ))}
    </dl>
  );
}

function Results({ game, t, names, onNext, onAgain, onHome }: {
  game: GameState; t: Dict; names: string[]; onNext: () => void; onAgain: () => void; onHome: () => void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShow(true), 1300); return () => clearTimeout(id); }, []);
  if (!show) return null;
  const over = game.phase === 'over';
  const title = over ? (game.winner === 0 ? t.won : t.lost) : t.roundDone(game.round);
  return (
    <Sheet label={title} className={`results ${over && game.winner === 0 ? 'win' : ''}`}>
      <h2>{title}</h2>
      <table>
        <thead><tr><td /><th scope="col">{names[0]}</th><th scope="col">{names[1]}</th></tr></thead>
        <tbody>
          {game.summary && (
            <>
              <tr><th scope="row">{t.taken}</th>{game.summary.cards.map((n, i) => <td key={i}>{n}</td>)}</tr>
              <tr><th scope="row">{t.bonus}</th>{game.summary.points.map((n, i) => <td key={i}>{n ? `+${n}` : 0}</td>)}</tr>
            </>
          )}
          <tr className="total"><th scope="row">{t.total}</th>{game.scores.map((n, i) => <td key={i}>{n}</td>)}</tr>
        </tbody>
      </table>
      <div className="actions">
        <button className="primary" autoFocus onClick={over ? onAgain : onNext}>{over ? t.again : t.nextRound}</button>
        <button className="secondary" onClick={onHome}>{t.home}</button>
      </div>
    </Sheet>
  );
}
