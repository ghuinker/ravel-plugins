import { ref } from "@ravel/slot.ts";
import { define } from "@ravel/settings.ts";
import { appearanceSettings } from "@ravel/theme.ts";

export const settings = define(import.meta, { ...appearanceSettings, pane: ref(import.meta, "./appearance") });
