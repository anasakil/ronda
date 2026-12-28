import type { Level } from './ai';
import type { Rng } from './cards';

/**
 * Spanish parchís: rules engine and computer player. One die, four pieces each, 68 squares around the board.
 * A 5 brings a piece out, a 6 plays again (7 once every piece is out), three 6s in a row send the last piece home.
 * Taking a piece gives 20 squares, reaching the goal gives 10. Two pieces on a square make a wall nobody passes.
 * No UI and no timers: every function takes a state and returns a new one.
 *
 * A piece is counted from its own start: -1 at home, 0 on its exit square, 63 on the square before its lane,
 * 64 to 70 in its coloured lane and 71 in the goal. Colours are quarters of the board, 0 to 3, going round.
 */
export interface ParchisConfig {
  game: 'parchis';
  seats: 2 | 3 | 4;
  /** Games to win. */
  wins: 1 | 2 | 3;
}
export interface ParchisState {
  config: ParchisConfig;
  phase: 'play' | 'roundEnd' | 'over';
  round: number;
  /** Who began this game. */
  first: number;
  turn: number;
  /** The quarter of the board of each seat. */
  colours: number[];
  /** Four pieces for each seat. */
  pieces: number[][];
  /** The number to play, a 6 already counted as 7 when it must be. Null: the die has to be thrown. */
  die: number | null;
  /** The face shown by the last throw. */
  face: number | null;
  /** Squares won by taking a piece (20) or reaching the goal (10), still to be played. */
  bonus: number;
  /** 6s in a row in this turn. */
  sixes: number;
  /** The piece that moved last in this turn: it goes home on a third 6. */
  last: number | null;
  wins: number[];
  winner: number | null;
}
export type ParchisMove = { t: 'roll' } | { t: 'move'; piece: number };
export type ParchisEvent =
  | { type: 'rolled'; seat: number; face: number }
  | { type: 'moved'; seat: number; piece: number; from: number; to: number }
  | { type: 'taken'; seat: number; by: number; piece: number }
  | { type: 'goal'; seat: number; piece: number }
  | { type: 'burnt'; seat: number; piece: number | null }
  | { type: 'stuck'; seat: number }
  | { type: 'lost'; seat: number; bonus: number };
export interface ParchisStep { state: ParchisState; events: ParchisEvent[] }
/** A possible move: which piece, from where to where, and whether it takes a piece. */
export interface ParchisOption { piece: number; from: number; to: number; takes: { seat: number; piece: number } | null }

export const HOME = -1, LANE = 64, GOAL = 71, TRACK = 68, ARM = 17;
export const TAKE_BONUS = 20, GOAL_BONUS = 10;

export const isParchisConfig = (c: object): c is ParchisConfig => 'game' in c && c.game === 'parchis';
export const isParchis = (g: { config: object } | null | undefined): g is ParchisState => !!g && isParchisConfig(g.config);
export const cleanParchisConfig = (b: Record<string, unknown>): ParchisConfig => ({
  game: 'parchis', seats: b.seats === 3 || b.seats === 4 ? b.seats : 2, wins: b.wins === 2 || b.wins === 3 ? b.wins : 1,
});

/** Two players sit face to face; three or four go round. */
export const coloursFor = (seats: number) => (seats === 2 ? [0, 2] : seats === 3 ? [0, 1, 2] : [0, 1, 2, 3]);
/** The square of the board, 0 to 67, of a piece of this colour that has gone `p` squares. */
export const square = (colour: number, p: number) => (ARM * colour + 13 + p) % TRACK;
/** Three safe squares on each arm: the end of the lane, an exit, and the one in between. */
export const isSafe = (sq: number) => [3, 8, 13].includes(sq % ARM);

const begin = (config: ParchisConfig, wins: number[], round: number, first: number): ParchisState => ({
  config, phase: 'play', round, first, turn: first, colours: coloursFor(config.seats),
  pieces: Array.from({ length: config.seats }, () => [HOME, HOME, HOME, HOME]), die: null, face: null, bonus: 0, sixes: 0, last: null, wins, winner: null,
});
export const newParchis = (config: ParchisConfig, rng: Rng = Math.random) => begin(config, Array(config.seats).fill(0), 1, Math.floor(rng() * config.seats));
export function nextParchisRound(s: ParchisState): ParchisState {
  if (s.phase !== 'roundEnd') throw new Error('Game is not finished');
  return begin(s.config, s.wins, s.round + 1, (s.first + 1) % s.config.seats);
}

