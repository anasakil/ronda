import type { Level } from '../src/game/ai';
import { shuffle, type Rng } from '../src/game/cards';
import { cleanName, FACES, type AnyConfig } from '../src/online/protocol';
import { botola, CUP_MAX, playoff, standings, type CupKind, type CupInfo, type CupMatch, type FromCup, type ToCup } from '../src/online/cup';

interface Player { token: string; name: string; face: number }
export interface CupState {
  code: string; kind?: CupKind; config: AnyConfig; level: Level; status: 'lobby' | 'play' | 'over';
  host: string | null; players: Player[]; rounds: CupMatch[][]; champion: number | null;
}

/** One tournament. Like Room: no network and no clock inside. */
export class CupRoom {
  constructor(public s: CupState, private send: (token: string, msg: FromCup) => void, private online: () => string[], private rng: Rng = Math.random) {}

  static create = (code: string, config: AnyConfig, level: Level, kind: CupKind = 'playoff'): CupState => ({ code, kind, config, level, status: 'lobby', host: null, players: [], rounds: [], champion: null });

  private info(token: string): CupInfo {
    const { s } = this, on = this.online();
    const lost = new Set(s.rounds.flat().flatMap((m) => (m.winner === null ? [] : m.p.filter((p) => p !== null && p !== m.winner))));
    return {
      code: s.code, kind: s.kind ?? 'playoff', config: s.config, level: s.level, status: s.status, me: s.players.findIndex((p) => p.token === token), rounds: s.rounds, champion: s.champion,
      players: s.players.map((p, i) => ({ name: p.name, face: p.face, here: on.includes(p.token), host: p.token === s.host, out: s.kind !== 'botola' && lost.has(i) })),
      visitors: on.filter((t) => !s.players.some((p) => p.token === t)).length,
    };
  }
  tell() { for (const token of this.online()) this.send(token, { t: 'cup', cup: this.info(token) }); }

  hello(token: string, rawName: string, rawFace: unknown, watch: boolean) {
    const { s } = this;
    const name = cleanName(rawName) || '?', face = Number.isInteger(rawFace) && (rawFace as number) >= 0 && (rawFace as number) < FACES ? (rawFace as number) : 0;
    const known = s.players.find((p) => p.token === token);
    if (known) Object.assign(known, { name, face });
    else if (!watch && s.status === 'lobby' && s.players.length < CUP_MAX[s.kind ?? 'playoff']) s.players.push({ token, name, face });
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
    const order = shuffle(here.map((_, i) => i), this.rng);
    s.status = 'play';
    s.rounds = s.kind === 'botola' ? botola(order) : playoff(order);
    if (s.kind !== 'botola') s.rounds[0].forEach((m, i) => this.pass(0, i));
    this.tell();
  }
  /** A player without an opponent goes to the next round at once. */
  private pass(r: number, i: number) {
    const m = this.s.rounds[r][i], alone = m.p[0] ?? m.p[1];
    if (m.bye && alone !== null) this.through(r, i, alone);
  }
  private through(r: number, i: number, winner: number) {
    const { s } = this;
    s.rounds[r][i].winner = winner;
    if (s.kind === 'botola') {
      if (s.rounds.flat().every((m) => m.winner !== null)) { s.champion = standings(s.rounds, s.players.length)[0].player; s.status = 'over'; }
    } else if (r === s.rounds.length - 1) { s.champion = winner; s.status = 'over'; } else {
      s.rounds[r + 1][i >> 1].p[i % 2] = winner;
      this.pass(r + 1, i >> 1);
    }
  }

  /** Matches whose two players are known and free, and that need a table. */
  waiting(): CupMatch[] {
    const all = this.s.rounds.flat(), busy = new Set(all.filter((m) => m.table && m.winner === null).flatMap((m) => m.p));
    return all.filter((m) => !m.table && !m.bye && m.winner === null && m.p.every((p) => p !== null && !busy.has(p)) && (m.p.forEach((p) => busy.add(p)), true));
  }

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
