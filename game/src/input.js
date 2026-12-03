// Keyboard + mouse input: arrows/WASD to drive, Space to drift, P pause,
// R restart, Enter to start, M mute, click for on-screen buttons.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    clicked: null,
    mouse: { x: 0, y: 0 },
    pressed: (code) => keys.has(code),
  };
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    input.clicked = { x: input.mouse.x, y: input.mouse.y };
  });
  return input;
}

/** Driving input from the current keys. */
export function driveKeys(input) {
  const up = input.pressed('ArrowUp') || input.pressed('KeyW');
  const down = input.pressed('ArrowDown') || input.pressed('KeyS');
  const left = input.pressed('ArrowLeft') || input.pressed('KeyA');
  const right = input.pressed('ArrowRight') || input.pressed('KeyD');
  return {
    throttle: up ? 1 : 0,
    brake: down,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    handbrake: input.pressed('Space'),
  };
}

/** True once when `code` is pressed (consumes the key). */
export function consumeKey(input, code) {
  if (input.keys.has(code)) {
    input.keys.delete(code);
    return true;
  }
  return false;
}
