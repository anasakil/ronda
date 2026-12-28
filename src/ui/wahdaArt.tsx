import { memo, useId, type CSSProperties, type ReactNode } from 'react';
import { WDECK, type Colour, type Sign } from '../game/wahda';

/**
 * The Wa7da deck, drawn for this game: every card is a Moroccan door, and every colour opens on its own place.
 * Blue is Chefchaouen, saffron the desert, green the mint tea, red Marrakech. A small zellige tile, different
 * for every colour, tells them apart without seeing colours.
 */
export const INK: Record<Colour, string> = { blue: '#1d55ad', saffron: '#e2930f', green: '#14754d', red: '#bd2a2f' };
/** From dark to light: the numbers and shadows, the middle tones, the arch. */
const TONE: Record<Colour, [string, string, string, string]> = {
  blue: ['#123672', '#3b78cc', '#8dbbec', '#cfe3f7'],
  saffron: ['#8f4c07', '#eba92f', '#f6cb6b', '#fde9bb'],
  green: ['#0b4a31', '#2f9a69', '#8accaa', '#d3ecdd'],
  red: ['#7d151d', '#d9574b', '#efa089', '#f9dccb'],
};
const PAPER = '#fffaf0', NIGHT = '#1d1230', GOLD = '#ffc23d';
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
const Text = ({ children, size }: { children: ReactNode; size: number }) => <text textAnchor="middle" y={size * 0.35} fontSize={size} fontWeight="700" fontFamily="'Reem Kufi Variable', 'Reem Kufi', sans-serif" fill="currentColor">{children}</text>;
const art = (sign: Sign, size: number): ReactNode => {
  if (sign === 'skip' || sign === 'turn') return <g transform={`scale(${size / 122})`} stroke="currentColor">{sign === 'skip' ? <Skip /> : <Turn />}</g>;
  return <Text size={sign === 'two' || sign === 'four' ? size * 0.8 : size}>{sign === 'two' ? '+2' : sign === 'four' ? '+4' : sign}</Text>;
};

