import { chooseDama, type DamaState } from '../game/dama';
import type { Level } from '../game/ai';

onmessage = (e: MessageEvent<{ id: number; game: DamaState; level: Level }>) => {
  const { id, game, level } = e.data;
  postMessage({ id, move: chooseDama(game, level, Math.random, 20000) });
};
