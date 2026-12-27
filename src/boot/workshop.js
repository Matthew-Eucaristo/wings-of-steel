// Bounded pool for the initial set of procedural surfaces. Each worker
// owns at most one job. An interrupted job is left for the local painter.
// Returned surfaces are installed immediately so the page only needs to
// retain one copy of each map. A blocked worker never strands the menu.
export function prepareSurfaces(names, open, install, report, lanes, timeout = 6000) {
  const pending = new Set(names);
  const queue = Array.from(pending);
  const workers = new Set();
  let running = true,
    ready;
  const done = new Promise((resolve) => {
    ready = resolve;
  });
  const finish = () => {
    if (!running) return;
    running = false;
    for (const w of workers) w.close();
    ready();
  };
  const assign = (w) => {
    if (!running) return;
    if (!queue.length) return w.close();
    w.name = queue.shift();
    w.timer = setTimeout(w.close, timeout);
    try {
      w.worker.postMessage(w.name);
    } catch {
      w.close();
    }
  };
  function start() {
    const worker = open();
    const w = { worker, name: null, timer: null };
    workers.add(w);
    w.close = () => {
      if (!workers.delete(w)) return;
      clearTimeout(w.timer);
      worker.terminate();
      if (!workers.size) finish();
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      w.close();
    };
    worker.onmessageerror = w.close;
    worker.onmessage = ({ data }) => {
      if (!running || !workers.has(w)) return;
      clearTimeout(w.timer);
      if (data?.name !== w.name || !data?.result) return w.close();
      try {
        install(data.name, data.result);
      } catch {
        return w.close();
      }
      pending.delete(w.name);
      report(names.length - pending.size, names.length);
      assign(w);
    };
    return w;
  }
  for (let i = 0; i < Math.min(queue.length, lanes); i++) {
    try {
      start();
    } catch {
      break;
    }
  }
  if (!workers.size) finish();
  else for (const w of workers) assign(w);
  return {
    stop: finish,
    async complete(local, paintFrame) {
      await done;
      const parallel = names.length - pending.size;
      for (const name of pending) {
        await paintFrame();
        install(name, local(name));
        pending.delete(name);
        report(names.length - pending.size, names.length);
      }
      return parallel;
    },
  };
}
