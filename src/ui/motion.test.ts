import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mover } from './motion';

const place = (x: number, y: number, face = true, delay = 0) => ({ x, y, rot: 0, scale: 1, face, z: 0, delay });
const read = (el: HTMLElement) => {
  const [x, y] = el.style.transform.match(/translate3d\(([-\d.]+)px,([-\d.]+)px/)!.slice(1).map(Number);
  const [sx, sy] = el.style.transform.match(/scale\(([-\d.]+),([-\d.]+)\)/)!.slice(1).map(Number);
  return { x, y, sx, sy };
};

describe('card movement', () => {
  let now = 0;
  let queue: FrameRequestCallback[] = [];
  beforeEach(() => {
    now = 0; queue = [];
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => queue.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => { queue = []; });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const frame = () => { now += 16; const q = queue; queue = []; q.forEach((f) => f(now)); };
  const card = () => ({ style: { transform: '' }, dataset: {} }) as unknown as HTMLElement;

  it('travels in small steps, survives React re-attaching it, and is never stretched', () => {
    const m = new Mover(() => false), el = card();
    m.attach('a', el);
    m.send('a', place(50, 500, false));
    m.send('a', place(200, 200), { raise: 0.13 });
    let last = read(el), biggest = 0, frames = 0;
    while (queue.length && frames < 200) {
      m.attach('a', null); m.attach('a', el);
      frame(); frames++;
      const p = read(el);
      biggest = Math.max(biggest, Math.hypot(p.x - last.x, p.y - last.y));
      expect(p.sx).toBeLessThanOrEqual(p.sy + 0.0001);
      expect(p.sy).toBeLessThan(1.2);
      last = p;
    }
    expect(read(el)).toEqual({ x: 200, y: 200, sx: 1, sy: 1 });
    expect(el.dataset.side).toBe('face');
    expect(biggest).toBeLessThan(60);
    expect(frames).toBeGreaterThan(15);
    expect(frames).toBeLessThan(60);
  });
  it('keeps a hard flick on the table', () => {
    const m = new Mover(() => false), el = card();
    m.attach('a', el);
    m.send('a', place(200, 560));
    const from = m.where('a');
    for (let dy = 0; dy > -230; dy -= 45) { m.drag('a', from[0], from[1] + dy, 0, 8); expect(read(el).y).toBe(560 + dy); }
    m.release('a');
    m.send('a', place(200, 300));
    let top = 999;
    for (let i = 0; i < 80 && queue.length; i++) { frame(); top = Math.min(top, read(el).y); }
    expect(top).toBeGreaterThan(260);
    expect(read(el).y).toBe(300);
  });
});
