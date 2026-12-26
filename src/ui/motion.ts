import type { Place } from './layout';

/**
 * Moves the cards. Each card has one element and one transform, written here on
 * every frame by springs: no CSS transition or animation touches it, so every
 * browser draws exactly the same movement. A card can be redirected at any
 * moment and keeps its speed, which is what makes a throw feel natural.
 */
interface Body {
  el: HTMLElement;
  /** x, y, rotation, scale, and side (0 back, 1 face). */
  now: number[];
  speed: number[];
  goal: number[];
  next: { at: number; goal: number[] } | null;
  /** Distance of the current trip, used to raise the card in the middle of it. */
  trip: number;
  raise: number;
  held: boolean;
  shown: boolean | null;
  /** Glide: where the trip started, how much of its time has passed, how long it takes, and the points on the way. */
  start: number[]; done: number; ms: number; via: { x: number; y: number }[];
  shade: HTMLElement | null; up?: number;
  /** Where the finger is, for a cap that follows it. */
  hand?: [number, number] | null;
}

/** Stiffness and damping per value. x is a little softer than y, so paths curve. */
const SPRING = [[235, 28], [300, 30], [230, 27], [260, 30], [330, 36]];
const REST = [0.05, 0.05, 0.02, 0.0005, 0.002];
const STEP = 1 / 240;

/** Progress over n jumps: a soft start, an even pace, a soft stop. */
const along = (k: number, n: number) => {
  const r = 0.5 / n, v = 1 / (1 - r);
  return k < r ? (v * k * k) / (2 * r) : k > 1 - r ? 1 - (v * (1 - k) ** 2) / (2 * r) : v * (k - r / 2);
};

export class Mover {
  private bodies = new Map<string, Body>();
  private frame = 0;
  private last = 0;
  /**
   * Cards are thrown, so they use springs. With `glide` every trip takes the time it is given,
   * starts softly and stops softly, on a straight line: that is how a cap is pushed over a board.
   */
  constructor(private calm: () => boolean, private glide = 0) {}

  attach(id: string, el: HTMLElement | null) {
    // React detaches and re-attaches refs on every render. The card itself stays, so keep its movement.
    if (!el) return;
    const b = this.bodies.get(id);
    if (b) { if (b.el !== el) { b.el = el; b.shown = null; this.draw(b); } return; }
    this.bodies.set(id, { el, now: [], speed: [0, 0, 0, 0, 0], goal: [], next: null, trip: 0, raise: 0, held: false, shown: null, start: [], done: 0, ms: this.glide, via: [], shade: this.glide ? el.querySelector<HTMLElement>('.shade') : null });
  }

  /** Sends a card to its place. `jump` puts it there without movement. */
  send(id: string, p: Place, opts: { jump?: boolean; raise?: number; ms?: number; via?: { x: number; y: number }[] } = {}) {
    const b = this.bodies.get(id);
    if (!b) return;
    const goal = [p.x, p.y, p.rot, p.scale, p.face ? 1 : 0];
    if (!b.now.length || opts.jump || this.calm()) {
      if (b.held) { b.goal = goal; return; }
      b.now = [...goal]; b.goal = goal; b.speed = [0, 0, 0, 0, 0]; b.next = null; b.raise = 0;
      this.draw(b);
      return;
    }
    const pending = b.next?.goal ?? b.goal;
    if (pending.every((v, i) => Math.abs(v - goal[i]) < 0.01)) return;
    b.raise = opts.raise ?? 0;
    b.ms = opts.ms ?? this.glide;
    b.via = opts.via ?? [];
    if (p.delay > 0) b.next = { at: performance.now() + p.delay, goal };
    else { b.next = null; this.aim(b, goal); }
    this.run();
  }

