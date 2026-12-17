/**
 * Draws the living park on a canvas: worn ground that shows the crowd numbers, the pond with
 * ripples and ducks, flowerbeds, the fountain, the low wall with its two gates, ambient life,
 * and the route lines. The square buttons sit on top of the canvas and handle all input,
 * so the numbers are always drawn above everything here.
 *
 * Calm by design: slow motion, about 30 frames a second, and a still picture when the
 * device asks for reduced motion.
 */
import { SIZE, colOf, isBed, isPond, neighbors, rowOf, seedFromString, sideOf, createRng, nextFloat, type Park, type Rng } from '../rules';
import { WEAR, wearOf } from './ground';
import { Life } from './life';

export interface Scene {
  park: Park;
  /** Crowd number per square: drives how worn the ground looks. */
  values: readonly number[];
  /** Today minus yesterday per square, for the "what changed" glow; null hides it. */
  deltas: readonly number[] | null;
  route: readonly number[];
  best: readonly number[] | null;
  league: readonly (readonly number[])[] | null;
}

/** Width of the low wall around the lawn, in CSS pixels. Matches `.park` padding in style.css. */
export const WALL = 10;
const TAU = Math.PI * 2;
const LEAGUE_COLORS = ['#e07a5f', '#81b29a', '#f2cc8f', '#6d7bb8', '#9c89b8', '#f0a6ca', '#c3c9e8', '#5fa8d3', '#c97c5d', '#a3c47a', '#e9c46a'];
const FLOWERS = ['#f28fb0', '#f6d06b', '#c6a6f0', '#fff4e0', '#f39a6b'];

const cx = (k: number) => colOf(k) + 0.5;
const cy = (k: number) => rowOf(k) + 0.5;
const parkSeed = (p: Park) => seedFromString(`${p.start}/${p.gate}/${p.fountain}/${p.terrain.join(',')}`);

interface Sprig {
  x: number;
  y: number;
  len: number;
  ph: number;
}

