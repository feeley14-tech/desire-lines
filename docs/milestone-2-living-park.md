# Milestone 2: the living park

Goal: replace the flat coloured grid with an animated, top-down park that players read at a glance. Gameplay and rules do not change (`src/rules/` stays as is).

## Ground wear shows traffic

Every square keeps its number, and the ground underneath shows the range:

| Crowd level | Ground |
| --- | --- |
| 0 | Tall, lush grass that sways slightly |
| 1-2 | Grass with a faint flattened trail |
| 3-5 | Trampled grass, light brown patches |
| 6-7 | Bare dirt path |
| 8-9 | Mud with footprints |

A small key on the screen explains the ground levels.

## Fixed features

- Pond: real moving water with ripples and a couple of ducks; reeds at the edge. No entry.
- Flowerbeds: bright mixed flowers with a low border, so walking through clearly costs something (+4).
- Fountain: animated water.
- Start and Gate: park gates in a low wall around the edge.

## Ambient life (decoration only)

A handful at once: walkers, a dog chasing a ball, a kite, birds, someone reading on a bench. Never enough to make the board hard to read.

## Lines

- Your route: a warm yellow ribbon of footsteps.
- Best possible route (after results): bright green line, drawn under the numbers.
- League routes: thin lines in 11 colours, only on request.
- "What changed" view: red glow = busier overnight, purple glow = quieter.

## Style

Soft, flat 2D with gentle texture, closer to a picture book than to realism. Greens and warm earth tones. Calm: no flashing or slot-machine effects. Phone-first, portrait; the 12 x 12 park must stay readable on a phone.

## Suggested tech

PixiJS (2D WebGL) for the park layer, keeping the existing route drawing (tap or drag across neighbouring squares, tap the previous square to step back) and the rest of the page as is for now. Milestone 3 rebuilds the screens.