const ARCH = 'M72 620V345A148 148 0 1 1 328 345V620Z';
/** The four places. Everything stands on the lower edge of the door, below the number. */
const PLACE: Record<Colour, ReactNode> = {
  blue: (() => {
    const [dark, mid, soft, pale] = TONE.blue;
    return (
      <>
        <path fill={pale} d="M40 520 112 398 158 456 226 372 300 462 330 430 380 520V620H40Z" />
        <path fill={soft} d="M60 460H128V620H60ZM268 440H345V620H268Z" /><path fill={mid} d="M118 484H176V620H118ZM226 474H282V620H226Z" />
        <path fill={PAPER} d="M54 452H134V463H54ZM262 432H350V443H262Z" /><path fill={soft} d="M113 476H181V486H113ZM221 466H287V476H221Z" />
        <path fill={dark} d="M82 620V556A15 15 0 0 1 112 556V620ZM292 620V540A17 17 0 0 1 326 540V620ZM134 540V520A11 11 0 0 1 156 520V540ZM244 528V508A10 10 0 0 1 264 508V528ZM88 512V494H104V512ZM300 488V470H318V488Z" />
        <path fill={PAPER} d="M176 540H226V620H176Z" /><path fill={soft} d="M176 552H226V558H176ZM170 568H232V575H170ZM163 586H239V594H163Z" />
        <path fill="#d2573b" d="M140 598H158L155 612H143ZM243 580H261L258 594H246Z" /><path fill="#2f9a69" d="M149 598C136 590 138 576 149 580 160 576 162 590 149 598ZM252 580C239 572 241 558 252 562 263 558 265 572 252 580Z" />
      </>
    );
  })(),
  saffron: (() => {
    const [dark, mid, soft, pale] = TONE.saffron;
    return (
      <>
        <circle cx="258" cy="438" r="46" fill={soft} /><path fill={pale} d="M40 486C110 430 170 452 220 476S330 470 380 440V620H40Z" />
        <path fill={soft} d="M40 520C120 462 190 500 236 512S330 500 380 478V620H40Z" /><path fill={mid} d="M40 574C100 540 170 548 220 562S330 560 380 528V620H40Z" />
        <path fill={dark} d="M112 558 164 484 224 558ZM164 484V474" stroke={dark} strokeWidth="5" strokeLinejoin="round" /><path fill="#bd2a2f" d="M136 524 150 504H179L195 524Z" /><path fill={pale} d="M155 558 166 512 180 558Z" />
        <path fill="none" stroke={dark} strokeWidth="8" strokeLinecap="round" d="M285 566C290 534 288 508 280 484" />
        <path fill="#14754d" d="M280 484C262 466 244 470 236 488 252 482 266 482 280 484ZM280 484C266 458 250 450 236 456 256 464 268 472 280 484ZM280 484C278 456 290 444 304 444 294 458 288 470 280 484ZM280 484C296 466 314 470 320 488 306 482 294 482 280 484ZM280 484C268 492 262 506 264 518 274 508 278 498 280 484ZM280 484C292 492 300 504 298 518 288 508 284 498 280 484Z" />
        <path fill={INK.saffron} d="M40 606C120 574 200 590 260 596S340 594 380 580V620H40Z" />
      </>
    );
  })(),
  green: (() => {
    const [dark, mid, soft, pale] = TONE.green, leaf = 'M0 0C-20-14-20-40 0-56 20-40 20-14 0 0Z';
    return (
      <>
        <path fill={pale} d="M40 566H360V620H40Z" /><ellipse cx="200" cy="582" rx="138" ry="17" fill={GOLD} /><ellipse cx="200" cy="578" rx="122" ry="11" fill="#f0a81f" />
        <g fill={mid}><path d={leaf} transform="translate(270 512) rotate(-32)" /><path d={leaf} transform="translate(284 512) rotate(28)" /></g><path fill={INK.green} d={leaf} transform="translate(277 514) scale(1.12)" />
        <path fill="none" stroke={dark} strokeWidth="9" d="M176 482C222 470 226 536 180 544" />
        <path fill="none" stroke={mid} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" d="M112 536C88 528 96 494 76 484" />
        <path fill={mid} d="M102 566C78 522 104 486 146 486S214 522 190 566C186 578 106 578 102 566Z" /><path fill={INK.green} d="M146 486C188 486 214 522 190 566 188 573 168 575 146 575Z" />
        <path fill={soft} d="M112 488C116 458 176 458 180 488ZM138 462 146 436 154 462Z" /><circle cx="146" cy="434" r="7" fill={GOLD} /><path fill="none" stroke={pale} strokeWidth="5" d="M97 532H195" /><path fill={pale} d="m146 512 11 15-11 15-11-15Z" />
        <path fill={pale} stroke={soft} strokeWidth="4" d="M244 484H312L303 574C302 580 254 580 253 574Z" /><path fill="#c9832a" d="M248 508H308L302 572C301 577 255 577 254 572Z" /><path fill={GOLD} d="M250 528H306L305 540H251Z" /><path fill="#e7ab55" d="M248 508H308L307 515H249Z" />
      </>
    );
  })(),
  red: (() => {
    const [dark, mid, soft, pale] = TONE.red;
    const wall = Array.from({ length: 12 }, (_, i) => `M${56 + i * 26} 548V530H${72 + i * 26}V548Z`).join('');
    return (
      <>
        <path fill={pale} d="M40 540 104 430 150 482 210 420 262 484 306 440 380 540V620H40Z" /><path fill={PAPER} d="m104 430 20 23-11 10-10-6-13 9-6-2ZM306 440l17 23-10 6-9-6-11 7-8-9Z" />
        <path fill={INK.red} d="M172 440H228V620H172ZM184 418H216V440H184Z" /><path fill={mid} d="M200 418H216V440H200ZM200 440H228V620H200Z" /><path fill={soft} d="M166 436H234V445H166ZM180 412H220V420H180Z" />
        <path fill={dark} d="M187 412C187 394 213 394 213 412ZM192 484V470A8 8 0 0 1 208 470V484ZM192 520V506A8 8 0 0 1 208 506V520Z" /><path fill="none" stroke={GOLD} strokeWidth="4" d="M200 398V382" /><circle cx="200" cy="389" r="5.5" fill={GOLD} />
        <path fill="none" stroke={dark} strokeWidth="8" strokeLinecap="round" d="M286 570C290 538 288 512 282 490" /><path fill="#14754d" d="M282 490C264 472 246 476 238 494 254 488 268 488 282 490ZM282 490C268 464 252 456 238 462 258 470 270 478 282 490ZM282 490C280 462 292 450 306 450 296 464 290 476 282 490ZM282 490C298 472 316 476 322 494 308 488 296 488 282 490ZM282 490C270 498 264 512 266 524 276 514 280 504 282 490Z" />
        <path fill={mid} d={`${wall}M40 546H380V620H40Z`} /><path fill={soft} d="M40 546H380V553H40Z" /><path fill={dark} d="M108 620V590A20 20 0 1 1 142 590V620Z" /><path fill={INK.red} d="M40 604H104V620H40ZM146 604H380V620H146Z" />
      </>
    );
  })(),
};
/** A fine net of stars around the door. */
const NET = 'M20 100 100 20M20 180 180 20M300 20 380 100M220 20 380 180M100 20 20 20M20 420 80 480M20 500 70 550M380 420 320 480M380 500 330 550M20 20 90 90M380 20 310 90M20 340 60 380M380 340 340 380';
const COLOUR_LIST: Colour[] = ['blue', 'saffron', 'green', 'red'];

