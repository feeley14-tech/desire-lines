import {
  CELLS,
  FOUNTAIN_SWING,
  SIZE,
  TIERS,
  WEEK_DAYS,
  areNeighbors,
  colOf,
  isBed,
  isPond,
  rowOf,
  shortestSteps,
  yesterdaysPrice,
} from './rules';
import { closeDay, newWeek, nextDay, standings, weekVerdict, type WeekState } from './game/localGame';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIER_COLORS = ['#d39a5e', '#c9d1d6', '#f2c94c', '#9ee6df', '#b9d7ff'];
const STORAGE_KEY = 'desire-lines:offline-week:v1';

type View = 'yesterday' | 'today' | 'changed';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let state: WeekState = load() ?? newWeek(0);
let view: View = 'changed';
let weekOver = false;

function load(): WeekState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const s = raw ? (JSON.parse(raw) as WeekState) : null;
    return s && s.version === 1 ? s : null;
  } catch {
    return null;
  }
}
const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

// ---- board -------------------------------------------------------------
const lawn = $('lawn');
const cells: HTMLButtonElement[] = [];
for (let i = 0; i < CELLS; i++) {
  const b = document.createElement('button');
  b.className = 'cell';
  b.dataset.i = String(i);
  lawn.appendChild(b);
  cells.push(b);
}

const heatColor = (v: number) => {
  const f = v / 9;
  return `hsl(${105 - f * 75} ${40 + f * 10}% ${42 - f * 8}%)`;
};
const changeColor = (d: number) =>
  d > 0 ? `hsl(12 ${45 + d * 4}% ${44 - d * 1.5}%)` : d < 0 ? `hsl(268 ${32 - d * 4}% ${44 + d * 1.5}%)` : '#3d5c40';

