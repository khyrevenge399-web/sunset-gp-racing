// Rendering: the track, cars, particles and every screen (title, countdown,
// HUD, results), drawn on one canvas with big readable type — the screenshots
// are the entry's face, so the HUD stays large and off the road.
import { VIEW_W, VIEW_H, TOTAL_LAPS, TRACK_HALF_WIDTH, GRASS_A, GRASS_B, SAND, ASPHALT, ASPHALT_EDGE, KERB_RED, KERB_WHITE, BOOST_PADS, formatTime, formatTimeShort } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(10,20,12,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = 'rgba(8,18,10,' + alpha + ')';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Camera that follows the player car. */
export function raceCamera(player) {
  return { x: player.x, y: player.y, zoom: 0.72 };
}

/** Camera that frames the whole circuit (title screen). */
export function overviewCamera() {
  return { x: 1600, y: 1100, zoom: 0.36 };
}

function worldToScreen(ctx, cam) {
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, VIEW_W / 2 - cam.x * cam.zoom, VIEW_H / 2 - cam.y * cam.zoom);
}

/** Draw the world: grass, scenery, track, pads, start line, skids, cars. */
export function drawWorld(ctx, game) {
  const { track, cam } = game;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  worldToScreen(ctx, cam);
  const vw = VIEW_W / cam.zoom;
  const vh = VIEW_H / cam.zoom;
  const x0 = cam.x - vw / 2 - 100;
  const y0 = cam.y - vh / 2 - 100;
  // Grass mowing stripes.
  ctx.fillStyle = GRASS_B;
  for (let i = 0; i < 8; i += 1) {
    if (i % 2 === 0) ctx.fillRect(x0, y0 + i * 320, vw + 200, 320);
  }
  // Sand runoff ring just outside the asphalt.
  strokeTrack(ctx, track, TRACK_HALF_WIDTH + 34, SAND);
  strokeTrack(ctx, track, TRACK_HALF_WIDTH + 12, ASPHALT_EDGE);
  strokeTrack(ctx, track, TRACK_HALF_WIDTH, ASPHALT);
  drawKerb(ctx, track);
  drawCentreLine(ctx, track);
  drawBoostPads(ctx, game);
  drawStartLine(ctx, track);
  drawScenery(ctx, game);
  drawSkids(ctx, game);
  drawParticles(ctx, game);
  for (const car of game.cars) drawCar(ctx, car, car === game.player);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function strokeTrack(ctx, track, halfWidth, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const s = track.samples;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.stroke();
}

function drawKerb(ctx, track) {
  const s = track.samples;
  ctx.lineWidth = 12;
  ctx.lineCap = 'butt';
  for (let i = 0; i < s.length; i += 6) {
    const a = s[i];
    const b = s[(i + 6) % s.length];
    const red = Math.floor(i / 6) % 2 === 0;
    ctx.strokeStyle = red ? KERB_RED : KERB_WHITE;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * (TRACK_HALF_WIDTH - 2), a.y + a.ny * side * (TRACK_HALF_WIDTH - 2));
      ctx.lineTo(b.x + b.nx * side * (TRACK_HALF_WIDTH - 2), b.y + b.ny * side * (TRACK_HALF_WIDTH - 2));
      ctx.stroke();
    }
  }
}

function drawCentreLine(ctx, track) {
  const s = track.samples;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  const cols = 8;
  const rows = 2;
  const cellW = (TRACK_HALF_WIDTH * 2) / cols;
  const cellH = 16;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111111';
      const lx = -TRACK_HALF_WIDTH + c * cellW;
      const ly = -cellH + r * cellH;
      const px = s.x + s.nx * lx + s.tx * ly;
      const py = s.y + s.ny * lx + s.ty * ly;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(-cellW / 2 - 1, -cellH / 2 - 1, cellW + 2, cellH + 2);
      ctx.restore();
    }
  }
}

