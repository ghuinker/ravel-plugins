import { define } from "@app/settings/api.ts";

export const settings = define(import.meta, {
  label: "Snow",
  icon: "cloud",
  blurb: "When a storm is worth a notification.",
  values: {
    powderInches: { type: "number", label: "Powder alert (inches)", hint: "Send a notification when this much snow is forecast in the next 24 hours at mid-mountain. 0 turns alerts off.", fallback: 8, min: 0, max: 36 },
  },
});