export class ParkView {
  private ctx: CanvasRenderingContext2D;
  private ground = document.createElement('canvas');
  private groundKey = '';
  private scene: Scene | null = null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private cell = 1;
  private tufts: Sprig[] = [];
  private reeds: Sprig[] = [];
  private rings: Sprig[] = [];
  private life: Life | null = null;
  private lifeSeed = 0;
  private time = 0;
  private last = 0;
  private running = false;
  private reduced: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    mq.addEventListener('change', (e) => {
      this.reduced = e.matches;
      this.start();
    });
    new ResizeObserver(() => {
      this.resize();
      this.draw();
    }).observe(canvas);
    this.resize();
    this.start();
  }

  set(scene: Scene): void {
    this.scene = scene;
    const seed = parkSeed(scene.park);
    if (!this.life || seed !== this.lifeSeed) {
      this.life = new Life(scene.park, seed);
      this.lifeSeed = seed;
    }
    this.life.crowd = scene.values;
    this.draw();
  }

  private start(): void {
    if (this.running || this.reduced) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    if (this.reduced) {
      this.running = false;
      return;
    }
    requestAnimationFrame(this.frame);
    const dt = (now - this.last) / 1000;
    if (dt < 1 / 32) return; // about 30 frames a second is plenty and saves battery
    this.last = now;
    const step = Math.min(dt, 0.1);
    this.time += step;
    this.life?.update(step);
    this.draw();
  };

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = r.width;
    this.h = r.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.cell = (this.w - 2 * WALL) / SIZE;
    this.groundKey = '';
  }

  /** Switches the context to square units: (0,0) is the lawn's top-left corner, 1 = one square. */
  private toSquares(c: CanvasRenderingContext2D): void {
    const s = this.dpr * this.cell;
    c.setTransform(s, 0, 0, s, this.dpr * WALL, this.dpr * WALL);
  }

  private draw(): void {
    const s = this.scene;
    if (!s || this.w < 10) return;
    this.paintGround(s);
    const c = this.ctx;
    const t = this.time;
    const px = 1 / this.cell;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.drawImage(this.ground, 0, 0);
    this.toSquares(c);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    this.drawTufts(c, t, px);
    this.drawWater(c, t, px);
    this.drawFountain(c, s.park.fountain, t, px);
    this.life?.drawGround(c, t, px);

    if (s.league) {
      s.league.forEach((route, i) => {
        const o = (i - 5) * 0.03;
        c.strokeStyle = LEAGUE_COLORS[i % LEAGUE_COLORS.length];
        c.lineWidth = 2 * px;
        polyline(c, route, o);
      });
    }
    if (s.best && s.best.length > 1) {
      c.strokeStyle = '#0b2410';
      c.lineWidth = 0.17;
      polyline(c, s.best);
      c.strokeStyle = '#3dff6e';
      c.lineWidth = 0.09;
      polyline(c, s.best);
    }
    if (s.route.length > 1) this.drawFootsteps(c, s.route, px);
    this.life?.drawSky(c, t, px);
  }

  // ---- the still layer: wall, lawn, wear, beds, pond, fountain basin, gates -------------
  private paintGround(s: Scene): void {
    const key = `${this.canvas.width}x${this.canvas.height}|${parkSeed(s.park)}|${s.values.join(',')}|${s.deltas?.join(',') ?? ''}`;
    if (key === this.groundKey) return;
    this.groundKey = key;
    const park = s.park;
    const g = this.ground.getContext('2d')!;
    this.ground.width = this.canvas.width;
    this.ground.height = this.canvas.height;
    const rng = createRng(parkSeed(park) ^ 0x5eed);
    const rand = (a: number, b: number) => a + nextFloat(rng) * (b - a);

    // Wall
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#b6a47f';
    g.beginPath();
    g.roundRect(0, 0, this.w, this.h, 14);
    g.fill();
    const shades = ['#c4b38f', '#ad9b77', '#bcab87', '#cbbb98'];
    for (let x = 3; x < this.w - 3; x += 15) {
      for (const y of [2, this.h - WALL + 2]) {
        g.fillStyle = shades[Math.floor(rand(0, shades.length))];
        g.beginPath();
        g.roundRect(x, y, 12, WALL - 4, 2);
        g.fill();
      }
    }
    for (let y = WALL + 3; y < this.h - WALL - 3; y += 15) {
      for (const x of [2, this.w - WALL + 2]) {
        g.fillStyle = shades[Math.floor(rand(0, shades.length))];
        g.beginPath();
        g.roundRect(x, y, WALL - 4, 12, 2);
        g.fill();
      }
    }

    this.toSquares(g);
    const px = 1 / this.cell;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Lawn with soft mottling
    g.fillStyle = WEAR[0].color;
    g.fillRect(0, 0, SIZE, SIZE);
    g.save();
    g.beginPath();
    g.rect(0, 0, SIZE, SIZE);
    g.clip();
    for (let i = 0; i < 260; i++) {
      g.fillStyle = nextFloat(rng) < 0.5 ? 'rgba(82,132,58,0.3)' : 'rgba(104,152,72,0.25)';
      g.beginPath();
      g.ellipse(rand(0, SIZE), rand(0, SIZE), rand(0.15, 0.45), rand(0.1, 0.3), rand(0, TAU), 0, TAU);
      g.fill();
    }
    g.restore();

    // Ground wear: each level is a track joined to neighbours at least as worn, so busy squares
    // read as paths. Higher levels paint over lower ones.
    const door = (k: number) => k === park.start || k === park.gate;
    const walkable = (k: number) => !isPond(park, k) && !isBed(park, k) && !door(k);
    const wear = s.values.map((v, k) => (walkable(k) ? wearOf(v) : 0));
    for (let level = 1; level <= 4; level++) {
      const style = WEAR[level];
      g.strokeStyle = style.color;
      g.fillStyle = style.color;
      g.lineWidth = style.width;
      g.beginPath();
      for (let k = 0; k < SIZE * SIZE; k++) {
        if (wear[k] < level) continue;
        for (const n of neighbors(k)) {
          if ((n > k && wear[n] >= level) || door(n)) {
            g.moveTo(cx(k), cy(k));
            g.lineTo(cx(n), cy(n));
          }
        }
      }
      g.stroke();
      for (let k = 0; k < SIZE * SIZE; k++) {
        if (wear[k] < level) continue;
        g.beginPath();
        g.arc(cx(k), cy(k), style.width / 2, 0, TAU);
        g.fill();
      }
      for (let k = 0; k < SIZE * SIZE; k++) {
        if (wear[k] !== level) continue;
        const x = cx(k);
        const y = cy(k);
        if (level === 2) {
          g.fillStyle = 'rgba(182,155,107,0.75)';
          for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.ellipse(x + rand(-0.25, 0.25), y + rand(-0.25, 0.25), rand(0.06, 0.12), rand(0.04, 0.08), rand(0, TAU), 0, TAU);
            g.fill();
          }
        } else if (level === 3) {
          g.fillStyle = 'rgba(140,108,70,0.6)';
          for (let i = 0; i < 5; i++) {
            g.beginPath();
            g.arc(x + rand(-0.3, 0.3), y + rand(-0.3, 0.3), rand(0.015, 0.03), 0, TAU);
            g.fill();
          }
        } else if (level === 4) {
          g.fillStyle = 'rgba(150,170,175,0.3)';
          g.beginPath();
          g.ellipse(x + rand(-0.2, 0.2), y + rand(-0.2, 0.2), rand(0.1, 0.16), rand(0.05, 0.08), rand(0, TAU), 0, TAU);
          g.fill();
          g.fillStyle = '#58402c';
          for (let i = 0; i < 3; i++) {
            const fx = x + rand(-0.3, 0.3);
            const fy = y + rand(-0.3, 0.3);
            const a = rand(0, TAU);
            for (const side of [-1, 1]) {
              g.beginPath();
              g.ellipse(fx + Math.cos(a + Math.PI / 2) * 0.045 * side + Math.cos(a) * 0.03 * side, fy + Math.sin(a + Math.PI / 2) * 0.045 * side + Math.sin(a) * 0.03 * side, 0.032, 0.018, a, 0, TAU);
              g.fill();
            }
          }
        }
        g.fillStyle = style.color;
      }
    }

    // Flowerbeds: low stone border, dark soil, mixed flowers
    for (let k = 0; k < SIZE * SIZE; k++) {
      if (!isBed(park, k)) continue;
      const x = colOf(k);
      const y = rowOf(k);
      g.fillStyle = '#a3916d';
      g.beginPath();
      g.roundRect(x + 0.06, y + 0.06, 0.88, 0.88, 0.12);
      g.fill();
      g.fillStyle = '#6a4d35';
      g.beginPath();
      g.roundRect(x + 0.12, y + 0.12, 0.76, 0.76, 0.08);
      g.fill();
      g.fillStyle = '#4c7a37';
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(x + rand(0.2, 0.8), y + rand(0.2, 0.8), rand(0.05, 0.08), 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 8; i++) {
        const fx = x + rand(0.2, 0.8);
        const fy = y + rand(0.2, 0.8);
        g.fillStyle = FLOWERS[Math.floor(rand(0, FLOWERS.length))];
        g.beginPath();
        g.arc(fx, fy, 0.055, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(120,80,30,0.6)';
        g.beginPath();
        g.arc(fx, fy, 0.018, 0, TAU);
        g.fill();
      }
    }

    // Pond: a dark rim and lighter water, joined across neighbouring pond squares
    const pond = Array.from({ length: SIZE * SIZE }, (_, k) => k).filter((k) => isPond(park, k));
    for (const [color, r] of [
      ['#3b7d99', 0.58],
      ['#5aa2c1', 0.5],
    ] as const) {
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = r * 2;
      g.beginPath();
      for (const k of pond) for (const n of neighbors(k)) if (n > k && isPond(park, n)) {
        g.moveTo(cx(k), cy(k));
        g.lineTo(cx(n), cy(n));
      }
      g.stroke();
      for (const k of pond) {
        g.beginPath();
        g.arc(cx(k), cy(k), r, 0, TAU);
        g.fill();
      }
    }

    // Fountain basin (the water and spray are animated)
    {
      const x = cx(park.fountain);
      const y = cy(park.fountain);
      g.fillStyle = '#d9cfb8';
      g.beginPath();
      g.arc(x, y, 0.46, 0, TAU);
      g.fill();
      g.fillStyle = '#a99f88';
      g.beginPath();
      g.arc(x, y, 0.4, 0, TAU);
      g.fill();
      g.fillStyle = '#78c0dc';
      g.beginPath();
      g.arc(x, y, 0.35, 0, TAU);
      g.fill();
      g.fillStyle = '#cfc6b0';
      g.beginPath();
      g.arc(x, y, 0.08, 0, TAU);
      g.fill();
    }

    // Start and Gate: gravel squares and an opening in the wall with two posts
    const wallW = WALL / this.cell;
    for (const k of [park.start, park.gate]) {
      const x = colOf(k);
      const y = rowOf(k);
      g.fillStyle = '#dccb9f';
      g.beginPath();
      g.roundRect(x + 0.03, y + 0.03, 0.94, 0.94, 0.1);
      g.fill();
      const side = sideOf(k);
      const gap: [number, number, number, number] =
        side === 'top' ? [x, -wallW, 1, wallW] : side === 'bottom' ? [x, SIZE, 1, wallW] : side === 'left' ? [-wallW, y, wallW, 1] : [SIZE, y, wallW, 1];
      g.fillRect(...gap);
      g.fillStyle = 'rgba(150,130,95,0.6)';
      for (let i = 0; i < 10; i++) {
        g.beginPath();
        g.arc(x + rand(0.1, 0.9), y + rand(0.1, 0.9), rand(0.012, 0.025), 0, TAU);
        g.fill();
      }
      g.fillStyle = '#7f6e4d';
      const post = 0.09;
      if (side === 'top' || side === 'bottom') {
        g.fillRect(x - post / 2, gap[1], post, wallW);
        g.fillRect(x + 1 - post / 2, gap[1], post, wallW);
      } else {
        g.fillRect(gap[0], y - post / 2, wallW, post);
        g.fillRect(gap[0], y + 1 - post / 2, wallW, post);
      }
    }

    // Bench against the wall for the reader
    const bench = this.life?.bench;
    if (bench != null) {
      const x = colOf(bench);
      const y = rowOf(bench);
      const side = sideOf(bench);
      const r: [number, number, number, number] =
        side === 'top' ? [x + 0.18, y + 0.06, 0.64, 0.16] : side === 'bottom' ? [x + 0.18, y + 0.78, 0.64, 0.16] : side === 'left' ? [x + 0.06, y + 0.18, 0.16, 0.64] : [x + 0.78, y + 0.18, 0.16, 0.64];
      g.fillStyle = 'rgba(20,30,10,0.2)';
      g.fillRect(r[0] + 0.03, r[1] + 0.04, r[2], r[3]);
      g.fillStyle = '#8a6440';
      g.fillRect(...r);
      g.strokeStyle = 'rgba(60,40,20,0.5)';
      g.lineWidth = px;
      g.beginPath();
      if (r[2] > r[3]) {
        g.moveTo(r[0], r[1] + r[3] / 2);
        g.lineTo(r[0] + r[2], r[1] + r[3] / 2);
      } else {
        g.moveTo(r[0] + r[2] / 2, r[1]);
        g.lineTo(r[0] + r[2] / 2, r[1] + r[3]);
      }
      g.stroke();
    }

    // A faint grid so squares can still be counted
    g.strokeStyle = 'rgba(25,45,20,0.1)';
    g.lineWidth = px;
    g.beginPath();
    for (let i = 1; i < SIZE; i++) {
      g.moveTo(i, 0);
      g.lineTo(i, SIZE);
      g.moveTo(0, i);
      g.lineTo(SIZE, i);
    }
    g.stroke();

    // What changed overnight: red glow got busier, purple glow got quieter
    if (s.deltas) {
      s.deltas.forEach((d, k) => {
        if (!d || isPond(park, k)) return;
        const a = Math.min(0.8, 0.18 + 0.09 * Math.abs(d));
        const rgb = d > 0 ? '214,78,48' : '140,92,214';
        const grad = g.createRadialGradient(cx(k), cy(k), 0, cx(k), cy(k), 0.62);
        grad.addColorStop(0, `rgba(${rgb},${a})`);
        grad.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(colOf(k) - 0.15, rowOf(k) - 0.15, 1.3, 1.3);
      });
    }

    this.placeSprigs(park, wear, rng);
  }

  /** Grass tufts on untrodden grass, reeds on the pond's edge, ripple spots on the water. */
  private placeSprigs(park: Park, wear: readonly number[], rng: Rng): void {
    const rand = (a: number, b: number) => a + nextFloat(rng) * (b - a);
    this.tufts = [];
    this.reeds = [];
    this.rings = [];
    for (let k = 0; k < SIZE * SIZE; k++) {
      if (isPond(park, k)) {
        this.rings.push({ x: cx(k) + rand(-0.25, 0.25), y: cy(k) + rand(-0.25, 0.25), len: rand(3.5, 5.5), ph: rand(0, 10) });
        for (const n of neighbors(k)) {
          if (isPond(park, n) || nextFloat(rng) < 0.4) continue;
          const ex = (cx(k) + cx(n)) / 2 - (cx(n) - cx(k)) * 0.1;
          const ey = (cy(k) + cy(n)) / 2 - (cy(n) - cy(k)) * 0.1;
          for (let i = 0; i < 3; i++) {
            const o = rand(-0.35, 0.35);
            this.reeds.push({ x: ex + (cy(n) - cy(k)) * o, y: ey + (cx(n) - cx(k)) * o, len: rand(0.2, 0.32), ph: rand(0, TAU) });
          }
        }
        continue;
      }
      if (isBed(park, k) || k === park.start || k === park.gate || k === park.fountain || k === this.life?.bench) continue;
      const count = wear[k] === 0 ? 5 : wear[k] === 1 ? 2 : 0;
      for (let i = 0; i < count; i++) {
        const a = rand(0, TAU);
        const d = rand(0.3, 0.44);
        this.tufts.push({ x: cx(k) + Math.cos(a) * d, y: cy(k) + Math.sin(a) * d + 0.05, len: rand(0.09, 0.15), ph: rand(0, TAU) });
      }
    }
  }

  // ---- the moving layer -------------------------------------------------------------
  private drawTufts(c: CanvasRenderingContext2D, t: number, px: number): void {
    c.lineWidth = 1.4 * px;
    for (const [color, scale] of [
      ['#457a32', 1],
      ['#7db357', 0.7],
    ] as const) {
      c.strokeStyle = color;
      c.beginPath();
      for (const tf of this.tufts) {
        const sway = 0.2 * Math.sin(t * 1.1 + tf.ph + tf.x * 0.5);
        for (const a of scale === 1 ? [-0.45, 0, 0.45] : [0.1]) {
          c.moveTo(tf.x, tf.y);
          c.lineTo(tf.x + Math.sin(a + sway) * tf.len * scale, tf.y - Math.cos(a + sway) * tf.len * scale);
        }
      }
      c.stroke();
    }
  }

  private drawWater(c: CanvasRenderingContext2D, t: number, px: number): void {
    c.lineWidth = 1.2 * px;
    for (const r of this.rings) {
      for (const shift of [0, 0.5]) {
        const p = ((t + r.ph) / r.len + shift) % 1;
        c.strokeStyle = `rgba(236,248,255,${0.4 * (1 - p)})`;
        c.beginPath();
        c.ellipse(r.x, r.y, 0.04 + 0.3 * p, (0.04 + 0.3 * p) * 0.7, 0, 0, TAU);
        c.stroke();
      }
    }
    // reeds with brown heads
    c.strokeStyle = '#557c3a';
    c.lineWidth = 1.4 * px;
    c.beginPath();
    for (const r of this.reeds) {
      const sway = 0.12 * Math.sin(t * 0.9 + r.ph);
      c.moveTo(r.x, r.y);
      c.lineTo(r.x + Math.sin(sway) * r.len, r.y - Math.cos(sway) * r.len);
    }
    c.stroke();
    c.fillStyle = '#7a5434';
    for (const r of this.reeds) {
      const sway = 0.12 * Math.sin(t * 0.9 + r.ph);
      c.beginPath();
      c.ellipse(r.x + Math.sin(sway) * r.len * 0.85, r.y - Math.cos(sway) * r.len * 0.85, 0.016, 0.04, sway, 0, TAU);
      c.fill();
    }
  }

  private drawFountain(c: CanvasRenderingContext2D, k: number, t: number, px: number): void {
    const x = cx(k);
    const y = cy(k);
    for (const shift of [0, 0.5]) {
      const p = (t / 2.4 + shift) % 1;
      c.strokeStyle = `rgba(240,252,255,${0.5 * (1 - p)})`;
      c.lineWidth = 1.2 * px;
      c.beginPath();
      c.arc(x, y, 0.1 + 0.24 * p, 0, TAU);
      c.stroke();
    }
    c.fillStyle = 'rgba(240,252,255,0.85)';
    for (let i = 0; i < 12; i++) {
      const p = (t * 0.8 + i / 12) % 1;
      const a = (i * TAU) / 12 + 0.3;
      const d = 0.28 * p;
      const lift = 0.3 * 4 * p * (1 - p);
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 - lift, 0.018, 0, TAU);
      c.fill();
    }
    c.strokeStyle = 'rgba(236,250,255,0.85)';
    c.lineWidth = 0.035;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - 0.2 - 0.025 * Math.sin(t * 5));
    c.stroke();
  }

  /** Your route: a soft yellow ribbon with footprints walking along it. */
  private drawFootsteps(c: CanvasRenderingContext2D, route: readonly number[], px: number): void {
    c.strokeStyle = 'rgba(70,48,0,0.3)';
    c.lineWidth = 0.42;
    polyline(c, route);
    c.strokeStyle = 'rgba(248,226,110,0.62)';
    c.lineWidth = 0.36;
    polyline(c, route);
    c.fillStyle = '#fff1a8';
    c.strokeStyle = 'rgba(90,60,0,0.55)';
    c.lineWidth = px;
    let carry = 0.12;
    let foot = 0;
    for (let i = 1; i < route.length; i++) {
      const x0 = cx(route[i - 1]);
      const y0 = cy(route[i - 1]);
      const dx = cx(route[i]) - x0;
      const dy = cy(route[i]) - y0; // segments are always one square long
      for (let d = carry; d < 1; d += 0.25) {
        const side = foot++ % 2 ? 1 : -1;
        c.beginPath();
        c.ellipse(x0 + dx * d - dy * side * 0.07, y0 + dy * d + dx * side * 0.07, 0.06, 0.037, Math.atan2(dy, dx), 0, TAU);
        c.fill();
        c.stroke();
        carry = d + 0.25 - 1;
      }
    }
  }
}

function polyline(c: CanvasRenderingContext2D, route: readonly number[], offset = 0): void {
  c.beginPath();
  route.forEach((k, i) => (i ? c.lineTo(cx(k) + offset, cy(k) + offset) : c.moveTo(cx(k) + offset, cy(k) + offset)));
  c.stroke();
}
