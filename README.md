# sunset-gp-racing

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/khyrevenge399-web/sunset-gp-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/khyrevenge399-web/sunset-gp-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Grand Prix — Coral Coast Circuit

An original top-down arcade racing game, built for make.fun's **Make the best racing game** bounty. Race 3 laps around the winding Coral Coast Circuit against three AI rivals, hit the cyan boost pads, and don't kiss the walls.

Play it: open `game/index.html` from any static server (for example `node serve.ts`, then http://localhost:8080). It plays offline in a desktop browser — no network requests, no external libraries, keyboard + mouse.

## How to race

| Control | Action |
|---|---|
| ↑ / W | Accelerate |
| ↓ / S | Brake & reverse |
| ← → / A D | Steer |
| Space | Drift (handbrake) |
| P | Pause |
| R | Restart race |
| M | Mute |
| Enter / click | Start / race again |

You are **COMET #7** (orange). Beat **VEX #3**, **NOVA #12** and **BLITZ #21**.

## Features

- Winding closed circuit with grass, sand runoff, red/white kerbs and a checkered start/finish line
- Arcade driving feel: acceleration, braking, speed-sensitive steering, drift with skid marks, off-track slowdown, wall scrapes
- 3 laps, race timer, lap times, best lap, live position (P1–P4), speed readout and minimap
- 3 AI opponents with their own racing lines, corner braking and rubber-banding to keep the field close
- Cyan boost pads, countdown start, pause, results screen with full standings, restart
- Synthesised WebAudio sound: engine hum, skid, scrape thud, lap chimes, finish fanfare — no audio files
- Deterministic seeded track and scenery, so replays and screenshots are stable

## Files

- `game/index.html` + `game/src/` — the whole game (plain canvas 2D, ES modules)
  - `config.js` — constants, track shape, car definitions
  - `track.js` — spline track geometry and lap-distance math
  - `physics.js` — car physics, collisions, boost pads
  - `ai.js` — opponents and autopilot
  - `audio.js` — synthesised sound
  - `render.js` — track, cars, HUD and screens
  - `input.js` — keyboard + mouse
  - `main.js` — race state, laps, timing, main loop
  - `shots.js` — screenshot staging (`?shot=start|play|end`)
- `main.ts` — hands the game in with the kit's vendored `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game running in headless Chromium

## License

0BSD — see [LICENSE](LICENSE).
