import { app } from "@ravel/app.ts";
import { enabledJobs } from "@app/settings/api.ts";

export const jobs = { "tasks-sort": "./sort" };

export const plugs = { tags: "./tag-items", home: "./home" };

export default app({
  path: "/tasks",
  routes: { "": "./index" },
  jobs: enabledJobs(jobs),
  nav: { label: "Tasks", icon: "check-circle" },
  widgets: [{ id: "today", title: "Today", slot: "./widget" }],
});
