import type { CupInfo, CupMatch } from '../online/cup';
import { isLive, reachable } from '../online/cup';
import { Avatar } from './Avatar';
import type { Dict } from './i18n';
import { CupIcon, EyeIcon, Star } from './icons';
import { at, useSize } from './parts';

/**
 * The playoff drawing. Half of the players on each side, the winners move towards the cup in the middle.
 * On a phone the sides are the top and the bottom, on a wide screen the left and the right.
 */
export function Plan({ t, rounds, players, me, champion, onEnter }: {
  t: Dict; rounds: CupMatch[][]; players: CupInfo['players']; me: number; champion: number | null; onEnter?: (table: string) => void;
}) {
  const [ref, { w }] = useSize();
  const R = rounds.length, half = 2 ** (R - 1), wide = w >= 720;
  // Along the edge, then towards the cup.
  const face = wide ? 46 : Math.min(R === 4 ? 36 : R === 3 ? 46 : 58, Math.floor((w || 360) / half) - 7);
  const step = wide ? (w - 150) / 2 / R : face + (R === 4 ? 52 : 58);
  const span = wide ? Math.max(half * 78, 230) : w, depth = wide ? w : step * R * 2 + 124;
  const height = wide ? span + 24 : depth;
  const gap = wide ? 75 : 62;
  /** Place of node i at a level: 0 is where players start, R - 1 is the final. */
  const spot = (level: number, i: number) => {
    const count = 2 ** (R - 1 - level), side = i < count ? 0 : 1, k = (i % count) + 0.5;
    const a = (k / count) * span, d = level * step + (wide ? 34 : face / 2 + 4);
    const far = side ? depth - d - (wide ? 0 : 16) : d;
    return wide ? { x: far, y: a + 6 } : { x: a, y: far };
  };
  const mid = wide ? { x: w / 2, y: span / 2 + 6 } : { x: w / 2, y: depth / 2 - 8 };
  const knot = (r: number, i: number) => {
    const a = spot(r, i * 2), b = spot(r, i * 2 + 1), up = spot(r + 1, i);
    return wide ? { x: a.x + (up.x - a.x) * 0.5, y: (a.y + b.y) / 2 } : { x: (a.x + b.x) / 2, y: a.y + (up.y - a.y) * 0.53 };
  };
  const path = (r: number, i: number, k: number) => {
    const from = spot(r, i * 2 + k);
    if (r === R - 1) return `M${from.x} ${from.y}L${mid.x} ${mid.y}`;
    const j = knot(r, i), to = spot(r + 1, i);
    return wide ? `M${from.x} ${from.y}H${j.x}V${j.y}H${to.x}` : `M${from.x} ${from.y}V${j.y}H${j.x}V${to.y}`;
  };
  const lines = rounds.flatMap((ms, r) => ms.flatMap((m, i) => [0, 1].map((k) => ({
    key: `${r}-${i}-${k}`, d: path(r, i, k), hide: !reachable(rounds, r, i, k), on: m.winner !== null && m.winner === m.p[k],
  })))).sort((a, b) => Number(a.on) - Number(b.on));
  const final = rounds[R - 1][0];
  const badge = (m: CupMatch, p: { x: number; y: number }, key: string) => {
    if (m.bye) return m.winner !== null || (m.p[0] ?? m.p[1]) !== null ? <span key={key} className="knot direct" style={at(p)}>{t.cup.direct}</span> : null;
    if (!m.table) return null;
    const own = me >= 0 && m.p.includes(me), names = m.p.map((x) => (x === null ? '' : players[x].name));
    const score = <b dir="ltr">{m.winner !== null && m.score[0] === m.score[1] ? '–' : `${m.score[0]} – ${m.score[1]}`}</b>;
    return isLive(m) && onEnter
      ? <button key={key} className={`knot live ${own ? 'own' : ''}`} style={at(p)} aria-label={own ? t.cup.play : t.cup.see(names[0], names[1])} onClick={() => onEnter(m.table!)}>{own ? <CupIcon /> : <EyeIcon />}{score}</button>
      : <span key={key} className="knot" style={at(p)}>{score}</span>;
  };
  return (
    <div className="plan" ref={ref} dir="ltr" style={{ height, '--face': `${face}px`, '--slot': `${wide ? step - 14 : span / half - 4}px` } as React.CSSProperties}>
      {w > 0 && (
        <>
          <svg width={w} height={height} aria-hidden="true">{lines.map((l) => !l.hide && <path key={l.key} d={l.d} className={l.on ? 'on' : ''} />)}</svg>
          {rounds.map((ms, r) => ms.map((m, i) => m.p.map((p, k) => {
            if (!reachable(rounds, r, i, k)) return null;
            const lost = m.winner !== null && m.winner !== p, player = p === null ? null : players[p] ?? null;
            return (
              <div key={`${r}-${i}-${k}-${p}`} className={`node ${player ? '' : 'empty'} ${lost ? 'lost' : ''} ${p !== null && p >= 0 && p === me ? 'me' : ''} l${r}`} style={at(spot(r, i * 2 + k))}>
                <span className="portrait">{player ? <Avatar seat={player.face} /> : '?'}</span>
                {player && <strong dir="auto">{player.name}</strong>}
              </div>
            );
          })))}
          <div className={`trophy ${champion !== null ? 'won' : ''}`} style={at(mid)}><Star />{champion !== null ? <span className="portrait"><Avatar seat={players[champion].face} /></span> : <CupIcon />}</div>
          {rounds.slice(0, -1).map((ms, r) => ms.map((m, i) => badge(m, knot(r, i), `${r}-${i}`)))}
          {badge(final, wide ? { x: mid.x, y: mid.y + gap } : { x: mid.x + gap + 26, y: mid.y }, 'final')}
        </>
      )}
    </div>
  );
}