function drawBoostPads(ctx, game) {
  const { track } = game;
  for (const frac of BOOST_PADS) {
    const d = frac * track.length;
    const idx = Math.floor((d / track.length) * track.samples.length) % track.samples.length;
    for (let k = 0; k < 3; k += 1) {
      const s = track.samples[(idx + k * 4) % track.samples.length];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillStyle = k === 1 ? '#22e6ff' : 'rgba(34,230,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(-TRACK_HALF_WIDTH + 14, -14);
      ctx.lineTo(-TRACK_HALF_WIDTH + 34, 0);
      ctx.lineTo(-TRACK_HALF_WIDTH + 14, 14);
      ctx.lineTo(-TRACK_HALF_WIDTH + 34, 14);
      ctx.lineTo(-TRACK_HALF_WIDTH + 54, 0);
      ctx.lineTo(-TRACK_HALF_WIDTH + 34, -14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(TRACK_HALF_WIDTH - 54, -14);
      ctx.lineTo(TRACK_HALF_WIDTH - 34, 0);
      ctx.lineTo(TRACK_HALF_WIDTH - 54, 14);
      ctx.lineTo(TRACK_HALF_WIDTH - 34, 14);
      ctx.lineTo(TRACK_HALF_WIDTH - 14, 0);
      ctx.lineTo(TRACK_HALF_WIDTH - 34, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawScenery(ctx, game) {
  for (const item of game.track.scenery) {
    if (item.kind === 'tree') {
      ctx.fillStyle = item.shade > 0.5 ? '#2c6e2a' : '#35802f';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d3a1a';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1c1e22';
      for (let k = 0; k < 3; k += 1) {
        ctx.beginPath();
        ctx.arc(item.x + (k - 1) * item.size * 0.7, item.y, item.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e8e8e8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}

function drawSkids(ctx, game) {
  for (const skid of game.skids) {
    ctx.strokeStyle = 'rgba(20,20,22,' + (skid.life * 0.55) + ')';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 + p.life * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 6, CAR_LENGTH * 0.55, CAR_WIDTH * 0.55, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Boost glow.
  if (car.boostTimer > 0) {
    ctx.fillStyle = 'rgba(34,230,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(-CAR_LENGTH * 0.5, 0, 26, CAR_WIDTH * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = car.def.dark;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 9);
  ctx.fill();
  ctx.fillStyle = car.def.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 3, CAR_LENGTH - 6, CAR_WIDTH - 6, 7);
  ctx.fill();
  // Racing stripe.
  ctx.fillStyle = car.def.stripe;
  ctx.fillRect(-CAR_LENGTH / 2 + 8, -4, CAR_LENGTH - 16, 8);
  // Cockpit + windshield.
  ctx.fillStyle = '#101418';
  ctx.beginPath();
  ctx.roundRect(-6, -9, 18, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.roundRect(10, -8, 7, 16, 3);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 4, -CAR_WIDTH / 2 - 2, 6, CAR_WIDTH + 4);
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(CAR_LENGTH / 2 - 4, -CAR_WIDTH / 2 + 4, 4, 6);
  ctx.fillRect(CAR_LENGTH / 2 - 4, CAR_WIDTH / 2 - 10, 4, 6);
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-14, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.font = '800 11px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.def.number), -14, 0.5);
  // Scrape sparks.
  if (car.scrape > 0) {
    ctx.fillStyle = '#ffd94a';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.arc(-CAR_LENGTH / 2 + (i * 7) % 20 - 10, (i % 2 === 0 ? -1 : 1) * CAR_WIDTH * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - CAR_WIDTH);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-8, -2);
    ctx.lineTo(8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** The race HUD: lap, position, times, speed, minimap. */
export function drawHUD(ctx, game) {
  const p = game.player;
  const speedKmh = Math.round(Math.abs(p.speed) * 0.45);
  // Top-left: lap + position.
  panel(ctx, 18, 16, 300, 108);
  text(ctx, 'LAP ' + Math.min(p.lap, TOTAL_LAPS) + '/' + TOTAL_LAPS, 36, 48, 40, '#ffffff');
  text(ctx, 'P' + game.position + ' / 4', 36, 94, 26, '#ffd94a');
  text(ctx, game.position === 1 ? 'LEADING!' : 'CHASE THE LEADER', 200, 94, 18, '#cfe8ff');
  // Top-centre: race time + laps.
  panel(ctx, VIEW_W / 2 - 170, 16, 340, 108);
  text(ctx, formatTimeShort(game.raceTime), VIEW_W / 2, 46, 36, '#ffffff', 'center');
  const last = p.lapTimes.length > 0 ? p.lapTimes[p.lapTimes.length - 1] : 0;
  text(ctx, 'LAST ' + formatTimeShort(last) + '   BEST ' + formatTimeShort(p.bestLap), VIEW_W / 2, 92, 20, '#cfe8ff', 'center');
  // Minimap top-right.
  drawMinimap(ctx, game);
  // Speed bottom-right, huge.
  panel(ctx, VIEW_W - 268, VIEW_H - 128, 250, 110);
  text(ctx, String(speedKmh), VIEW_W - 92, VIEW_H - 88, 58, '#ffffff', 'center');
  text(ctx, 'km/h', VIEW_W - 92, VIEW_H - 42, 20, '#cfe8ff', 'center');
  if (p.offTrack) text(ctx, 'OFF TRACK — SLOW!', VIEW_W / 2, VIEW_H - 60, 26, '#ffb03a', 'center');
  if (game.messageTimer > 0) {
    text(ctx, game.message, VIEW_W / 2, 168, 44, '#ffd94a', 'center');
  }
}

function drawMinimap(ctx, game) {
  const w = 230;
  const h = 158;
  const x = VIEW_W - w - 18;
  const y = 16;
  panel(ctx, x, y, w, h);
  const s = game.track.samples;
  const scale = Math.min((w - 24) / 3200, (h - 24) / 2200);
  const ox = x + 12 + (w - 24 - 3200 * scale) / 2;
  const oy = y + 12 + (h - 24 - 2200 * scale) / 2;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < s.length; i += 8) {
    const px = ox + s[i].x * scale;
    const py = oy + s[i].y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === game.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === game.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  text(ctx, 'CORAL COAST', x + w / 2, y + h - 12, 13, '#cfe8ff', 'center');
}

/** Title screen over a full-circuit overview. */
export function drawTitle(ctx, game) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(6,24,10,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'SUNSET GRAND PRIX', VIEW_W / 2, 150, 84, '#ffd94a', 'center');
  text(ctx, 'CORAL COAST CIRCUIT  •  3 LAPS  •  4 CARS', VIEW_W / 2, 216, 28, '#ffffff', 'center');
  panel(ctx, VIEW_W / 2 - 330, 280, 660, 220, 0.8);
  text(ctx, 'HOW TO RACE', VIEW_W / 2, 312, 26, '#ffd94a', 'center');
  text(ctx, '↑ / W  accelerate      ↓ / S  brake & reverse', VIEW_W / 2, 352, 22, '#ffffff', 'center');
  text(ctx, '← → / A D  steer        SPACE  drift (handbrake)', VIEW_W / 2, 388, 22, '#ffffff', 'center');
  text(ctx, 'P  pause    R  restart    M  mute', VIEW_W / 2, 424, 22, '#ffffff', 'center');
  text(ctx, 'Hit the cyan BOOST pads — grass is slow, walls bite.', VIEW_W / 2, 462, 20, '#cfe8ff', 'center');
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) text(ctx, '▶  PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 580, 34, '#ffffff', 'center');
  text(ctx, 'You are COMET #7 — orange. Beat VEX, NOVA and BLITZ.', VIEW_W / 2, 640, 22, '#cfe8ff', 'center');
  text(ctx, 'Best lap: ' + formatTime(game.bestLapEver), VIEW_W / 2, 676, 20, '#ffd94a', 'center');
}

/** Countdown 3-2-1-GO over the live grid. */
export function drawCountdown(ctx, game) {
  drawWorld(ctx, game);
  drawHUD(ctx, game);
  const n = Math.ceil(game.countdown);
  const label = n > 0 ? String(n) : 'GO!';
  const size = n > 0 ? 150 : 170;
  text(ctx, label, VIEW_W / 2, VIEW_H / 2 - 40, size, n > 0 ? '#ffffff' : '#37ff6a', 'center');
  text(ctx, 'LAP 1  •  LIGHTS OUT SOON', VIEW_W / 2, VIEW_H / 2 + 80, 26, '#ffd94a', 'center');
}

/** Pause overlay. */
export function drawPaused(ctx, game) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(6,24,10,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, 72, '#ffffff', 'center');
  text(ctx, 'P to resume  •  R to restart', VIEW_W / 2, VIEW_H / 2 + 50, 26, '#cfe8ff', 'center');
}

/** Results screen with the full standings. */
export function drawResults(ctx, game) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(6,24,10,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 360, 90, 720, 560, 0.88);
  const p = game.player;
  const title = game.position === 1 ? '🏆 YOU WIN THE SUNSET GP!' : 'RACE OVER — P' + game.position;
  text(ctx, title, VIEW_W / 2, 140, 40, '#ffd94a', 'center');
  text(ctx, 'CORAL COAST CIRCUIT  •  3 LAPS', VIEW_W / 2, 188, 22, '#ffffff', 'center');
  const order = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return 0;
  });
  let y = 250;
  order.forEach((car, i) => {
    const time = car.finished ? formatTime(car.finishTime) : 'LAP ' + car.lap + ' — STILL RACING';
    const me = car === p ? '  ◀ YOU' : '';
    text(ctx, (i + 1) + '.  #' + car.def.number + ' ' + car.def.name + me, VIEW_W / 2 - 300, y, 28, car === p ? '#ffd94a' : '#ffffff');
    text(ctx, time, VIEW_W / 2 + 300, y, 28, '#cfe8ff', 'right');
    y += 48;
  });
  text(ctx, 'YOUR TIME  ' + formatTime(p.finishTime || game.raceTime), VIEW_W / 2, y + 16, 28, '#ffffff', 'center');
  text(ctx, 'BEST LAP  ' + formatTime(p.bestLap), VIEW_W / 2, y + 56, 26, '#ffd94a', 'center');
  text(ctx, 'Press R or click to race again', VIEW_W / 2, y + 116, 26, '#ffffff', 'center');
}
