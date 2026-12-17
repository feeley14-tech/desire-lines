/**
 * The park's ambient life: a couple of walkers, ducks, a dog chasing a ball, a kite, a reader on
 * a bench, and the odd flock of birds. Decoration only. Kept small and few so the board stays easy
 * to read. Positions are in square units (0..12); the caller sets the canvas transform.
 */
import { SIZE, colOf, createRng, manhattan, nextFloat, pick, rowOf, sideOf, type Park, type Rng } from '../rules';
import { benchCell, clearLine, nextStroll, pondCells, pondWander, strollable } from './ambient';

const TAU = Math.PI * 2;
const cx = (k: number) => colOf(k) + 0.5;
const cy = (k: number) => rowOf(k) + 0.5;

interface Walker {
  x: number;
  y: number;
  tx: number;
  ty: number;
  cell: number;
  prev: number;
  speed: number;
  heading: number;
  stride: number;
  coat: string;
  hair: string;
}

interface Duck {
  x: number;
  y: number;
  tx: number;
  ty: number;
  cell: number;
  heading: number;
  pause: number;
  drake: boolean;
}

interface Bird {
  x: number;
  y: number;
  vx: number;
  phase: number;
}

type DogMode = 'rest' | 'chase' | 'return';

export class Life {
  /** Today's crowd numbers: walkers drift toward busier ground. */
  crowd: readonly number[] = [];
  private rng: Rng;
  private walkers: Walker[] = [];
  private ducks: Duck[] = [];
  private birds: Bird[] = [];
  private birdTimer = 5;
  private owner: { x: number; y: number; cell: number } | null = null;
  private dog = { x: 0, y: 0, heading: 0, mode: 'rest' as DogMode, timer: 2, moving: false };
  private ball = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, flying: false, held: false };
  private kite: { x: number; y: number; dx: number; dy: number } | null = null;
  private reader: { x: number; y: number; heading: number } | null = null;
  readonly bench: number | null;

  constructor(
    private park: Park,
    seed: number,
  ) {
    this.rng = createRng(seed);
    const rng = this.rng;
    const land = Array.from({ length: SIZE * SIZE }, (_, k) => k).filter(
      (k) => strollable(park, k) && k !== park.start && k !== park.gate,
    );
    const open = (k: number, r: number) => land.filter((n) => manhattan(n, k) <= r).length;

    for (const [coat, hair] of [
      ['#c46f4c', '#4a3426'],
      ['#4f6f9e', '#d9c08a'],
    ]) {
      const cell = pick(rng, land);
      this.walkers.push({
        x: cx(cell),
        y: cy(cell),
        tx: cx(cell),
        ty: cy(cell),
        cell,
        prev: cell,
        speed: 0.42 + nextFloat(rng) * 0.15,
        heading: 0,
        stride: 0,
        coat,
        hair,
      });
    }

    const pond = pondCells(park);
    for (let i = 0; i < (pond.length >= 4 ? 2 : pond.length ? 1 : 0); i++) {
      const cell = pick(rng, pond);
      this.ducks.push({ x: cx(cell), y: cy(cell), tx: cx(cell), ty: cy(cell), cell, heading: nextFloat(rng) * TAU, pause: nextFloat(rng) * 2, drake: i === 0 });
    }

    this.bench = benchCell(park, seed);
    if (this.bench != null) {
      const k = this.bench;
      const side = sideOf(k);
      const inset = 0.32;
      const pos = {
        top: [cx(k), rowOf(k) + inset, Math.PI / 2],
        bottom: [cx(k), rowOf(k) + 1 - inset, -Math.PI / 2],
        left: [colOf(k) + inset, cy(k), 0],
        right: [colOf(k) + 1 - inset, cy(k), Math.PI],
      }[side];
      this.reader = { x: pos[0], y: pos[1], heading: pos[2] };
    }

    // Dog owner: a spot with plenty of open grass around it, not on the bench.
    const roomy = land.filter((k) => k !== this.bench && k !== park.fountain && open(k, 2) >= 10);
    if (roomy.length) {
      const cell = pick(rng, roomy);
      this.owner = { x: cx(cell) - 0.15, y: cy(cell), cell };
      this.dog.x = this.owner.x + 0.25;
      this.dog.y = this.owner.y + 0.1;
      this.ball.x = this.dog.x;
      this.ball.y = this.dog.y;
    }

    // Kite flyer: near an edge, kite drifting over the park toward the middle.
    const flyers = land.filter((k) => {
      const r = rowOf(k);
      const c = colOf(k);
      const nearEdge = Math.min(r, c, SIZE - 1 - r, SIZE - 1 - c) === 1;
      return nearEdge && k !== this.owner?.cell && k !== this.bench && manhattan(k, park.start) > 2 && manhattan(k, park.gate) > 2;
    });
    if (flyers.length) {
      const k = pick(rng, flyers);
      const dx = SIZE / 2 - cx(k);
      const dy = SIZE / 2 - cy(k);
      const len = Math.hypot(dx, dy) || 1;
      this.kite = { x: cx(k), y: cy(k), dx: dx / len, dy: dy / len };
    }
  }

  update(dt: number): void {
    const rng = this.rng;
    for (const w of this.walkers) {
      const d = Math.hypot(w.tx - w.x, w.ty - w.y);
      if (d <= w.speed * dt) {
        w.x = w.tx;
        w.y = w.ty;
        const next = nextStroll(this.park, this.crowd, rng, w.cell, w.prev);
        w.prev = w.cell;
        w.cell = next;
        w.tx = cx(next) + (nextFloat(rng) - 0.5) * 0.4;
        w.ty = cy(next) + (nextFloat(rng) - 0.5) * 0.4;
      } else {
        w.heading = Math.atan2(w.ty - w.y, w.tx - w.x);
        w.x += ((w.tx - w.x) / d) * w.speed * dt;
        w.y += ((w.ty - w.y) / d) * w.speed * dt;
        w.stride += dt * w.speed * 22;
      }
    }

    for (const duck of this.ducks) {
      if (duck.pause > 0) {
        duck.pause -= dt;
        continue;
      }
      const d = Math.hypot(duck.tx - duck.x, duck.ty - duck.y);
      const speed = 0.16;
      if (d <= speed * dt) {
        duck.pause = nextFloat(rng) * 3;
        duck.cell = pondWander(this.park, rng, duck.cell);
        duck.tx = cx(duck.cell) + (nextFloat(rng) - 0.5) * 0.44;
        duck.ty = cy(duck.cell) + (nextFloat(rng) - 0.5) * 0.44;
      } else {
        duck.heading = Math.atan2(duck.ty - duck.y, duck.tx - duck.x);
        duck.x += ((duck.tx - duck.x) / d) * speed * dt;
        duck.y += ((duck.ty - duck.y) / d) * speed * dt;
      }
    }

    this.updateDog(dt);

    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 16 + nextFloat(rng) * 12;
      const fromLeft = nextFloat(rng) < 0.5;
      const y = 1.5 + nextFloat(rng) * 9;
      for (let i = 0; i < 3; i++)
        this.birds.push({ x: fromLeft ? -1 - i * 0.5 : SIZE + 1 + i * 0.5, y: y + (i - 1) * 0.4, vx: fromLeft ? 1.4 : -1.4, phase: nextFloat(rng) * TAU });
    }
    for (const b of this.birds) {
      b.x += b.vx * dt;
      b.phase += dt * 9;
    }
    this.birds = this.birds.filter((b) => b.x > -3 && b.x < SIZE + 3);
  }

  private updateDog(dt: number): void {
    const o = this.owner;
    if (!o) return;
    const dog = this.dog;
    const ball = this.ball;
    if (ball.flying) {
      ball.t = Math.min(1, ball.t + dt / 0.9);
      ball.x = ball.fx + (ball.tx - ball.fx) * ball.t;
      ball.y = ball.fy + (ball.ty - ball.fy) * ball.t;
      if (ball.t >= 1) ball.flying = false;
    }
    const moveTo = (x: number, y: number, speed: number) => {
      const d = Math.hypot(x - dog.x, y - dog.y);
      dog.moving = d > 0.02;
      if (!dog.moving) return true;
      dog.heading = Math.atan2(y - dog.y, x - dog.x);
      const s = Math.min(d, speed * dt);
      dog.x += ((x - dog.x) / d) * s;
      dog.y += ((y - dog.y) / d) * s;
      return d <= speed * dt;
    };

    if (dog.mode === 'rest') {
      dog.moving = false;
      dog.timer -= dt;
      if (dog.timer > 0) return;
      for (let tries = 0; tries < 20; tries++) {
        const tx = o.x + (nextFloat(this.rng) - 0.5) * 5;
        const ty = o.y + (nextFloat(this.rng) - 0.5) * 5;
        const cell = Math.floor(ty) * SIZE + Math.floor(tx);
        if (Math.hypot(tx - o.x, ty - o.y) < 1.2) continue;
        if (!clearLine(this.park, o.x, o.y, tx, ty) || !clearLine(this.park, dog.x, dog.y, tx, ty)) continue;
        if (!strollable(this.park, cell)) continue;
        Object.assign(ball, { fx: o.x, fy: o.y - 0.05, tx, ty, t: 0, flying: true, held: false });
        dog.mode = 'chase';
        return;
      }
      dog.timer = 1;
    } else if (dog.mode === 'chase') {
      if (moveTo(ball.flying ? ball.tx : ball.x, ball.flying ? ball.ty : ball.y, 1.9) && !ball.flying) {
        ball.held = true;
        dog.mode = 'return';
      }
    } else {
      const done = moveTo(o.x + 0.26, o.y + 0.08, 1.3);
      ball.x = dog.x + Math.cos(dog.heading) * 0.13;
      ball.y = dog.y + Math.sin(dog.heading) * 0.13;
      if (done) {
        ball.held = false;
        dog.mode = 'rest';
        dog.heading = Math.PI;
        dog.timer = 1.5 + nextFloat(this.rng) * 2.5;
      }
    }
  }

  /** People, ducks and the dog: drawn on the ground, under the route lines. */
  drawGround(c: CanvasRenderingContext2D, t: number, px: number): void {
    for (const duck of this.ducks) drawDuck(c, duck, t, px);
    if (this.reader) {
      const r = this.reader;
      person(c, r.x, r.y, r.heading, '#7e8f5a', '#2f2a26', 0, false);
      // the open book in front
      c.save();
      c.translate(r.x + Math.cos(r.heading) * 0.11, r.y + Math.sin(r.heading) * 0.11);
      c.rotate(r.heading + Math.PI / 2);
      c.fillStyle = '#f7f1e1';
      c.fillRect(-0.055, -0.03, 0.11, 0.06);
      c.strokeStyle = 'rgba(80,60,40,0.5)';
      c.lineWidth = px;
      c.beginPath();
      c.moveTo(0, -0.03);
      c.lineTo(0, 0.03);
      c.stroke();
      c.restore();
    }
    if (this.kite) {
      const k = this.kite;
      person(c, k.x, k.y, Math.atan2(k.dy, k.dx), '#d29b3c', '#5b3b2a', 0, false);
    }
    for (const w of this.walkers) person(c, w.x, w.y, w.heading, w.coat, w.hair, w.stride, true);
    if (this.owner) {
      const o = this.owner;
      const b = this.ball;
      person(c, o.x, o.y, Math.atan2(b.y - o.y, b.x - o.x), '#8b5e83', '#e1c9a0', 0, false);
      drawDog(c, this.dog, t, px);
      drawBall(c, b);
    }
  }

  /** The kite and birds: above everything, small and soft. */
  drawSky(c: CanvasRenderingContext2D, t: number, px: number): void {
    if (this.kite) drawKite(c, this.kite, t, px);
    c.strokeStyle = 'rgba(40,42,36,0.7)';
    c.lineWidth = 1.5 * px;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const b of this.birds) {
      const f = Math.sin(b.phase) * 0.05;
      const y = b.y + Math.sin(b.x * 0.8) * 0.15;
      c.beginPath();
      c.moveTo(b.x - 0.1, y - f);
      c.lineTo(b.x, y + 0.02);
      c.lineTo(b.x + 0.1, y - f);
      c.stroke();
    }
  }
}

