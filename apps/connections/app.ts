import { app } from "@ravel/app.ts";

export const plugs = {
  settings: "./settings",
  home: "./home",
};

export default app({
  path: "/connections",
  routes: { "": "./index" },
});
