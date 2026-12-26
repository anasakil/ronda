/** Where everything goes around the dama board. Pure maths. */
export interface DamaBoard {
  sq: number; frame: number; x: number; y: number; size: number;
  seats: { x: number; y: number }[]; avatar: number;
  status: { x: number; y: number }; statusWidth: number;
  blow: { x: number; y: number };
  spot: (square: number) => { x: number; y: number };
  /** Caps that were taken, beside the player who took them. */
  tray: (seat: number, i: number) => { x: number; y: number };
  trayScale: number;
}
const BAR = 60;

export function damaLayout(w: number, h: number): DamaBoard {
  const wide = w > h, low = h < 520, frame = low ? 8 : Math.max(9, Math.min(w, h) * 0.022);
  const room = h - BAR;
  const size = Math.floor(Math.min(wide ? w - 2 * (low ? 170 : 190) : w - 12, wide ? room - (low ? 14 : 36) : room - 186, 860) - frame * 2);
  const sq = size / 8, full = size + frame * 2, avatar = low ? 50 : Math.min(72, Math.max(48, h * 0.066));
  const x = (w - size) / 2;
  const spot = (y: number) => (s: number) => ({ x: x + ((s & 7) + 0.5) * sq, y: y + ((s >> 3) + 0.5) * sq });
  if (wide) {
    const y = BAR + (room - full) / 2 + frame, side = (w - full) / 2, left = side / 2, right = w - side / 2;
    const cap = low ? 22 : Math.min(34, (side - 36) / 6), top = y + avatar / 2 + 10, bottom = y + size - (low ? 118 : 170);
    return {
      sq, frame, x, y, size, avatar, spot: spot(y), trayScale: (cap * 1.05) / sq,
      seats: [{ x: right, y: bottom }, { x: left, y: top }],
      status: { x: right, y: y + size - (low ? 58 : 84) }, statusWidth: side - 20, blow: { x: right, y: y + size - (low ? 18 : 28) },
      tray: (seat, i) => ({ x: (seat ? left : right) + ((i % 6) - 2.5) * cap, y: seat ? top + avatar / 2 + 38 + Math.floor(i / 6) * cap : bottom - avatar / 2 - (low ? 22 : 34) - Math.floor(i / 6) * cap }),
    };
  }
  const above = 74, below = 112, spare = Math.max(0, room - full - above - below);
  const y = BAR + above + spare * 0.42 + frame, foot = y + size + frame, edge = Math.max(16, x - frame);
  const cap = Math.min(30, (w - edge * 2 - avatar - 26) / 12.5), rowY = foot + 14 + avatar / 2;
  return {
    sq, frame, x, y, size, avatar, spot: spot(y), trayScale: (cap * 1.15) / sq,
    seats: [{ x: edge + avatar / 2, y: rowY }, { x: edge + avatar / 2, y: y - frame - 22 - avatar / 2 }],
    status: { x: w / 2 - 50, y: rowY + avatar / 2 + 26 }, statusWidth: w - 150, blow: { x: w - edge - 60, y: rowY + avatar / 2 + 26 },
    tray: (seat, i) => ({ x: edge + avatar + 22 + cap / 2 + i * cap, y: seat ? y - frame - 22 - avatar / 2 : rowY }),
  };
}
