# Notes for Claude

- The game rules live in `src/rules/` and must stay free of DOM and browser APIs (they will run on a server too). Every random choice goes through the seeded `Rng` in `src/rules/rng.ts`, never `Math.random()`.
- Lower scores are better. A route's score = for each square after Start: today's crowd cost (0-9) + terrain (flowerbed 4) + 1 per step, minus the fountain bonus if the route visits the fountain (`fountainBonus(share)` = 20 at nobody, 0 at half, -20 at everyone).
- The day closes for every player at midnight Eastern Time (`gameDay()` in `src/rules/time.ts`).
- Leagues are 12 players, reshuffled every week within a tier; bots fill empty seats (`formLeagues`).
- Run `npm test` and `npm run typecheck` before committing. Add a test for every rules change.
- Sean is the product owner: keep the gameplay simple, phone-first, and calm (no flashy effects).
