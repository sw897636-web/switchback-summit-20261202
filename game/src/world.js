// The world: everything that changes when the game runs, in one place.
// main.js drives it live; shots.js drives it with an autopilot to stage the
// screenshot scenes. One fixed step at a time, seeded, so a run replays.
import { CARS, CENTRIFUGAL, STEER_RATE, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createPlayer, updatePlayer } from './physics.js';
import { createRivals, updateRival } from './opponents.js';
import { createRace, lapOf, positionOf, startCountdown, updateRace } from './race.js';

export const EVENT_BUMP = 8;
export const EVENT_LAP = 16;
export const EVENT_FINISH = 32;
export const EVENT_COUNTDOWN = 64;

/** A fresh world for a car and a track, sitting on the title screen. */
export function createWorld(seed, carIndex, trackIndex) {
  const world = {
    seed,
    cars: CARS,
    tracks: TRACKS,
    selectedCar: carIndex,
    selectedTrack: trackIndex,
    track: null,
    player: null,
    rivals: [],
    race: null,
    sparks: [],
    time: 0,
    position: 1,
    shake: 0,
    flash: null,
    flashUntil: 0,
    newBest: false,
    best: {},
  };
  resetWorld(world, carIndex, trackIndex);
  return world;
}

/** Rebuild the track, cars and race for a new selection. */
export function resetWorld(world, carIndex, trackIndex) {
  world.selectedCar = carIndex;
  world.selectedTrack = trackIndex;
  const random = createRandom(world.seed + trackIndex * 7919 + carIndex * 104729);
  world.track = buildTrack(world.tracks[trackIndex], world.seed + trackIndex * 131);
  world.player = createPlayer(world.cars[carIndex]);
  world.rivals = createRivals(random);
  world.race = createRace(world.track, world.cars[carIndex]);
  world.sparks = [];
  world.time = 0;
  world.position = 1;
  world.shake = 0;
  world.flash = null;
  world.flashUntil = 0;
  world.newBest = false;
}

/** Start a race from the grid: cars line up, lights count down. */
export function startRace(world) {
  world.player.distance = 0;
  world.player.x = 0;
  world.player.speed = 0;
  world.rivals.forEach((rival, i) => {
    rival.distance = 600 + i * 700;
    rival.x = rival.line;
    rival.speed = 0;
  });
  world.sparks = [];
  world.flash = null;
  startCountdown(world.race);
}

/** Age and drop dead smoke and dust puffs. */
function ageSparks(world, dt) {
  for (let i = world.sparks.length - 1; i >= 0; i -= 1) {
    const spark = world.sparks[i];
    spark.age += dt;
    spark.z -= world.player.speed * dt * 0.4;
    if (spark.age >= spark.life) world.sparks.splice(i, 1);
  }
}

/**
 * One fixed step of the race. During the countdown the cars hold still;
 * in the race the player, the rivals and the clock all advance. Returns the
 * events of the step (lap, finish, bump, countdown done).
 */
export function stepWorld(world, drive, dt = STEP) {
  const { race, player, rivals } = world;
  world.drive = drive;
  let events = 0;
  if (race.phase === 'countdown' || race.phase === 'race') {
    events |= updateRace(race, player.distance, dt);
  }
  if (race.phase === 'race') {
    events |= updatePlayer(player, drive, world.track, rivals, world.sparks, dt);
    for (const rival of rivals) updateRival(rival, world.track, player.distance, dt);
    world.position = positionOf(player.distance, rivals);
    if (events & EVENT_BUMP) world.shake = 1;
    world.shake = Math.max(0, world.shake - dt * 2.5);
    if (events & EVENT_LAP) {
      world.flash = race.lap > 3 ? '' : race.lap === 3 ? 'FINAL LAP' : `LAP ${race.lap}`;
      world.flashUntil = world.time + 1.6;
    }
  }
  ageSparks(world, dt);
  world.time += dt;
  return events;
}

/**
 * The fastest a car can hold a bend of `bend` without being flung wide:
 * steering authority against the centrifugal push. Hairpins need under half
 * speed; sweepers stay flat-out. Drifting halves the push, so a drift holds
 * a hairpin at speed — at the cost of the drift's own speed bleed.
 */
function holdableSpeed(bend) {
  // Steering authority is STEER_RATE * (0.35 + 0.65r); the push is
  // CENTRIFUGAL * r * bend. Solve for the speed ratio r that just holds.
  const push = CENTRIFUGAL * bend - 0.65 * STEER_RATE;
  if (push <= 0) return 1;
  return Math.min(1, (0.35 * STEER_RATE) / push);
}

/**
 * The autopilot: brakes early for bends, holds the inside line, drifts the
 * hairpins. It reads the road ahead, never the screen, so it steers the same
 * way in a screenshot scene as in the attract mode behind the title.
 */
export function autopilotDrive(world) {
  const { player, track } = world;
  const maxSpeed = 12000 * player.car.topSpeed;
  const brakeRate = maxSpeed / 1.1;
  // Braking profile: for every bend ahead, the fastest speed now that still
  // lets the car slow to that bend's holdable speed in time. Only brakes as
  // much as the nearest hard bend demands, never for a distant one.
  const windowDistance = player.speed * 0.9 + 1600;
  const segmentsAhead = Math.ceil(windowDistance / 200);
  const here = Math.floor(player.distance / 200);
  let targetSpeed = maxSpeed;
  let bendNow = 0;
  for (let i = 0; i <= segmentsAhead; i += 1) {
    const bend = Math.abs(track.segments[(here + i) % track.count].curve);
    if (i <= 2) bendNow = Math.max(bendNow, bend);
    const cornerSpeed = maxSpeed * holdableSpeed(bend) * 0.95;
    const distance = i * 200;
    const allowedNow = Math.sqrt(cornerSpeed * cornerSpeed + 2 * brakeRate * distance);
    targetSpeed = Math.min(targetSpeed, allowedNow);
  }
  // Steer at the bend just ahead, toward its inside.
  const steerIndex = Math.floor((player.distance + player.speed * 0.9) / 200) % track.count;
  const ahead = track.segments[steerIndex];
  const inside = -ahead.curve * 0.28;
  const wantX = Math.max(-0.8, Math.min(0.8, inside));
  const steer = Math.max(-1, Math.min(1, (wantX - player.x) * 2.2));
  // Drift the hairpin under the car: it holds the line at speed where
  // braking would crawl. Only when already in the bend, not approaching it.
  const drift = bendNow >= 4 && player.speed > maxSpeed * 0.55 && Math.abs(steer) > 0.4;
  return {
    throttle: player.speed < targetSpeed,
    brake: player.speed > targetSpeed * 1.02,
    steer,
    drift,
  };
}

/** The lap the player is on, for the HUD. */
export function currentLap(world) {
  return lapOf(world.race, world.player.distance);
}
