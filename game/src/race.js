// The race itself: the countdown, the laps, the timing and the finish.
// Distances never wrap — a car's total distance is its progress — so the
// running order is just a sort, and a lap is a distance threshold.
import { LAPS, STEP } from './config.js';

export const EVENT_LAP = 16;
export const EVENT_FINISH = 32;
export const EVENT_COUNTDOWN = 64;

/** Countdown lights: three reds, then green. Each light lasts this long. */
export const COUNTDOWN_STEP = 0.8;

/** A fresh race on a track with a chosen car. */
export function createRace(track, car) {
  return {
    track,
    car,
    phase: 'title',
    countdown: 0,
    raceTime: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finalPosition: null,
    finalTime: null,
    finished: false,
  };
}

/** Lap number for a distance along the track (1-based, capped at LAPS). */
export function lapOf(race, distance) {
  return Math.min(LAPS, Math.floor(distance / race.track.length) + 1);
}

/** Running order: 1 + every rival further along than the player. */
export function positionOf(playerDistance, rivals) {
  let position = 1;
  for (const rival of rivals) {
    if (rival.distance > playerDistance) position += 1;
  }
  return position;
}

/** Ordinal words for the position readout. */
export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Begin the countdown from the grid. */
export function startCountdown(race) {
  race.phase = 'countdown';
  race.countdown = 0;
  race.raceTime = 0;
  race.lap = 1;
  race.lapStart = 0;
  race.lapTimes = [];
  race.bestLap = null;
  race.finalPosition = null;
  race.finalTime = null;
  race.finished = false;
}

/**
 * Advance the race clock one step. During the countdown the cars hold still;
 * in the race the lap counter and the finish are watched. Returns events.
 */
export function updateRace(race, playerDistance, dt) {
  let events = 0;
  if (race.phase === 'countdown') {
    race.countdown += dt;
    if (race.countdown >= COUNTDOWN_STEP * 4) {
      race.phase = 'race';
      events |= EVENT_COUNTDOWN;
    }
    return events;
  }
  if (race.phase !== 'race') return events;
  race.raceTime += dt;
  const lap = lapOf(race, playerDistance);
  if (lap > race.lap) {
    const lapTime = race.raceTime - race.lapStart;
    race.lapTimes.push(lapTime);
    if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
    race.lapStart = race.raceTime;
    race.lap = lap;
    events |= EVENT_LAP;
  }
  if (playerDistance >= LAPS * race.track.length && !race.finished) {
    race.finished = true;
    race.finalTime = race.raceTime;
    const lapTime = race.raceTime - race.lapStart;
    race.lapTimes.push(lapTime);
    if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
    race.phase = 'finished';
    events |= EVENT_FINISH;
  }
  return events;
}

/** Format seconds as M:SS.mmm for the timing readouts. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export { STEP };
