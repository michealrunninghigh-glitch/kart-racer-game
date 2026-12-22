// Keyboard, mouse and touch all feed one pedal state: arrows/WASD drive,
// Shift or J drifts, Space/E or a click uses the item, P pauses, M mutes.
// On touch screens the left half steers by drag and the right half is the
// gas; two drawn buttons handle drift and item (see render.js).
export function makeInput(canvas, hooks = {}) {
  const keys = new Set();
  const state = { throttle: 0, steer: 0, drift: false, itemPressed: false };
  const touch = { steerId: null, steerX: 0, gasId: null, drift: false, item: false };

  const down = (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'e' || k === 'k') state.itemPressed = true;
    if (k === 'enter') hooks.onConfirm?.();
    if (k === 'p' || k === 'escape') hooks.onPause?.();
    if (k === 'm') hooks.onMute?.();
    if (k === 'r') hooks.onRestart?.();
  };
  const up = (e) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  canvas.addEventListener('pointerdown', (e) => {
    hooks.onPointer?.(e);
    if (e.pointerType === 'mouse') { state.itemPressed = true; return; }
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    if (x > 0.78 && y > 0.72) touch.item = true;
    else if (x > 0.6 && y > 0.72) touch.drift = true;
    else if (x < 0.45) { touch.steerId = e.pointerId; touch.steerX = e.clientX; }
    else touch.gasId = e.pointerId;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.steerId) touch.steerDrag = e.clientX - touch.steerX;
  });
  const release = (e) => {
    if (e.pointerId === touch.steerId) { touch.steerId = null; touch.steerDrag = 0; }
    if (e.pointerId === touch.gasId) touch.gasId = null;
    touch.drift = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    state,
    // Sample once per simulation step; itemPressed is edge-triggered.
    sample() {
      const has = (...ks) => ks.some((k) => keys.has(k));
      state.throttle = (has('arrowup', 'w') || touch.gasId !== null ? 1 : 0) -
        (has('arrowdown', 's') ? 1 : 0);
      state.steer = (has('arrowright', 'd') ? 1 : 0) - (has('arrowleft', 'a') ? 1 : 0);
      if (touch.steerId !== null && touch.steerDrag) {
        state.steer = Math.max(-1, Math.min(1, touch.steerDrag / 70));
      }
      state.drift = has('shift', 'j') || touch.drift;
      if (touch.item) { state.itemPressed = true; touch.item = false; }
      const pressed = state.itemPressed;
      state.itemPressed = false;
      return { throttle: state.throttle, steer: state.steer, drift: state.drift, itemPressed: pressed };
    },
    anyKey: () => keys.size > 0,
  };
}

export const CONTROLS_TEXT = [
  '↑ / W  accelerate      ↓ / S  brake & reverse',
  '← → / A D  steer       SHIFT  drift (hold for mini-turbo)',
  'SPACE / E / click  use item      P pause   M mute   R restart',
  'Touch: drag left side to steer, hold right side for gas.',
];
