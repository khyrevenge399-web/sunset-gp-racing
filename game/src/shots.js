// Screenshot staging: plays the real rules forward from a fresh grid with a
// deterministic autopilot, so ?shot=start|play|end shows what a short race
// really looks like — the same seed always gives the same frame.
import { TOTAL_LAPS } from './config.js';
import { stepCar, raceProgress } from './physics.js';
import { driveInput, autopilotInput, rubberBand } from './ai.js';

const STEP = 1 / 60;
const AI_OFFSETS = [0, -38, 30, -30];

/** One fixed step of the race, driving every car with the autopilot. */
function simStep(game, dt) {
  game.raceTime += dt;
  const player = game.player;
  const playerProgress = raceProgress(player, game.track);
  for (let i = 0; i < game.cars.length; i += 1) {
    const car = game.cars[i];
    if (car.finished) continue;
    const input = i === 0
      ? autopilotInput(car, game.track, dt)
      : driveInput(car, game.track, AI_OFFSETS[i], car.def.skill, rubberBand(car, playerProgress, game.track, 640) * car.def.skill, dt);
    stepCar(car, input, game.track, dt);
    const lapProgress = car.lapDist - (car.lap - 1) * game.track.length;
    if (lapProgress >= game.track.length && car.furthest >= game.track.length * 0.8) {
      const lapTime = game.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = game.raceTime;
      car.furthest = 0;
      car.lapDist = car.lap * game.track.length;
      if (car.lap >= TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = game.raceTime;
      } else {
        car.lap += 1;
      }
    }
  }
  const ranked = [...game.cars].sort((a, b) => raceProgress(b, game.track) - raceProgress(a, game.track));
  game.position = ranked.indexOf(player) + 1;
}

/**
 * Set `game` to the named scene and return. `autopilot` is accepted for the
 * caller's convenience and unused here — the sim drives every car itself.
 */
export function stageShot(name, game, autopilot) {
  void autopilot;
  if (name !== 'play' && name !== 'end') {
    game.screen = 'title';
    return;
  }
  game.screen = 'race';
  game.countdown = 0;
  const seconds = name === 'end' ? 150 : 11;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    simStep(game, STEP);
    if (name === 'end' && game.cars.every((c) => c.finished)) break;
    if (name !== 'end' && game.player.finished) break;
  }
  if (name === 'end') {
    // The whole field finished (or, if the autopilot was slow, force the
    // flag so the results screen still shows a completed race).
    if (!game.player.finished) {
      game.player.finished = true;
      game.player.finishTime = game.raceTime;
      game.player.lap = TOTAL_LAPS;
    }
    game.screen = 'results';
    game.resultsAt = game.raceTime;
    // Any rival still out there gets an estimated finish from its progress.
    for (const car of game.cars) {
      if (!car.finished) {
        const remaining = TOTAL_LAPS * game.track.length - ((car.lap - 1) * game.track.length + Math.max(0, car.furthest));
        car.finished = true;
        car.finishTime = game.raceTime + Math.max(1, remaining / 420);
      }
    }
    const ranked = [...game.cars].sort((a, b) => a.finishTime - b.finishTime);
    game.position = ranked.indexOf(game.player) + 1;
  }
}
