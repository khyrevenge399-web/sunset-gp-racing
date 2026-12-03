// AI opponents and the autopilot: cars that race the centreline, brake for
// corners, hold their own racing line, and rubber-band just enough to keep
// the field close for a whole race.
import { clamp, wrapAngle } from './config.js';
import { pointAtDistance } from './track.js';

/**
 * Steering + throttle for a car chasing the centreline. `offset` is the car's
 * lateral racing line, `skill` scales its top speed, `targetSpeed` caps it.
 * `dt` lets the car notice when it is beached against a wall and reverse out.
 */
export function driveInput(car, track, offset, skill, targetSpeed, dt) {
  const step = dt || 1 / 60;
  // Stuck recovery: nearly stopped for a while means beached — reverse out
  // with opposite lock, then carry on.
  if (car.speed < 50) car._stuckTime = (car._stuckTime || 0) + step;
  else car._stuckTime = 0;
  if ((car._stuckTime || 0) > 0.8 && (car._stuckTime || 0) < 1.8) {
    return { throttle: 0, brake: true, steer: 0.8, handbrake: false };
  }
  if ((car._stuckTime || 0) >= 1.8) car._stuckTime = 0;

  const lookAhead = 130 + car.speed * 0.55;
  const ahead = pointAtDistance(track, car.lapDist + lookAhead + (car.lap - 1) * track.length);
  const tx = ahead.x + ahead.nx * offset;
  const ty = ahead.y + ahead.ny * offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.2, -1, 1);

  // Brake when the corner ahead is sharp or the car is pointing wrong.
  const far = pointAtDistance(track, car.lapDist + 460 + (car.lap - 1) * track.length);
  const corner = Math.abs(wrapAngle(Math.atan2(far.ty, far.tx) - Math.atan2(ahead.ty, ahead.tx)));
  let cap = targetSpeed * skill;
  if (corner > 0.45) cap *= 0.42;
  else if (corner > 0.25) cap *= 0.68;
  if (Math.abs(diff) > 0.9) cap *= 0.5;
  const throttle = car.speed < cap ? 1 : 0;
  const brake = car.speed > cap + 60;
  return { throttle, brake, steer, handbrake: false };
}

/** Rubber-band: a car far behind gets a little extra pace, one far ahead less. */
export function rubberBand(car, playerProgress, track, base) {
  const mine = (car.lap - 1) * track.length + Math.max(0, car.furthest);
  const gap = playerProgress - mine;
  if (gap > 500) return base * 1.10;
  if (gap < -500) return base * 0.94;
  return base;
}

/** The player's autopilot used by screenshots and the headless race test. */
export function autopilotInput(car, track, dt) {
  return driveInput(car, track, 0, 1.0, 640, dt);
}
