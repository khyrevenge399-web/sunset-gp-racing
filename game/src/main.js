// Sunset Grand Prix — game orchestration: screens, race state, laps, timing,
// positions, particles, the main loop and the ?shot= staging hook.
import { VIEW_W, VIEW_H, TOTAL_LAPS, CARS, formatTime } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar, raceProgress } from './physics.js';
import { driveInput, rubberBand, autopilotInput } from './ai.js';
import { createInput, driveKeys, consumeKey } from './input.js';
import { SoundEngine } from './audio.js';
import { raceCamera, overviewCamera, drawWorld, drawHUD, drawTitle, drawCountdown, drawPaused, drawResults } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const AI_OFFSETS = [0, -38, 30, -30];

export function createGame() {
  const track = buildTrack();
  const cars = CARS.map((def, i) => createCar(def, track, i));
  return {
    track,
    cars,
    player: cars[0],
    screen: 'title',
    cam: overviewCamera(),
    raceTime: 0,
    countdown: 3,
    position: 4,
    message: '',
    messageTimer: 0,
    skids: [],
    particles: [],
    bestLapEver: 0,
    resultsAt: 0,
  };
}

export function resetRace(game) {
  const fresh = createGame();
  fresh.bestLapEver = game.bestLapEver;
  fresh.screen = 'countdown';
  fresh.cam = raceCamera(fresh.player);
  Object.assign(game, fresh);
  game.cars.forEach((car) => { car.lapStart = 0; });
}

/** Record a lap crossing for a car; returns true when it finished the race. */
function crossLap(car, game) {
  const lapTime = game.raceTime - car.lapStart;
  car.lapTimes.push(lapTime);
  if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  if (car === game.player && (!game.bestLapEver || lapTime < game.bestLapEver)) {
    game.bestLapEver = lapTime;
  }
  car.lapStart = game.raceTime;
  car.furthest = 0;
  car.lapDist = car.lap * game.track.length;
  if (car.lap >= TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = game.raceTime;
    return true;
  }
  car.lap += 1;
  return false;
}

function showMessage(game, msg, seconds = 2) {
  game.message = msg;
  game.messageTimer = seconds;
}

function burst(game, car, color, count = 14) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 180;
    game.particles.push({
      x: car.x, y: car.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.4, color,
    });
  }
}

function updateRace(game, input, dt) {
  game.raceTime += dt;
  game.messageTimer = Math.max(0, game.messageTimer - dt);
  const player = game.player;
  const playerProgress = raceProgress(player, game.track);

  // Player.
  const pEvents = stepCar(player, driveKeys(input), game.track, dt);
  if (pEvents.collided) game.sound.thud();
  if (pEvents.boosted) {
    game.sound.boost();
    showMessage(game, 'BOOST!', 1.2);
    burst(game, player, '#22e6ff', 18);
  }
  if (player.drifting) addSkid(game, player);

  // Opponents.
  for (let i = 1; i < game.cars.length; i += 1) {
    const car = game.cars[i];
    if (car.finished) continue;
    const target = rubberBand(car, playerProgress, game.track, 640) * car.def.skill;
    const ai = driveInput(car, game.track, AI_OFFSETS[i], car.def.skill, target, STEP);
    const ev = stepCar(car, ai, game.track, dt);
    if (ev.boosted) burst(game, car, '#22e6ff', 10);
    if (car.drifting) addSkid(game, car);
  }

  // Lap crossings and finishes.
  for (const car of game.cars) {
    if (car.finished) continue;
    const lapProgress = car.lapDist - (car.lap - 1) * game.track.length;
    if (lapProgress >= game.track.length && car.furthest >= game.track.length * 0.8) {
      const done = crossLap(car, game);
      if (car === player) {
        if (done) {
          game.sound.finishFanfare();
          showMessage(game, 'FINISH!', 3);
        } else {
          game.sound.lapChime();
          showMessage(game, car.lap === TOTAL_LAPS ? 'FINAL LAP!' : 'LAP ' + car.lap, 2);
        }
      }
    }
  }

  // Positions by race progress.
  const ranked = [...game.cars].sort((a, b) => raceProgress(b, game.track) - raceProgress(a, game.track));
  game.position = ranked.indexOf(player) + 1;

  // Wrong way warning.
  const lapProgress = player.lapDist - (player.lap - 1) * game.track.length;
  if (lapProgress < -40) showMessage(game, 'WRONG WAY!', 1);

  // Particles and skids fade.
  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4; }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const s of game.skids) s.life -= dt * 0.25;
  game.skids = game.skids.filter((s) => s.life > 0).slice(-220);

  game.sound.update(player.speed, 640, player.drifting, true);

  if (player.finished) {
    game.screen = 'results';
    game.resultsAt = game.raceTime;
  }
}

