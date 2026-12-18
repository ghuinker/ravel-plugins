import { app } from "@ravel/app.ts";
import { enabledJobs } from "@app/settings/api.ts";
import { migrateTheme } from "./migrate.ts";
import { writeTheme } from "./write.ts";

export const jobs = { "theme-schedule": "./schedule" };

export const plugs = {
  settings: "./settings",
  account: "./account",
};

// Ravel loads every app.ts when the worker starts, so a fresh start (or a changed file here) brings theme/ up to date.
// Only the worker and job processes set RAVEL_SITE; a test process has an empty db and would overwrite theme/ with the defaults.
if (Deno.env.get("RAVEL_SITE")) {
  try {
    await migrateTheme();
    writeTheme();
  } catch (error) {
    console.error("theme/ not written:", error);
  }
}

export default app({
  jobs: enabledJobs(jobs),
});
