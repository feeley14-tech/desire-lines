# Desire Lines

A free daily game: see where everyone walked through the park yesterday, guess where they'll walk today, and take the quiet way. One route a day, weekly leagues of 12, five tiers.

The full design lives in the game design doc (shared separately). This repository is the real build, starting from the v10 prototype.

## Run it

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # rules tests
npm run build    # production build in dist/
```

## Layout

| Path | What it is |
| --- | --- |
| `src/rules/` | The game rules: park generation, pathfinding, scoring, the simulated crowd, leagues, the midnight-Eastern game clock. Pure TypeScript with no DOM, so the same code can run on a server later. |
| `src/game/localGame.ts` | Offline play: you plus 11 simulated rivals for a week. Stands in for the server until real players arrive. |
| `src/park/` | The living park (milestone 2): `renderer.ts` draws the canvas (worn ground, pond, flowerbeds, fountain, wall and gates, route lines), `life.ts` the ambient walkers, ducks, dog, kite, reader and birds, `ground.ts` and `ambient.ts` the pure helpers they share with the tests. Plain Canvas 2D, no extra libraries. |
| `src/main.ts`, `src/style.css`, `index.html` | The page. The square buttons sit on top of the park canvas and handle tapping and dragging. Milestone 3 rebuilds the screens. |
| `tests/` | Vitest tests for the rules and the offline week. |

## Milestones

1. **Foundation** (this): repository, rules module with tests, basic playable page.
2. **The living park** (in progress): animated board with grass wear, water, flowerbeds, fountain, touch drawing.
3. **Three screens**: Morning, Plan, League, plus Help.
4. **The reveal**: day-to-night timelapse and score card, ambient life, first sounds.
5. **Real players**: sign-in, saved routes, midnight Eastern close, weekly shuffled leagues with bots filling empty seats.
6. **Soft launch on the web**.
7. **Google Play**.
