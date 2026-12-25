import { KANT_TIME, type KantState } from '../game/kant';
import type { Place, Point } from './layout';

export interface KantBoard {
  cw: number; ch: number; places: Record<string, Place>;
  center: Point; tw: number; th: number; slots: Point[];
  dropLine: number;
  seats: Point[]; avatar: number;
  deck: Point; dw: number; dh: number;
  status: Point; statusWidth: number;
  signs: { x: number; y: number; w: number; cols: number };
  calls: { x: number; y: number; w: number; cols: number };
}
const RATIO = 400 / 615;
const TOP_BAR = 64;
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 50) / 10 - 2.5;
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));

/** Partner at the top between the two opponents, four cards in the middle, then signs, calls and your hand. */
export function kantLayout(s: KantState, w: number, h: number, deal: boolean): KantBoard {
  const low = h < 520, cx = w / 2, avatar = low ? 40 : w > h ? 60 : 50;
  const span = Math.min(w, 1100), left = (w - span) / 2;
  const places: Record<string, Place> = {};
  const room = Math.min(low ? w - 420 : w - 36, 640);
  const ch = clamp(76, Math.min(h * (low ? 0.29 : h < 600 ? 0.175 : 0.2), room / 3.55 / RATIO), 190), cw = ch * RATIO;

  const col = span / 3, beside = low || col >= 230;
  const sh = low ? 42 : beside ? clamp(56, h * 0.095, 84) : h < 600 ? 40 : 52, small = sh / ch, sw = sh * RATIO;
  const topY = TOP_BAR + Math.max(avatar / 2 + (low ? 0 : 5), beside ? sh / 2 : 0) + 8;
  const fanW = Math.min(sw * 2.5, col - (beside ? avatar + 40 : 28)), fanY = beside ? topY : topY + avatar / 2 + 19 + sh / 2;
  const seats: Point[] = [{ x: 0, y: 0 }];
  const wait = (seat: number, i: number) => (deal ? KANT_TIME.deal * (i * 4 + ((seat - s.dealer + 3) % 4)) : 0);
  for (const seat of [1, 2, 3]) {
    const x = left + col * (3.5 - seat), fx = beside ? x + (avatar + 12) / 2 : x;
    seats[seat] = { x: beside ? x - (fanW + 12) / 2 : x, y: topY };
    const step = (fanW - sw) / 3;
    s.hands[seat].forEach((c, i) => {
      const mid = i - 1.5;
      const open = s.phase === 'roundEnd' || s.phase === 'over';
      places[c.id] = { x: fx + mid * step, y: fanY, rot: -mid * 4, scale: small, face: open, z: 110 + i, delay: wait(seat, i) };
    });
  }
  const top = (beside ? topY + Math.max(avatar / 2 + 16, sh / 2 + 6) : fanY + sh / 2 + 4) + (low ? 2 : 6);

  // From the bottom up: hand, calls, signs, strip
  const handY = h - ch / 2 - (low ? 6 : 16);
  s.hands[0].forEach((c, i) => {
    const mid = i - 1.5, step = Math.min(cw * 0.94, (room - cw) / 3);
    places[c.id] = { x: cx + mid * step, y: handY + mid * mid * 2.5, rot: mid * 2.6, scale: 1, face: true, z: 130 + i, delay: wait(0, i) };
  });
  const handTop = handY - ch / 2 - 8;
  const wide = Math.min(w - 28, 520);
  const calls = low ? { x: left + span - 100, y: h - 62, w: 176, cols: 1 } : { x: cx, y: handTop - 28, w: wide, cols: 2 };
  const signs = low ? { x: left + 98, y: h - 56, w: 168, cols: 3 } : { x: cx, y: calls.y - 28 - 32, w: Math.min(wide, 400), cols: 6 };
  const stripY = low ? handTop - 12 : signs.y - 26 - 30;
  const dh = low ? 46 : 54, dw = dh * RATIO;
  const deck = low ? { x: left + span - 100, y: h - 164 } : { x: Math.min(left + span - 40, cx + 300), y: stripY - 3 };
  seats[0] = low ? { x: left + 98, y: h - 142 } : { x: Math.max(left + 16 + avatar / 2, cx - 300), y: stripY };

  const bottom = low ? stripY - 14 : stripY - 34;
  const cy = (top + bottom) / 2, gap = low ? 8 : 10;
  const th = clamp(56, Math.min(bottom - top - 8, (Math.min(low ? w - 420 : w - 32, 620) - gap * 3) / 4 / RATIO), 200), tw = th * RATIO;
  const slots = [0, 1, 2, 3].map((i) => ({ x: cx + (i - 1.5) * (tw + gap), y: cy }));
  s.table.forEach((c, i) => { places[c.id] = { ...slots[i], rot: tilt(c.id), scale: th / ch, face: true, z: 106 + i, delay: deal ? KANT_TIME.deal * (16 + i) : i * 50 }; });
  s.bin.forEach((c, i) => { places[c.id] = { ...deck, rot: 0, scale: dh / ch, face: false, z: 5 + (i % 4), delay: 0, stack: true }; });
  s.deck.forEach((c, i) => { const k = Math.min(Math.floor(i / 6), 4); places[c.id] = { x: deck.x - k, y: deck.y - k, rot: 0, scale: dh / ch, face: false, z: 10 + i, delay: 0, stack: true }; });
  return {
    cw, ch, places, center: { x: cx, y: cy }, tw, th, slots, dropLine: bottom + 10, seats, avatar, deck, dw, dh, signs, calls,
    status: { x: cx, y: stripY }, statusWidth: low ? w - 430 : Math.min(420, 2 * (cx - Math.max(seats[0].x + avatar / 2 + 12 - left, 66) - left)),
  };
}
