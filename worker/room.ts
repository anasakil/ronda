import { chooseCard, type Level } from '../src/game/ai';
import type { Rng } from '../src/game/cards';
import { afterPlay, dealTime, gatherTime, toCalls } from '../src/game/calls';
import { deal, newGame, nextRound, pickup, play, type GameState } from '../src/game/engine';
import { allowed, chooseHez, dealHez, hezDealTime, hezShown, isHez, isHezConfig, moveHez, newHez, nextHezRound, type HezEvent, type HezMove, type HezState } from '../src/game/hez';
import { afterKant, dealKant, isKant, isKantConfig, KANT_TIME, kantDealTime, kantDue, moveKant, newKant, nextKantRound, planKant, stepKant, wasSwept, type Autos, type KantMove, type KantPlan, type KantState } from '../src/game/kant';
import { chooseWahda, dealWahda, isWahda, isWahdaConfig, moveWahda, newWahda, nextWahdaRound, wahdaAllowed, wahdaDealTime, wahdaShown, type WahdaEvent, type WahdaMove, type WahdaState } from '../src/game/wahda';
import { wahdaEventsFrom, wahdaFrom } from '../src/online/wahdaView';
import { chooseParchis, isParchis, isParchisConfig, moveParchis, newParchis, nextParchisRound, parchisAllowed, parchisShown, type ParchisMove, type ParchisState } from '../src/game/parchis';
import { parchisEventsFrom, parchisFrom } from '../src/online/parchisView';
import { chooseQuinze, dealQuinze, isQuinze, isQuinzeConfig, moveQuinze, newQuinze, nextQuinzeRound, quinzeAllowed, quinzeDealTime, quinzeShown, type QuinzeEvent, type QuinzeMove, type QuinzeState } from '../src/game/quinze';
import { quinzeEventsFrom, quinzeFrom } from '../src/online/quinzeView';
import { kantFrom } from '../src/online/kantView';
import { hezEventsFrom, hezFrom } from '../src/online/hezView';
import { cleanName, FACES, PHRASES, type AnyConfig, type AnyGame, type TableInfo, type ToClient, type ToServer } from '../src/online/protocol';
import { chooseDama, DAMA_TIME, damaShown, flipDama, flipMove, isDama, isDamaConfig, moveDama, newDama, nextDamaRound, settleDama, type DamaMove, type DamaState } from '../src/game/dama';
import { blind } from '../src/online/watch';
import { eventsFrom, viewFrom } from '../src/online/view';

export const LIMIT = { turn: 25_000, think: 45_000, show: 60_000, watchers: 40, done: 10 * 60_000, away: 5_000, bot: 750, next: 20_000, empty: 30 * 60_000, idle: 3 * 3600_000 };

