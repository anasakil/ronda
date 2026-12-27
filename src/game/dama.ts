import type { Level } from './ai';
import type { Rng } from './cards';

/**
 * Moroccan dama: rules engine and computer player. 8 by 8, 12 caps each.
 * Men move and take forwards, the dame flies, taking is compulsory and the longest run comes first.
 * Seat 0 plays from the bottom (row 7) upwards. Pure functions.
 */
export interface DamaConfig {
  game: 'dama';
  seats: 2;
  /** Rounds to win. */
  wins: 1 | 2 | 3;
  /** Nobody is stopped from missing a capture, but the opponent may blow the cap away. */
  nfakh: boolean;
}
export type Side = 0 | 1;
export interface Cap { id: string; side: Side; dame: boolean }
export interface DamaRun { from: number; path: number[]; taken: number[] }
export interface DamaState {
  config: DamaConfig;
  phase: 'play' | 'roundEnd' | 'over';
  round: number;
  /** Who began this round. */
  first: Side;
  turn: Side;
  board: (Cap | null)[];
  /** Caps the player who has just moved should have taken with: they can be blown. */
  missed: string[];
  last: DamaRun | null;
  /** Moves in a row without a capture or a man moving. */
  quiet: number;
  /** Positions already seen since the last irreversible move. */
  seen: string[];
  wins: [number, number];
  /** Winner of the round. 'draw' counts for nobody. */
  winner: Side | 'draw' | null;
  /** Draws in a row. */
  draws: number;
}
export type DamaMove = { t: 'move'; from: number; path: number[] } | { t: 'blow'; id: string };

export const isDamaConfig = (c: object): c is DamaConfig => 'game' in c && c.game === 'dama';
export const isDama = (g: { config: object } | null | undefined): g is DamaState => !!g && isDamaConfig(g.config);
export const cleanDamaConfig = (b: Record<string, unknown>): DamaConfig => ({ game: 'dama', seats: 2, wins: b.wins === 1 || b.wins === 3 ? b.wins : 2, nfakh: b.nfakh !== false });

const DRAW_AFTER = 40;
export const other = (s: Side) => (1 - s) as Side;
const ROW = Array.from({ length: 64 }, (_, i) => i >> 3), COL = Array.from({ length: 64 }, (_, i) => i & 7);
/** RAYS[square][direction]: the squares met one after the other. Directions 0 and 1 go up, 2 and 3 down. */
const RAYS = Array.from({ length: 64 }, (_, i) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dr, dc]) => {
  const out: number[] = [];
  for (let r = ROW[i] + dr, c = COL[i] + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) out.push(r * 8 + c);
  return out;
}));
const ALL = [0, 1, 2, 3], AHEAD = [[0, 1], [2, 3]];
export const dark = (i: number) => (ROW[i] + COL[i]) % 2 === 1;
const lastRow = (i: number, side: Side) => ROW[i] === (side ? 7 : 0);

type Board = (Cap | null)[];
function setup(): Board {
  const n = [0, 0];
  return Array.from({ length: 64 }, (_, i) => {
    if (!dark(i) || (ROW[i] > 2 && ROW[i] < 5)) return null;
    const side: Side = ROW[i] > 4 ? 0 : 1;
    return { id: `${side ? 'b' : 'a'}${n[side]++}`, side, dame: false };
  });
}
const begin = (config: DamaConfig, wins: [number, number], round: number, first: Side, draws: number): DamaState => ({
  config, wins, round, first, draws, phase: 'play', turn: first, board: setup(), missed: [], last: null, quiet: 0, seen: [], winner: null,
});
export const newDama = (config: DamaConfig, rng: Rng = Math.random) => begin(config, [0, 0], 1, rng() < 0.5 ? 0 : 1, 0);
export function nextDamaRound(s: DamaState): DamaState {
  if (s.phase !== 'roundEnd') throw new Error('Round is not finished');
  return begin(s.config, s.wins, s.round + 1, other(s.first), s.winner === 'draw' ? s.draws + 1 : 0);
}