  /** The finger moves the card directly. */
  drag(id: string, x: number, y: number, rot: number, dt: number) {
    const b = this.bodies.get(id);
    if (!b?.now.length) return;
    // A cap follows the finger frame by frame: touch events do not arrive in step with the screen.
    if (this.glide) { b.hand = [x, y]; b.held = true; return this.run(); }
    const s = Math.max(dt, 8) / 1000;
    const lim = (v: number) => Math.max(-2600, Math.min(2600, v));
    b.speed[0] = b.speed[0] * 0.4 + lim((x - b.now[0]) / s) * 0.6;
    b.speed[1] = b.speed[1] * 0.4 + lim((y - b.now[1]) / s) * 0.6;
    b.now[0] = x; b.now[1] = y; b.now[2] = rot;
    b.held = true;
    this.draw(b);
  }
  release(id: string) {
    const b = this.bodies.get(id);
    if (!b) return;
    b.held = false; b.hand = null;
    b.ms = Math.min(this.glide, 170); b.via = []; b.raise = 0;
    // A hard flick should feel quick, not fly off the table.
    const v = Math.hypot(b.speed[0], b.speed[1]);
    if (v > 850) { b.speed[0] *= 850 / v; b.speed[1] *= 850 / v; }
    this.aim(b, b.goal);
    this.run();
  }
  /** Where the card is drawn now, which is where a drag starts from. */
  where(id: string): number[] { return [...(this.bodies.get(id)?.now ?? [0, 0, 0, 1, 1])]; }
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; }

  private aim(b: Body, goal: number[]) {
    b.goal = goal;
    b.trip = Math.hypot(goal[0] - b.now[0], goal[1] - b.now[1]);
    b.start = [...b.now]; b.done = -1;
  }
  private run() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    let busy = false;
    for (const b of this.bodies.values()) {
      if (b.held && b.hand) {
        const near = 1 - Math.exp(-dt / 0.02), lift = 1 - Math.exp(-dt / 0.06);
        b.now[0] += (b.hand[0] - b.now[0]) * near; b.now[1] += (b.hand[1] - b.now[1]) * near; b.now[3] += (1.14 - b.now[3]) * lift;
        this.draw(b, 0);
        busy = true;
      }
      if (b.held || !b.now.length) continue;
      if (b.next) {
        busy = true;
        if (performance.now() >= b.next.at) { this.aim(b, b.next.goal); b.next = null; }
      }
      if (b.now.every((v, i) => v === b.goal[i])) continue;
      if (this.glide) {
        // The trip begins with the first frame that shows it, and a late frame slows it down instead of making it jump.
        b.done = b.done < 0 ? 0 : b.done + Math.min(34, dt * 1000);
        const k = Math.min(1, b.done / b.ms), n = b.via.length + 1;
        let e = (1 - Math.cos(Math.PI * k ** 0.8)) / 2, hop = e; // a little quicker to leave than to stop
        const at = b.goal.map((g, i) => b.start[i] + (g - b.start[i]) * e);
        if (n > 1) {
          // Several jumps are one movement: it only slows down on each square, and stops at the last one.
          const p = along(k, n) * n, leg = Math.min(n - 1, Math.floor(p)), u = p - leg;
          hop = u - (Math.sin(2 * Math.PI * u) / (2 * Math.PI)) * 0.6;
          const stops = [{ x: b.start[0], y: b.start[1] }, ...b.via, { x: b.goal[0], y: b.goal[1] }];
          at[0] = stops[leg].x + (stops[leg + 1].x - stops[leg].x) * hop;
          at[1] = stops[leg].y + (stops[leg + 1].y - stops[leg].y) * hop;
        }
        // Turning over waits until the cap is nearly there.
        at[4] = b.start[4] + (b.goal[4] - b.start[4]) * Math.min(1, Math.max(0, (k - 1 + 0.45 / n) / (0.45 / n)));
        b.now = k === 1 ? [...b.goal] : at;
        if (k === 1) b.via = []; else busy = true;
        this.draw(b, k === 1 ? 0 : Math.sin(Math.PI * hop));
        if (k === 1) b.raise = 0;
        continue;
      }
      const steps = Math.max(1, Math.round(dt / STEP)), h = dt / steps;
      let still = true;
      for (let i = 0; i < 5; i++) {
        const [k, c] = SPRING[i];
        for (let n = 0; n < steps; n++) {
          b.speed[i] += ((b.goal[i] - b.now[i]) * k - b.speed[i] * c) * h;
          b.now[i] += b.speed[i] * h;
        }
        if (Math.abs(b.goal[i] - b.now[i]) > REST[i] || Math.abs(b.speed[i]) > REST[i] * 20) still = false;
      }
      if (still) { b.now = [...b.goal]; b.speed = [0, 0, 0, 0, 0]; b.raise = 0; } else busy = true;
      this.draw(b);
    }
    this.frame = busy ? requestAnimationFrame(this.tick) : 0;
  };

  private draw(b: Body, arc?: number) {
    if (!b.now.length) return;
    const [x, y, rot, scale, side] = b.now;
    const left = b.trip > 1 && !b.held ? Math.min(1, Math.hypot(b.goal[0] - x, b.goal[1] - y) / b.trip) : 0;
    const lift = 1 + b.raise * (arc ?? Math.sin(Math.PI * left));
    // Never thinner than a sixth: it changes side there instead of vanishing on edge.
    const turn = Math.max(0.16, Math.abs(Math.cos(Math.PI * Math.max(0, Math.min(1, side)))));
    const s = Math.max(0.05, scale) * lift;
    b.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${(s * turn).toFixed(4)},${s.toFixed(4)})`;
    // The higher the cap, the further its shadow.
    if (b.shade) {
      const up = Math.max(0, s - 1) + (b.held ? 0.06 : 0);
      if (Math.abs(up - (b.up ?? -1)) > 0.002 || !up !== !b.up) { b.up = up; b.shade.style.transform = `translate3d(0,${(up * 90).toFixed(1)}%,0)`; }
    }
    const face = side >= 0.5;
    if (face !== b.shown) { b.shown = face; b.el.dataset.side = face ? 'face' : 'back'; }
  }
}
