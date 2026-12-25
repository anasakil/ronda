import { chooseCard, type Level } from '../src/game/ai';
import type { Rng } from '../src/game/cards';
import { afterPlay, dealTime, gatherTime, toCalls } from '../src/game/calls';
import { deal, newGame, nextRound, pickup, play, type GameState } from '../src/game/engine';
import { allowed, chooseHez, dealHez, hezDealTime, hezShown, isHez, isHezConfig, moveHez, newHez, nextHezRound, type HezEvent, type HezMove, type HezState } from '../src/game/hez';
import { afterKant, dealKant, isKant, isKantConfig, KANT_TIME, kantDealTime, kantDue, moveKant, newKant, nextKantRound, planKant, stepKant, wasSwept, type Autos, type KantMove, type KantPlan, type KantState } from '../src/game/kant';
import { kantFrom } from '../src/online/kantView';
import { hezEventsFrom, hezFrom } from '../src/online/hezView';
import { cleanName, FACES, PHRASES, type AnyConfig, type AnyGame, type TableInfo, type ToClient, type ToServer } from '../src/online/protocol';
import { eventsFrom, viewFrom } from '../src/online/view';

export const LIMIT = { turn: 25_000, away: 5_000, bot: 750, next: 20_000, empty: 30 * 60_000, idle: 3 * 3600_000 };

interface Chair { token: string | null; name: string; face: number }
export interface RoomState {
  code: string;
  config: AnyConfig;
  level: Level;
  host: string | null;
  chairs: Chair[];
  game: AnyGame | null;
  /** Kant Copy: what the computer players are about to do. */
  plan?: KantPlan;
  ready: number[];
  /** The next thing the server does by itself. */
  due: { at: number; what: 'deal' | 'move' | 'next' | 'close' } | null;
}

/**
 * One table. It holds the only full copy of the match and checks every move.
 * No network or clock inside: the caller passes the time and delivers the messages.
 */
export class Room {
  private limit: number | null = null;
  constructor(
    public s: RoomState,
    private send: (token: string, msg: ToClient) => void,
    private online: (token: string) => boolean,
    private rng: Rng = Math.random,
  ) {}

  static create(code: string, config: AnyConfig, level: Level, now: number): RoomState {
    return {
      code, config, level, host: null, game: null, ready: [],
      chairs: Array.from({ length: config.seats }, () => ({ token: null, name: '', face: 0 })),
      due: { at: now + LIMIT.empty, what: 'close' },
    };
  }

  private at = (token: string) => this.s.chairs.findIndex((c) => c.token === token);
  private present = (i: number) => { const { token } = this.s.chairs[i]; return token !== null && this.online(token); };
  private look = (seat: number) => { const g = this.s.game!; return isKant(g) ? kantFrom(g, seat) : isHez(g) ? hezFrom(g, seat) : viewFrom(g, seat); };
  private anyone = () => this.s.chairs.some((_, i) => this.present(i));

  private info(seat: number): TableInfo {
    const n = this.s.chairs.length;
    return {
      code: this.s.code, config: this.s.config, level: this.s.level, status: this.s.game ? 'play' : 'lobby',
      chairs: this.s.chairs.map((_, i) => {
        const at = (seat + i) % n, c = this.s.chairs[at];
        return { at, face: c.token ? c.face : at, name: c.name, human: c.token !== null, connected: this.present(at), host: c.token !== null && c.token === this.s.host };
      }),
    };
  }
  private each(make: (seat: number) => ToClient) {
    this.s.chairs.forEach((c, i) => { if (c.token && this.online(c.token)) this.send(c.token, make(i)); });
  }
  private tellTable() { this.each((i) => ({ t: 'table', table: this.info(i) })); }
  private sync(token: string, now: number) {
    const seat = this.at(token);
    const { game, due } = this.s;
    const timed = game?.phase === 'play' && !isKant(game) && due?.what === 'move' && this.present(game.turn);
    this.send(token, { t: 'sync', table: this.info(seat), game: game && this.look(seat), limit: timed ? Math.max(0, due!.at - now) : null });
  }

