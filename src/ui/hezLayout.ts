import { HEZ_TIME } from '../game/hez';
import type { Place, Point } from './layout';

/** What the layout has to know of a game: who holds which cards. Hez 2 and Wa7da share this table. */
type Cards = { id: string }[];
interface Held { config: { seats: number }; dealer: number; hands: Cards[]; deck: Cards; pile: Cards }
export interface HezBoard {
  cw: number; ch: number; places: Record<string, Place>;
  center: Point; deck: Point; pile: Point; tw: number; th: number;
  dropLine: number;
  seats: Point[]; avatar: number;
  /** Middle of each opponent's cards, for the count. */
  fans: Point[];
  status: Point; statusWidth: number; wins: Point;
}
const RATIO = 400 / 615;
const TOP_BAR = 64;
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 90) / 5 - 9;
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));

/** Opponents along the top, the pack and the pile in the middle, your cards below. Pure maths. */
export function hezLayout(s: Held, w: number, h: number, deal: boolean, drawn: string[], time: { deal: number; draw: number } = HEZ_TIME): HezBoard {
  const n = s.config.seats, low = h < 520;
  const avatar = low ? 40 : w > h ? 60 : 50;
  const span = Math.min(w, 1100), left = (w - span) / 2;
  const ch = clamp(84, Math.min(h * (low ? 0.34 : 0.235), (w * 0.34) / RATIO), 214), cw = ch * RATIO;
  const cx = w / 2;
  const places: Record<string, Place> = {};

  // Opponents
  const col = span / (n - 1), beside = low || col >= 230;
  const small = clamp(0.28, (low ? 44 : beside ? h * 0.098 : 54) / ch, 0.5);
  const sw = cw * small, sh = ch * small;
  const topY = TOP_BAR + Math.max(avatar / 2 + (low ? 0 : 7), beside ? sh / 2 : 0) + 10;
  const fanW = Math.min(sw * 2.7, col - (beside ? avatar + 40 : 28));
  const fanY = beside ? topY : topY + avatar / 2 + 20 + sh / 2;
  const seats: Point[] = [{ x: 0, y: 0 }], fans: Point[] = [{ x: 0, y: 0 }];
  for (let seat = 1; seat < n; seat++) {
    const x = left + col * (n - seat - 0.5);
    seats[seat] = { x: beside ? x - (fanW + 12) / 2 : x, y: topY };
    fans[seat] = { x: beside ? x + (avatar + 12) / 2 : x, y: fanY };
  }
  const oppBottom = beside ? topY + Math.max(avatar / 2 + 16, sh / 2 + 10) : fanY + sh / 2 + 10;

  // Your hand: one row, then two when it grows
  const hand = s.hands[0];
  const room = Math.min(low ? span - 420 : w - 42, 1000);
  const perRow = Math.max(4, Math.floor((room - cw) / 31) + 1);
  const rows = hand.length > perRow ? 2 : 1;
  const lift = rows > 1 ? ch * 0.4 : 0;
  const handY = h - ch / 2 - (low ? 4 : 16) - (low || rows > 1 ? 0 : 12);
  const first = rows > 1 ? Math.floor(hand.length / 2) : 0;
  hand.forEach((c, i) => {
    const back = i < first, m = back ? first : hand.length - first, k = back ? i : i - first;
    const mid = k - (m - 1) / 2, step = Math.min(cw * 0.9, (room - cw) / Math.max(1, m - 1));
    const bend = Math.min(5, 24 / Math.max(1, m)) * (rows > 1 ? 0.3 : 1);
    places[c.id] = {
      x: cx + mid * step, y: handY - (back ? lift : 0) + mid * mid * bend * Math.min(1, 5 / m), rot: mid * Math.min(4, 16 / m) * (rows > 1 ? 0.4 : 1), scale: 1, face: true, z: (back ? 130 : 160) + i,
      delay: deal ? time.deal * (i * n + ((0 - s.dealer - 1 + n) % n)) : Math.max(0, drawn.indexOf(c.id)) * time.draw,
    };
  });
  s.hands.forEach((cards, seat) => seat && cards.forEach((c, i) => {
    const mid = i - (cards.length - 1) / 2, step = Math.min(sw * 0.42, (fanW - sw) / Math.max(1, cards.length - 1));
    places[c.id] = {
      x: fans[seat].x + mid * step, y: fans[seat].y, rot: -mid * Math.min(5, 18 / cards.length), scale: small, face: false, z: 110 + i,
      delay: deal ? time.deal * (i * n + ((seat - s.dealer - 1 + n) % n)) : Math.max(0, drawn.indexOf(c.id)) * time.draw,
    };
  }));

  // The strip above the hand, then the middle
  const strip = low ? 2 : 60;
  const stripY = handY - lift - ch / 2 - strip / 2 - 4;
  const top = oppBottom + 8, bottom = stripY - strip / 2 - 8;
  const cy = (top + bottom) / 2;
  const th = clamp(64, Math.min(bottom - top - 12, ch * 1.02, (w * 0.36) / RATIO), 218), tw = th * RATIO, ts = th / ch;
  const deck = { x: cx - tw / 2 - 18, y: cy }, pile = { x: cx + tw / 2 + 18, y: cy };
  s.deck.forEach((c, i) => {
    const k = Math.min(Math.floor(i / 4), 6);
    places[c.id] = { x: deck.x - k, y: deck.y - k, rot: 0, scale: ts, face: false, z: 10 + i, delay: 0, stack: true };
  });
  s.pile.forEach((c, i) => { places[c.id] = { ...pile, rot: tilt(c.id), scale: ts, face: true, z: 60 + Math.max(0, 40 + i - s.pile.length), delay: 0 }; });

  const lowX = left + 104;
  seats[0] = low ? { x: lowX, y: h - 96 } : { x: Math.max(Math.max(left + 16, 12) + avatar / 2, cx - 340), y: stripY - 4 };
  const winsX = Math.min(left + span - 44, cx + 340);
  return {
    cw, ch, places, center: { x: cx, y: cy }, deck, pile, tw, th, dropLine: handY - lift - ch * 0.42, seats, avatar, fans,
    status: low ? { x: lowX, y: h - 30 } : { x: cx, y: stripY - 4 },
    statusWidth: low ? 196 : Math.max(120, 2 * Math.min(cx - (seats[0].x + avatar / 2 + 14), winsX - 40 - cx)),
    wins: low ? { x: left + span - 70, y: h - 60 } : { x: winsX, y: stripY - 4 },
  };
}
