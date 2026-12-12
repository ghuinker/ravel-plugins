import { app } from "@ravel/app.ts";

export default app({
  path: "/gallery",
  routes: { "": "./index" },
});