  /** Returns false when the socket should be closed. */
  hello(token: string, rawName: string, rawFace: unknown, now: number): boolean {
    let seat = this.at(token);
    if (seat < 0) {
      seat = this.s.chairs.findIndex((c) => c.token === null);
      if (seat < 0) { this.send(token, { t: 'error', code: 'full' }); return false; }
      this.s.chairs[seat].token = token;
    }
    this.s.chairs[seat].name = cleanName(rawName) || this.s.chairs[seat].name || '?';
    this.s.chairs[seat].face = Number.isInteger(rawFace) && (rawFace as number) >= 0 && (rawFace as number) < FACES ? (rawFace as number) : seat;
    this.s.host ??= token;
    if (!this.s.game) this.s.due = { at: now + LIMIT.idle, what: 'close' };
    else if (this.s.due?.what === 'close' || isKant(this.s.game) || this.s.game.turn === seat) this.schedule(now, 600);
    this.sync(token, now);
    this.tellTable();
    return true;
  }

  gone(token: string, now: number) {
    if (this.at(token) < 0) return;
    if (!this.anyone()) this.s.due = { at: now + LIMIT.empty, what: 'close' };
    else if (this.s.game?.phase === 'play' && (isKant(this.s.game) || this.s.game.turn === this.at(token))) this.schedule(now, 0);
    this.tellTable();
  }

  message(token: string, msg: ToServer, now: number) {
    const seat = this.at(token);
    if (seat < 0) return;
    const { s } = this;
    switch (msg.t) {
      case 'sit': {
        const to = s.chairs[msg.at];
        if (s.game || !to || to.token !== null) return;
        s.chairs[msg.at] = s.chairs[seat];
        s.chairs[seat] = { token: null, name: '', face: 0 };
        return this.tellTable();
      }
      case 'start': {
        if (token !== s.host || (s.game && s.game.phase !== 'over')) return;
        s.game = isKantConfig(s.config) ? newKant(s.config, this.rng) : isHezConfig(s.config) ? newHez(s.config, this.rng) : newGame(s.config, this.rng);
        this.tellTable();
        return this.newRound(now);
      }
      case 'kant': {
        if (!isKant(s.game) || !msg.move || msg.move.t === 'sweep') return;
        // Too late or not possible: show the player the real table again.
        if (!this.playKant(seat, msg.move, now)) this.sync(token, now);
        return;
      }
      case 'draw':
      case 'play': {
        if (isHez(s.game)) {
          const m: HezMove = msg.t === 'draw' ? { t: 'draw' } : { t: 'play', id: msg.id, suit: msg.suit };
          if (s.game.turn !== seat || !allowed(s.game, m)) return this.sync(token, now);
          return this.moveHez(m, now);
        }
        if (msg.t === 'draw' || isKant(s.game)) return;
        if (s.game?.phase !== 'play' || s.game.turn !== seat || !s.game.hands[seat].some((c) => c.id === msg.id)) return this.sync(token, now);
        return this.move(msg.id, now);
      }
      case 'ready': {
        if (s.game?.phase !== 'roundEnd') return;
        if (!s.ready.includes(seat)) s.ready.push(seat);
        if (s.chairs.every((_, i) => !this.present(i) || s.ready.includes(i))) this.next(now);
        return;
      }
      case 'say':
        if (PHRASES.includes(msg.phrase)) this.each((i) => ({ t: 'say', seat: (seat - i + s.chairs.length) % s.chairs.length, phrase: msg.phrase }));
        return;
      case 'leave': {
        s.chairs[seat] = { token: null, name: '', face: 0 };
        if (s.host === token) s.host = (s.chairs.find((c) => c.token && this.online(c.token)) ?? s.chairs.find((c) => c.token))?.token ?? null;
        if (!this.anyone()) s.due = { at: now + LIMIT.empty, what: 'close' };
        else if (s.game?.phase === 'play' && (isKant(s.game) || s.game.turn === seat)) this.schedule(now, 0);
        return this.tellTable();
      }
    }
  }

