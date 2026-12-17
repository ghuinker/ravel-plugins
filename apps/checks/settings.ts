import { ref } from "@ravel/slot.ts";
import { define } from "@app/settings/api.ts";

export const settings = define(import.meta, {
  label: "Checks",
  icon: "check-circle",
  blurb: "Marks that show whether the numbers on your pages match their source.",
  order: 35,
  pane: ref(import.meta, "./pane"),
  values: {},
});
