import { app } from "@ravel/app.ts";

// The cards on this page come from the apps that list `home: "./home"` in their `plugs` (see cards.ts and `@ravel/ui/home_card.ts`).
export default app({
  path: "/",
  routes: { "": "./index" },
  nav: { label: "Home", icon: "home" },
});