  /** Runs what is due. Returns false when the table is finished and can be deleted. */
  tick(now: number): boolean {
    const { due, game } = this.s;
    if (!due || due.at > now + 5) return true;
    if (due.what === 'close') return false;
    if (isKant(game)) {
      if (due.what === 'deal' && game.phase === 'deal') {
        const state = this.s.game = dealKant(game);
        this.s.plan = planKant(now + kantDealTime, this.autos(), this.rng);
        this.schedule(now, 0);
        this.each((i) => ({ t: 'kant', seat: 0, move: null, game: kantFrom(state, i) }));
      }
      if (due.what === 'move' && game.phase === 'play') {
        const step = stepKant(game, this.s.plan!, now, this.autos(), this.rng);
        if (step) this.s.plan = step.plan;
        if (!step?.move || !this.playKant(step.seat, step.move, now)) this.schedule(now, 0);
      }
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
    if (isHez(game)) {
      if (due.what === 'deal' && game.phase === 'deal') this.showHez(dealHez(game), 0, null, [], now);
      if (due.what === 'move' && game.phase === 'play') this.moveHez(chooseHez(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng), now);
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
    if (due.what === 'deal' && game?.phase === 'deal') this.dealNow(now);
    if (due.what === 'move' && game?.phase === 'play') this.move(chooseCard(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng), now);
    if (due.what === 'next' && game?.phase === 'roundEnd') this.next(now);
    return true;
  }

  private next(now: number) {
    const g = this.s.game!;
    this.s.game = isKant(g) ? nextKantRound(g, this.rng) : isHez(g) ? nextHezRound(g, this.rng) : nextRound(g, this.rng);
    this.newRound(now);
  }
  private newRound(now: number) {
    this.s.ready = [];
    this.schedule(now, 900);
    this.each((i) => ({ t: 'round', game: this.look(i) }));
  }
  private dealNow(now: number) {
    const { state, events } = deal(this.s.game as GameState);
    this.s.game = state;
    this.schedule(now, dealTime(state.hands.flat().length, events.length > 0));
    this.each((i) => ({ t: 'deal', game: viewFrom(state, i), events: eventsFrom(events, i, state.config.seats), limit: this.limit }));
  }
  private autos = (): Autos => this.s.chairs.map((_, i) => (this.present(i) ? null : this.s.level));
  private playKant(seat: number, m: KantMove, now: number): boolean {
    const before = this.s.game as KantState, state = moveKant(before, seat, m, this.rng);
    if (!state) return false;
    this.s.game = state;
    this.s.plan = afterKant(this.s.plan!, state, seat, m, now, this.autos(), wasSwept(before, state, m), this.rng);
    this.schedule(now, KANT_TIME.shown);
    this.each((i) => ({ t: 'kant', seat: (seat - i + 4) % 4, move: m, game: kantFrom(state, i) }));
    return true;
  }
  private moveHez(m: HezMove, now: number) {
    const before = this.s.game as HezState;
    const { state, events } = moveHez(before, m, this.rng);
    this.showHez(state, before.turn, m, events, now);
  }
  private showHez(state: HezState, seat: number, move: HezMove | null, events: HezEvent[], now: number) {
    const n = state.config.seats;
    this.s.game = state;
    this.schedule(now, move ? hezShown(events) : hezDealTime(state));
    this.each((i) => ({ t: 'hez', seat: (seat - i + n) % n, move, game: hezFrom(state, i), events: hezEventsFrom(events, i, n), limit: this.limit }));
  }
  private move(id: string, now: number) {
    const before = this.s.game as GameState;
    const seat = before.turn, n = before.config.seats;
    const taken = pickup(before, before.hands[seat].find((c) => c.id === id)!).length;
    const { state, events } = play(before, id);
    this.s.game = state;
    this.schedule(now, gatherTime(taken) + afterPlay(toCalls(events, before.combos).length, taken));
    this.each((i) => ({ t: 'play', seat: (seat - i + n) % n, id, game: viewFrom(state, i), events: eventsFrom(events, i, n), limit: this.limit }));
  }

  /** Decides what happens next, once players have seen `shown` ms of animation. */
  private schedule(now: number, shown: number) {
    const g = this.s.game!;
    this.limit = null;
    if (!this.anyone()) { this.s.due = { at: now + LIMIT.empty, what: 'close' }; return; }
    if (g.phase === 'deal') this.s.due = { at: now + shown + 450, what: 'deal' };
    else if (g.phase === 'roundEnd') this.s.due = { at: now + shown + LIMIT.next, what: 'next' };
    else if (g.phase === 'over') this.s.due = { at: now + LIMIT.idle, what: 'close' };
    else if (isKant(g)) {
      const at = kantDue(this.s.plan!, this.autos());
      this.s.due = at === null ? { at: now + LIMIT.idle, what: 'close' } : { at: Math.max(at, now + 50), what: 'move' };
    } else {
      const human = this.s.chairs[g.turn].token !== null, here = this.present(g.turn);
      if (here) this.limit = LIMIT.turn;
      this.s.due = { at: now + shown + (here ? LIMIT.turn : human ? LIMIT.away : LIMIT.bot), what: 'move' };
    }
  }
}
