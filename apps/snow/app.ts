import { app } from "@ravel/app.ts";
import { enabledJobs } from "@app/settings/api.ts";
import type { NotificationSpec } from "@app/notifications/api.ts";

export const jobs = { "snow-refresh": "./refresh" };

export const plugs = {
  notifications: [
    { id: "powder", label: "Powder alerts", hint: "When a big storm is forecast for one of your resorts in the next 24 hours (the amount is set in Settings → Snow).", fallback: true },
  ] satisfies NotificationSpec[],
  settings: "./settings",
  home: "./home",
};

export default app({
  path: "/snow",
  routes: { "": "./index", "/:slug(slug)": "./index.Resort" },
  nav: { label: "Snow", icon: "cloud", order: 5.7 },
  jobs: enabledJobs(jobs),
});
