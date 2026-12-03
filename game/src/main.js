// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, play, paused and race over. Behind the title the world runs an
// autopilot race as an attract mode.
//
// ?seed=N fixes the roadside and the rivals. ?shot=cover|start|drift|finish
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BASE_MAX_SPEED, BEST_KEY, CARS, STEP, TRACKS } from './config.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_TITLE, createInput } from './input.js';
import { COUNTDOWN_STEP, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_LAP, formatTime } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { autopilotDrive, createWorld, resetWorld, startRace, stepWorld } from './world.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const carParam = Number.parseInt(params.get('car') ?? '0', 10);
const trackParam = Number.parseInt(params.get('track') ?? '0', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed, Number.isInteger(carParam) ? carParam % CARS.length : 0, Number.isInteger(trackParam) ? trackParam % TRACKS.length : 0);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest(trackId) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    return stored[trackId] ?? null;
  } catch {
    return null;
  }
}

function saveBest(trackId, seconds) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    stored[trackId] = seconds;
    window.localStorage.setItem(BEST_KEY, JSON.stringify(stored));
  } catch {
    // Storage can be off (private windows): the best time lasts this visit.
  }
}

world.best[world.track.definition.id] = readBest(world.track.definition.id);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastLit = -1;

  function announce(message) {
    status.textContent = message;
  }

  /** The attract race behind the title: autopilot, restarting when it ends. */
  function attract() {
    if (world.race.phase === 'title' || world.race.phase === 'finished') {
      resetWorld(world, world.selectedCar, world.selectedTrack);
      startRace(world);
    }
    stepWorld(world, autopilotDrive(world));
  }

  function beginRace() {
    audio.unlock();
    resetWorld(world, world.selectedCar, world.selectedTrack);
    startRace(world);
    screen = SCREEN_COUNTDOWN;
    lastLit = -1;
    announce(`Racing ${world.track.definition.name} in the ${world.player.car.name}.`);
  }

  function endRace() {
    world.race.finalPosition = world.position;
    const best = readBest(world.track.definition.id);
    world.newBest = best === null || world.race.finalTime < best;
    if (world.newBest) saveBest(world.track.definition.id, world.race.finalTime);
    screen = SCREEN_OVER;
    audio.finish();
    announce(`Finished ${world.position} of ${world.rivals.length + 1} in ${formatTime(world.race.finalTime)}.`);
  }

  function handleTitleClick(click) {
    if (!click) return;
    for (const button of renderer.buttons()) {
      if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
        audio.unlock();
        if (button.id === 'start') beginRace();
        else if (button.id.startsWith('car-')) world.selectedCar = Number(button.id.slice(4));
        else if (button.id.startsWith('track-')) {
          world.selectedTrack = Number(button.id.slice(6));
          resetWorld(world, world.selectedCar, world.selectedTrack);
        }
        return;
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      handleTitleClick(input.takeClick());
      if (actions & ACTION_CONFIRM) beginRace();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_TITLE) {
        resetWorld(world, world.selectedCar, world.selectedTrack);
        screen = SCREEN_TITLE;
        announce('Switchback Summit. Choose a car and a track.');
      } else if (actions & ACTION_CONFIRM) {
        beginRace();
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      attract();
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      const events = stepWorld(world, { throttle: false, brake: false, steer: 0, drift: false });
      const lit = Math.floor(world.race.countdown / COUNTDOWN_STEP);
      if (lit > lastLit && lit < 3) {
        audio.countBeep(false);
        lastLit = lit;
      }
      if (events & EVENT_COUNTDOWN) {
        audio.countBeep(true);
        screen = SCREEN_PLAY;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = stepWorld(world, input.drive());
    audio.update(world.player.speed / (BASE_MAX_SPEED * world.player.car.topSpeed), world.player.drifting, world.player.offroad, true);
    if (events & EVENT_LAP) audio.lapBeep();
    if (events & EVENT_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
      step();
      accumulator -= STEP;
      if (screen === SCREEN_OVER) {
        accumulator = 0;
        break;
      }
    }
    if (screen === SCREEN_PAUSED) accumulator = 0;
    input.setTouchVisible(screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN || screen === SCREEN_PAUSED);
    renderer.draw(world, screen);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Switchback Summit. Choose a car and a track, then start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
