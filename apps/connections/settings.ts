import { ref } from "@ravel/slot.ts";
import { define } from "@app/settings/api.ts";

export const settings = define(import.meta, {
  label: "Connections",
  icon: "cloud",
  blurb: "The services this site can read from, the logins Claude can use and the tools it can call.",
  order: 30,
  pane: ref(import.meta, "./pane"),
  values: {},
});
