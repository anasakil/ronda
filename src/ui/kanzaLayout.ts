import { sideOf, type KanzaState } from '../game/kanza';
import type { Place, Point } from './layout';

export interface KanzaBoard {
  cw: number; ch: number; places: Record<string, Place>;
  center: Point; dropLine: number;
  deck: Point; piles: Point[]; small: number;
  seats: Point[]; avatar: number;
  /** Where the 15 is said. */
  fifteen: Point;
  status: Point; statusWidth: number;
  buttons: Point; buttonsWidth: number; stacked: boolean;
}
export interface KanzaStage { id: string; take: string[]; at: 'play' | 'gather' }
const RATIO = 400 / 615, TOP_BAR = 64;
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 70) / 10 - 3.5;

/** Opponents along the top, the cards of the table in the middle, your cards below. Pure maths. */
export function kanzaLayout(s: KanzaState, w: number, h: number, stage: KanzaStage | null, motion: { deal: number; gather: number; sweep: number }): KanzaBoard {
  const n = s.config.seats, low = h < 520, short = h < 620, cx = w / 2;
  const avatar = low ? 40 : w > h ? 60 : 50;
  const span = Math.min(w, 1100), left = (w - span) / 2;
  const ch = clamp(84, Math.min(h * (low ? 0.36 : short ? 0.2 : 0.225), (w * 0.3) / RATIO), 210), cw = ch * RATIO;
  const handY = h - ch / 2 - (low ? 6 : 16);
  const places: Record<string, Place> = {};

  // Opponents: portrait, the cards they hold, the cards they have taken
  const col = span / (n - 1), beside = low || col >= 260;
  const sh = low ? 48 : short ? 42 : clamp(50, h * 0.085, 86), small = sh / ch, sw = sh * RATIO;
  const topY = TOP_BAR + (low ? 6 : 14) + Math.max(avatar, sh) / 2;
  const fan = sw * 1.9, fanY = beside ? topY : topY + avatar / 2 + 22 + sh / 2;
  const seats: Point[] = [], piles: Point[] = [], fans: Point[] = [];
  for (let seat = 1; seat < n; seat++) {
    const x = left + col * (n - seat - 0.5), own = !s.config.pairs || seat === 1;
    const wide = beside ? avatar + 18 + fan + (own ? 14 + sw : 0) : 0;
    seats[seat] = { x: beside ? x - wide / 2 + avatar / 2 : x - (own ? (sw + 12) / 2 : 0), y: topY };
    fans[seat] = { x: beside ? x - wide / 2 + avatar + 18 + fan / 2 : x, y: fanY };
    if (own) piles[sideOf(s.config, seat)] = beside ? { x: x + wide / 2 - sw / 2, y: topY } : { x: seats[seat].x + avatar / 2 + 12 + sw / 2, y: topY };
  }

  // Your strip: portrait and cards taken on the left, the pack on the right
  const edge = handY - ch / 2, stripY = edge - 14 - 50 - 14 - Math.max(28, sh / 2 + 8), lowX = left + 96;
  const meX = low ? lowX - 26 : Math.max(left + 14 + avatar / 2, cx - 340);
  seats[0] = { x: meX, y: low ? h - 96 : stripY };
  piles[0] = { x: meX + avatar / 2 + 12 + sw / 2, y: seats[0].y };
  const deck = low ? { x: piles[0].x + sw + 14, y: seats[0].y } : { x: Math.min(left + span - 16 - sw / 2, cx + 340), y: stripY };
  const a = piles[0].x + sw / 2 + 10, b = deck.x - sw / 2 - 10;

  // The table: as many columns as give the largest cards. A card keeps its place while others come and go.
  const top = fanY + sh / 2 + (low ? 8 : 14), bottom = low ? edge - 8 : stripY - Math.max(avatar, sh) / 2 - 10;
  const areaW = Math.min(w - (low ? 40 : 28), 940), areaH = bottom - top, gap = low ? 7 : 9;
  const slots = Math.max(4, ...s.table.map((x) => x.slot + 1), stage && !stage.take.length ? s.table.length + 1 : 0);
  let cols = 1, th = 0;
  for (let c = 1; c <= slots; c++) {
    const r = Math.ceil(slots / c), t = Math.min((areaH - (r - 1) * gap) / r, (areaW - (c - 1) * gap) / c / RATIO, ch * 0.94);
    if (t > th + 0.5) { th = t; cols = c; }
  }
  const tw = th * RATIO, ts = th / ch, rows = Math.ceil(slots / cols), center = { x: cx, y: (top + bottom) / 2 };
  const spot = (i: number): Point => ({ x: cx + ((i % cols) - (cols - 1) / 2) * (tw + gap), y: center.y + (Math.floor(i / cols) - (rows - 1) / 2) * (th + gap) });

  const order = (seat: number) => (seat - s.dealer - 1 + n) % n, laid = s.deal === 1 ? 4 : 0;
  s.deck.forEach((c, i) => { const k = Math.min(Math.floor(i / 6), 4); places[c.id] = { ...deck, x: deck.x - k, y: deck.y - k, rot: 0, scale: small, face: false, z: 1 + i, delay: 0, stack: true }; });
  s.piles.forEach((pile, side) => pile.forEach((c, i) => {
    const k = Math.min(Math.floor(i / 5), 5);
    places[c.id] = { x: piles[side].x + k, y: piles[side].y - k, rot: tilt(c.id) * 1.4, scale: small, face: false, z: 60 + i, delay: Math.max(0, pile.length - 1 - i) * motion.sweep, stack: true };
  }));
  s.table.forEach(({ card, slot }, i) => { places[card.id] = { ...spot(slot), rot: tilt(card.id), scale: ts, face: true, z: 10 + slot, delay: motion.deal * i }; });
  s.hands.forEach((hand, seat) => hand.forEach((c, i) => {
    const mid = i - (hand.length - 1) / 2, delay = motion.deal * (laid + order(seat) * 3 + i);
    places[c.id] = seat
      ? { x: fans[seat].x + mid * sw * 0.45, y: fans[seat].y, rot: -mid * 7, scale: small, face: false, z: 110 + i, delay }
      : { x: cx + mid * Math.min(cw * 1.04, (w - 28 - cw) / 2), y: handY + mid * mid * 4, rot: mid * 3, scale: 1, face: true, z: 160 + i, delay };
  }));

  let fifteen = center;
  if (stage && places[stage.id]) {
    const taken = s.table.filter((x) => stage.take.includes(x.card.id));
    let free = 0;
    while (s.table.some((x) => x.slot === free)) free++;
    if (!taken.length) places[stage.id] = { ...spot(free), rot: tilt(stage.id), scale: ts, face: true, z: 200, delay: 0 };
    else {
      // The cards of the 15 come together side by side, so that the sum can be read.
      const step = Math.min(tw * 0.8, (areaW - tw) / Math.max(1, taken.length)), half = (taken.length * step + tw) / 2;
      const mid = clamp(cx - areaW / 2 + half, taken.reduce((m, x) => m + spot(x.slot).x, 0) / taken.length, cx + areaW / 2 - half);
      const y = taken.reduce((m, x) => m + spot(x.slot).y, 0) / taken.length;
      const at = (i: number): Point => ({ x: mid + (i - taken.length / 2) * step, y });
      fifteen = { x: mid, y: y + th * 0.42 };
      places[stage.id] = { ...at(taken.length), rot: 3, scale: ts, face: true, z: 210, delay: 0 };
      if (stage.at === 'gather') taken.forEach(({ card }, i) => { places[card.id] = { ...at(i), rot: (i - taken.length / 2) * 3, scale: ts, face: true, z: 200 + i, delay: i * motion.gather }; });
    }
  }

  const buttonsWidth = low ? 178 : Math.min(w - 28, 440);
  return {
    cw, ch, places, center, dropLine: edge + ch * 0.06, deck, piles, small, seats, avatar, fifteen,
    status: low ? { x: lowX + 20, y: h - 30 } : { x: (a + b) / 2, y: stripY }, statusWidth: low ? 210 : b - a,
    buttons: low ? { x: w - left - 20 - buttonsWidth / 2, y: handY } : { x: cx, y: edge - 14 - 25 }, buttonsWidth, stacked: low,
  };
}
