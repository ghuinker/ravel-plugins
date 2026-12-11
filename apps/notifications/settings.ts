import { ref } from "@ravel/slot.ts";
import { define } from "@app/settings/api.ts";

export const settings = define(import.meta, {
  label: "Notifications",
  icon: "bell",
  blurb: "What can notify you, when, and what was sent.",
  order: 30,
  pane: ref(import.meta, "./index"),
  values: {
    on: { type: "switch", label: "Notifications", hint: "The master switch. Off, nothing is sent, including reminders you asked for.", fallback: true },
    quiet: { type: "switch", label: "Quiet hours", hint: "No notifications between the times below (wherever you are), reminders you asked for included.", fallback: true },
    quietStart: { type: "number", label: "Quiet hours start", hint: "When quiet hours begin, stepping by the hour.", fallback: 22, min: 0, max: 23, format: "hour" },
    quietEnd: { type: "number", label: "Quiet hours end", hint: "When quiet hours end, stepping by the hour.", fallback: 7, min: 0, max: 23, format: "hour" },
  },
});
