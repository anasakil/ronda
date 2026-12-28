import type { Level } from './ai';
import type { Rng } from './cards';

/**
 * Spanish parchís: rules engine and computer player. One die or two, four pieces each, 68 squares around the board.
 * A 5 brings a piece out, a 6 plays again (7 once every piece is out), three 6s in a row send the last piece home.
 * With two dice each one is played on its own: a 5 or a sum of 5 brings a piece out, and a double plays again.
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
  /** One die or two. Missing in tables opened before there was a choice. */
  dice?: 1 | 2;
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
  /** The numbers still to play, a 6 already counted as 7 when it must be. Empty: the dice have to be thrown. */
  dice: number[];
  /** What the last throw showed, or null before the first one of a turn. */
  faces: number[] | null;
  /** Squares won by taking a piece (20) or reaching the goal (10), still to be played. */
  bonus: number;
  /** Throws in a row that play again (a 6, or a double with two dice) in this turn. */
  again: number;
  /** The piece that moved last in this turn: it goes home on a third 6. */
  last: number | null;
  wins: number[];
  winner: number | null;
}
/** `die`: which of the numbers still to play, or -1 to use both for a sum of 5. Leave it out to play the bonus, or the only number. */
export type ParchisMove = { t: 'roll' } | { t: 'move'; piece: number; die?: number };
export type ParchisEvent =
  | { type: 'rolled'; seat: number; faces: number[] }
  | { type: 'moved'; seat: number; piece: number; from: number; to: number }
  | { type: 'taken'; seat: number; by: number; piece: number }
  | { type: 'goal'; seat: number; piece: number }
  | { type: 'burnt'; seat: number; piece: number | null }
  | { type: 'stuck'; seat: number }
  | { type: 'lost'; seat: number; bonus: number };
export interface ParchisStep { state: ParchisState; events: ParchisEvent[] }
/** A possible move: which piece, with which number (-1 for a sum, null for the bonus), from where to where, and whether it takes a piece. */
export interface ParchisOption { piece: number; die: number | null; from: number; to: number; takes: { seat: number; piece: number } | null }

export const HOME = -1, LANE = 64, GOAL = 71, TRACK = 68, ARM = 17;
export const TAKE_BONUS = 20, GOAL_BONUS = 10;

export const isParchisConfig = (c: object): c is ParchisConfig => 'game' in c && c.game === 'parchis';
export const isParchis = (g: { config: object } | null | undefined): g is ParchisState => !!g && isParchisConfig(g.config);
export const cleanParchisConfig = (b: Record<string, unknown>): ParchisConfig => ({
  game: 'parchis', seats: b.seats === 3 || b.seats === 4 ? b.seats : 2, wins: b.wins === 2 || b.wins === 3 ? b.wins : 1, dice: b.dice === 2 ? 2 : 1,
});
export const diceOf = (c: ParchisConfig) => c.dice ?? 1;
/** The number printed on a square, as on a real board: yellow comes out on 5 and goes up its lane after 68. */
export const squareNumber = (sq: number) => ((sq - 8 + TRACK) % TRACK) || TRACK;

/** Two players sit face to face; three or four go round. */
export const coloursFor = (seats: number) => (seats === 2 ? [0, 2] : seats === 3 ? [0, 1, 2] : [0, 1, 2, 3]);
/** The square of the board, 0 to 67, of a piece of this colour that has gone `p` squares. */
export const square = (colour: number, p: number) => (ARM * colour + 13 + p) % TRACK;
/** Three safe squares on each arm: the end of the lane, an exit, and the one in between. */
export const isSafe = (sq: number) => [3, 8, 13].includes(sq % ARM);

