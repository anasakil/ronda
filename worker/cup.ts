import type { Level } from '../src/game/ai';
import { shuffle, type Rng } from '../src/game/cards';
import { cleanName, FACES, type AnyConfig } from '../src/online/protocol';
import { CUP_MAX, type CupInfo, type CupMatch, type FromCup, type ToCup } from '../src/online/cup';

interface Player { token: string; name: string; face: number }
export interface CupState {
  code: string; config: AnyConfig; level: Level; status: 'lobby' | 'play' | 'over';
  host: string | null; players: Player[]; rounds: CupMatch[][]; champion: number | null;
}

/** Order in which players enter the board, so that the first ones only meet at the end and get the free passes. */
export function seedOrder(size: number): number[] {
  let order = [0];
  while (order.length < size) { const n = order.length * 2; order = order.flatMap((s) => [s, n - 1 - s]); }
  return order;
}

/** One tournament. Like Room: no network and no clock inside. */
export class CupRoom {
  constructor(public s: CupState, private send: (token: string, msg: FromCup) => void, private online: () => string[], private rng: Rng = Math.random) {}

  static create = (code: string, config: AnyConfig, level: Level): CupState => ({ code, config, level, status: 'lobby', host: null, players: [], rounds: [], champion: null });

  private info(token: string): CupInfo {
    const { s } = this, on = this.online();
    const lost = new Set(s.rounds.flat().flatMap((m) => (m.winner === null ? [] : m.p.filter((p) => p !== null && p !== m.winner))));
    return {
      code: s.code, config: s.config, level: s.level, status: s.status, me: s.players.findIndex((p) => p.token === token), rounds: s.rounds, champion: s.champion,
      players: s.players.map((p, i) => ({ name: p.name, face: p.face, here: on.includes(p.token), host: p.token === s.host, out: lost.has(i) })),
      visitors: on.filter((t) => !s.players.some((p) => p.token === t)).length,
    };
  }
  tell() { for (const token of this.online()) this.send(token, { t: 'cup', cup: this.info(token) }); }

  hello(token: string, rawName: string, rawFace: unknown, watch: boolean) {
    const { s } = this;
    const name = cleanName(rawName) || '?', face = Number.isInteger(rawFace) && (rawFace as number) >= 0 && (rawFace as number) < FACES ? (rawFace as number) : 0;
    const known = s.players.find((p) => p.token === token);
    if (known) Object.assign(known, { name, face });
    else if (!watch && s.status === 'lobby' && s.players.length < CUP_MAX) s.players.push({ token, name, face });
    if (s.players.some((p) => p.token === token)) s.host ??= token;
    this.tell();
  }

  message(token: string, msg: ToCup, who: { name: string; face: number }) {
    const { s } = this;
    if (msg.t === 'join' && s.status === 'lobby') return this.hello(token, who.name, who.face, false);
    if (msg.t === 'leave') {
      if (s.status === 'lobby') s.players = s.players.filter((p) => p.token !== token);
      if (s.host === token) s.host = s.players.find((p) => p.token !== token && this.online().includes(p.token))?.token ?? s.players.find((p) => p.token !== token)?.token ?? null;
      return this.tell();
    }
    if (token !== s.host) return;
    if (msg.t === 'start' && s.status === 'lobby') this.start();
    if (msg.t === 'again' && s.status === 'over') { Object.assign(s, { status: 'lobby', rounds: [], champion: null }); this.tell(); }
  }

  private start() {
    const { s } = this, on = this.online();
    const here = s.players.filter((p) => on.includes(p.token));
    if (here.length < 2) return;
    s.players = here;
    const n = here.length, order = shuffle(here.map((_, i) => i), this.rng);
    let size = 2;
    while (size < n) size *= 2;
    const seat = seedOrder(size).map((seed) => order[seed] ?? null);
    const match = (a: number | null, b: number | null): CupMatch => ({ table: null, p: [a, b], score: [0, 0], winner: null, bye: false });
    s.rounds = [Array.from({ length: size / 2 }, (_, i) => match(seat[i * 2], seat[i * 2 + 1]))];
    for (let k = size / 4; k >= 1; k /= 2) s.rounds.push(Array.from({ length: k }, () => match(null, null)));
    s.status = 'play';
    s.rounds[0].forEach((m, i) => { if (m.p[0] === null || m.p[1] === null) { m.bye = true; this.through(0, i, m.p[0] ?? m.p[1]!); } });
    this.tell();
  }
  private through(r: number, i: number, winner: number) {
    const { s } = this;
    s.rounds[r][i].winner = winner;
    if (r === s.rounds.length - 1) { s.champion = winner; s.status = 'over'; } else s.rounds[r + 1][i >> 1].p[i % 2] = winner;
  }

  /** Matches whose two players are known and that need a table. */
  waiting = () => this.s.rounds.flat().filter((m) => !m.table && m.winner === null && m.p[0] !== null && m.p[1] !== null);

  /** News from a table. The same news twice changes nothing. */
  result(table: string, score: [number, number], winner: 0 | 1 | null) {
    this.s.rounds.forEach((round, r) => round.forEach((m, i) => {
      if (m.table !== table || m.winner !== null) return;
      m.score = score;
      if (winner !== null) this.through(r, i, m.p[winner]!);
    }));
    this.tell();
  }
}
