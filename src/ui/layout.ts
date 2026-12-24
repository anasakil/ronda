import type { GameState } from '../game/engine';
import type { Stage } from './useGame';

export interface Place { x: number; y: number; rot: number; scale: number; face: boolean; z: number; delay: number; stack?: boolean }
export interface Point { x: number; y: number }
export interface Board {
  /** Size of a card in the player's hand. Everything else is scaled down from it, which keeps pictures sharp. */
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
  /** Room for the message between the avatar and the pile. */
  statusWidth: number;
  /** Half height of a table card, for things placed next to it. */
  half: number;
}
export interface Motion { deal: number; sweep: number; gather: number }

const RATIO = 400 / 615;
const TOP_BAR = 64;

/** Column and row of each table slot. The first four make a square, then the table grows around it. */
const SPOTS_TALL = [[1, 0], [2, 0], [1, 1], [2, 1], [3, 0], [3, 1], [0, 0], [0, 1], [1, 2], [2, 2]];
const SPOTS_WIDE = [[1, 0], [2, 0], [3, 0], [0, 0], [4, 0], [1, 1], [2, 1], [3, 1], [0, 1], [4, 1]];

/** Small fixed tilt per card, so the table looks played on and never jitters. */
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 70) / 10 - 3.5;
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));

/** Every position for a given state and screen size. Pure maths, portable to React Native. */
export function layout(s: GameState, w: number, h: number, stage: Stage | null, targets: string[], motion: Motion): Board {
  const four = s.config.seats === 4;
  const wide = w > h * 0.95;
  const low = h < 520;
  const n = s.config.seats;
  const edge = four ? (wide ? (low ? 96 : 130) : 40) : 14;
  const gap = low ? 7 : 12;
  const avatar = low ? 40 : wide ? 60 : 50;

  const ch = clamp(84, Math.min(h * (low ? 0.34 : 0.235), (w * 0.34) / RATIO), 214);
  const cw = ch * RATIO;
  const small = clamp(0.4, (low ? 46 : h * 0.098) / ch, 0.6);

  const topY = TOP_BAR + Math.max((ch * small) / 2, avatar / 2) + 10;
  const handY = h - ch / 2 - (low ? 4 : 16);
  const strip = low ? 2 : 60;
  const stripY = handY - ch / 2 - strip / 2 - 4;
  const areaTop = topY + Math.max((ch * small) / 2, avatar / 2 + 12) + (low ? 2 : 12);
  const areaBottom = stripY - strip / 2 - 2;
  const cx = w / 2;
  const cy = (areaTop + areaBottom) / 2;

  // The cards on the table share the space: few cards are large, many are smaller, always centred.
  const spots = wide ? SPOTS_WIDE : SPOTS_TALL;
  const used = s.table.map((t) => t.slot);
  let freeSlot = 0;
  while (used.includes(freeSlot)) freeSlot++;
  const onTable = stage && targets.length ? s.table.find((t) => t.card.id === targets[0]) : undefined;
  const shown = stage && !targets.length ? [...used, freeSlot] : used.length ? used : [0];
  const cols = shown.map((i) => spots[i][0]), rows = shown.map((i) => spots[i][1]);
  const [c0, c1, r0, r1] = [Math.min(...cols), Math.max(...cols), Math.min(...rows), Math.max(...rows)];
  const nc = Math.max(c1 - c0 + 1, wide ? 4 : 2), nr = Math.max(r1 - r0 + 1, wide ? 1 : 2);
  const th = Math.min((areaBottom - areaTop - (nr - 1) * gap) / nr, (Math.min(w - edge * 2, 900) - (nc - 1) * gap) / nc / RATIO, ch * 0.96);
  const ts = th / ch, tw = th * RATIO;
  const spot = (i: number): Point => ({
    x: cx + (spots[i][0] - (c0 + c1) / 2) * (tw + gap),
    y: cy + (spots[i][1] - (r0 + r1) / 2) * (th + gap),
  });

  const places: Record<string, Place> = {};
  const span = Math.min(low && four ? w - edge * 2 : w, 1000);
  const stack = small * 0.88;
  const deck = { x: (w - span) / 2 + 16 + (cw * stack) / 2, y: topY };
  const pileX = (w + span) / 2 - 20 - (cw * stack) / 2;
  const piles: [Point, Point] = [{ x: pileX, y: low ? h - 60 : stripY }, { x: pileX, y: topY }];
  const pileScale: [number, number] = [low ? stack : Math.min(stack, (strip + 6) / ch), stack];

  s.deck.forEach((c, i) => {
    const k = Math.min(Math.floor((s.deck.length - i) / 5), 5);
    places[c.id] = { x: deck.x + k, y: deck.y - k, rot: 0, scale: stack, face: false, z: s.deck.length - i, delay: 0, stack: true };
  });
  s.piles.forEach((pile, team) => pile.forEach((c, i) => {
    const k = Math.min(Math.floor(i / 5), 5);
    places[c.id] = {
      x: piles[team].x + k, y: piles[team].y - k, rot: tilt(c.id) * 1.5, scale: pileScale[team], face: false, z: 60 + i,
      delay: Math.max(0, pile.length - 1 - i) * motion.sweep, stack: true,
    };
  }));
  s.table.forEach(({ card, slot }) => {
    places[card.id] = { ...spot(slot), rot: tilt(card.id), scale: ts, face: true, z: 10 + slot, delay: 0 };
  });

  // Seats run anticlockwise: right, top, left.
  const sideX = wide ? edge / 2 + 14 : 4;
  const topCardsX = cx + (avatar + 8) / 2;
  const handSpan = cw * small * 0.5;
  const sideGap = cw * small * 1.25 + avatar / 2 + 20;
  const sideTop = low ? 0 : topY + (ch * stack) / 2 + 20 + avatar / 2;
  const sideY = Math.max(wide ? cy + avatar * 0.4 : cy - th * 0.6, sideTop + sideGap);
  const sideSeat = (x: number): Point => ({ x, y: sideY - sideGap });
  const topSeat: Point = { x: topCardsX - cw * small - handSpan - avatar / 2, y: topY };
  const lowX = (w - span) / 2 + 104;
  const me: Point = low ? { x: lowX, y: h - 96 } : { x: Math.max((w - span) / 2 + 16, 12) + avatar / 2, y: stripY - 4 };
  const seats = four ? [me, sideSeat(w - Math.max(sideX, 38)), topSeat, sideSeat(Math.max(sideX, 38))] : [me, topSeat];

  const each = Math.max(...s.hands.map((x) => x.length), 1);
  s.hands.forEach((hand, seat) => hand.forEach((c, i) => {
    const mid = i - (hand.length - 1) / 2;
    const delay = motion.deal * (((seat - s.dealer - 1 + n) % n) * each + i);
    if (seat === 0) {
      const step = Math.min(cw * 0.9, (w - 32 - cw) / Math.max(1, hand.length - 1));
      places[c.id] = { x: cx + mid * step, y: handY + mid * mid * 5, rot: mid * 4, scale: 1, face: true, z: 130 + i, delay };
      return;
    }
    const base = { scale: small, face: false, z: 110 + i, delay };
    if (four && seat !== 2) {
      const x = seat === 1 ? w - sideX : sideX;
      places[c.id] = { ...base, x, y: sideY + mid * handSpan, rot: (seat === 1 ? -90 : 90) + mid * 7 * (seat === 1 ? 1 : -1) };
    } else places[c.id] = { ...base, x: topCardsX + mid * handSpan, y: topY - mid * mid * 2, rot: -mid * 6 };
  }));

  if (stage && places[stage.id]) {
    // An answered darba is taken back from a pile, so it plays in the middle of the table.
    const base = onTable ? spot(onTable.slot) : targets.length ? { x: cx, y: cy } : spot(freeSlot);
    const to = onTable ? { x: base.x + tw * 0.13, y: base.y + th * 0.11 } : base;
    places[stage.id] = { ...to, rot: tilt(stage.id), scale: ts, face: true, z: 200, delay: 0 };
    if (stage.at === 'gather') targets.forEach((id, i) => {
      const k = targets.length - i;
      places[id] = { x: to.x - k * tw * 0.11, y: to.y - k * th * 0.045, rot: -4 - k * 3.5, scale: ts, face: true, z: 199 - k, delay: i * motion.gather };
    });
  }

  return {
    cw, ch, places, center: { x: cx, y: cy }, dropLine: handY - ch * 0.42, deck, piles, pileScale, seats, avatar,
    status: low ? { x: lowX, y: h - 30 } : { x: cx, y: stripY - 4 }, statusWidth: low ? 196 : Math.max(120, 2 * Math.min(cx - (me.x + avatar / 2 + 22), pileX - (cw * pileScale[0]) / 2 - 10 - cx)), half: th / 2,
  };
}