interface Chair { token: string | null; name: string; face: number }
export interface Guest { token: string; name: string; face: number }
export interface News { score: [number, number]; winner: 0 | 1 | null }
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
  watchers?: Guest[];
  /** A tournament match: the chairs are reserved, and the tournament is told the score. */
  cup?: { code: string; walkover: 0 | 1 | null; told: string };
  /** The next thing the server does by itself. */
  due: { at: number; what: 'deal' | 'move' | 'next' | 'start' | 'close' } | null;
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

  static create(code: string, config: AnyConfig, level: Level, now: number, cup?: { code: string; players: Guest[] }): RoomState {
    return {
      code, config, level, host: null, game: null, ready: [],
      chairs: cup ? cup.players.map((p) => ({ ...p })) : Array.from({ length: config.seats }, () => ({ token: null, name: '', face: 0 })),
      watchers: [], cup: cup && { code: cup.code, walkover: null, told: '' },
      due: cup ? { at: now + LIMIT.show, what: 'start' } : { at: now + LIMIT.empty, what: 'close' },
    };
  }

  private at = (token: string) => this.s.chairs.findIndex((c) => c.token === token);
  private present = (i: number) => { const { token } = this.s.chairs[i]; return token !== null && this.online(token); };
  private look = (seat: number) => { const g = this.s.game!; return isDama(g) ? (seat ? flipDama(g) : { ...g, seen: [] }) : isKant(g) ? kantFrom(g, seat) : isHez(g) ? hezFrom(g, seat) : isWahda(g) ? wahdaFrom(g, seat) : isParchis(g) ? parchisFrom(g, seat) : isQuinze(g) ? quinzeFrom(g, seat) : viewFrom(g, seat); };
  /** A tournament match goes on even if both players are gone: the others are waiting for the result. */
  private alive = () => !!this.s.cup || this.s.chairs.some((_, i) => this.present(i));

  private info(seat: number, watching = false): TableInfo {
    const n = this.s.chairs.length;
    return {
      code: this.s.code, config: this.s.config, level: this.s.level, status: this.s.game ? 'play' : 'lobby', watching, watchers: this.s.watchers?.length ?? 0, cup: this.s.cup?.code ?? null,
      walkover: this.s.cup && this.s.cup.walkover !== null ? (this.s.cup.walkover - seat + n) % n : null,
      chairs: this.s.chairs.map((_, i) => {
        const at = (seat + i) % n, c = this.s.chairs[at];
        return { at, face: c.token ? c.face : at, name: c.name, human: c.token !== null, connected: this.present(at), host: c.token !== null && c.token === this.s.host };
      }),
    };
  }
  private each(make: (seat: number) => ToClient) {
    this.s.chairs.forEach((c, i) => { if (c.token && this.online(c.token)) this.send(c.token, make(i)); });
    for (const w of this.s.watchers ?? []) {
      const m = make(0);
      this.send(w.token, m.t === 'table' ? { t: 'table', table: this.info(0, true) } : 'game' in m && m.game ? { ...m, game: blind(m.game) } as ToClient : m);
    }
  }
  private tellTable() { this.each((i) => ({ t: 'table', table: this.info(i) })); }
  private sync(token: string, now: number) {
    const seat = Math.max(0, this.at(token)), watching = this.at(token) < 0;
    const { game, due } = this.s;
    const timed = game?.phase === 'play' && !isKant(game) && due?.what === 'move' && this.present(game.turn);
    this.send(token, { t: 'sync', table: this.info(seat, watching), game: game && (watching ? blind(this.look(seat)) : this.look(seat)), limit: timed ? Math.max(0, due!.at - now) : null });
  }

  /** Returns false when the socket should be closed. */
  hello(token: string, rawName: string, rawFace: unknown, now: number, watch = false): boolean {
    let seat = this.at(token);
    if (seat < 0) {
      seat = this.s.chairs.findIndex((c) => c.token === null);
      // Every chair is taken, or the person only wants to look: a place on the bench.
      if (watch || seat < 0) {
        const bench = (this.s.watchers ?? []).filter((w) => w.token !== token);
        if (bench.length >= LIMIT.watchers) { this.send(token, { t: 'error', code: 'full' }); return false; }
        this.s.watchers = [...bench, { token, name: cleanName(rawName) || '?', face: Number.isInteger(rawFace) ? (rawFace as number) : 0 }];
        this.sync(token, now);
        this.tellTable();
        return true;
      }
      this.s.watchers = this.s.watchers?.filter((w) => w.token !== token);
      this.s.chairs[seat].token = token;
    }
    this.s.chairs[seat].name = cleanName(rawName) || this.s.chairs[seat].name || '?';
    this.s.chairs[seat].face = Number.isInteger(rawFace) && (rawFace as number) >= 0 && (rawFace as number) < FACES ? (rawFace as number) : seat;
    if (this.s.cup) {
      if (!this.s.game && this.s.due?.what === 'start' && this.s.chairs.every((_, i) => this.present(i))) this.s.due = { at: Math.min(this.s.due.at, now + 2500), what: 'start' };
    } else this.s.host ??= token;
    if (this.s.cup && !this.s.game) { /* waits for the other player */ }
    else if (!this.s.game) this.s.due = { at: now + LIMIT.idle, what: 'close' };
    else if (this.s.due?.what === 'close' || isKant(this.s.game) || this.s.game.turn === seat) this.schedule(now, 600);
    this.sync(token, now);
    this.tellTable();
    return true;
  }

  gone(token: string, now: number) {
    if (this.at(token) < 0) {
      const bench = this.s.watchers?.filter((w) => w.token !== token) ?? [];
      if (bench.length === (this.s.watchers?.length ?? 0)) return;
      this.s.watchers = bench;
      return this.tellTable();
    }
    if (!this.alive()) this.s.due = { at: now + LIMIT.empty, what: 'close' };
    else if (this.s.game?.phase === 'play' && (isKant(this.s.game) || this.s.game.turn === this.at(token))) this.schedule(now, 0);
    this.tellTable();
  }

  message(token: string, msg: ToServer, now: number) {
    const seat = this.at(token);
    const { s } = this;
    if (seat < 0) {
      // From the bench to a free chair, before the match.
      const guest = s.watchers?.find((w) => w.token === token);
      if (guest && msg.t === 'sit' && !s.game && !s.cup && s.chairs.some((c) => c.token === null)) this.hello(token, guest.name, guest.face, now);
      return;
    }
    switch (msg.t) {
      case 'sit': {
        const to = s.chairs[msg.at];
        if (s.game || !to || to.token !== null) return;
        s.chairs[msg.at] = s.chairs[seat];
        s.chairs[seat] = { token: null, name: '', face: 0 };
        return this.tellTable();
      }
      case 'start': {
        if (s.cup || token !== s.host || (s.game && s.game.phase !== 'over')) return;
        return this.begin(now);
      }
      case 'kant': {
        if (!isKant(s.game) || !msg.move || msg.move.t === 'sweep') return;
        // Too late or not possible: show the player the real table again.
        if (!this.playKant(seat, msg.move, now)) this.sync(token, now);
        return;
      }
      case 'dama': {
        if (!isDama(s.game) || !msg.move) return;
        if (s.game.turn !== seat || !this.playDama(seat ? flipMove(msg.move) : msg.move, now)) this.sync(token, now);
        return;
      }
      case 'wahda': {
        const m = msg.move;
        if (!isWahda(s.game) || !m) return;
        if (wahdaAllowed(s.game, seat, m)) return this.moveWahda(seat, m, now);
        // Too late to say it or to catch: nothing happened. Anything else means the player sees an old table.
        if (m.t !== 'say' && m.t !== 'catch') this.sync(token, now);
        return;
      }
      case 'parchis': {
        const m = msg.move;
        if (!isParchis(s.game) || !m) return;
        // Not possible any more: show the player the real board again.
        if (!parchisAllowed(s.game, seat, m)) return this.sync(token, now);
        return this.moveParchis(seat, m, now);
      }
      case 'quinze': {
        if (!isQuinze(s.game) || !msg.move) return;
        if (!quinzeAllowed(s.game, seat, msg.move)) return this.sync(token, now);
        return this.moveQuinze(seat, msg.move, now);
      }
      case 'draw':
      case 'play': {
        if (isHez(s.game)) {
          const m: HezMove = msg.t === 'draw' ? { t: 'draw' } : { t: 'play', id: msg.id, suit: msg.suit };
          if (s.game.turn !== seat || !allowed(s.game, m)) return this.sync(token, now);
          return this.moveHez(m, now);
        }
        if (msg.t === 'draw' || isKant(s.game) || isDama(s.game) || isWahda(s.game) || isParchis(s.game) || isQuinze(s.game)) return;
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
        if (s.cup) return; // the chair stays theirs, they can come back
        s.chairs[seat] = { token: null, name: '', face: 0 };
        if (s.host === token) s.host = (s.chairs.find((c) => c.token && this.online(c.token)) ?? s.chairs.find((c) => c.token))?.token ?? null;
        if (!this.alive()) s.due = { at: now + LIMIT.empty, what: 'close' };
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
    if (due.what === 'start') {
      const here = [0, 1].filter((i) => this.present(i));
      if (here.length === 2) { this.begin(now); return true; }
      // Somebody did not come: the one who did goes through.
      this.s.cup!.walkover = (here.length ? here[0] : this.rng() < 0.5 ? 0 : 1) as 0 | 1;
      this.s.due = { at: now + LIMIT.done, what: 'close' };
      this.tellTable();
      return true;
    }
    if (isDama(game)) {
      if (due.what === 'move' && game.phase === 'play') this.playDama(chooseDama(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng, 1200), now);
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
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
    if (isParchis(game)) {
      if (due.what === 'move' && game.phase === 'play') this.moveParchis(game.turn, chooseParchis(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng), now);
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
    if (isQuinze(game)) {
      if (due.what === 'deal' && game.phase === 'deal') this.showQuinze(dealQuinze(game), 0, null, [], now);
      if (due.what === 'move' && game.phase === 'play') this.moveQuinze(game.turn, { t: chooseQuinze(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng).t }, now);
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
    if (isWahda(game)) {
      if (due.what === 'deal' && game.phase === 'deal') this.showWahda(dealWahda(game), 0, null, [], now);
      if (due.what === 'move' && game.phase === 'play') this.moveWahda(game.turn, chooseWahda(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng), now);
      if (due.what === 'next' && game.phase === 'roundEnd') this.next(now);
      return true;
    }
    if (due.what === 'deal' && game?.phase === 'deal') this.dealNow(now);
    if (due.what === 'move' && game?.phase === 'play') this.move(chooseCard(game, this.present(game.turn) ? 'normal' : this.s.level, this.rng), now);
    if (due.what === 'next' && game?.phase === 'roundEnd') this.next(now);
    return true;
  }

  private begin(now: number) {
    const { s } = this;
    s.game = isDamaConfig(s.config) ? newDama(s.config, this.rng) : isKantConfig(s.config) ? newKant(s.config, this.rng) : isHezConfig(s.config) ? newHez(s.config, this.rng) : isWahdaConfig(s.config) ? newWahda(s.config, this.rng) : isParchisConfig(s.config) ? newParchis(s.config, this.rng) : isQuinzeConfig(s.config) ? newQuinze(s.config, this.rng) : newGame(s.config, this.rng);
    this.tellTable();
    this.newRound(now);
  }
  private playDama(m: DamaMove, now: number): boolean {
    const before = this.s.game as DamaState;
    let state = moveDama(before, m);
    if (!state) return false;
    if (this.s.cup && state.draws > 0) state = settleDama(state);
    this.s.game = state;
    this.schedule(now, damaShown(state));
    this.each((i) => ({ t: 'dama', seat: (before.turn - i + 2) % 2, move: i ? flipMove(m) : m, game: this.look(i) as DamaState, limit: this.limit }));
    return true;
  }
  /** What the tournament has to know, or null when it knows already. */
  news(): News | null {
    const { cup, game } = this.s;
    if (!cup) return null;
    const over = game?.phase === 'over', winner = cup.walkover ?? (over ? ((game as { winner: 0 | 1 }).winner) : null);
    const score = (!game ? [0, 0] : isDama(game) || isHez(game) || isWahda(game) || isParchis(game) || isQuinze(game) ? game.wins.slice(0, 2) : (game as GameState).scores) as [number, number];
    const news: News = { score, winner };
    return JSON.stringify(news) === cup.told || (winner === null && !score.some(Boolean)) ? null : news;
  }
  told(news: News) { this.s.cup!.told = JSON.stringify(news); }

  private next(now: number) {
    const g = this.s.game!;
    this.s.game = isDama(g) ? nextDamaRound(g) : isKant(g) ? nextKantRound(g, this.rng) : isHez(g) ? nextHezRound(g, this.rng) : isWahda(g) ? nextWahdaRound(g, this.rng) : isParchis(g) ? nextParchisRound(g) : isQuinze(g) ? nextQuinzeRound(g, this.rng) : nextRound(g, this.rng);
    this.newRound(now);
  }
  private newRound(now: number) {
    this.s.ready = [];
    this.schedule(now, isDama(this.s.game) ? DAMA_TIME.start : 900);
    this.each((i) => ({ t: 'round', game: this.look(i), limit: this.limit }));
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
  private moveWahda(seat: number, m: WahdaMove, now: number) {
    const { state, events } = moveWahda(this.s.game as WahdaState, seat, m, this.rng);
    this.showWahda(state, seat, m, events, now);
  }
  private showWahda(state: WahdaState, seat: number, move: WahdaMove | null, events: WahdaEvent[], now: number) {
    const n = state.config.seats;
    this.s.game = state;
    this.schedule(now, move ? wahdaShown(events, state) : wahdaDealTime(state));
    this.each((i) => ({ t: 'wahda', seat: (seat - i + n) % n, move, game: wahdaFrom(state, i), events: wahdaEventsFrom(events, i, n), limit: this.limit }));
  }
  private moveQuinze(seat: number, m: QuinzeMove, now: number) {
    const { state, events } = moveQuinze(this.s.game as QuinzeState, seat, m);
    this.showQuinze(state, seat, m, events, now);
  }
  private showQuinze(state: QuinzeState, seat: number, move: QuinzeMove | null, events: QuinzeEvent[], now: number) {
    const n = state.config.seats;
    this.s.game = state;
    this.schedule(now, move ? quinzeShown(events).all : quinzeDealTime(state));
    this.each((i) => ({ t: 'quinze', seat: (seat - i + n) % n, move, game: quinzeFrom(state, i), events: quinzeEventsFrom(events, i, n), limit: this.limit }));
  }
  private moveParchis(seat: number, m: ParchisMove, now: number) {
    const { state, events } = moveParchis(this.s.game as ParchisState, seat, m, this.rng);
    const n = state.config.seats;
    this.s.game = state;
    this.schedule(now, parchisShown(events));
    this.each((i) => ({ t: 'parchis', seat: (seat - i + n) % n, move: m, game: parchisFrom(state, i), events: parchisEventsFrom(events, i, n), limit: this.limit }));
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
    if (!this.alive()) { this.s.due = { at: now + LIMIT.empty, what: 'close' }; return; }
    if (g.phase === 'deal') this.s.due = { at: now + shown + 450, what: 'deal' };
    else if (g.phase === 'roundEnd') this.s.due = { at: now + shown + (isQuinze(g) ? 500 : LIMIT.next), what: 'next' };
    else if (g.phase === 'over') this.s.due = { at: now + (this.s.cup ? LIMIT.done : LIMIT.idle), what: 'close' };
    else if (isKant(g)) {
      const at = kantDue(this.s.plan!, this.autos());
      this.s.due = at === null ? { at: now + LIMIT.idle, what: 'close' } : { at: Math.max(at, now + 50), what: 'move' };
    } else {
      const human = this.s.chairs[g.turn].token !== null, here = this.present(g.turn);
      const turn = isDama(g) ? LIMIT.think : LIMIT.turn;
      if (here) this.limit = turn;
      this.s.due = { at: now + shown + (here ? turn : human ? LIMIT.away : LIMIT.bot), what: 'move' };
    }
  }
}
