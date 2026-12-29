import { DurableObject } from 'cloudflare:workers';
import type { Level } from '../src/game/ai';
import { cleanHezConfig } from '../src/game/hez';
import { cleanWahdaConfig } from '../src/game/wahda';
import { cleanParchisConfig } from '../src/game/parchis';
import { cleanKanzaConfig } from '../src/game/kanza';
import { cleanKantConfig } from '../src/game/kant';
import { cleanCode, CODE_LENGTH, CODE_LETTERS, type AnyConfig, type ToClient, type ToServer } from '../src/online/protocol';
import { cleanDamaConfig } from '../src/game/dama';
import { isCupCode, type CupKind, type FromCup, type ToCup } from '../src/online/cup';
import { CupRoom, type CupState } from './cup';
import { Room, type Guest, type News, type RoomState } from './room';

interface Env { TABLES: DurableObjectNamespace<Table>; CUPS: DurableObjectNamespace<Cup>; ASSETS: Fetcher }

/** Tournament codes start with T and table codes never do. */
const newCode = (cup: boolean): string => {
  const c = letters();
  return cup ? `T${c.slice(1)}` : c[0] === 'T' ? newCode(cup) : c;
};
const letters = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });

    // Only pages served from this same address may open or join tables.
    const origin = req.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host) return new Response('Forbidden', { status: 403 });

    if ((url.pathname === '/api/tables' || url.pathname === '/api/cups') && req.method === 'POST') {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body) return new Response('Bad request', { status: 400 });
      const cup = url.pathname === '/api/cups';
      if (cup) body.seats = 2;
      const config: AnyConfig = body.game === 'dama' ? cleanDamaConfig(body) : body.game === 'kant' && !cup ? cleanKantConfig(body) : body.game === 'wahda' ? cleanWahdaConfig(body) : body.game === 'parchis' ? { ...cleanParchisConfig(body), ...(cup ? { seats: 2 as const } : {}) } : body.game === 'kanza' ? { ...cleanKanzaConfig(body), ...(cup ? { seats: 2 as const, pairs: false } : {}) } : body.game === 'hez' ? cleanHezConfig(body) : { seats: body.seats === 4 ? 4 : 2, target: body.target === 41 ? 41 : 21, lastCard: body.lastCard !== false, firstFour: body.firstFour !== false };
      const level: Level = body.level === 'easy' || body.level === 'hard' ? body.level : 'normal';
      for (let i = 0; i < 5; i++) {
        const code = newCode(cup);
        if (cup ? await env.CUPS.get(env.CUPS.idFromName(code)).open(code, config, level, body.kind === 'botola' ? 'botola' : 'playoff') : await env.TABLES.get(env.TABLES.idFromName(code)).open(code, config, level)) return Response.json({ code });
      }
      return new Response('Busy', { status: 503 });
    }

    const code = url.pathname.match(/^\/api\/tables\/([A-Z0-9]+)$/)?.[1];
    if (code && cleanCode(code) === code && code.length === CODE_LENGTH && req.headers.get('Upgrade') === 'websocket') {
      return env.TABLES.get(env.TABLES.idFromName(code)).fetch(req);
    }
    const cup = url.pathname.match(/^\/api\/cups\/([A-Z0-9]+)$/)?.[1];
    if (cup && cleanCode(cup) === cup && cup.length === CODE_LENGTH && isCupCode(cup) && req.headers.get('Upgrade') === 'websocket') return env.CUPS.get(env.CUPS.idFromName(cup)).fetch(req);
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

