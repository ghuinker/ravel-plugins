import { app } from "@ravel/app.ts";
import { enabledJobs } from "@ravel/settings.ts";

export const jobs = { "tag-sweep": "./sweep", "tag-suggest": "./suggest", "tag-rank": "./rank-job" };

export const plugs = {
  settings: "./settings",
};

export default app({
  jobs: enabledJobs(jobs),
});
