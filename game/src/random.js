// A tiny seeded random generator (mulberry32) so screenshot scenes and the
// kickoff coin toss play out the same way for the same seed.
export function makeRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from a seeded generator. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one element of an array with a seeded generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
