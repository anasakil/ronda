import type { CSSProperties } from 'react';
import { ARM, GOAL, HOME, isSafe, LANE, square, squareNumber, TRACK } from '../game/parchis';

/**
 * The parchís board on a grid of 19 by 19: four arms 3 squares wide and 8 long, a home in each corner, the goal in the middle.
 * The board turns so that the colour of the player who looks at it is always at the bottom.
 */
export const N = 19;
/** Yellow, blue, red, green: the four quarters, going round in the way the pieces go. */
export const PCOLOURS = ['#f2b705', '#1d64c8', '#c8303a', '#1f8f55'];
export const PCOLOUR_KEYS = ['yellow', 'blue', 'red', 'green'] as const;
const LIGHT = ['#fde9a6', '#bcd3f5', '#f3c0c3', '#bfe5cf'];

type Pt = { x: number; y: number };
/** A quarter turn the way the pieces go: the bottom arm becomes the right one. */
const turn = (p: Pt, times: number): Pt => { let q = p; for (let i = 0; i < times; i++) q = { x: q.y, y: N - q.x }; return q; };
const shown = (colour: number, me: number) => (colour - me + 4) % 4;
/** The square of the bottom arm, counted 1 to 17: up its left side, across its end, down its right side. */
function armCell(r: number): Pt {
  if (r <= 8) return { x: 8, y: 10 + r };
  if (r === 9) return { x: 9, y: 18 };
  return { x: 10, y: 28 - r };
}
const mid = (c: Pt): Pt => ({ x: c.x + 0.5, y: c.y + 0.5 });

/** Where the square of the track sits, for a player whose colour is `me`. */
export const trackAt = (sq: number, me: number) => turn(mid(armCell((sq % ARM) + 1)), shown(Math.floor(sq / ARM), me));
const laneCell = (p: number): Pt => ({ x: 9, y: 17 - (p - LANE) });
/** Where a piece of `colour` that has gone `p` squares stands. `slot` spreads the pieces of one place. */
export function pieceAt(colour: number, p: number, me: number, slot: number, of: number): Pt {
  const d = shown(colour, me);
  if (p === HOME) return turn({ x: 14.8 + (slot % 2 ? 1.2 : -1.2), y: 14.8 + (slot > 1 ? 1.2 : -1.2) }, d);
  if (p === GOAL) return turn({ x: 9.5 + (slot - 1.5) * 0.62, y: 10.45 + (slot % 2) * 0.32 }, d);
  const c = p >= LANE ? turn(mid(laneCell(p)), d) : trackAt(square(colour, p), me);
  if (of < 2) return c;
  const k = slot ? 0.2 : -0.2;
  return { x: c.x + k, y: c.y - k };
}
/** The corner of each colour: its home, and where its player sits. */
export const cornerOf = (colour: number, me: number) => turn({ x: 15, y: 15 }, shown(colour, me));
export const seatAt = (colour: number, me: number) => turn({ x: 17.75, y: 17.75 }, shown(colour, me));

/** The squares a piece goes through, for the move to be shown one square after the other. */
export function pathOf(colour: number, from: number, to: number, me: number): Pt[] {
  if (from === HOME) return [pieceAt(colour, 0, me, 0, 1)];
  const out: Pt[] = [];
  for (let p = from + 1; p <= to; p++) out.push(pieceAt(colour, p, me, 0, 1));
  return out;
}

const cellRect = (c: Pt, fill: string, key: string, extra?: React.ReactNode) => (
  <g key={key}><rect x={c.x - 0.5} y={c.y - 0.5} width={1} height={1} fill={fill} stroke="#7a5a3a" strokeWidth={0.035} />{extra}</g>
);