/** Every run of captures of the cap on `from`, each one played to its end. Taken caps stay on the board until then. */
function runsFrom(b: Board, from: number): DamaRun[] {
  const cap = b[from]!, out: DamaRun[] = [];
  const go = (at: number, path: number[], taken: number[]) => {
    let further = false;
    for (const d of cap.dame ? ALL : AHEAD[cap.side]) {
      const ray = RAYS[at][d];
      let k = 0;
      if (cap.dame) while (k < ray.length && (!b[ray[k]] || ray[k] === from)) k++;
      const prey = ray[k];
      if (prey === undefined || !b[prey] || b[prey]!.side === cap.side || taken.includes(prey)) continue;
      for (let j = k + 1; j < ray.length && (!b[ray[j]] || ray[j] === from); j++) {
        further = true;
        go(ray[j], [...path, ray[j]], [...taken, prey]);
        if (!cap.dame) break;
      }
    }
    if (!further && taken.length) out.push({ from, path, taken });
  };
  go(from, [], []);
  return out;
}
function runsOf(b: Board, side: Side): DamaRun[] {
  const out: DamaRun[] = [];
  for (let i = 0; i < 64; i++) if (b[i]?.side === side) out.push(...runsFrom(b, i));
  return out;
}
function stepsOf(b: Board, side: Side): DamaRun[] {
  const out: DamaRun[] = [];
  for (let i = 0; i < 64; i++) {
    const cap = b[i];
    if (cap?.side !== side) continue;
    for (const d of cap.dame ? ALL : AHEAD[side]) for (const to of RAYS[i][d]) {
      if (b[to]) break;
      out.push({ from: i, path: [to], taken: [] });
      if (!cap.dame) break;
    }
  }
  return out;
}
const longest = (runs: DamaRun[]) => runs.reduce((n, r) => Math.max(n, r.taken.length), 0);
/** What the rules ask for: the longest captures, or any step when there is nothing to take. */
export function dueMoves(b: Board, side: Side): DamaRun[] {
  const runs = runsOf(b, side), best = longest(runs);
  return best ? runs.filter((r) => r.taken.length === best) : stepsOf(b, side);
}
/** What the player is able to do. With nfakh that includes forgetting a capture, or stopping halfway. */
export function damaMoves(s: DamaState): DamaRun[] {
  if (s.phase !== 'play') return [];
  if (!s.config.nfakh) return dueMoves(s.board, s.turn);
  const all = new Map<string, DamaRun>();
  for (const r of runsOf(s.board, s.turn)) for (let n = 1; n <= r.path.length; n++) {
    const part = { from: r.from, path: r.path.slice(0, n), taken: r.taken.slice(0, n) };
    all.set(`${part.from}:${part.path}`, part);
  }
  return [...all.values(), ...stepsOf(s.board, s.turn)];
}

function shift(b: Board, r: DamaRun): Board {
  const next = [...b], cap = next[r.from]!, to = r.path.at(-1)!;
  next[r.from] = null;
  for (const i of r.taken) next[i] = null;
  next[to] = !cap.dame && lastRow(to, cap.side) ? { ...cap, dame: true } : cap;
  return next;
}
const keyOf = (b: Board, turn: Side) => turn + b.map((c) => (c ? (c.dame ? 'AB' : 'ab')[c.side] : '.')).join('');
const canMove = (b: Board, side: Side) => stepsOf(b, side).length > 0 || runsOf(b, side).length > 0;

function finish(s: DamaState, winner: Side | 'draw'): DamaState {
  if (winner === 'draw') return { ...s, phase: 'roundEnd', winner };
  const wins: [number, number] = [...s.wins];
  wins[winner]++;
  return { ...s, wins, winner, phase: wins[winner] >= s.config.wins ? 'over' : 'roundEnd' };
}

/** The new state, or null when the move is not allowed. The capture list comes from the rules, never from the player. */
export function moveDama(s: DamaState, m: DamaMove): DamaState | null {
  if (s.phase !== 'play') return null;
  if (m.t === 'blow') {
    const at = s.missed.includes(m.id) ? s.board.findIndex((c) => c?.id === m.id) : -1;
    if (at < 0) return null;
    const board = [...s.board];
    board[at] = null;
    const next: DamaState = { ...s, board, missed: [], last: null, quiet: 0, seen: [] };
    if (!board.some((c) => c && c.side !== s.turn)) return finish(next, s.turn);
    return canMove(board, s.turn) ? next : finish(next, other(s.turn));
  }
  if (!Array.isArray(m.path)) return null;
  const run = damaMoves(s).find((r) => r.from === m.from && r.path.length === m.path.length && r.path.every((p, i) => p === m.path[i]));
  if (!run) return null;
  const due = s.config.nfakh ? runsOf(s.board, s.turn) : [], best = longest(due);
  const missed = run.taken.length < best ? [...new Set(due.filter((r) => r.taken.length === best).map((r) => s.board[r.from]!.id))].sort() : [];
  const man = !s.board[run.from]!.dame;
  const board = shift(s.board, run), turn = other(s.turn);
  const calm = !man && !run.taken.length;
  const seen = calm ? [...s.seen, keyOf(board, turn)] : [keyOf(board, turn)];
  const next: DamaState = { ...s, board, turn, missed, last: run, quiet: calm ? s.quiet + 1 : 0, seen };
  if (!canMove(board, turn)) return finish(next, s.turn);
  if (next.quiet >= DRAW_AFTER || seen.filter((k) => k === seen.at(-1)).length >= 3) return finish(next, 'draw');
  return next;
}
export const material = (b: Board, side: Side) => b.reduce((n, c) => n + (c?.side === side ? (c.dame ? 3 : 1) : 0), 0);