function shadow(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  c.fillStyle = 'rgba(20,30,10,0.2)';
  c.beginPath();
  c.ellipse(x + 0.025, y + 0.035, rx, ry, 0, 0, TAU);
  c.fill();
}

/** A person seen from above: shoulders and head, with feet stepping when walking. */
function person(c: CanvasRenderingContext2D, x: number, y: number, heading: number, coat: string, hair: string, stride: number, walking: boolean): void {
  shadow(c, x, y, 0.1, 0.07);
  c.save();
  c.translate(x, y);
  c.rotate(heading);
  if (walking) {
    const s = Math.sin(stride) * 0.05;
    c.fillStyle = '#3b3631';
    c.beginPath();
    c.ellipse(s, -0.04, 0.03, 0.018, 0, 0, TAU);
    c.ellipse(-s, 0.04, 0.03, 0.018, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = coat;
  c.beginPath();
  c.ellipse(0, 0, 0.055, 0.095, 0, 0, TAU);
  c.fill();
  c.fillStyle = hair;
  c.beginPath();
  c.arc(0.005, 0, 0.045, 0, TAU);
  c.fill();
  c.restore();
}

function drawDuck(c: CanvasRenderingContext2D, d: Duck, t: number, px: number): void {
  c.save();
  c.translate(d.x, d.y + Math.sin(t * 1.5 + d.x) * 0.006);
  c.rotate(d.heading);
  if (d.pause <= 0) {
    c.strokeStyle = 'rgba(235,248,255,0.35)';
    c.lineWidth = px;
    c.beginPath();
    c.moveTo(-0.08, -0.03);
    c.lineTo(-0.2, -0.08);
    c.moveTo(-0.08, 0.03);
    c.lineTo(-0.2, 0.08);
    c.stroke();
  }
  c.fillStyle = d.drake ? '#ece6d6' : '#9a7a56';
  c.beginPath();
  c.ellipse(0, 0, 0.085, 0.05, 0, 0, TAU);
  c.fill();
  c.fillStyle = d.drake ? '#2f6a45' : '#7a5d42';
  c.beginPath();
  c.arc(0.065, 0, 0.032, 0, TAU);
  c.fill();
  c.fillStyle = '#e39a3b';
  c.beginPath();
  c.ellipse(0.103, 0, 0.018, 0.011, 0, 0, TAU);
  c.fill();
  c.restore();
}

function drawDog(c: CanvasRenderingContext2D, dog: { x: number; y: number; heading: number; moving: boolean }, t: number, px: number): void {
  shadow(c, dog.x, dog.y, 0.09, 0.05);
  c.save();
  c.translate(dog.x, dog.y);
  c.rotate(dog.heading);
  const wag = Math.sin(t * (dog.moving ? 14 : 6)) * 0.5;
  c.strokeStyle = '#7d5232';
  c.lineWidth = 2 * px;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-0.08, 0);
  c.lineTo(-0.08 - Math.cos(wag) * 0.06, Math.sin(wag) * 0.06);
  c.stroke();
  c.fillStyle = '#9a6a42';
  c.beginPath();
  c.ellipse(0, 0, 0.085, 0.042, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#87593a';
  c.beginPath();
  c.arc(0.085, 0, 0.038, 0, TAU);
  c.fill();
  c.fillStyle = '#5e3c25';
  c.beginPath();
  c.ellipse(0.075, -0.035, 0.018, 0.012, 0.4, 0, TAU);
  c.ellipse(0.075, 0.035, 0.018, 0.012, -0.4, 0, TAU);
  c.fill();
  c.restore();
}

function drawBall(c: CanvasRenderingContext2D, b: { x: number; y: number; t: number; flying: boolean }): void {
  const h = b.flying ? 2.4 * b.t * (1 - b.t) : 0;
  c.fillStyle = 'rgba(20,30,10,0.22)';
  c.beginPath();
  c.ellipse(b.x, b.y + 0.02, 0.028, 0.016, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#e2db55';
  c.beginPath();
  c.arc(b.x, b.y - h, 0.026, 0, TAU);
  c.fill();
}

function drawKite(c: CanvasRenderingContext2D, k: { x: number; y: number; dx: number; dy: number }, t: number, px: number): void {
  const reach = 2.1 + Math.sin(t * 0.3) * 0.2;
  const kx = k.x + k.dx * reach + Math.sin(t * 0.5) * 0.3;
  const ky = k.y + k.dy * reach + Math.sin(t * 0.8) * 0.18 - 0.4;
  // string, sagging a little
  c.strokeStyle = 'rgba(250,246,232,0.55)';
  c.lineWidth = px;
  c.beginPath();
  c.moveTo(k.x + k.dx * 0.08, k.y + k.dy * 0.08);
  c.quadraticCurveTo((k.x + kx) / 2, (k.y + ky) / 2 + 0.35, kx, ky + 0.14);
  c.stroke();
  c.save();
  c.translate(kx, ky);
  c.rotate(Math.sin(t * 0.7) * 0.15);
  // tail
  c.strokeStyle = 'rgba(240,236,220,0.75)';
  c.beginPath();
  c.moveTo(0, 0.15);
  for (let i = 1; i <= 6; i++) c.lineTo(Math.sin(t * 2.2 + i) * 0.04, 0.15 + i * 0.06);
  c.stroke();
  c.fillStyle = '#e2735a';
  c.beginPath();
  c.moveTo(0, -0.19);
  c.lineTo(0.13, 0);
  c.lineTo(0, 0.15);
  c.closePath();
  c.fill();
  c.fillStyle = '#efbe58';
  c.beginPath();
  c.moveTo(0, -0.19);
  c.lineTo(-0.13, 0);
  c.lineTo(0, 0.15);
  c.closePath();
  c.fill();
  c.restore();
}