const begin = (config: ParchisConfig, wins: number[], round: number, first: number): ParchisState => ({
  config, phase: 'play', round, first, turn: first, colours: coloursFor(config.seats),
  pieces: Array.from({ length: config.seats }, () => [HOME, HOME, HOME, HOME]), dice: [], faces: null, bonus: 0, again: 0, last: null, wins, winner: null,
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
function reach(s: ParchisState, seat: number, piece: number, n: number, die: number | null): ParchisOption | null {
  const from = s.pieces[seat][piece], colour = s.colours[seat];
  if (from === HOME || from === GOAL) return null;
  const to = from + n;
  if (to > GOAL) return null;
  for (let q = from + 1; q <= to; q++) {
    if (q === GOAL) break;
    // A wall stops everyone, its own colour too, and nothing may stand on it.
    if (q < LANE ? on(s, square(colour, q)).length >= 2 : inLane(s, seat, q) >= 2) return null;
  }
  if (to >= LANE) return { piece, die, from, to, takes: null };
  const sq = square(colour, to), there = on(s, sq), foe = there.find((x) => x.seat !== seat);
  // One piece of another colour is taken, except on a safe square, where both may stay.
  return { piece, die, from, to, takes: foe && !isSafe(sq) ? foe : null };
}

/** Bringing a piece out: its exit square must not hold a wall of its own colour. A wall with another colour in it is broken by taking. */
function exitFor(s: ParchisState, seat: number, die: number): ParchisOption | null {
  const piece = s.pieces[seat].indexOf(HOME);
  if (piece < 0) return null;
  const there = on(s, square(s.colours[seat], 0));
  if (there.length < 2) return { piece, die, from: HOME, to: 0, takes: null };
  const foes = there.filter((x) => x.seat !== seat);
  return foes.length ? { piece, die, from: HOME, to: 0, takes: foes.at(-1)! } : null;
}

/** Walls of this seat on the track: pairs of its pieces on one square. */
function walls(s: ParchisState, seat: number): number[] {
  const list = s.pieces[seat], out: number[] = [];
  list.forEach((p, i) => { if (p >= 0 && p < LANE && list.some((q, j) => j !== i && q === p)) out.push(i); });
  return out;
}

/** Whether the last throw plays again: a 6 with one die, a double with two. */
export const playsAgain = (s: ParchisState) => !!s.faces && (s.faces.length === 1 ? s.faces[0] === 6 : s.faces[0] === s.faces[1]);

/** Every move the seat may make now. A 5 must bring a piece out, and a throw that plays again must break a wall, when they can. */
export function parchisOptions(s: ParchisState, seat = s.turn): ParchisOption[] {
  if (s.phase !== 'play' || seat !== s.turn) return [];
  const each = (n: number, die: number | null) => [0, 1, 2, 3].map((i) => reach(s, seat, i, n, die)).filter((o): o is ParchisOption => !!o);
  if (s.bonus) return each(s.bonus, null);
  if (!s.dice.length) return [];
  // A 5 on a die, or both dice adding up to 5, must bring a piece out.
  const exits = s.dice.flatMap((n, i) => (n === 5 ? [exitFor(s, seat, i)] : []));
  if (s.dice.length === 2 && s.dice[0] + s.dice[1] === 5) exits.push(exitFor(s, seat, -1));
  const out = exits.filter((o): o is ParchisOption => !!o);
  if (out.length) return out;
  const all = s.dice.flatMap((n, i) => each(n, i));
  if (playsAgain(s)) {
    const wall = walls(s, seat), breaking = all.filter((o) => wall.includes(o.piece));
    if (breaking.length) return breaking;
  }
  return all;
}
/** The option a move asks for: with a bonus or without a die, the first one for that piece. */
function pick(s: ParchisState, seat: number, m: Extract<ParchisMove, { t: 'move' }>): ParchisOption | undefined {
  const mine = parchisOptions(s, seat).filter((o) => o.piece === m.piece);
  return s.bonus || m.die === undefined ? mine[0] : mine.find((o) => o.die === m.die);
}

export function parchisAllowed(s: ParchisState, seat: number, m: ParchisMove): boolean {
  if (s.phase !== 'play' || s.turn !== seat) return false;
  if (m.t === 'roll') return !s.dice.length && !s.bonus;
  return !!pick(s, seat, m);
}

const done = (list: number[]) => list.every((p) => p === GOAL);
function pass(s: ParchisState) {
  s.turn = (s.turn + 1) % s.config.seats;
  s.dice = []; s.faces = null; s.bonus = 0; s.again = 0; s.last = null;
}
/** Once nothing is left to play, or nothing can be: throw again after a 6 or a double, or hand the dice on. */
function after(s: ParchisState) {
  if (s.bonus || (s.dice.length && parchisOptions(s).length)) return;
  s.dice = [];
  if (!playsAgain(s)) pass(s);
}

export function moveParchis(prev: ParchisState, seat: number, m: ParchisMove, rng: Rng = Math.random): ParchisStep {
  if (!parchisAllowed(prev, seat, m)) throw new Error('Move not allowed');
  const s: ParchisState = { ...prev, pieces: prev.pieces.map((p) => [...p]), wins: [...prev.wins] };
  const events: ParchisEvent[] = [];
  if (m.t === 'roll') {
    const faces = Array.from({ length: diceOf(s.config) }, () => 1 + Math.floor(rng() * 6));
    events.push({ type: 'rolled', seat, faces });
    s.faces = faces;
    s.again = playsAgain(s) ? prev.again + 1 : 0;
    if (s.again === 3) {
      // Three times in a row: the last piece that moved goes home, unless it is already safe in its lane.
      const p = s.last === null ? HOME : s.pieces[seat][s.last];
      const burnt = p >= 0 && p < LANE ? s.last : null;
      if (burnt !== null) s.pieces[seat][burnt] = HOME;
      events.push({ type: 'burnt', seat, piece: burnt });
      pass(s);
      return { state: s, events };
    }
    const allOut = !s.pieces[seat].includes(HOME);
    s.dice = faces.map((f) => (f === 6 && allOut ? 7 : f));
    if (!parchisOptions(s, seat).length) { events.push({ type: 'stuck', seat }); after(s); }
    return { state: s, events };
  }

  const option = pick(s, seat, m)!;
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
  if (bonusMove) s.bonus = 0; else s.dice = option.die === -1 ? [] : s.dice.filter((_, i) => i !== option.die);

  if (done(s.pieces[seat])) {
    s.winner = seat;
    s.wins[seat]++;
    s.dice = []; s.bonus = 0;
    s.phase = s.wins[seat] >= s.config.wins ? 'over' : 'roundEnd';
    return { state: s, events };
  }
  if (earned) {
    s.bonus = earned;
    // The squares are lost when no piece can use them all.
    if (!parchisOptions(s, seat).length) { events.push({ type: 'lost', seat, bonus: earned }); s.bonus = 0; }
  }
  // What is left of the throw is lost when no piece can use it.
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
  const as = (o: ParchisOption): ParchisMove => (o.die === null ? { t: 'move', piece: o.piece } : { t: 'move', piece: o.piece, die: o.die });
  if (level === 'easy' && rng() < 0.45) return as(options[Math.floor(rng() * options.length)]);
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
  return as(best);
}

export const PARCHIS_TIME = { step: 120, roll: 650, take: 600 };
/** How long the last move takes to show, so the next one waits for it. */
export function parchisShown(events: ParchisEvent[]): number {
  let ms = 0;
  for (const e of events) {
    if (e.type === 'rolled') ms += PARCHIS_TIME.roll + (e.faces.length - 1) * 120;
    if (e.type === 'moved') ms += Math.min(14, e.from === HOME ? 1 : e.to - e.from) * PARCHIS_TIME.step + 120;
    if (e.type === 'taken' || e.type === 'burnt' || e.type === 'lost') ms += PARCHIS_TIME.take;
  }
  return ms;
}
