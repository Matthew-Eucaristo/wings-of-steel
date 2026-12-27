import { paintJob, rasterize } from './jobs.js';

self.onmessage = ({ data: name }) => {
  try {
    const { result, transfer } = rasterize(paintJob(name));
    self.postMessage({ name, result }, transfer);
  } catch {
    // OffscreenCanvas can exist without a working 2D implementation.
    self.postMessage({ name, result: null });
  }
};