/** A lantern whose four panes hold the four colours. */
const Lantern = () => (
  <g strokeLinejoin="round">
    <path d="M0-262V-150" stroke={GOLD} strokeWidth="6" /><circle r="142" fill={GOLD} opacity=".1" /><circle r="112" fill={GOLD} opacity=".14" />
    <path fill={GOLD} d="M-13-150H13L20-128H-20ZM-20-128C-26-104-62-100-72-74H72C62-100 26-104 20-128ZM-50 92H50L34 112H-34ZM-12 112H12L0 138Z" />
    {([['blue', 'M-72-66H-3V8H-90Z'], ['saffron', 'M72-66H3V8H90Z'], ['green', 'M-90 16H-3V86H-52Z'], ['red', 'M90 16H3V86H52Z']] as [Colour, string][]).map(([c, d]) => <g key={c}><path d={d} fill={TONE[c][1]} stroke={GOLD} strokeWidth="7" /></g>)}
    <path d={TILE.blue} transform="scale(.33) translate(0 34)" fill={PAPER} stroke={GOLD} strokeWidth="18" />
  </g>
);
/** Four lamps, one for each colour, over the +4. */
const Lamps = () => <>{COLOUR_LIST.map((c, i) => { const x = 104 + i * 64, y = [226, 196, 196, 226][i]; return <g key={c}><path d={`M${x} 90V${y - 22}`} stroke={GOLD} strokeWidth="4" /><path d={`M${x - 9} ${y - 24}H${x + 9}L${x + 23} ${y}L${x + 13} ${y + 28}H${x - 13}L${x - 23} ${y}Z`} fill={TONE[c][1]} stroke={GOLD} strokeWidth="5" strokeLinejoin="round" /></g>; })}</>;
const ROOFS = 'M40 548H96V524H140V548H168V500H196V470H204C204 456 226 456 226 470H234V500H262V536H300V514H346V548H380V620H40Z';
const byId = new Map(WDECK.map((c) => [c.id, c]));

export const WahdaFace = memo(function WahdaFace({ id, className = '', style }: { id: string; className?: string; style?: CSSProperties }) {
  const { colour, sign } = byId.get(id)!;
  const clip = useId();
  const tone = colour && TONE[colour];
  return (
    <span className={`face wface ${className}`} style={style}>
      <svg viewBox="0 0 400 615" aria-hidden="true">
        <clipPath id={clip}><path d={ARCH} /></clipPath><clipPath id={`${clip}i`}><rect x="16" y="16" width="368" height="583" rx="18" /></clipPath>
        <g clipPath={`url(#${clip}i)`}>
          <rect width="400" height="615" fill={colour ? INK[colour] : NIGHT} />
          <path d={NET} fill="none" stroke={tone ? tone[2] : GOLD} strokeOpacity=".24" strokeWidth="4" />
          <path d={ARCH} fill={tone ? tone[0] : '#0d0718'} stroke={tone ? tone[0] : '#0d0718'} strokeWidth="30" />
          <path d={ARCH} fill={tone ? PAPER : '#33205a'} stroke={tone ? tone[2] : GOLD} strokeWidth="9" />
          <g clipPath={`url(#${clip})`}>
            {colour ? PLACE[colour] : (
              <>
                <g fill={PAPER} opacity=".8"><circle cx="112" cy="300" r="4" /><circle cx="292" cy="322" r="4" /><circle cx="266" cy="156" r="3.5" /><circle cx="128" cy="196" r="3" /><circle cx="306" cy="420" r="3.5" /><circle cx="96" cy="452" r="3.5" /></g>
                <path d={ROOFS} fill="#150c29" /><path fill={GOLD} d="M112 572V560H124V572ZM206 530V514H218V530ZM274 566V554H286V566ZM322 552V540H334V552Z" />
                {sign === 'any' ? <g transform="translate(200 318)"><Lantern /></g> : <Lamps />}
              </>
            )}
          </g>
          {sign !== 'any' && <g transform={`translate(200 ${colour ? 276 : 366})`} color={tone ? (colour === 'saffron' ? tone[0] : INK[colour!]) : PAPER}>{art(sign, sign === 'skip' || sign === 'turn' ? 168 : 204)}</g>}
          {(sign === '6' || sign === '9') && <path d="M172 363H228" stroke={colour === 'saffron' ? TONE.saffron[0] : INK[colour!]} strokeWidth="10" strokeLinecap="round" />}
          {sign !== 'any' && <g transform={`translate(${sign === 'two' || sign === 'four' ? 78 : 70} 76)`} color={PAPER}>{art(sign, sign === 'skip' || sign === 'turn' ? 72 : sign === 'two' || sign === 'four' ? 100 : 96)}</g>}
          {(sign === '6' || sign === '9') && <path d="M54 119H86" stroke={PAPER} strokeWidth="6" strokeLinecap="round" />}
          {colour ? <path d={TILE[colour]} transform="translate(338 62) scale(.23)" fill={PAPER} /> : COLOUR_LIST.map((c, i) => <path key={c} d={TILE[c]} transform={`translate(${sign === 'any' ? 48 + (i % 2) * 42 : 318 + (i % 2) * 38} ${46 + (i >> 1) * 42}) scale(.15)`} fill={TONE[c][1]} />)}
        </g>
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