function render(): void {
  const s = state;
  const park = s.park;
  const out = s.outcome;
  const here = s.route[s.route.length - 1];
  const planning = !out;
  const v: View = planning ? 'yesterday' : view;
  const shown = v === 'yesterday' ? s.yesterday : out!.cost;

  $('sub').textContent = `${TIERS[s.tier]} league · week ${s.week + 1} · ${DAYS[s.day]}`;
  $('park').classList.toggle('past', v === 'yesterday');
  $('mode').textContent = planning
    ? "Yesterday's footprints. Where will everyone walk today?"
    : v === 'yesterday'
      ? "Yesterday's footprints"
      : v === 'today'
        ? "Today's crowd"
        : 'What changed overnight: red got busier, purple got quieter';

  const nextOptions = planning && here !== park.gate ? new Set(cellsNextTo(here)) : new Set<number>();
  for (let i = 0; i < CELLS; i++) {
    const b = cells[i];
    const value = shown[i];
    const delta = out ? out.cost[i] - s.yesterday[i] : 0;
    b.className = 'cell';
    b.style.background = v === 'changed' ? changeColor(delta) : heatColor(value);
    let label = '';
    if (isPond(park, i)) b.classList.add('pond');
    else if (i === park.start || i === park.gate) {
      b.classList.add('door');
      label = i === park.start ? 'Start' : 'Gate';
    } else label = String(value);
    if (isBed(park, i)) b.classList.add('bed');
    if (i === park.fountain) b.classList.add('fountain');
    if (s.route.includes(i)) b.classList.add('on');
    if (nextOptions.has(i)) b.classList.add('next');
    const tag =
      v === 'changed' && delta && !isPond(park, i) && (s.route.includes(i) || out?.bestRoute.includes(i))
        ? `<span class="tag ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲' + delta : '▼' + -delta}</span>`
        : '';
    b.innerHTML = `<span class="n">${label}</span>${tag}`;
    b.setAttribute(
      'aria-label',
      `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}: ${isPond(park, i) ? 'pond' : `${v === 'yesterday' ? 'yesterday' : 'today'} ${value}`}${isBed(park, i) ? ', flowerbed plus 4' : ''}${i === park.fountain ? ', fountain' : ''}`,
    );
  }

  const pt = (k: number) => `${colOf(k) + 0.5},${rowOf(k) + 0.5}`;
  const line = (route: number[], color: string, width: number) =>
    `<polyline points="${route.map(pt).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>`;
  let svg = '';
  if (out) svg += line(out.bestRoute, '#0b2410', 9) + line(out.bestRoute, 'var(--best)', 5);
  if (s.route.length > 1) svg += line(s.route, 'var(--sun)', 4);
  $('lines').innerHTML = svg;

  // Bar
  const steps = s.route.length - 1;
  const shortest = shortestSteps(park);
  $('bar-score').textContent = String(out ? out.myScore : yesterdaysPrice(park, s.route, s.yesterday));
  $('bar-score-label').textContent = out ? 'your score' : "yesterday's price";
  $('bar-steps').textContent = String(steps);
  $('bar-steps-label').textContent = steps > shortest ? `steps (shortest ${shortest}, +${steps - shortest})` : `steps (shortest ${shortest})`;
  const fb = out?.fountainBonus;
  $('bar-fountain').textContent = fb == null ? `±${FOUNTAIN_SWING}` : fb > 0 ? `−${fb}` : fb < 0 ? `+${-fb}` : '0';

  // Controls
  $<HTMLButtonElement>('undo').disabled = !planning || steps === 0;
  $<HTMLButtonElement>('clear').disabled = !planning || steps === 0;
  $('lock').hidden = !planning;
  $<HTMLButtonElement>('lock').disabled = here !== park.gate;
  $('skip').hidden = !planning || steps > 0;
  $('next').hidden = planning;
  $('next').textContent = weekOver ? 'Start next week' : s.day === WEEK_DAYS - 1 ? 'See final standings' : `Play ${DAYS[s.day + 1]}`;
  $('toggles').hidden = planning;
  document.querySelectorAll<HTMLButtonElement>('#toggles .chip').forEach((c) => c.classList.toggle('on', c.dataset.view === view));

  // Result card
  const result = $('result');
  result.hidden = !out;
  if (out) {
    const price = yesterdaysPrice(park, s.route, s.yesterday);
    const gap = out.myScore - out.bestScore;
    const pct = Math.round(out.fountainShare * 100);
    const fountainLine =
      out.fountainBonus > 0
        ? `${pct}% of walkers went to the fountain, so it was worth −${out.fountainBonus}.`
        : out.fountainBonus < 0
          ? `${pct}% of walkers went to the fountain, so it cost +${-out.fountainBonus}.`
          : `${pct}% of walkers went to the fountain, so it was worth nothing today.`;
    result.innerHTML = out.missed
      ? `<p>You missed today, so you score ${out.myScore}: the worst score in your league plus 10.</p>`
      : `<div class="nums"><div><b>${price}</b>yesterday's price</div><div><b>${out.myScore}</b>your score</div><div><b style="color:var(--best)">${out.bestScore}</b>best possible</div></div>
         <p>${gap === 0 ? 'Perfect day: you found the quietest route.' : `The green line is the quietest route in hindsight, ${gap} points better.`}</p>
         <p>${fountainLine}</p>`;
    if (weekOver) {
      const v2 = weekVerdict(s);
      result.innerHTML += `<p><b>Week over: you finished ${v2.place} of 12.</b> ${
        v2.movement === 'up' ? `You move up to ${TIERS[v2.nextTier]}.` : v2.movement === 'down' ? `You drop to ${TIERS[v2.nextTier]}.` : `You stay in ${TIERS[s.tier]}.`
      }</p>`;
    }
  }

  // League
  const done = s.myScores.length;
  $('league-title').textContent = `${TIERS[s.tier]} league${done ? ` after ${DAYS[done - 1]}` : ''}`;
  $('col-today').textContent = done ? DAYS[done - 1] : 'Today';
  $('week').innerHTML = DAYS.map(
    (d, i) => `<div class="${i === s.day && !out ? 'now' : ''}">${d}<span>${s.myScores[i] ?? ''}</span></div>`,
  ).join('');
  const rows = standings(s);
  const canDrop = s.tier > 0;
  $('table').innerHTML = rows
    .map(
      (r, i) =>
        `<tr class="${r.me ? 'me' : ''} ${i === 3 ? 'cut' : ''} ${canDrop && i === 9 ? 'drop' : ''}"><td>${r.place}</td><td>${escapeHtml(r.name)}</td><td class="n">${r.today ?? '–'}</td><td class="n">${done ? r.total : '–'}</td></tr>`,
    )
    .join('');
  $('league-note').textContent =
    s.tier === TIERS.length - 1
      ? 'Yellow line: top 3 are champions. Red line: bottom 3 drop.'
      : `Yellow line: top 3 move up to ${TIERS[s.tier + 1]}.${canDrop ? ` Red line: bottom 3 drop to ${TIERS[s.tier - 1]}.` : ''}`;
  $('tiers').innerHTML = TIERS.map(
    (t, i) => `<button data-tier="${i}" class="${i === s.tier ? 'on' : ''}" style="background:${TIER_COLORS[i]}" aria-label="Start a new week in ${t}">${t}</button>`,
  ).join('');
}

