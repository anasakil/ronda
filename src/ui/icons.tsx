import type { CSSProperties } from 'react';
import type { Suit } from '../game/cards';
import type { Sign } from '../game/kant';
const icon = (d: string) => () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const HomeIcon = icon('M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z');
export const RulesIcon = icon('M9.2 9a2.9 2.9 0 1 1 4.3 2.5c-1 .6-1.5 1.2-1.5 2.3M12 17.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18');
export const SoundIcon = icon('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11');
export const MuteIcon = icon('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5');
export const ChevronIcon = icon('M6 9l6 6 6-6');
export const BackIcon = icon('M20 12H5M11 5l-7 7 7 7');
export const GearIcon = icon('M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5');
export const PlusIcon = icon('M12 5v14M5 12h14');
export const ShareIcon = icon('M4 12l16-8-6 16-3-7z');
export const CopyIcon = icon('M9 9h11v11H9zM5 15H4V4h11v1');
export const SwapIcon = icon('M7 4 3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8');
export const ChatIcon = icon('M4 5h16v11H11l-5 4v-4H4z');
export const EyeIcon = icon('M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z');
export const CupIcon = icon('M7 4h10v5a5 5 0 0 1-10 0zM7 5H3.5c0 4 1.5 5.5 3.8 5.5M17 5h3.5c0 4-1.5 5.5-3.8 5.5M12 14v4M8 20h8');
export const NextIcon = icon('M9 5l7 7-7 7');
export const CheckIcon = icon('M5 12.5l4.5 4.5L19 7.5');
export const FriendsIcon = icon('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6M18 14.4c2.1.8 3.5 2.8 3.5 5.6');
export const TicketIcon = icon('M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 6v12');
export const CloseIcon = icon('M6 6l12 12M18 6 6 18');

/** The four suits, drawn simply so they read at any size. */
const SUIT_ART: Record<Suit, React.ReactNode> = {
  coins: <><circle cx="24" cy="24" r="19" fill="#ffd21f" /><circle cx="24" cy="24" r="12.5" fill="none" /><circle cx="24" cy="24" r="4.5" fill="#d8232a" /></>,
  cups: <><path fill="#d8232a" d="M9 7h30c0 13-5 20-12 22v6l8 3v4H13v-4l8-3v-6C14 27 9 20 9 7z" /><path fill="none" d="M10 14h28" /></>,
  swords: <><path fill="#0a7cc4" d="M24 3l5 7v21H19V10z" /><path fill="#ffd21f" d="M11 31h26v5H11zM21 36h6v7h-6z" /></>,
  clubs: <><path fill="#1e8a4c" d="M31 4c8 0 11 7 8 13L23 40c-2 4-7 5-10 3s-3-7 0-10L25 9c1-3 3-5 6-5z" /><path fill="none" d="M20 20l-5-3M31 24l5 3" /></>,
};
export const SuitIcon = ({ suit }: { suit: Suit }) => (
  <svg className="suit" viewBox="0 0 48 48" stroke="#16231e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{SUIT_ART[suit]}</svg>
);

/** The six signs of Kant Copy, as faces that stay readable when small. */
const EYES = <><circle cx="17" cy="21" r="2.6" fill="#16231e" stroke="none" /><circle cx="31" cy="21" r="2.6" fill="#16231e" stroke="none" /></>;
const SIGN_ART: Record<Sign, React.ReactNode> = {
  wink: <><circle cx="17" cy="21" r="2.6" fill="#16231e" stroke="none" /><path d="M27 22q4-4 8 0M17 31q7 6 14 0" /></>,
  tongue: <>{EYES}<path d="M15 30h18" /><path fill="#d8232a" d="M20 30h9v6a4.5 4.5 0 0 1-9 0z" /></>,
  brow: <>{EYES}<path d="M12 16l8-1M27 11q5-3 8 1M19 33h10" /></>,
  grin: <><path d="M13 21q4-5 8 0M27 21q4-5 8 0" /><path fill="#fffdf8" d="M13 28h22c0 7-5 10-11 10s-11-3-11-10z" /></>,
  sleep: <><path d="M12 21q4 4 8 0M28 21q4 4 8 0M20 32h8" /></>,
  kiss: <>{EYES}<path fill="#d8232a" d="M24 27c5-1 6 3 2 4 4 1 3 6-2 5-3-1-3-8 0-9z" /></>,
};
export const SignFace = ({ sign }: { sign: Sign }) => (
  <svg className="sign" viewBox="0 0 48 48" fill="none" stroke="#16231e" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#ffd21f" />{SIGN_ART[sign]}</svg>
);

const KHATAM = 'M50 2 64.06 16.06H83.94V35.94L98 50 83.94 64.06V83.94H64.06L50 98 35.94 83.94H16.06V64.06L2 50 16.06 35.94V16.06H35.94Z';

/** The medallion inlaid in the table. One drawing with its own size, so every browser places it the same. */
export const Rosette = ({ className, style }: { className: string; style: CSSProperties }) => (
  <svg className={className} style={style} viewBox="0 0 100 100" aria-hidden="true">
    <path className="r1" d={KHATAM} />
    <g transform="translate(50 50)">
      <path className="r2" d={KHATAM} transform="rotate(22.5) scale(.8) translate(-50 -50)" />
      <path className="r3" d={KHATAM} transform="scale(.56) translate(-50 -50)" />
      {Array.from({ length: 8 }, (_, i) => <path key={i} className="r2" d="M0 -9 L4.2 -17 L0 -25 L-4.2 -17Z" transform={`rotate(${i * 45 + 22.5})`} />)}
      <circle className="r2" r="5.5" />
    </g>
  </svg>
);

/** Eight-pointed khatam star, the shape at the heart of zellige tiles. */
export const Star = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
    <path d={KHATAM} />
  </svg>
);
