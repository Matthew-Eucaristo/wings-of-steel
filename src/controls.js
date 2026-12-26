// Some embedded browsers reject pointer lock even after a user gesture. Keep the
// same actions and pause semantics there. The arrow keys allow continuous turns.
export function bindPointer(game, canvas) {
  let requested = false;
  let free = false;

  function change(locked, fallback = false) {
    game.input.clear();
    game.locked = locked;
    free = fallback;
    canvas.classList.toggle('free-look', fallback);
    game.syncPause();
  }
  function fallback() {
    if (!requested || document.pointerLockElement === canvas) return;
    requested = false;
    change(true, true);
    if (game.started) game.hud.toast('Free cursor · Use arrow keys to turn · Esc to pause', 3);
  }

  game.lock = () => {
    requested = true;
    if (!canvas.requestPointerLock) return fallback();
    try {
      canvas.requestPointerLock()?.catch(fallback);
    } catch {
      fallback();
    }
  };
  game.unlock = () => {
    requested = false;
    change(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
  document.addEventListener('pointerlockerror', fallback);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (!requested) return game.unlock();
      requested = false;
      change(true);
    } else if (!free) {
      change(false);
    }
  });
  addEventListener('keydown', (e) => {
    if (free && e.code === 'Escape' && !e.defaultPrevented) game.unlock();
  });
  addEventListener('blur', () => {
    if (game.locked) game.unlock();
    else game.input.clear();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.locked) game.unlock();
  });
  return game.lock;
}
