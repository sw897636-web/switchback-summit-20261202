// The rival field: five cars, each with its own colour, silhouette and pace,
// racing their own line and rubber-banding gently so the field stays close
// for a whole race instead of spreading out and vanishing.
import { BASE_MAX_SPEED, CENTRIFUGAL, SEGMENT_LENGTH } from './config.js';
import { segmentAt } from './track.js';

export const RIVALS = [
  { name: 'Vera', color: '#ff5d5d', dark: '#a82e2e', shape: 'coupe', skill: 0.94, line: -0.45 },
  { name: 'Kip', color: '#4f8ef7', dark: '#2b55a8', shape: 'hatch', skill: 0.92, line: 0.4 },
  { name: 'Mara', color: '#b678e8', dark: '#7a3fa8', shape: 'muscle', skill: 0.93, line: 0.1 },
  { name: 'Juno', color: '#ff9f43', dark: '#b06a1e', shape: 'coupe', skill: 0.91, line: -0.15 },
  { name: 'Ash', color: '#7ee787', dark: '#3d8a4a', shape: 'hatch', skill: 0.89, line: 0.55 },
];

/** Five rivals on the grid, staggered ahead of the player. */
export function createRivals(random) {
  return RIVALS.map((spec, index) => ({
    ...spec,
    distance: 600 + index * 700,
    x: spec.line,
    speed: 0,
    wobble: random.range(0, Math.PI * 2),
    wobbleSpeed: random.range(0.4, 0.9),
  }));
}

/**
 * Advance one rival one step. `playerDistance` drives the rubber band: a car
 * far ahead eases off, a car far behind finds a little more pace.
 */
export function updateRival(rival, track, playerDistance, dt) {
  const maxSpeed = BASE_MAX_SPEED * rival.skill;
  const segment = segmentAt(track, rival.distance + SEGMENT_LENGTH * 0.5);
  const bend = Math.abs(segment.curve);
  // Corners cost speed: a hairpin takes a rival down to well under half.
  let target = maxSpeed * (1 - Math.min(0.6, bend * 0.11));
  const gap = rival.distance - playerDistance;
  if (gap > 6000) target *= 0.93;
  else if (gap < -6000) target *= 1.08;

  const accel = maxSpeed / 4.6;
  if (rival.speed < target) rival.speed = Math.min(target, rival.speed + accel * dt);
  else rival.speed = Math.max(target, rival.speed - accel * 1.6 * dt);

  // Drift toward their line, wobbling a little, and get flung wide by bends.
  const wobble = Math.sin(rival.wobble) * 0.25;
  rival.wobble += rival.wobbleSpeed * dt;
  const want = rival.line + wobble;
  rival.x += (want - rival.x) * Math.min(1, 1.4 * dt);
  rival.x -= CENTRIFUGAL * (rival.speed / maxSpeed) * segment.curve * 0.7 * dt;
  rival.x = Math.max(-1.1, Math.min(1.1, rival.x));

  rival.distance += rival.speed * dt;
  return rival;
}