/** The board itself, drawn once for each colour at the bottom. */
export function ParchisBoard({ me, colours, active }: { me: number; colours: number[]; active: number | null }) {
  const cells = [];
  for (let sq = 0; sq < TRACK; sq++) {
    const c = trackAt(sq, me), owner = Math.floor(sq / ARM), exit = sq % ARM === 13;
    const fill = exit ? LIGHT[owner] : isSafe(sq) ? '#e9ddc4' : '#fffaf0';
    cells.push(cellRect(c, fill, `t${sq}`, <>
      {isSafe(sq) && <circle cx={c.x} cy={c.y} r={0.37} fill="none" stroke={exit ? PCOLOURS[owner] : '#9b7b55'} strokeWidth={0.06} />}
      <text x={c.x} y={c.y} className="pnum" fill={exit ? PCOLOURS[owner] : '#8b6b4a'}>{squareNumber(sq)}</text>
    </>));
  }
  for (let colour = 0; colour < 4; colour++) for (let p = LANE; p < GOAL; p++) cells.push(cellRect(turn(mid(laneCell(p)), shown(colour, me)), PCOLOURS[colour], `l${colour}${p}`));
  const tri = (d: number) => {
    const pts = [{ x: 8, y: 11 }, { x: 11, y: 11 }, { x: 9.5, y: 9.5 }].map((p) => turn(p, d));
    return pts.map((p) => `${p.x},${p.y}`).join(' ');
  };
  return (
    <svg className="pboard" viewBox={`0 0 ${N} ${N}`} aria-hidden="true">
      <rect x={0} y={0} width={N} height={N} rx={0.5} fill="#fbf3e2" />
      {[0, 1, 2, 3].map((colour) => {
        const c = cornerOf(colour, me), playing = colours.includes(colour);
        return (
          <g key={colour} className={active === colour ? 'pbase on' : 'pbase'}>
            <rect x={c.x - 3.75} y={c.y - 3.75} width={7.5} height={7.5} rx={0.8} fill={PCOLOURS[colour]} opacity={playing ? 1 : 0.35} />
            <circle cx={c.x} cy={c.y} r={2.75} fill="#fffaf0" opacity={playing ? 0.92 : 0.5} />
            {active === colour && <rect className="pbase-ring" x={c.x - 3.75} y={c.y - 3.75} width={7.5} height={7.5} rx={0.8} fill="none" stroke="#fffaf0" strokeWidth={0.22} />}
          </g>
        );
      })}
      {cells}
      {[0, 1, 2, 3].map((d) => <polygon key={d} points={tri(d)} fill={PCOLOURS[(me + d) % 4]} stroke="#7a5a3a" strokeWidth={0.035} />)}
      <rect x={0.05} y={0.05} width={N - 0.1} height={N - 0.1} rx={0.5} fill="none" stroke="#54290f" strokeWidth={0.12} />
    </svg>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};
export const DieFace = ({ n, className = '', style }: { n: number; className?: string; style?: CSSProperties }) => (
  <svg className={`die-face ${className}`} viewBox="0 0 100 100" style={style} aria-hidden="true">
    <rect x={4} y={4} width={92} height={92} rx={20} fill="#fffaf0" stroke="#1c100d" strokeOpacity={0.18} strokeWidth={3} />
    {(PIPS[n] ?? []).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9.5} fill={n === 1 ? '#c8303a' : '#1c100d'} />)}
  </svg>
);

/** The board with a few pieces on it, for the home screen. */
export function MiniParchis() {
  const pieces: [number, number, number][] = [[0, 0, 0], [0, HOME, 0], [0, HOME, 3], [1, 30, 0], [2, 52, 0], [3, LANE + 2, 0], [1, HOME, 1]];
  return (
    <div className="mini-parchis" dir="ltr" aria-hidden="true">
      <ParchisBoard me={0} colours={[0, 1, 2, 3]} active={null} />
      <svg viewBox={`0 0 ${N} ${N}`}>
        {pieces.map(([colour, p, slot], i) => { const at = pieceAt(colour, p, 0, slot, 1); return <circle key={i} cx={at.x} cy={at.y} r={0.4} fill={PCOLOURS[colour]} stroke="#fffaf0" strokeWidth={0.13} />; })}
      </svg>
    </div>
  );
}
