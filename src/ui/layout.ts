import type { GameState } from '../game/engine';

export interface Place { x: number; y: number; rot: number; scale: number; face: boolean; z: number; delay: number; stack?: boolean }
export interface Board {
  cw: number; ch: number;
  places: Record<string, Place>;
  tableCenter: { x: number; y: number };
  rows: { top: number; bottom: number; edge: number; small: number };
}

const RATIO = 400 / 615;
const TOP_BAR = 64;

/** Small fixed tilt per card, so the table looks played on and never jitters. */
const tilt = (id: string) => (([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 70) / 10 - 3.5;

/** Every card position for a given state and screen size. Pure maths, portable to React Native. */
export function layout(s: GameState, w: number, h: number, dealDelay: number, staged: string | null, targets: string[]): Board {
  const four = s.config.seats === 4;
  const wide = w > h * 0.95;
  const cols = wide ? 5 : 4;
  const rows = Math.ceil(10 / cols);
  const strip = h < 520 ? 34 : 48;
  const edge = four ? (wide ? 90 : 34) : 12;
  const gap = h < 520 ? 6 : 10;

  const byHeight = (h - TOP_BAR - strip - (h < 520 ? 26 : 50) - (rows + 1) * gap) / (rows + 0.6 + 1.2);
  const byWidth = (Math.min(w, 1100) - edge * 2 - (cols - 1) * gap) / cols / RATIO;
  const ch = Math.max(56, Math.min(byHeight, byWidth, 190));
  const cw = ch * RATIO;
  const small = 0.6;

  const topY = TOP_BAR + (ch * small) / 2 + 4;
  const handScale = 1.2;
  const handY = h - (ch * handScale) / 2 - 14;
  const stripY = handY - (ch * handScale) / 2 - strip / 2 - 2;
  const label = h < 520 ? 0 : 20;
  const tableTop = topY + (ch * small) / 2 + gap + label;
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
  const span = Math.min(w, 1100);
  const left = (w - span) / 2 + 16 + (cw * 0.5) / 2;
  const right = (w + span) / 2 - 16 - (cw * 0.5) / 2;

  s.deck.forEach((c, i) => {
    const k = Math.min(Math.floor((s.deck.length - i) / 5), 5);
    places[c.id] = { x: left + k, y: topY - k, rot: 0, scale: 0.5, face: false, z: s.deck.length - i, delay: 0, stack: true };
  });
  const pileAt = [{ x: right, y: stripY }, { x: right, y: topY }];
  s.piles.forEach((pile, team) => pile.forEach((c, i) => {
    const k = Math.min(Math.floor(i / 5), 5);
    places[c.id] = {
      x: pileAt[team].x + k, y: pileAt[team].y - k, rot: tilt(c.id) * 1.5, scale: team === 0 && h < 700 ? 0.38 : 0.5, face: false, z: 60 + i, delay: 0, stack: true,
    };
  }));
  s.table.forEach(({ card, slot }) => {
    const p = spots[slot];
    places[card.id] = { x: p.x, y: p.y, rot: tilt(card.id), scale: 1, face: true, z: 10 + slot, delay: 0 };
  });

  const seatsAt = four
    ? [null, { x: w - (wide ? edge / 2 + 8 : 2), y: cy, v: true }, { x: cx, y: topY, v: false }, { x: wide ? edge / 2 + 8 : -2, y: cy, v: true }]
    : [null, { x: cx, y: topY, v: false }];
  const n = s.config.seats;
  s.hands.forEach((hand, seat) => hand.forEach((c, i) => {
    const mid = i - (hand.length - 1) / 2;
    const order = ((seat - s.dealer - 1 + n) % n) * 3 + i;
    const base = { delay: dealDelay * order, z: 110 + i };
    if (seat === 0) {
      const step = Math.min(cw * handScale + 10, (w - 24 - cw * handScale) / 2);
      places[c.id] = { ...base, x: cx + mid * step, y: handY + Math.abs(mid) * 4, rot: mid * 2.5, scale: handScale, face: true, z: 130 + i };
    } else {
      const at = seatsAt[seat]!;
      const step = cw * small * 0.62;
      places[c.id] = at.v
        ? { ...base, x: at.x, y: at.y + mid * step, rot: (seat === 1 ? -90 : 90) + mid * 5, scale: small, face: false }
        : { ...base, x: at.x + mid * step, y: at.y, rot: -mid * 5, scale: small, face: false };
    }
  }));

  if (staged && places[staged]) {
    const target = targets.length ? places[targets[0]] : null;
    let slot = 0;
    while (s.table.some((t) => t.slot === slot)) slot++;
    const to = target ? { x: target.x + cw * 0.16, y: target.y + ch * 0.14 } : spots[slot];
    places[staged] = { x: to.x, y: to.y, rot: tilt(staged), scale: target ? 1.04 : 1, face: true, z: 200, delay: 0 };
  }

  return { cw, ch, places, tableCenter: { x: cx, y: cy }, rows: { top: topY, bottom: stripY, edge, small } };
}