const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function cellsNextTo(cell: number): number[] {
  return cells
    .map((_, i) => i)
    .filter((i) => areNeighbors(cell, i) && !isPond(state.park, i) && !state.route.includes(i));
}

// ---- drawing a route ---------------------------------------------------
function step(i: number | null): void {
  if (i == null || state.outcome) return;
  const r = state.route;
  const last = r[r.length - 1];
  if (i === last) return;
  if (r.length > 1 && i === r[r.length - 2]) {
    r.pop(); // stepping back onto the previous square undoes a step
  } else {
    if (last === state.park.gate || !areNeighbors(last, i) || r.includes(i) || isPond(state.park, i)) return;
    if (r.length > SIZE * SIZE) return;
    r.push(i);
  }
  save();
  render();
}

let dragging = false;
const cellAtPoint = (e: PointerEvent): number | null => {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.cell');
  return el && lawn.contains(el) ? Number(el.dataset.i) : null;
};
lawn.addEventListener('pointerdown', (e) => {
  dragging = true;
  step(cellAtPoint(e));
});
window.addEventListener('pointermove', (e) => dragging && step(cellAtPoint(e)));
window.addEventListener('pointerup', () => (dragging = false));
window.addEventListener('pointercancel', () => (dragging = false));
lawn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    step(Number((e.target as HTMLElement).dataset.i));
  }
});

// ---- buttons -----------------------------------------------------------
$('undo').onclick = () => {
  if (!state.outcome && state.route.length > 1) state.route.pop();
  save();
  render();
};
$('clear').onclick = () => {
  if (!state.outcome) state.route = [state.park.start];
  save();
  render();
};
$('lock').onclick = () => {
  if (state.outcome || state.route[state.route.length - 1] !== state.park.gate) return;
  closeDay(state);
  view = 'changed';
  save();
  render();
};
$('skip').onclick = () => {
  if (state.outcome) return;
  closeDay(state, true);
  save();
  render();
};
$('next').onclick = () => {
  if (weekOver) {
    const v = weekVerdict(state);
    state = newWeek(v.nextTier, state.week + 1);
    weekOver = false;
  } else if (!nextDay(state)) {
    weekOver = true;
  }
  save();
  render();
};
$('toggles').addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
  if (!chip) return;
  view = chip.dataset.view as View;
  render();
});
$('tiers').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tier]');
  if (!b) return;
  state = newWeek(Number(b.dataset.tier));
  weekOver = false;
  save();
  render();
});
const help = $<HTMLDialogElement>('help');
$('help-open').onclick = () => help.showModal();
$('help-close').onclick = () => help.close();
if (!localStorage.getItem('desire-lines:seen-help')) {
  localStorage.setItem('desire-lines:seen-help', '1');
  help.showModal();
}

render();
