import { TABLE_SLOTS, type GameState } from '../game/engine';
import type { Stage } from './useGame';

export interface Place { x: number; y: number; rot: number; scale: number; face: boolean; z: number; delay: number; stack?: boolean }
export interface Point { x: number; y: number }
export interface Board {
  cw: number; ch: number;
  places: Record<string, Place>;
  center: Point;
  /** Above this line a dragged card is played when released. */
  dropLine: number;
  deck: Point;
  piles: [Point, Point];
  pileScale: [number, number];
  /** Avatar position for each seat. */
  seats: Point[];
  avatar: number;
  status: Point;
}
export interface Motion { deal: number; sweep: number; gather: number }

const RATIO = 480 / 738;
const TOP_BAR = 64;

/** Small fixed tilt per card, so the table looks played on and never jitters. */
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 70) / 10 - 3.5;

/** Every position for a given state and screen size. Pure maths, portable to React Native. */
export function layout(s: GameState, w: number, h: number, stage: Stage | null, targets: string[], motion: Motion): Board {
  const four = s.config.seats === 4;
  const wide = w > h * 0.95;
  const low = h < 520;
  const cols = wide ? 5 : 4;
  const rows = Math.ceil(TABLE_SLOTS / cols);
  const strip = low ? 34 : 50;
  const edge = four ? (wide ? (low ? 96 : 130) : 36) : 12;
  const gap = low ? 6 : 10;
  const avatar = low ? 40 : wide ? 60 : 48;
  const handScale = low ? 1.25 : 1.3;
  const small = 0.56;

  const byHeight = (h - TOP_BAR - strip - (low ? 24 : 40) - (rows + 1) * gap) / (rows + small + handScale);
  const byWidth = (Math.min(w, 1100) - edge * 2 - (cols - 1) * gap) / cols / RATIO;
  const ch = Math.max(54, Math.min(byHeight, byWidth, 200));
  const cw = ch * RATIO;

  const topY = TOP_BAR + Math.max((ch * small) / 2, avatar / 2) + 8;
  const handY = h - (ch * handScale) / 2 - (low ? 4 : 12);
  const stripY = handY - (ch * handScale) / 2 - strip / 2 - 4;
  const tableTop = topY + (ch * small) / 2 + gap + (low ? 0 : 16);
  const tableBottom = stripY - strip / 2;
  const cx = w / 2;
  const cy = (tableTop + tableBottom) / 2;

  // Fill from the middle so a few cards sit in the centre.
  const spots = Array.from({ length: rows * cols }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    return { x: cx + (c - (cols - 1) / 2) * (cw + gap), y: cy + (r - (rows - 1) / 2) * (ch + gap), r, c };
  }).sort((a, b) => {
    const d = (p: typeof a) => Math.abs(p.c - (cols - 1) / 2) + Math.abs(p.r - (rows - 1) / 2) * 1.3 + p.c * 0.001 + p.r * 0.01;
    return d(a) - d(b);
  });

  const places: Record<string, Place> = {};
  const span = Math.min(low && four ? w - edge * 2 : w, 1000);
  const deck = { x: (w - span) / 2 + 14 + (cw * 0.5) / 2, y: topY };
  const pileX = (w + span) / 2 - 18 - (cw * 0.5) / 2;
  const piles: [Point, Point] = [{ x: pileX, y: stripY }, { x: pileX, y: topY }];

  const pileScale: [number, number] = [h < 700 ? 0.38 : 0.48, h < 700 ? 0.42 : 0.48];

  s.deck.forEach((c, i) => {
    const k = Math.min(Math.floor((s.deck.length - i) / 5), 5);
    places[c.id] = { x: deck.x + k, y: deck.y - k, rot: 0, scale: 0.5, face: false, z: s.deck.length - i, delay: 0, stack: true };
  });
  s.piles.forEach((pile, team) => pile.forEach((c, i) => {
    const k = Math.min(Math.floor(i / 5), 5);
    places[c.id] = {
      x: piles[team].x + k, y: piles[team].y - k, rot: tilt(c.id) * 1.5, scale: pileScale[team], face: false, z: 60 + i,
      delay: Math.max(0, pile.length - 1 - i) * motion.sweep, stack: true,
    };
  }));
  s.table.forEach(({ card, slot }) => {
    const p = spots[slot];
    places[card.id] = { x: p.x, y: p.y, rot: tilt(card.id), scale: 1, face: true, z: 10 + slot, delay: 0 };
  });

  // Seats run anticlockwise: right, top, left.
  const sideX = wide ? edge / 2 + 14 : 4;
  // On a phone the side players sit level with the top row, half off the edge.
  const sideGap = cw * small * 1.25 + avatar / 2 + 20;
  const sideTop = low ? 0 : topY + (ch * 0.5) / 2 + 18 + avatar / 2;
  const sideY = Math.max(wide ? cy + avatar * 0.4 : cy - (ch + gap), sideTop + sideGap);
  const topCardsX = cx + (avatar + 8) / 2;
  const handSpan = cw * small * 0.5;
  const sideSeat = (x: number): Point => ({ x, y: sideY - sideGap });
  const me: Point = { x: Math.max((w - span) / 2 + 16, 12) + avatar / 2, y: stripY - (low ? 0 : 4) };
  const seats: Point[] = four
    ? [me, sideSeat(w - Math.max(sideX, 38)), { x: topCardsX - cw * small - handSpan - avatar / 2, y: topY }, sideSeat(Math.max(sideX, 38))]
    : [me, { x: topCardsX - cw * small - handSpan - avatar / 2, y: topY }];

  const n = s.config.seats;
  const each = Math.max(...s.hands.map((x) => x.length), 1);
  s.hands.forEach((hand, seat) => hand.forEach((c, i) => {
    const mid = i - (hand.length - 1) / 2;
    const delay = motion.deal * (((seat - s.dealer - 1 + n) % n) * each + i);
    if (seat === 0) {
      const step = Math.min(cw * handScale * 0.93, (w - 28 - cw * handScale) / Math.max(1, hand.length - 1));
      places[c.id] = { x: cx + mid * step, y: handY + mid * mid * 5, rot: mid * 4, scale: handScale, face: true, z: 130 + i, delay };
      return;
    }
    const base = { scale: small, face: false, z: 110 + i, delay };
    if (four && seat !== 2) {
      const x = seat === 1 ? w - sideX : sideX;
      places[c.id] = { ...base, x, y: sideY + mid * handSpan, rot: (seat === 1 ? -90 : 90) + mid * 7 * (seat === 1 ? 1 : -1) };
    } else places[c.id] = { ...base, x: topCardsX + mid * handSpan, y: topY + mid * mid * -2, rot: -mid * 6 };
  }));

  if (stage && places[stage.id]) {
    // An answered darba is taken back from a pile, so it plays in the middle of the table.
    const onTable = targets.length ? s.table.find((t) => t.card.id === targets[0]) : undefined;
    const used = new Set(s.table.map((t) => t.slot));
    const free = spots.find((_, i) => !used.has(i)) ?? spots[0];
    const base = onTable ? spots[onTable.slot] : targets.length ? { x: cx, y: cy } : free;
    const to = onTable ? { x: base.x + cw * 0.14, y: base.y + ch * 0.12 } : base;
    places[stage.id] = { x: to.x, y: to.y, rot: tilt(stage.id), scale: targets.length ? 1.05 : 1, face: true, z: 200, delay: 0 };
    if (stage.at === 'gather') targets.forEach((id, i) => {
      const k = targets.length - i;
      places[id] = { x: to.x - k * cw * 0.11, y: to.y - k * ch * 0.045, rot: -4 - k * 3.5, scale: 1.02, face: true, z: 199 - k, delay: i * motion.gather };
    });
  }

  return {
    cw, ch, places, center: { x: cx, y: cy }, dropLine: handY - ch * handScale * 0.55, deck, piles, pileScale, seats, avatar,
    status: { x: cx, y: stripY - (low ? 0 : 6) },
  };
}
