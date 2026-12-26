import type { Level } from '../game/ai';
import { chooseDama, type DamaMove, type DamaState } from '../game/dama';

let worker: Worker | null = null, broken = false, count = 0;
const asked = new Map<number, (m: DamaMove) => void>();

/** Looks for a move in another thread, so that no frame is lost. Without workers it thinks here, but much shorter. */
export function think(game: DamaState, level: Level): Promise<DamaMove> {
  const here = () => chooseDama(game, level, Math.random, 1500);
  if (!worker && !broken) {
    try {
      worker = new Worker(new URL('./think.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; move: DamaMove }>) => { asked.get(e.data.id)?.(e.data.move); asked.delete(e.data.id); };
      worker.onerror = () => { broken = true; worker = null; };
    } catch { broken = true; }
  }
  if (!worker) return Promise.resolve(here());
  return new Promise((done) => {
    const id = ++count;
    // A thread that does not answer never blocks the match.
    const late = setTimeout(() => { if (asked.delete(id)) done(here()); }, 2500);
    asked.set(id, (m) => { clearTimeout(late); done(m); });
    worker!.postMessage({ id, game, level });
  });
}
