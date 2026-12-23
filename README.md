# Comet Kart — Lantern Harbor Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/michealrunninghigh-glitch/kart-racer-game/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/michealrunninghigh-glitch/kart-racer-game/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete kart racer in the browser: eight karts on a harbour circuit at
dusk — lanterns strung along both kerbs, headlights on, a gold YOU marker
so you never lose your kart — three laps, drift-charged mini-turbos, item boxes that bend the race
back toward the pack, a dirt shortcut through the lighthouse hairpin, and
a podium with full results. No build step, no dependencies, no network —
every sound is synthesised and every pixel is drawn by the game's own code.

## Play

Serve `game/` with any static server:

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

- **↑ / W** accelerate, **↓ / S** brake and reverse, **← → / A D** steer
- **Shift** drifts — hold it through a corner to charge a mini-turbo
  (blue sparks, then orange for the big one), release to boost
- **Space / E / click** uses the item in your slot; **P** pause, **M**
  mute, **R** restart. Touch: drag the left side to steer, hold the right
  side for gas, tap the drawn DRIFT / ITEM pads.

## The race

You start fourth of eight. The Lantern Harbor circuit runs clockwise from
the south quay through harbour esses, a lighthouse hairpin and a fast
sweep past the grandstand. Kerbs mark the edge, grass costs grip, tyre
stacks bounce you back, and two boost pads reward the brave line. A dirt
shortcut chords the hairpin: shorter, slower, and the only place the
strong item boxes hide — taking it is a decision, not a free win.

Items are rolled by position, so leaders mostly defend and trailers mostly
attack: **Chili Turbo** and **Triple Chili** boost, **Bubble Shield**
blocks one hit, **Oil Slick** spins whoever crosses it, and the **Comet
Shell** hunts the kart ahead with a capped turn rate you can genuinely
dodge. A hit spins you exactly once; brief invulnerability stops chain
spins. Seven named rivals drive the racing line with their own skill and
item habits, with catch-up capped at 4% so comebacks come from items and
lines, not rubber-banding.

## Structure

One clear job per file, so the outline reads like the game:

- `game/src/track.js` — circuit spline, shortcut, surfaces, grid slots
- `game/src/kart.js` — grip/drift physics, mini-turbo, collisions, hits
- `game/src/ai.js` — rival drivers, racing line, item timing, catch-up cap
- `game/src/items.js` — position-weighted roulette, boxes, slicks, comets
- `game/src/race.js` — countdown, laps, ranking, finish order (pure sim)
- `game/src/render.js` — harbour, track, karts and effects on canvas
- `game/src/hud.js` — lap counter, standings, item slot, minimap, podium
- `game/src/input.js` / `audio.js` — keyboard/mouse/touch, WebAudio synth
- `game/src/main.js` — screens, fixed-step loop, `?shot=` screenshot states

## Verify

```sh
node tools/test.mjs    # physics, drift, laps, roulette, full-race, determinism
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in dossier
```

The headless tests drive the same simulation the browser runs: all eight
karts finish three laps, the same seed twice gives identical standings,
and last place rolls attack items several times more often than first.
Screenshot states are deterministic too: `?shot=grid|race|item|finish&seed=7`.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
