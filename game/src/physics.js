// The player's car: throttle, brakes, steering, drift, off-road drag,
// slipstream and bumps. One fixed step at a time; no Math.random here, so a
// seeded run always plays the same.
import {
  BASE_MAX_SPEED,
  CENTRIFUGAL,
  OFFROAD_MAX,
  SEGMENT_LENGTH,
  STEER_RATE,
} from './config.js';
import { segmentAt } from './track.js';

/** A fresh player state, sitting on the grid at the start line. */
export function createPlayer(car) {
  return {
    car,
    distance: 0,
    x: 0,
    speed: 0,
    steer: 0,
    drifting: false,
    offroad: false,
    slipstream: false,
    bump: 0,
  };
}

export const EVENT_OFFROAD = 1;
export const EVENT_DRIFT = 2;
export const EVENT_SLIPSTREAM = 4;
export const EVENT_BUMP = 8;

/**
 * Advance the player one step. `drive` is { throttle, brake, steer, drift }
 * with steer in [-1, 1]. `rivals` is the live rival list (for slipstream and
 * bumps). `sparks` collects particles the renderer draws. Returns events.
 */
export function updatePlayer(player, drive, track, rivals, sparks, dt) {
  const maxSpeed = BASE_MAX_SPEED * player.car.topSpeed;
  const accelRate = (maxSpeed / 4.5) * player.car.accel;
  const brakeRate = maxSpeed / 1.1;
  const coastRate = maxSpeed / 6;
  const speedRatio = player.speed / maxSpeed;
  const segment = segmentAt(track, player.distance + SEGMENT_LENGTH * 0.5);
  let events = 0;

  // Throttle, brake, coast.
  if (drive.throttle) player.speed += accelRate * dt;
  else if (drive.brake) player.speed -= brakeRate * dt;
  else player.speed -= coastRate * dt;

  // Drift: handbrake plus steering at speed. A drifting car holds its line
  // through a bend instead of being flung wide, and keeps more speed.
  const wantDrift = drive.drift && drive.steer !== 0 && player.speed > maxSpeed * 0.45;
  player.drifting = wantDrift;
  if (wantDrift) {
    events |= EVENT_DRIFT;
    player.speed -= maxSpeed * 0.06 * dt;
    if (sparks.length < 240) {
      sparks.push({
        x: player.x + (drive.steer > 0 ? -0.22 : 0.22),
        z: player.distance,
        age: 0,
        life: 0.7,
        kind: 'smoke',
        // Deterministic sideways jitter, hashed from the distance.
        jx: ((((player.distance * 2654435761) >>> 0) % 1000) / 1000 - 0.5) * 36,
      });
    }
  }

  // Steering: sharper when slow, and the drift lets the car rotate harder.
  const steerPower = STEER_RATE * player.car.grip * (wantDrift ? 1.7 : 1);
  player.steer = drive.steer;
  player.x += drive.steer * steerPower * (0.35 + 0.65 * speedRatio) * dt;

  // The bend throws the car outward; braking early is what keeps it on line.
  const fling = CENTRIFUGAL * speedRatio * segment.curve * (wantDrift ? 0.5 : 1);
  player.x -= fling * dt;
  player.x = Math.max(-2.4, Math.min(2.4, player.x));

  // Off the road: dragged down toward the off-road cap, kicking up dust.
  player.offroad = Math.abs(player.x) > 1;
  const cap = player.offroad ? maxSpeed * OFFROAD_MAX : maxSpeed;
  if (player.speed > cap) {
    player.speed -= (player.offroad ? maxSpeed * 1.4 : maxSpeed * 0.25) * dt;
    if (player.offroad) events |= EVENT_OFFROAD;
    if (player.offroad && sparks.length < 240 && Math.abs(player.speed) > maxSpeed * 0.2) {
      sparks.push({
        x: player.x + (player.x > 0 ? -0.25 : 0.25),
        z: player.distance,
        age: 0,
        life: 0.5,
        kind: 'dust',
        jx: ((((player.distance * 40503) >>> 0) % 1000) / 1000 - 0.5) * 30,
      });
    }
  }

  // Slipstream: tucked behind a rival, the car picks up speed for free.
  player.slipstream = false;
  for (const rival of rivals) {
    const dz = rival.distance - player.distance;
    if (dz > 0 && dz < 4200 && Math.abs(rival.x - player.x) < 0.35) {
      player.slipstream = true;
      events |= EVENT_SLIPSTREAM;
      break;
    }
  }
  if (player.slipstream && player.speed < maxSpeed * 1.08) {
    player.speed += maxSpeed * 0.12 * dt;
  }

  // Bumps: trading paint with a rival costs speed and shoves the car sideways.
  player.bump = Math.max(0, player.bump - dt * 3);
  for (const rival of rivals) {
    const dz = rival.distance - player.distance;
    if (Math.abs(dz) < 320 && Math.abs(rival.x - player.x) < 0.22) {
      player.speed *= 1 - 1.6 * dt;
      player.x += (player.x >= rival.x ? 1 : -1) * 0.9 * dt;
      player.bump = 1;
      events |= EVENT_BUMP;
      break;
    }
  }

  player.speed = Math.max(0, Math.min(maxSpeed * 1.08, player.speed));
  player.distance += player.speed * dt;
  return events;
}
