import { explore, type ExploreRequest } from "./explore.ts";

self.onmessage = (e: MessageEvent<ExploreRequest & { job: number }>) => {
  const { job, ...req } = e.data;
  const it = explore(req);
  let last = 0;
  for (;;) {
    const n = it.next();
    const now = performance.now();
    if (n.done || now - last > 250) {
      last = now;
      self.postMessage({ job, result: { ...n.value, rgba: n.value.rgba.slice() }, done: !!n.done });
    }
    if (n.done) break;
  }
};
