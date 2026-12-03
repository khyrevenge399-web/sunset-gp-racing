// Track geometry: builds a smooth closed loop from control points with a
// Catmull-Rom spline, then answers "where on the track is this point?" so the
// physics, laps, AI and minimap all share one source of truth.
import { TRACK_POINTS, TRACK_HALF_WIDTH, BOOST_PADS, mulberry32, SEED } from './config.js';

const SAMPLES_PER_SEGMENT = 28;

/** Catmull-Rom interpolation of four points at t in [0,1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/** Build the sampled centreline: points with tangent, normal and distance. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      const t = k / SAMPLES_PER_SEGMENT;
      raw.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const dx = nx - x;
    const dy = ny - y;
    const seg = Math.hypot(dx, dy);
    // dist is the centreline distance up to this sample (0 for the first).
    samples.push({ x, y, dist: length, tx: 0, ty: 0, nx: 0, ny: 0 });
    length += seg;
  }
  const total = length;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    a.tx = tx; a.ty = ty;
    a.nx = -ty; a.ny = tx;
  }
  // Deterministic scenery: trees and tyre stacks placed off the track.
  const rng = mulberry32(SEED);
  const scenery = [];
  let guard = 0;
  while (scenery.length < 90 && guard < 3000) {
    guard += 1;
    const x = 60 + rng() * 3080;
    const y = 60 + rng() * 2080;
    let d = Infinity;
    for (let s = 0; s < samples.length; s += 1) {
      const dd = Math.hypot(x - samples[s].x, y - samples[s].y);
      if (dd < d) d = dd;
    }
    if (d < TRACK_HALF_WIDTH + 70) continue;
    scenery.push({
      x, y,
      kind: rng() < 0.72 ? 'tree' : 'tyres',
      size: 14 + rng() * 16,
      shade: rng(),
    });
  }
  return { samples, length: total, scenery };
}

/** Nearest centreline sample to (x, y), searching near lastIndex only. The
 * window stays on the car's own leg of the track: callers pass the progress
 * index, so a tight corner can never steal the match to another leg. */
export function nearestSample(x, y, samples, lastIndex) {
  const count = samples.length;
  let best = lastIndex % count;
  let bestD = Infinity;
  // A small window keeps the search on the car's own leg of the track: at
  // 60 steps a second a car moves less than one sample spacing per step, so
  // a wide window would let the far leg of a hairpin steal the match.
  const window = 20;
  for (let o = -window; o <= window; o += 1) {
    const i = (((lastIndex + o) % count) + count) % count;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Where on the track is (x, y)? Measures perpendicular distance to the
 * centreline SEGMENTS near lastIndex, not to sample points: on a tight
 * corner a sample point on the far leg can be nearer than the car's own
 * leg, but the perpendicular distance to its own leg is always smallest,
 * so this never steals the match — and it returns the exact along-track
 * distance and lateral offset the physics and lap logic need.
 */
export function trackPosition(x, y, track, lastIndex) {
  const { samples, length } = track;
  const count = samples.length;
  let best = { index: ((lastIndex % count) + count) % count, segDist: 0, lateral: 0, d2: Infinity };
  for (let o = -24; o <= 24; o += 1) {
    const i = (((lastIndex + o) % count) + count) % count;
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abLen2 = abx * abx + aby * aby || 1;
    let t = ((x - a.x) * abx + (y - a.y) * aby) / abLen2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const dx = x - px;
    const dy = y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 < best.d2) {
      best = {
        index: i,
        segDist: a.dist + t * Math.sqrt(abLen2),
        lateral: dx * a.nx + dy * a.ny,
        d2,
      };
    }
  }
  void length;
  return best;
}

/** Signed lateral offset from the centreline at sample i (positive = left of travel). */
export function lateralOffset(x, y, samples, i) {
  const s = samples[i];
  return (x - s.x) * s.nx + (y - s.y) * s.ny;
}

/** Centreline point at distance d along the lap (wraps). */
export function pointAtDistance(track, d) {
  const { samples, length } = track;
  const wrapped = ((d % length) + length) % length;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist < wrapped) lo = mid + 1; else hi = mid;
  }
  return samples[lo];
}

/** Is distance d inside a boost pad (pads are short stretches of track)? */
export function boostAt(track, d) {
  const frac = (((d % track.length) + track.length) % track.length) / track.length;
  for (const pad of BOOST_PADS) {
    if (frac >= pad && frac <= pad + 0.016) return true;
  }
  return false;
}