/** In a tournament somebody has to go through: after a draw, more caps on the board wins, then the one who played second. */
export function settleDama(s: DamaState): DamaState {
  if (s.winner !== 'draw') return s;
  const d = material(s.board, 0) - material(s.board, 1);
  return finish({ ...s, phase: 'play' }, d > 0 ? 0 : d < 0 ? 1 : other(s.first));
}

/* ---------- Computer player ---------- */
function score(b: Board, side: Side): number {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const c = b[i];
    if (!c) continue;
    const r = c.side ? ROW[i] : 7 - ROW[i], centre = COL[i] > 1 && COL[i] < 6 ? 3 : 0;
    const w = c.dame ? 320 + centre : 100 + r * 3 + centre + (r === 0 ? 9 : 0);
    v += c.side === side ? w : -w;
  }
  return v;
}
/** `budget` is the number of positions to look at, so it costs the same on a slow phone or a free server. */
export function chooseDama(s: DamaState, level: Level, rng: Rng = Math.random, budget = 5000): DamaMove {
  if (s.missed.length && (level !== 'easy' || rng() < 0.4)) {
    const caps = s.missed.map((id) => s.board.find((c) => c?.id === id)!);
    return { t: 'blow', id: (caps.find((c) => c.dame) ?? caps[0]).id };
  }
  const play = (r: DamaRun): DamaMove => ({ t: 'move', from: r.from, path: r.path });
  const any = (l: DamaRun[]) => play(l[Math.floor(rng() * l.length)]);
  const due = dueMoves(s.board, s.turn);
  if (level === 'easy' && s.config.nfakh && due[0].taken.length && rng() < 0.12) return any(damaMoves(s));
  if (due.length === 1) return play(due[0]);
  if (level === 'easy' && rng() < 0.3) return any(due);

  let left = level === 'easy' ? 150 : level === 'normal' ? budget / 4 : budget;
  const search = (b: Board, side: Side, depth: number, a: number, z: number): number => {
    left--;
    const moves = dueMoves(b, side);
    if (!moves.length) return -20000 - depth;
    // Never stop in the middle of an exchange.
    if ((depth <= 0 && !moves[0].taken.length) || depth < -8) return score(b, side);
    for (const m of moves) {
      const v = -search(shift(b, m), other(side), depth - 1, -z, -a);
      if (v > a) a = v;
      if (a >= z || left < 0) break;
    }
    return a;
  };
  let order = due.map((m) => ({ m, v: rng() }));
  for (let depth = 1; depth < 12 && left > 0; depth++) {
    const round: typeof order = [];
    let a = -1e9;
    for (const { m } of order) {
      const next = shift(s.board, m), v = -search(next, other(s.turn), depth - 1, -1e9, -a + 12) - (s.seen.includes(keyOf(next, other(s.turn))) ? 40 : 0);
      if (left < 0 && round.length) break;
      round.push({ m, v });
      a = Math.max(a, v);
    }
    if (left < 0 && round.length < order.length) { if (round[0].v < -5000) order = round.sort((x, y) => y.v - x.v); break; }
    order = round.sort((x, y) => y.v - x.v);
    if (Math.abs(order[0].v) > 15000) break;
  }
  const spread = level === 'hard' ? 4 : level === 'normal' ? 12 : 40;
  return play(order.filter((o) => o.v >= order[0].v - spread)[Math.floor(rng() * order.filter((o) => o.v >= order[0].v - spread).length)].m);
}

/** Times in ms, shared by the browser and the server. `blow` and `run` leave the announcement on screen before the next move. */
export const DAMA_TIME = { step: 290, start: 750, blow: 700, run: 700 };
export const damaShown = (s: DamaState) => (s.last ? s.last.path.length * DAMA_TIME.step + (s.last.taken.length > 2 ? DAMA_TIME.run : 60) : DAMA_TIME.blow);

/** The same match seen from the other side of the board. */
export function flipDama(s: DamaState): DamaState {
  const side = (x: Side) => other(x);
  return {
    ...s, first: side(s.first), turn: side(s.turn), board: s.board.map((_, i) => { const c = s.board[63 - i]; return c && { ...c, side: side(c.side) }; }),
    last: s.last && { from: 63 - s.last.from, path: s.last.path.map((p) => 63 - p), taken: s.last.taken.map((p) => 63 - p) },
    seen: [], wins: [s.wins[1], s.wins[0]], winner: s.winner === null || s.winner === 'draw' ? s.winner : side(s.winner),
  };
}
export const flipMove = (m: DamaMove): DamaMove => (m.t === 'blow' ? m : { t: 'move', from: 63 - m.from, path: Array.isArray(m.path) ? m.path.map((p) => 63 - p) : [] });