/** One Durable Object per table. It sleeps between moves; its state is kept in storage. */
export class Table extends DurableObject<Env> {
  private room: Room | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomState>('room');
      if (saved) this.room = this.wrap(saved);
    });
  }

  private socketsOf = (token: string) => this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && ws.deserializeAttachment() === token);
  private wrap(state: RoomState) {
    const send = (token: string, msg: ToClient) => { for (const ws of this.socketsOf(token)) try { ws.send(JSON.stringify(msg)); } catch { /* closing */ } };
    return new Room(state, send, (token) => this.socketsOf(token).length > 0);
  }
  private async save() {
    if (!this.room) return;
    const news = this.room.news();
    let retry = false;
    if (news) {
      const { code, cup } = this.room.s;
      // If the tournament cannot be reached, try again in a moment.
      try { await this.env.CUPS.get(this.env.CUPS.idFromName(cup!.code)).result(code, news); this.room.told(news); } catch (e) { retry = true; console.error('cup', e); }
    }
    await this.ctx.storage.put('room', this.room.s);
    if (this.room.s.due) await this.ctx.storage.setAlarm(retry ? Math.min(Date.now() + 5000, this.room.s.due.at) : this.room.s.due.at);
  }

  async open(code: string, config: AnyConfig, level: Level, cup?: { code: string; players: Guest[] }): Promise<boolean> {
    if (this.room) return false;
    this.room = this.wrap(Room.create(code, config, level, Date.now(), cup));
    await this.save();
    return true;
  }

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.room) {
      server.send(JSON.stringify({ t: 'error', code: 'missing' } satisfies ToClient));
      server.close(4004, 'missing');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.room || typeof raw !== 'string' || raw.length > 400) return;
    let msg: ToServer;
    try { msg = JSON.parse(raw) as ToServer; } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const now = Date.now();
    const token = ws.deserializeAttachment() as string | null;
    if (msg.t === 'hello') {
      if (token || typeof msg.token !== 'string' || !/^[\w-]{20,40}$/.test(msg.token)) return;
      // The same player in a new tab takes over from the old one.
      for (const old of this.socketsOf(msg.token)) {
        old.serializeAttachment(null);
        old.send(JSON.stringify({ t: 'error', code: 'replaced' } satisfies ToClient));
        old.close(4001, 'replaced');
      }
      ws.serializeAttachment(msg.token);
      if (!this.room.hello(msg.token, String(msg.name ?? ''), msg.face, now, msg.watch === true)) { ws.serializeAttachment(null); ws.close(4003, 'full'); }
    } else if (token) this.room.message(token, msg, now);
    await this.save();
  }

  async webSocketClose(ws: WebSocket) { await this.drop(ws); }
  async webSocketError(ws: WebSocket) { await this.drop(ws); }
  private async drop(ws: WebSocket) {
    const token = ws.deserializeAttachment() as string | null;
    ws.serializeAttachment(null);
    if (!token || !this.room || this.socketsOf(token).length) return;
    this.room.gone(token, Date.now());
    await this.save();
  }

  async alarm() {
    if (!this.room) return;
    if (this.room.tick(Date.now())) return this.save();
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'closed');
    this.room = null;
    await this.ctx.storage.deleteAll();
  }
}

/** One Durable Object per tournament. It opens the tables and keeps the board. */
export class Cup extends DurableObject<Env> {
  private cup: CupRoom | null = null;
  private busy = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<CupState>('cup');
      if (saved) this.cup = this.wrap(saved);
    });
  }
  private who = (ws: WebSocket) => ws.deserializeAttachment() as Guest | null;
  private open_ = () => this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && this.who(ws));
  private wrap(state: CupState) {
    const send = (token: string, msg: FromCup) => { for (const ws of this.open_()) if (this.who(ws)!.token === token) try { ws.send(JSON.stringify(msg)); } catch { /* closing */ } };
    return new CupRoom(state, send, () => [...new Set(this.open_().map((ws) => this.who(ws)!.token))]);
  }
  private async save() {
    if (!this.cup) return;
    await this.ctx.storage.put('cup', this.cup.s);
    await this.ctx.storage.setAlarm(Date.now() + 12 * 3600_000);
  }
  /** Gives a table to every match that is ready. */
  private async deal() {
    if (!this.cup || this.busy) return;
    this.busy = true;
    try {
      // Results can arrive while a table is being opened, so look again until nothing is left.
      for (let m = this.cup.waiting()[0]; m; m = this.cup.waiting()[0]) {
        const { config, level, players, code } = this.cup.s, table = newCode(false);
        if (!(await this.env.TABLES.get(this.env.TABLES.idFromName(table)).open(table, config, level, { code, players: m.p.map((i) => players[i!]) }))) continue;
        m.table = table;
        await this.save();
        this.cup.tell();
      }
    } finally { this.busy = false; }
  }

  async open(code: string, config: AnyConfig, level: Level, kind: CupKind): Promise<boolean> {
    if (this.cup) return false;
    this.cup = this.wrap(CupRoom.create(code, config, level, kind));
    await this.save();
    return true;
  }
  async result(table: string, news: News) {
    if (!this.cup) return;
    this.cup.result(table, news.score, news.winner);
    await this.save();
    await this.deal();
  }
  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.cup) { server.send(JSON.stringify({ t: 'error', code: 'missing' } satisfies FromCup)); server.close(4004, 'missing'); }
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.cup || typeof raw !== 'string' || raw.length > 400) return;
    let msg: ToCup;
    try { msg = JSON.parse(raw) as ToCup; } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const who = this.who(ws);
    if (msg.t === 'hello') {
      if (who || typeof msg.token !== 'string' || !/^[\w-]{20,40}$/.test(msg.token)) return;
      if (this.open_().length >= 100) { ws.send(JSON.stringify({ t: 'error', code: 'full' } satisfies FromCup)); return ws.close(4003, 'full'); }
      ws.serializeAttachment({ token: msg.token, name: String(msg.name ?? '').slice(0, 40), face: Number.isInteger(msg.face) ? msg.face : 0 } satisfies Guest);
      this.cup.hello(msg.token, String(msg.name ?? ''), msg.face, msg.watch === true);
    } else if (who) this.cup.message(who.token, msg, who);
    await this.save();
    await this.deal();
  }
  async webSocketClose(ws: WebSocket) { ws.serializeAttachment(null); this.cup?.tell(); }
  async webSocketError(ws: WebSocket) { ws.serializeAttachment(null); this.cup?.tell(); }
  async alarm() {
    if (!this.cup) return;
    if (this.open_().length) return this.save();
    this.cup = null;
    await this.ctx.storage.deleteAll();
  }
}
