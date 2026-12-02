import { runMonteCarlo, type McRequest } from "./montecarlo.ts";

self.onmessage = (event: MessageEvent<McRequest & { job: number }>) => {
  const { job, ...req } = event.data;
  const result = runMonteCarlo(req, (done) => self.postMessage({ job, progress: done }));
  self.postMessage({ job, result });
};
