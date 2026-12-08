// Keyboard and mouse state, kept in one place so the world and the screens
// both read the same input. Keys are tracked by code (WASD and arrows move,
// Space passes, J or K shoots, Shift sprints, Tab switches player, R restarts,
// M mutes, Enter starts). The mouse picks a player with a click on them and
// aims a pass or a shot with a click on the pitch.
export const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  sprint: false,
  // Edge-triggered actions: set true on the keydown, consumed by the world
  // once, then cleared at the end of each frame.
  passPressed: false,
  shootPressed: false,
  switchPressed: false,
  restartPressed: false,
  startPressed: false,
  mutePressed: false,
  // Mouse position in canvas pixels, and a click the world consumes once.
  mouseX: 0,
  mouseY: 0,
  mouseClicked: false,
  mouseClickX: 0,
  mouseClickY: 0,
};

const KEY_ACTIONS = {
  Space: 'passPressed',
  KeyJ: 'shootPressed',
  KeyK: 'shootPressed',
  Tab: 'switchPressed',
  KeyR: 'restartPressed',
  Enter: 'startPressed',
  KeyM: 'mutePressed',
};

function setMove(code, value) {
  if (code === 'KeyW' || code === 'ArrowUp') input.up = value;
  else if (code === 'KeyS' || code === 'ArrowDown') input.down = value;
  else if (code === 'KeyA' || code === 'ArrowLeft') input.left = value;
  else if (code === 'KeyD' || code === 'ArrowRight') input.right = value;
  else if (code === 'ShiftLeft' || code === 'ShiftRight') input.sprint = value;
}

/** Movement direction as a unit vector, or null when no key is held. */
export function moveDirection() {
  const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (x === 0 && y === 0) return null;
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
}

/** Clear the edge-triggered actions after the world has read them. */
export function consumePresses() {
  input.passPressed = false;
  input.shootPressed = false;
  input.switchPressed = false;
  input.restartPressed = false;
  input.startPressed = false;
  input.mutePressed = false;
  input.mouseClicked = false;
}

export function attachInput(canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    setMove(event.code, true);
    const action = KEY_ACTIONS[event.code];
    if (action) {
      input[action] = true;
      event.preventDefault();
    }
    if (event.code === 'Tab') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    setMove(event.code, false);
  });
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
    input.sprint = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseClickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseClickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.mouseClicked = true;
  });
}
