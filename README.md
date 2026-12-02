# Switchback Summit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sw897636-web/switchback-summit-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sw897636-web/switchback-summit-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A make.fun bounty entry for ["Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000): a pseudo-3D mountain-pass sprint. Three laps, five rivals, one hairpin that forgives nothing.

## The game

You drive a rally car up a mountain pass against five rivals — Vera, Kip, Mara, Juno and Ash — each with their own colour, silhouette and pace. The field rubber-bands gently, so the race stays close to the line.

- **Three cars that play differently**: Comet (balanced coupe), Boulder (heavy muscle car, fastest on the straights, late on the brakes), Wasp (light hatch, darts off the line).
- **Two tracks that play differently**: Summit Loop (day, long sweepers, one hairpin, a climb to the clouds) and Ember Descent (sunset, tight S-bends, blind crests).
- **Corners reward braking early**: a hairpin cannot be held at full speed — brake early or drift through it on the handbrake. Sweepers stay flat-out.
- **Slipstream**: tuck behind a rival and pick up speed for free.
- **Feel**: 3-2-1-GO lights, drift smoke, off-road dust, speed lines at full throttle, engine hum and skid hiss (WebAudio, synthesized live), a lap counter, speed readout, live position, best-lap times and a track-shape minimap.

## How to play

Open `game/index.html` in a desktop browser — no build step, no network requests, all files local.

- **Arrows / WASD** — drive (up accelerates, down brakes, left/right steer)
- **Space** — handbrake drift (hold while steering through a bend)
- **P** — pause, **M** — mute, **Enter** — confirm, **T** — back to the title
- Mouse: click the car and track cards on the title screen, or START RACE.

Win the race by finishing first after 3 laps. Your best total time per track is kept in the browser.

## How it is built

Pure static files under `game/`: ES modules with one job each (`config`, `track`, `physics`, `opponents`, `race`, `render`, `audio`, `input`, `shots`, `world`, `main`). The road is rendered in pseudo-3D from a data-driven track definition; the simulation runs at a fixed 60 steps a second and is seeded, so the same seed always replays the same race. Screenshots are staged with an autopilot (`?shot=cover|start|drift|finish&seed=1`) and taken from a real browser render.

Run it locally with `node serve.ts`, then open http://localhost:8080. Verify the submission package with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` (writes `out/dossier.json`).
