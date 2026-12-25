import { solve } from "./solve";
import type { Job } from "./solve";

addEventListener("message", ({ data }: MessageEvent<Job>) => {
  const reach = solve(data);
  const { data: water, bands, path, field } = reach;
  self.postMessage(reach, {
    transfer: [water.buffer, bands.buffer, path.buffer, field.psi.buffer],
  });
});
