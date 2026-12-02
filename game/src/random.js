// A tiny seeded random generator (mulberry32): the same seed always deals the
// same roadside, the same rival wobble and the same screenshots.

export function createRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A number in [min, max). */
    range(min, max) {
      return min + (max - min) * next();
    },
    /** An integer in [min, max]. */
    int(min, max) {
      return Math.floor(min + (max - min + 1) * next());
    },
    /** True with probability `p`. */
    chance(p) {
      return next() < p;
    },
    /** One of the given items, each equally likely. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}
