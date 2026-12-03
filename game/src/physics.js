// Car physics: arcade driving with real feel — acceleration, braking and
// reverse, speed-sensitive steering, drift (lateral slip with grip that
// recovers), off-track slowdown, wall scrapes and boost pads.
import { clamp } from './config.js';
import { trackPosition, boostAt } from './track.js';
import { TRACK_HALF_WIDTH } from './config.js';

export const CAR_LENGTH = 54;
export const CAR_WIDTH = 28;

const ENGINE_ACCEL = 460;
const BRAKE_DECEL = 720;
const REVERSE_ACCEL = 260;
const MAX_SPEED = 640;
const MAX_REVERSE = 180;
const DRAG = 0.55;
const OFFTRACK_DRAG = 2.1;
const OFFTRACK_ACCEL = 0.45;
const STEER_RATE = 3.0;
const GRIP_ON = 7.5;
const GRIP_OFF = 3.2;
const BOOST_SPEED = 300;
const WALL_LIMIT = TRACK_HALF_WIDTH + 14;

/** A fresh car on the grid. `slot` is its grid position (0 = pole). */
export function createCar(def, track, slot) {
  const start = track.samples[0];
  const behind = 70 + slot * 64;
  const side = slot % 2 === 0 ? -44 : 44;
  const count = track.samples.length;
  const startIdx = Math.floor(((track.length - behind) / track.length) * count) % count;
  const s = track.samples[startIdx];
  const angle = Math.atan2(start.ty, start.tx);
  return {
    def,
    x: s.x + s.nx * side,
    y: s.y + s.ny * side,
    angle,
    vx: 0, vy: 0,
    speed: 0,
    // Progress index: the single source of "where on the track is this car".
    // Segment distance and lap distance agree: the car sits `behind` px
    // before the start line, so lap distance reads 0 exactly as it crosses.
    progIndex: startIdx,
    segDist: s.dist,
    lapDist: s.dist - track.length,
    furthest: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    boostTimer: 0,
    boostCooldown: 0,
    offTrack: false,
    drifting: false,
    scrape: 0,
  };
}

/**
 * Advance one car one step. `input` is {throttle 0..1, brake, steer -1..1,
 * handbrake}. Returns events: {collided, boosted}.
 */
export function stepCar(car, input, track, dt) {
  const events = { collided: false, boosted: false };
  // All track queries anchor on the progress index, never on a free spatial
  // nearest search: around a hairpin the spatially nearest sample can sit on
  // the wrong leg, which used to turn cars around.
  const pos = trackPosition(car.x, car.y, track, car.progIndex);
  car.progIndex = pos.index;
  const sample = track.samples[pos.index];
  const lat = pos.lateral;
  car.offTrack = Math.abs(lat) > TRACK_HALF_WIDTH;
  const onTrack = !car.offTrack;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  // Lateral velocity along the left normal (-fy, fx); the rebuild below uses
  // the same basis, so the sign must match.
  let lateral = -car.vx * fy + car.vy * fx;

  const accelScale = onTrack ? 1 : OFFTRACK_ACCEL;
  if (input.throttle > 0) forward += ENGINE_ACCEL * accelScale * input.throttle * dt;
  if (input.brake) {
    if (forward > 20) forward -= BRAKE_DECEL * dt;
    else forward -= REVERSE_ACCEL * dt;
  }
  // Drag and top speed.
  const drag = onTrack ? DRAG : OFFTRACK_DRAG;
  forward -= forward * drag * dt * (forward > 0 ? 1 : 0.6);
  forward = clamp(forward, -MAX_REVERSE, MAX_SPEED);

  // Steering: usable even at a crawl (so a beached car can turn away from a
  // wall), tapering a little at full speed so the car stays stable.
  const steerAuthority = clamp(0.4 + Math.abs(forward) / 260, 0, 1) * (1 - clamp(Math.abs(forward) / MAX_SPEED, 0, 1) * 0.35);
  const steer = input.steer * STEER_RATE * steerAuthority * (forward >= 0 ? 1 : -1);
  car.angle += steer * dt;

  // Grip: lateral velocity decays; handbrake or high speed keeps some slide.
  const grip = (onTrack ? GRIP_ON : GRIP_OFF) * (input.handbrake ? 0.35 : 1);
  lateral *= Math.exp(-grip * dt);
  car.drifting = Math.abs(lateral) > 130 && Math.abs(forward) > 200;

  // Boost pad: a kick of speed, with a cooldown so it fires once per pass.
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  if (car.boostCooldown <= 0 && boostAt(track, pos.segDist)) {
    forward = Math.min(forward + BOOST_SPEED, MAX_SPEED + 160);
    car.boostTimer = 0.9;
    car.boostCooldown = 2.5;
    events.boosted = true;
  }
  car.boostTimer = Math.max(0, car.boostTimer - dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forward + -nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.speed = Math.hypot(car.vx, car.vy);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Wall: the track edge pushes the car back and scrubs speed.
  const pos2 = trackPosition(car.x, car.y, track, car.progIndex);
  const s2 = track.samples[pos2.index];
  const lat2 = pos2.lateral;
  if (Math.abs(lat2) > WALL_LIMIT) {
    const push = Math.abs(lat2) - WALL_LIMIT;
    const sign = lat2 > 0 ? 1 : -1;
    car.x -= s2.nx * sign * push;
    car.y -= s2.ny * sign * push;
    const outward = car.vx * s2.nx * sign + car.vy * s2.ny * sign;
    if (outward > 0) {
      car.vx -= s2.nx * sign * outward * 1.4;
      car.vy -= s2.ny * sign * outward * 1.4;
    }
    car.speed *= 0.82;
    car.scrape = 0.35;
    events.collided = true;
  }
  car.scrape = Math.max(0, car.scrape - dt);

  // Progress along the lap from the car's measured position on the track:
  // the segment distance unwrapped against the previous step. Because the
  // segment match is leg-stable, this follows the car's real position and
  // never jumps — so the AI's lookahead target never points backwards.
  let delta = pos2.segDist - car.segDist;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  if (Math.abs(delta) < 200) {
    car.lapDist += delta;
    car.segDist = pos2.segDist;
  }
  car.progIndex = pos2.index;
  const lapProgress = car.lapDist - (car.lap - 1) * track.length;
  if (lapProgress > car.furthest) car.furthest = lapProgress;
  return events;
}

/** Total race progress used for positions: laps completed plus distance. */
export function raceProgress(car, track) {
  if (car.finished) return 1000000 - car.finishTime;
  return (car.lap - 1) * track.length + Math.max(0, car.furthest);
}
