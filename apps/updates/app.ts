import { app } from "@ravel/app.ts";
import { enabledJobs } from "@app/settings/api.ts";
import type { NotificationSpec } from "@app/notifications/api.ts";

export const jobs = { "plugin-update": "./update" };

export const plugs = {
  notifications: [
    {
      id: "updated",
      label: "Plugin updates",
      hint:
        "When the nightly update changed your apps, or could not (it says which, and why).",
      fallback: true,
    },
  ] satisfies NotificationSpec[],
};

export default app({
  jobs: enabledJobs(jobs),
});
