import { memo, type CSSProperties, type ReactNode } from 'react';
import { WDECK, type Colour, type Sign } from '../game/wahda';

/**
 * The Wa7da deck, drawn for this game. Every colour has its own zellige tile,
 * so the cards can be told apart without seeing colours.
 */
export const INK: Record<Colour, string> = { blue: '#1c4fa8', saffron: '#e79a12', green: '#167a52', red: '#c22a30' };
const PAPER = '#fffdf8';
const round = (n: number, f: (a: number, i: number) => [number, number]) => `M${Array.from({ length: n }, (_, i) => { const [r, a] = f((i * 2 * Math.PI) / n, i); return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`; }).join('L')}Z`;
/** Tiles of about 100 around the middle. */
const TILE: Record<Colour, string> = {
  blue: round(16, (a, i) => [i % 2 ? 80 : 104, a]),
  saffron: round(24, (a, i) => [i % 2 ? 90 : 101, a]),
  green: round(6, (a) => [106, a]),
  red: round(4, (a) => [122, a]),
};
export const ColourMark = ({ colour }: { colour: Colour }) => (
  <svg className="suit" viewBox="-125 -125 250 250" aria-hidden="true"><path d={TILE[colour]} fill={INK[colour]} stroke="#1c100d" strokeWidth="9" strokeLinejoin="round" /></svg>
);

const line = { fill: 'none', strokeWidth: 17, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** One card is jumped over. */
const Skip = () => <g {...line}><path d="M-58 18C-52-52 46-62 56 10M26-6 57 14 74-18" /><circle cx="0" cy="38" r="8" fill="currentColor" stroke="none" /></g>;
/** The turn goes the other way. */
export const Turn = () => <g {...line}><path d="M-56-24H50M24-52 54-24 24 4M56 34H-50M-24 6-54 34-24 62" transform="translate(0 -5)" /></g>;
const Text = ({ children, size, y = 0.35 }: { children: ReactNode; size: number; y?: number }) => <text textAnchor="middle" y={size * y} fontSize={size} fontWeight="700" fontFamily="'Reem Kufi Variable', 'Reem Kufi', sans-serif" fill="currentColor">{children}</text>;
const art = (sign: Sign, size: number): ReactNode => {
  if (sign === 'skip' || sign === 'turn') return <g transform={`scale(${size / 112})`} stroke="currentColor">{sign === 'skip' ? <Skip /> : <Turn />}</g>;
  return <Text size={sign === 'two' || sign === 'four' ? size * 0.82 : size}>{sign === 'two' ? '+2' : sign === 'four' ? '+4' : sign}</Text>;
};
const LATTICE = 'M200 20 380 200 200 380 20 200ZM200 235 380 415 200 595 20 415ZM20 20 200 200 380 20M20 595 200 415 380 595M20 307H380';

/** The star of every colour, for the two cards that go with all of them. */
const Fourfold = () => (
  <g>
    {(Object.keys(INK) as Colour[]).map((c, i) => <path key={c} transform={`rotate(${i * 90})`} fill={INK[c]} d="M0 0V-150L38-92 92-92 92-38 150 0Z" stroke={PAPER} strokeWidth="7" strokeLinejoin="round" />)}
    <circle r="66" fill={PAPER} />
  </g>
);
const byId = new Map(WDECK.map((c) => [c.id, c]));

export const WahdaFace = memo(function WahdaFace({ id, className = '', style }: { id: string; className?: string; style?: CSSProperties }) {
  const { colour, sign } = byId.get(id)!;
  const corner = (turn: number) => <g transform={`rotate(${turn} 200 307.5) translate(72 78)`}>{art(sign, sign === 'skip' || sign === 'turn' ? 70 : 78)}</g>;
  return (
    <span className={`face wface ${className}`} style={style}>
      <svg viewBox="0 0 400 615" aria-hidden="true">
        {colour ? (
          <>
            <rect x="20" y="20" width="360" height="575" rx="16" fill={INK[colour]} />
            <path d={LATTICE} fill="none" stroke="#fff" strokeOpacity=".17" strokeWidth="5" />
            <g color={PAPER}>{corner(0)}{corner(180)}</g>
            <g transform="translate(200 307.5)">
              <path d={TILE[colour]} transform="scale(1.42)" fill={INK[colour]} /><path d={TILE[colour]} transform="scale(1.3)" fill={PAPER} />
              <g color={INK[colour]}>{art(sign, sign.length > 1 ? 132 : 172)}</g>
              {(sign === '6' || sign === '9') && <path d="M-26 76H26" stroke={INK[colour]} strokeWidth="9" strokeLinecap="round" />}
            </g>
          </>
        ) : (
          <>
            <rect x="20" y="20" width="360" height="575" rx="16" fill="#1c100d" />
            <path d={LATTICE} fill="none" stroke="#fff" strokeOpacity=".13" strokeWidth="5" />
            {sign === 'four' && <g color={PAPER}>{corner(0)}{corner(180)}</g>}
            <g transform="translate(200 307.5)"><Fourfold /><g color="#1c100d">{sign === 'four' ? <Text size={78}>+4</Text> : <path d={TILE.blue} transform="scale(.42)" fill="currentColor" />}</g></g>
          </>
        )}
      </svg>
    </span>
  );
});

/** Shows on the table which way the turn goes. */
export const Flow = ({ dir, size, style }: { dir: 1 | -1; size: number; style: CSSProperties }) => (
  <svg className="flow" viewBox="-100 -100 200 200" width={size} height={size} style={{ ...style, scale: `${dir} 1` }} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {[0, 180].map((a) => <path key={a} transform={`rotate(${a})`} d="M-50 78A93 93 0 0 0 50 78M32 76 50 78 44 95" />)}
  </svg>
);