/** Who stands on a square of the board. */
function on(s: ParchisState, sq: number) {
  const out: { seat: number; piece: number }[] = [];
  s.pieces.forEach((list, seat) => list.forEach((p, piece) => { if (p >= 0 && p < LANE && square(s.colours[seat], p) === sq) out.push({ seat, piece }); }));
  return out;
}
const inLane = (s: ParchisState, seat: number, p: number) => s.pieces[seat].filter((q) => q === p).length;

/** Where a piece may go with this many squares, or null when a wall, a full square or the end of the lane stops it. */
function reach(s: ParchisState, seat: number, piece: number, n: number): ParchisOption | null {
  const from = s.pieces[seat][piece], colour = s.colours[seat];
  if (from === HOME || from === GOAL) return null;
  const to = from + n;
  if (to > GOAL) return null;
  for (let q = from + 1; q <= to; q++) {
    if (q === GOAL) break;
    // A wall stops everyone, its own colour too, and nothing may stand on it.
    if (q < LANE ? on(s, square(colour, q)).length >= 2 : inLane(s, seat, q) >= 2) return null;
  }
  if (to >= LANE) return { piece, from, to, takes: null };
  const sq = square(colour, to), there = on(s, sq), foe = there.find((x) => x.seat !== seat);
  // One piece of another colour is taken, except on a safe square, where both may stay.
  return { piece, from, to, takes: foe && !isSafe(sq) ? foe : null };
}

/** Bringing a piece out: its exit square must not hold a wall of its own colour. A wall with another colour in it is broken by taking. */
function exitFor(s: ParchisState, seat: number): ParchisOption | null {
  const piece = s.pieces[seat].indexOf(HOME);
  if (piece < 0) return null;
  const there = on(s, square(s.colours[seat], 0));
  if (there.length < 2) return { piece, from: HOME, to: 0, takes: null };
  const foes = there.filter((x) => x.seat !== seat);
  return foes.length ? { piece, from: HOME, to: 0, takes: foes.at(-1)! } : null;
}

/** Walls of this seat on the track: pairs of its pieces on one square. */
function walls(s: ParchisState, seat: number): number[] {
  const list = s.pieces[seat], out: number[] = [];
  list.forEach((p, i) => { if (p >= 0 && p < LANE && list.some((q, j) => j !== i && q === p)) out.push(i); });
  return out;
}

/** Every move the seat may make now. A 5 must bring a piece out, and a 6 must break a wall, when they can. */
export function parchisOptions(s: ParchisState, seat = s.turn): ParchisOption[] {
  if (s.phase !== 'play' || seat !== s.turn) return [];
  if (s.bonus) return [0, 1, 2, 3].map((i) => reach(s, seat, i, s.bonus)).filter((o): o is ParchisOption => !!o);
  if (s.die === null) return [];
  if (s.face === 5) { const out = exitFor(s, seat); if (out) return [out]; }
  const all = [0, 1, 2, 3].map((i) => reach(s, seat, i, s.die!)).filter((o): o is ParchisOption => !!o);
  if (s.face === 6) {
    const wall = walls(s, seat), breaking = all.filter((o) => wall.includes(o.piece));
    if (breaking.length) return breaking;
  }
  return all;
}

export function parchisAllowed(s: ParchisState, seat: number, m: ParchisMove): boolean {
  if (s.phase !== 'play' || s.turn !== seat) return false;
  if (m.t === 'roll') return s.die === null && !s.bonus;
  return parchisOptions(s, seat).some((o) => o.piece === m.piece);
}

const done = (list: number[]) => list.every((p) => p === GOAL);
function pass(s: ParchisState) {
  s.turn = (s.turn + 1) % s.config.seats;
  s.die = null; s.face = null; s.bonus = 0; s.sixes = 0; s.last = null;
}
/** After a piece has moved or nothing could: throw again after a 6, or hand the die on. */
function after(s: ParchisState) {
  if (s.face === 6) { s.die = null; return; }
  pass(s);
}

