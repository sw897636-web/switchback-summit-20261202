// The screenshot scenes behind ?shot=cover|start|drift|finish. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by the autopilot, so the frame is what a real race looks
// like and the same seed always gives the same frame.
import { LAPS, STEP } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { autopilotDrive, resetWorld, startRace, stepWorld } from './world.js';

/** The longest a scene runs before it gives up and paints what it has. */
const MAX_STEPS = 24000;

/** Run the autopilot until `done(world)` is true, or the step cap hits. */
function runUntil(world, done) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    stepWorld(world, autopilotDrive(world));
    if (done(world)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (cover, start, drift or finish) and return
 * the screen to draw over it. Any other name is the cover.
 */
export function stageShot(name, world) {
  resetWorld(world, world.selectedCar, world.selectedTrack);
  startRace(world);
  if (name === 'start') {
    // On the grid, first light on, rivals lined up ahead.
    for (let i = 0; i < Math.floor(0.9 / STEP); i += 1) stepWorld(world, { throttle: false, brake: false, steer: 0, drift: false });
    return { screen: SCREEN_COUNTDOWN };
  }
  if (name === 'drift') {
    // Race to the first hairpin, then hold the drift through it.
    runUntil(world, (w) => {
      const index = Math.floor((w.player.distance + 600) / 200) % w.track.count;
      return Math.abs(w.track.segments[index].curve) >= 4 && w.player.speed > 5000;
    });
    for (let i = 0; i < Math.floor(0.55 / STEP); i += 1) {
      const drive = autopilotDrive(world);
      drive.drift = true;
      stepWorld(world, drive);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    // A full race, autopilot to the line, so the results screen is real.
    runUntil(world, (w) => w.race.phase === 'finished');
    world.race.finalPosition = world.position;
    // A fresh profile has no stored best, so this first finish sets one.
    world.newBest = true;
    return { screen: SCREEN_OVER };
  }
  // Cover: lap 2, flat out on the start/finish straight, the checkered
  // gantry ahead, rivals alongside — track, car, lap, speed and finish line
  // all in one frame. Close enough to the line that the gantry is dead ahead
  // on the final straight, not hidden around the last bend.
  runUntil(world, (w) => w.player.distance >= 2 * w.track.length - 1200);
  return { screen: SCREEN_PLAY };
}

export { LAPS };
