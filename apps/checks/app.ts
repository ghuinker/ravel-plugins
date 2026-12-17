import { app } from "@ravel/app.ts";

export const plugs = { settings: "./settings" };

export default app({
  path: "/checks",
  routes: { "": "./index" },
  nav: { label: "Checks", icon: "check-circle" },
});
