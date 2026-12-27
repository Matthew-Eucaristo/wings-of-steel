// Some embedded browsers reject pointer lock even after a user gesture. Keep the
// same actions and pause semantics there. The arrow keys allow continuous turns.
export function bindPointer(game, canvas) {
  let requested = false;
  let free = false;
  let padFlight = false;

  function change(locked, fallback = false) {
    const lost = game.locked && !locked;
    game.input.clear();
    game.locked = locked;
    free = fallback;
    padFlight = fallback && game.input.controllerClick;
    canvas.classList.toggle('free-look', fallback);
    if (lost && game.departure) return game.departure.cancel();
    game.syncPause();
  }
  function fallback() {
    if (!requested || document.pointerLockElement === canvas) return;
    requested = false;
    change(true, true);
    if (game.started) game.hud.toast('Free cursor · Use arrow keys to turn · Esc to pause', 3);
  }

  game.lock = () => {
    // A controller click is not a trusted DOM pointer gesture. Retain
    // keyboard and stick flight without asking Chrome for pointer lock.
    if (game.input.controllerClick) {
      requested = false;
      change(true, true);
      return;
    }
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
  canvas.addEventListener('pointerdown', (e) => {
    if (padFlight && e.isTrusted && e.pointerType === 'mouse') game.lock();
  });
  addEventListener('keydown', (e) => {
    if (game.departure && e.code === 'Escape') {
      e.preventDefault();
      game.departure.cancel();
      return;
    }
    if (free && e.code === 'Escape' && !e.defaultPrevented) {
      // The menu handler sees this same keydown after unlock.
      e.preventDefault();
      game.unlock();
    }
  });
  addEventListener('blur', () => {
    if (game.departure) game.departure.cancel();
    else if (game.locked) game.unlock();
    else game.input.clear();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (game.departure) game.departure.cancel();
    else if (game.locked) game.unlock();
  });
  return game.lock;
}
