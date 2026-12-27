import { useCallback, useEffect, useRef, useState } from 'react';
import { myMatch, type CupInfo, type FromCup, type ToCup } from '../online/cup';
import { playSound } from './sound';
import { appRoot } from './storage';
import { token, type Trouble } from './useOnline';

export interface CupLink { cup: CupInfo | null; linked: boolean; trouble: Trouble | null; send: (m: ToCup) => void }

/** Keeps the tournament board up to date, also while a match is being played. */
export function useCup(code: string | null, name: string, face: number, watch: boolean): CupLink {
  const [cup, setCup] = useState<CupInfo | null>(null);
  const [linked, setLinked] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const send = useCallback((m: ToCup) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(m)); }, []);

  useEffect(() => {
    if (!code) return;
    let alive = true, tries = 0, retry = 0, beat = 0, table: string | null = null;
    function connect() {
      const ws = new WebSocket(new URL(`./api/cups/${code}`, appRoot()).href.replace(/^http/, 'ws'));
      socket.current = ws;
      let pong = true;
      ws.onopen = () => {
        ws.send(JSON.stringify({ t: 'hello', token: token(), name, face, watch } satisfies ToCup));
        clearInterval(beat);
        beat = window.setInterval(() => { if (!pong) return ws.close(); pong = false; ws.send('ping'); }, 20_000);
      };
      ws.onmessage = (e) => {
        if (!alive || socket.current !== ws) return;
        if (e.data === 'pong') { pong = true; return; }
        const m = JSON.parse(e.data as string) as FromCup;
        if (m.t === 'error') { alive = false; clearInterval(beat); setTrouble(m.code); return ws.close(); }
        tries = 0;
        setLinked(true); setCup(m.cup);
        const mine = myMatch(m.cup)?.table ?? null;
        if (mine && mine !== table) playSound('big');
        table = mine;
      };
      ws.onclose = () => {
        clearInterval(beat);
        if (!alive || socket.current !== ws) return;
        setLinked(false);
        retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++));
      };
    }
    connect();
    const wake = () => { if (document.visibilityState === 'visible' && socket.current?.readyState === WebSocket.CLOSED) { clearTimeout(retry); connect(); } };
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive = false;
      clearInterval(beat); clearTimeout(retry);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.close();
      socket.current = null;
      setCup(null); setLinked(false); setTrouble(null);
    };
  }, [code]);
  return { cup, linked, trouble, send };
}
