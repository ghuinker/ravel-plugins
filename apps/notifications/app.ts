import { app } from "@ravel/app.ts";

export const plugs = { settings: "./settings", account: "./account" };

export default app({
  routes: { "/notifications": "./inbox" },
});
