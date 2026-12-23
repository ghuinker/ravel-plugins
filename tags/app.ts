import { app } from "@ravel/app.ts";

export const jobs = { "tag-sweep": "./sweep", "tag-suggest": "./suggest", "tag-rank": "./rank-job" };

export const plugs = {
  settings: "./settings",
};

export default app({
  jobs,
});