function addSkid(game, car) {
  const bx = car.x - Math.cos(car.angle) * 20;
  const by = car.y - Math.sin(car.angle) * 20;
  const px = -Math.sin(car.angle);
  const py = Math.cos(car.angle);
  for (const side of [1, -1]) {
    const x = bx + px * 10 * side;
    const y = by + py * 10 * side;
    const key = side > 0 ? '_skidL' : '_skidR';
    const prev = car[key];
    if (prev) game.skids.push({ x1: prev.x, y1: prev.y, x2: x, y2: y, life: 1 });
    car[key] = { x, y };
  }
}

function updateCountdown(game, dt) {
  const prev = Math.ceil(game.countdown);
  game.countdown -= dt;
  const now = Math.ceil(game.countdown);
  if (now !== prev && now > 0) game.sound.beep(false);
  if (game.countdown <= 0) {
    game.screen = 'race';
    game.sound.beep(true);
    showMessage(game, 'GO!', 1);
  }
}

export function startGame() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const game = createGame();
  game.sound = new SoundEngine();
  const input = createInput(canvas);
  const status = document.getElementById('status');

  // Screenshot staging: ?shot=start|play|end renders a real race state.
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    stageShot(shot, game, autopilotInput);
    if (game.screen === 'title') game.cam = overviewCamera();
    else game.cam = raceCamera(game.player);
  }

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;

    // One-shot keys and clicks.
    if (consumeKey(input, 'KeyM')) game.sound.toggleMute();
    if (game.screen === 'title' && (consumeKey(input, 'Enter') || consumeKey(input, 'Space') || input.clicked)) {
      game.sound.ensure();
      resetRace(game);
      game.sound.beep(false);
      input.clicked = null;
    } else if (game.screen === 'results' && (consumeKey(input, 'KeyR') || consumeKey(input, 'Enter') || input.clicked)) {
      resetRace(game);
      input.clicked = null;
    } else if (game.screen === 'race' && consumeKey(input, 'KeyP')) {
      game.screen = 'paused';
    } else if (game.screen === 'paused' && (consumeKey(input, 'KeyP') || consumeKey(input, 'Enter'))) {
      game.screen = 'race';
    } else if ((game.screen === 'race' || game.screen === 'paused') && consumeKey(input, 'KeyR')) {
      resetRace(game);
    }
    if (input.clicked) input.clicked = null;
    if (game.screen === 'countdown' || game.screen === 'race') game.sound.ensure();

    while (acc >= STEP) {
      acc -= STEP;
      if (game.screen === 'countdown') {
        updateCountdown(game, STEP);
      } else if (game.screen === 'race') {
        updateRace(game, input, STEP);
      }
    }

    if (game.screen === 'race' || game.screen === 'countdown') {
      game.cam = raceCamera(game.player);
      // Gentle zoom-out at high speed so the road ahead reads.
      game.cam.zoom = 0.72 - Math.min(0.1, Math.abs(game.player.speed) / 640 * 0.1);
    }

    // Draw.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (game.screen === 'title') drawTitle(ctx, game);
    else if (game.screen === 'countdown') drawCountdown(ctx, game);
    else if (game.screen === 'paused') drawPaused(ctx, game);
    else if (game.screen === 'results') drawResults(ctx, game);
    else {
      drawWorld(ctx, game);
      drawHUD(ctx, game);
    }
    if (status) {
      status.textContent = 'Sunset Grand Prix. Lap ' + game.player.lap + ' of ' + TOTAL_LAPS +
        '. Position ' + game.position + ' of 4. Speed ' + Math.round(Math.abs(game.player.speed) * 0.45) +
        ' kilometres per hour. Race time ' + formatTime(game.raceTime) + '.';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return game;
}

// Expose the game for headless play-tests and screenshots.
window.__game = startGame();
