import { solve } from "./solve";
import type { Job } from "./solve";

addEventListener("message", ({ data: job, ports: [reply] }: MessageEvent<Job>) => {
  const reach = solve(job);
  const { data, bands, path, field } = reach;
  reply!.postMessage(reach, [data.buffer, bands.buffer, path.buffer, field.psi.buffer]);
});
