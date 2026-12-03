// Sunset Grand Prix — shared constants, track shape and car definitions.
// Original game: a top-down 3-lap circuit racer on the fictional Coral Coast Circuit.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 96;
export const WORLD_W = 3200;
export const WORLD_H = 2200;

// Control points of the circuit centreline (world coords, y down). A winding
// coastal loop: fast sweeper, hairpin, S-curves, long back straight.
export const TRACK_POINTS = [
  [420, 420], [950, 260], [1520, 300], [2080, 240], [2620, 380],
  [2920, 760], [2720, 1120], [2920, 1480], [2620, 1840], [1980, 1960],
  [1400, 1980], [750, 1900], [300, 1420], [220, 940],
  [260, 620],
];

// Two boost pads, as fractions of lap distance.
export const BOOST_PADS = [0.32, 0.68];

// Deterministic seed so replays and screenshots are stable.
export const SEED = 20261203;

export const CARS = [
  { name: 'COMET', number: 7, color: '#ff7a1a', dark: '#c24e00', stripe: '#ffffff', skill: 1.0, isPlayer: true },
  { name: 'VEX', number: 3, color: '#19c2b8', dark: '#0d7a74', stripe: '#eafffb', skill: 0.94, isPlayer: false },
  { name: 'NOVA', number: 12, color: '#a55eea', dark: '#6c33a8', stripe: '#ffffff', skill: 0.90, isPlayer: false },
  { name: 'BLITZ', number: 21, color: '#37c837', dark: '#1f7a1f', stripe: '#eaffea', skill: 0.86, isPlayer: false },
];

export const GRASS_A = '#3f8f3a';
export const GRASS_B = '#377f33';
export const SAND = '#d9c27a';
export const ASPHALT = '#3a3f46';
export const ASPHALT_EDGE = '#23262b';
export const KERB_RED = '#e33b2f';
export const KERB_WHITE = '#f4f1e6';

/** mulberry32 — tiny deterministic RNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clamp a value into [lo, hi]. */
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Format seconds as M:SS.mmm */
export function formatTime(t) {
  if (!Number.isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + s.toFixed(3).padStart(6, '0');
}

/** Format seconds as M:SS.m (short, for the HUD). */
export function formatTimeShort(t) {
  if (!Number.isFinite(t) || t <= 0) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}
