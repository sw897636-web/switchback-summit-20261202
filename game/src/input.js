// Keyboard and mouse: arrows/WASD to drive, Space to drift, P to pause,
// Enter to confirm, M to mute. Clicks are reported with canvas coordinates
// so the title screen's cards and buttons can be hit-tested.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_TITLE = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;

  // Touch buttons (see index.html): each button carries data-key with the
  // keyboard code it holds while pressed, so touch drives the same keys.
  const touch = document.getElementById('touch');
  function setTouchVisible(visible) {
    if (touch) touch.classList.toggle('on', visible);
  }
  function bindTouch() {
    if (!touch) return;
    for (const button of touch.querySelectorAll('[data-key]')) {
      const code = button.dataset.key;
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        try { button.setPointerCapture(event.pointerId); } catch { /* older browsers */ }
        keys.add(code);
      });
      const release = (event) => {
        event.preventDefault();
        keys.delete(code);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
      button.addEventListener('lostpointercapture', release);
    }
    touch.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  bindTouch();

  function codeToAction(code) {
    if (code === 'Enter' || code === 'Space') return ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') return ACTION_PAUSE;
    if (code === 'KeyT') return ACTION_TITLE;
    if (code === 'KeyM') return ACTION_MUTE;
    return 0;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) actions |= codeToAction(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });
  // Losing the window clears held keys so the car never drives itself.
  window.addEventListener('blur', () => keys.clear());

  return {
    setTouchVisible,
    /** Steering and pedals this frame: { throttle, brake, steer, drift }. */
    drive() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: keys.has('ArrowUp') || keys.has('KeyW'),
        brake: keys.has('ArrowDown') || keys.has('KeyS'),
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        drift: keys.has('Space'),
      };
    },
    /** One-shot actions since the last read (Enter, P, T, M). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click in canvas coordinates, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
