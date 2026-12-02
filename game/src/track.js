// The road: a track definition becomes a list of segments, each with a curve,
// a height, and roadside decor placed by a seeded random. Segments are the
// unit the renderer projects and the physics drives along.
import { ROAD_WIDTH, SEGMENT_LENGTH } from './config.js';

/** Smoothstep easing: 0 at t=0, 1 at t=1, flat at both ends. */
function smooth(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * A section's curve ramps in over its first quarter and out over its last
 * quarter, so the road never kinks where one section meets the next.
 */
function sectionCurve(target, t) {
  return target * smooth(t / 0.25) * (1 - smooth((t - 0.75) / 0.25));
}

/** A roadside thing: pines, rocks, signs and flags, drawn by the renderer. */
function makeDecor(random, index) {
  const roll = random.next();
  if (roll < 0.42) return { kind: 'pine', side: random.chance(0.5) ? -1 : 1, offset: random.range(1.6, 4.2), scale: random.range(0.8, 1.5) };
  if (roll < 0.58) return { kind: 'rock', side: random.chance(0.5) ? -1 : 1, offset: random.range(1.5, 3.4), scale: random.range(0.6, 1.3) };
  if (roll < 0.66) return { kind: 'sign', side: random.chance(0.5) ? -1 : 1, offset: 1.35, scale: 1 };
  if (index % 25 === 0) return { kind: 'flag', side: index % 50 === 0 ? -1 : 1, offset: 1.3, scale: 1 };
  return null;
}

/**
 * Expand a track definition into segments. Returns the segments, the total
 * length in world units, and a centre-line polyline for the minimap.
 */
export function buildTrack(definition, seed) {
  const random = { next: null };
  let state = (seed >>> 0) || 0x9e3779b9;
  random.next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const chance = (p) => random.next() < p;
  const range = (min, max) => min + (max - min) * random.next();

  const segments = [];
  let y = 0;
  for (const section of definition.sections) {
    const startY = y;
    const endY = y + section.hill;
    for (let n = 0; n < section.len; n += 1) {
      const t = section.len === 1 ? 1 : n / (section.len - 1);
      const index = segments.length;
      segments.push({
        index,
        curve: sectionCurve(section.curve, t),
        y: startY + (endY - startY) * smooth(t),
        decor: index > 2 && index % 2 === 0 ? makeDecor({ next: random.next, chance, range }, index) : null,
        // World-space anchor, filled in below once the curve is known.
        x: 0,
        z: index * SEGMENT_LENGTH,
      });
    }
    y = endY;
  }

  // Walk the centre line the way the renderer does — lateral offset
  // accumulates the curves — so the minimap shows the track's true shape,
  // bends and all, instead of a near-straight line.
  let x = 0;
  let dx = 0;
  const outline = [];
  for (const segment of segments) {
    outline.push({ x, z: segment.z });
    segment.x = x;
    x += dx;
    dx += segment.curve;
  }

  return {
    definition,
    segments,
    count: segments.length,
    length: segments.length * SEGMENT_LENGTH,
    outline,
  };
}

/** The segment under a distance along the track (wraps past the finish line). */
export function segmentAt(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / SEGMENT_LENGTH) % track.count];
}

/** Fraction of the way through the segment under a distance. */
export function segmentFraction(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  return (wrapped % SEGMENT_LENGTH) / SEGMENT_LENGTH;
}

export { ROAD_WIDTH };
