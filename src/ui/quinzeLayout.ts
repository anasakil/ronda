import { MAX_CARDS } from '../game/quinze';
import type { Place, Point } from './layout';

export interface QuinzeBoard {
  cw: number; ch: number; tw: number; th: number;
  center: Point; deck: Point;
  seats: Point[]; avatar: number;
  /** Where the three cards of each player go. */
  slots: Place[][];
  /** Where the sum of each player is written. */
  sums: Point[];
  status: Point; statusWidth: number;
  buttons: Point; buttonsWidth: number; stacked: boolean;
}
const RATIO = 400 / 615, TOP_BAR = 64;
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));

/** Opponents along the top, the pack in the middle, your three places below. Pure maths. */
export function quinzeLayout(n: number, w: number, h: number): QuinzeBoard {
  const low = h < 520, cx = w / 2;
  const avatar = low ? 40 : w > h ? 60 : 50;
  const span = Math.min(w, 1100), left = (w - span) / 2;
  const ch = clamp(84, Math.min(h * (low ? 0.37 : 0.24), (w * 0.275) / RATIO), 226), cw = ch * RATIO;
  const handY = h - ch / 2 - (low ? 8 : 20), gap = low ? 8 : 10;

  const col = span / (n - 1), beside = low || col >= 260;
  const sw = Math.min((low ? 66 : h * 0.15) * RATIO, beside ? (col - avatar - 44) / 3.2 : (col - 14) / 2.24), sh = sw / RATIO, small = sw / cw;
  const step = beside ? sw + 5 : Math.min(sw + 5, (col - 14 - sw) / 2);
  const wide = sw + 2 * step;
  const topY = TOP_BAR + Math.max(avatar / 2 + (low ? 8 : 16), beside ? sh / 2 + 8 : 0);
  const fanY = beside ? topY : topY + avatar / 2 + 22 + sh / 2;
  const seats: Point[] = [], sums: Point[] = [], slots: Place[][] = [];
  for (let seat = 1; seat < n; seat++) {
    const x = left + col * (n - seat - 0.5), fx = beside ? x + (avatar + 14) / 2 : x;
    seats[seat] = { x: beside ? x - (wide + 14) / 2 : x, y: topY };
    slots[seat] = Array.from({ length: MAX_CARDS }, (_, i) => ({ x: fx + (i - 1) * step, y: fanY, rot: 0, scale: small, face: false, z: 110 + i, delay: 0 }));
    sums[seat] = { x: fx, y: fanY + sh / 2 + 2 };
  }
  slots[0] = Array.from({ length: MAX_CARDS }, (_, i) => ({ x: cx + (i - 1) * (cw + gap), y: handY, rot: 0, scale: 1, face: true, z: 160 + i, delay: 0 }));

  const half = 1.5 * cw + gap, edge = handY - ch / 2;
  const buttonsWidth = low ? 172 : Math.min(w - 32, 420), stripY = edge - 14 - 52 - 12 - 28;
  const top = fanY + sh / 2 + 20, bottom = low ? edge - 10 : stripY - 34;
  const th = clamp(62, Math.min(bottom - top - 14, ch * 1.02), 210), center = { x: cx, y: (top + bottom) / 2 };
  const lowX = left + 104;
  seats[0] = low ? { x: lowX, y: h - 96 } : { x: Math.max(left + 16 + avatar / 2, cx - 340), y: stripY };
  sums[0] = low ? { x: cx - half - 42, y: handY } : { x: Math.min(left + span - 16 - 34, cx + 340), y: stripY };
  return {
    cw, ch, tw: th * RATIO, th, center, deck: center, seats, avatar, slots, sums,
    status: low ? { x: lowX, y: h - 30 } : { x: cx, y: stripY },
    statusWidth: low ? 190 : 2 * (sums[0].x - 44 - cx),
    buttons: low ? { x: Math.min(cx + half + 24 + buttonsWidth / 2, w - 16 - buttonsWidth / 2), y: handY } : { x: cx, y: edge - 14 - 26 }, buttonsWidth, stacked: low,
  };
}
