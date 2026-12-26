import type { Side } from '../game/dama';

/** Bottle caps, as on a café board. A dame is a cap turned over: you see its inside. Drawn once, used as pictures. */
const TEETH = 21;
const rim = Array.from({ length: TEETH * 8 }, (_, i) => {
  const a = (i / (TEETH * 8)) * Math.PI * 2, r = 46 + 3.4 * Math.cos(a * TEETH);
  return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
}).join('L');
const STAR = 'M50 2 64.06 16.06H83.94V35.94L98 50 83.94 64.06V83.94H64.06L50 98 35.94 83.94H16.06V64.06L2 50 16.06 35.94V16.06H35.94Z';
const PAINT = [
  { base: '#fbf3df', dark: '#cdb88a', line: '#8f7a4d', mark: '#0f6149' },
  { base: '#d5303a', dark: '#8d121b', line: '#5e0910', mark: '#fff3df' },
];
const draw = (side: Side, dame: boolean) => {
  const p = PAINT[side], star = (s: number, extra: string) => `<path d="${STAR}" transform="translate(50 50) scale(${s}) translate(-50 -50)" ${extra}/>`;
  const teeth = `<path d="M${rim}Z" fill="${dame ? p.dark : p.base}" stroke="${p.line}" stroke-width="1.6"/>`;
  const inside = dame
    ? `<circle cx="50" cy="50" r="40" fill="${p.base}"/><circle cx="50" cy="50" r="35" fill="url(#i)"/><circle cx="50" cy="50" r="28" fill="#ffc42e" stroke="#a86f05" stroke-width="1.6"/>${star(.4, `fill="${side ? '#a3141d' : '#0f6149'}"`)}<circle cx="50" cy="50" r="6" fill="#ffc42e"/>`
    : `<circle cx="50" cy="50" r="38" fill="url(#o)"/>${star(.52, `fill="none" stroke="${p.mark}" stroke-width="7"`)}<circle cx="50" cy="50" r="7" fill="${p.mark}"/><path d="M22 38A31 31 0 0 1 44 20" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="5" stroke-linecap="round"/>`;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="o" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity="${side ? .28 : .9}"/><stop offset=".55" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/></radialGradient><linearGradient id="i" x2="1" y2="1"><stop stop-color="#7d868b"/><stop offset="1" stop-color="#eef2f3"/></linearGradient></defs>${teeth}${inside}</svg>`)}`;
};
const ART = ([0, 1] as const).map((s) => [draw(s, false), draw(s, true)]);
export const CapFace = ({ side, dame, className = '' }: { side: Side; dame: boolean; className?: string }) => <img className={`cap-face ${className}`} src={ART[side][dame ? 1 : 0]} alt="" draggable={false} />;

/** A corner of the board for the rules and the menu. a, b: caps. A, B: dames. x: cap that is taken. o: where it lands. */
export function MiniBoard({ rows, className = '' }: { rows: string; className?: string }) {
  const cells = rows.split('|').map((r) => [...r]), n = cells[0].length;
  const first = cells.flatMap((r, y) => r.map((c, x) => ({ c, p: (x + y) % 2 }))).find((x) => x.c !== '.')!.p;
  return (
    <div className={`mini ${className}`} dir="ltr" aria-hidden="true" style={{ '--n': n } as React.CSSProperties}>
      {cells.flatMap((r, y) => r.map((c, x) => (
        <i key={`${x}${y}`} className={`${(x + y) % 2 === first ? 'dark' : ''} ${c === 'o' ? 'land' : ''} ${c === 'x' ? 'prey' : ''}`}>
          {/[abx]/i.test(c) && <CapFace side={/a/i.test(c) ? 0 : 1} dame={c === 'A' || c === 'B'} />}
        </i>
      )))}
    </div>
  );
}