export function moveParchis(prev: ParchisState, seat: number, m: ParchisMove, rng: Rng = Math.random): ParchisStep {
  if (!parchisAllowed(prev, seat, m)) throw new Error('Move not allowed');
  const s: ParchisState = { ...prev, pieces: prev.pieces.map((p) => [...p]), wins: [...prev.wins] };
  const events: ParchisEvent[] = [];
  if (m.t === 'roll') {
    const face = 1 + Math.floor(rng() * 6);
    events.push({ type: 'rolled', seat, face });
    s.face = face;
    s.sixes = face === 6 ? prev.sixes + 1 : 0;
    if (s.sixes === 3) {
      // Three 6s: the last piece that moved goes home, unless it is already safe in its lane.
      const p = s.last === null ? HOME : s.pieces[seat][s.last];
      const burnt = p >= 0 && p < LANE ? s.last : null;
      if (burnt !== null) s.pieces[seat][burnt] = HOME;
      events.push({ type: 'burnt', seat, piece: burnt });
      pass(s);
      return { state: s, events };
    }
    s.die = face === 6 && !s.pieces[seat].includes(HOME) ? 7 : face;
    if (!parchisOptions(s, seat).length) { events.push({ type: 'stuck', seat }); after(s); }
    return { state: s, events };
  }

  const option = parchisOptions(s, seat).find((o) => o.piece === m.piece)!;
  const bonusMove = s.bonus > 0;
  s.pieces[seat][option.piece] = option.to;
  s.last = option.piece;
  events.push({ type: 'moved', seat, piece: option.piece, from: option.from, to: option.to });
  let earned = 0;
  if (option.takes) {
    s.pieces[option.takes.seat][option.takes.piece] = HOME;
    events.push({ type: 'taken', seat: option.takes.seat, by: seat, piece: option.takes.piece });
    earned = TAKE_BONUS;
  }
  if (option.to === GOAL) { events.push({ type: 'goal', seat, piece: option.piece }); earned = GOAL_BONUS; }
  if (bonusMove) s.bonus = 0; else s.die = null;

  if (done(s.pieces[seat])) {
    s.winner = seat;
    s.wins[seat]++;
    s.die = null; s.bonus = 0;
    s.phase = s.wins[seat] >= s.config.wins ? 'over' : 'roundEnd';
    return { state: s, events };
  }
  if (earned) {
    s.bonus = earned;
    // The squares are lost when no piece can use them all.
    if (!parchisOptions(s, seat).length) { events.push({ type: 'lost', seat, bonus: earned }); s.bonus = 0; }
    else return { state: s, events };
  }
  after(s);
  return { state: s, events };
}

/** Pieces of other colours that could reach this square with one throw. */
function threats(s: ParchisState, seat: number, sq: number): number {
  if (isSafe(sq)) return 0;
  let n = 0;
  s.pieces.forEach((list, other) => {
    if (other === seat) return;
    const c = s.colours[other];
    for (const p of list) {
      if (p === HOME) { if (square(c, 0) === sq) n += 0.5; continue; }
      if (p >= LANE) continue;
      for (let k = 1; k <= 7; k++) if (p + k < LANE && square(c, p + k) === sq) { n += k === 7 ? 0.5 : 1; break; }
    }
  });
  return n;
}

/** The computer: throws, then weighs each move. Easy often plays at random, hard also fears what comes next. */
export function chooseParchis(s: ParchisState, level: Level, rng: Rng = Math.random): ParchisMove {
  const seat = s.turn, options = parchisOptions(s, seat);
  if (!options.length) return { t: 'roll' };
  if (level === 'easy' && rng() < 0.45) return { t: 'move', piece: options[Math.floor(rng() * options.length)].piece };
  const fear = level === 'hard' ? 26 : 12, colour = s.colours[seat];
  let best = options[0], top = -Infinity;
  for (const o of options) {
    let v = o.to / 6;
    if (o.takes) v += 110 + s.pieces[o.takes.seat][o.takes.piece] / 3;
    if (o.to === GOAL) v += 85;
    if (o.from === HOME) v += 60;
    if (o.from < LANE && o.to >= LANE) v += 50;
    if (o.to < LANE) {
      const sq = square(colour, o.to);
      if (isSafe(sq)) v += 18;
      v -= fear * threats(s, seat, sq);
      if (level === 'hard' && s.pieces[seat].some((p, i) => i !== o.piece && p === o.to)) v += 14;
    }
    if (o.from >= 0 && o.from < LANE) v += fear * threats(s, seat, square(colour, o.from)) * 0.8;
    v += (level === 'hard' ? 0.5 : 3) * rng();
    if (v > top) { top = v; best = o; }
  }
  return { t: 'move', piece: best.piece };
}

export const PARCHIS_TIME = { step: 120, roll: 650, take: 600 };
/** How long the last move takes to show, so the next one waits for it. */
export function parchisShown(events: ParchisEvent[]): number {
  let ms = 0;
  for (const e of events) {
    if (e.type === 'rolled') ms += PARCHIS_TIME.roll;
    if (e.type === 'moved') ms += Math.min(14, e.from === HOME ? 1 : e.to - e.from) * PARCHIS_TIME.step + 120;
    if (e.type === 'taken' || e.type === 'burnt' || e.type === 'lost') ms += PARCHIS_TIME.take;
  }
  return ms;
}
