import { app } from "@ravel/app.ts";

export default app({
  jobs: { "checks-watch": "./watch" },
});

export const plugs = {
  notifications: [{ id: "wrong", label: "A number looks wrong", hint: "When a checked number is off and needs you.", fallback: true }],
};
