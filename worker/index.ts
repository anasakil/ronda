import { DurableObject } from 'cloudflare:workers';
import type { Level } from '../src/game/ai';
import { cleanHezConfig } from '../src/game/hez';
import { cleanKantConfig } from '../src/game/kant';
import { cleanCode, CODE_LENGTH, CODE_LETTERS, type AnyConfig, type ToClient, type ToServer } from '../src/online/protocol';
import { Room, type RoomState } from './room';

interface Env { TABLES: DurableObjectNamespace<Table>; ASSETS: Fetcher }

const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });

    // Only pages served from this same address may open or join tables.
    const origin = req.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host) return new Response('Forbidden', { status: 403 });

    if (url.pathname === '/api/tables' && req.method === 'POST') {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body) return new Response('Bad request', { status: 400 });
      const config: AnyConfig = body.game === 'kant' ? cleanKantConfig(body) : body.game === 'hez' ? cleanHezConfig(body) : { seats: body.seats === 4 ? 4 : 2, target: body.target === 41 ? 41 : 21, lastCard: body.lastCard !== false, firstFour: body.firstFour !== false };
      const level: Level = body.level === 'easy' || body.level === 'hard' ? body.level : 'normal';
      for (let i = 0; i < 5; i++) {
        const code = newCode();
        if (await env.TABLES.get(env.TABLES.idFromName(code)).open(code, config, level)) return Response.json({ code });
      }
      return new Response('Busy', { status: 503 });
    }

    const code = url.pathname.match(/^\/api\/tables\/([A-Z0-9]+)$/)?.[1];
    if (code && cleanCode(code) === code && code.length === CODE_LENGTH && req.headers.get('Upgrade') === 'websocket') {
      return env.TABLES.get(env.TABLES.idFromName(code)).fetch(req);
    }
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
    await this.ctx.storage.put('room', this.room.s);
    if (this.room.s.due) await this.ctx.storage.setAlarm(this.room.s.due.at);
  }

  async open(code: string, config: AnyConfig, level: Level): Promise<boolean> {
    if (this.room) return false;
    this.room = this.wrap(Room.create(code, config, level, Date.now()));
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
      if (!this.room.hello(msg.token, String(msg.name ?? ''), msg.face, now)) { ws.serializeAttachment(null); ws.close(4003, 'full'); }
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
