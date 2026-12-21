import { ref } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { appearancePane, saveSetting } from "@ravel/ui/theme_appearance.ts";
import { settings } from "./settings.ts";

const slots = { picker: ref(import.meta, "./picker"), dials: ref(import.meta, "./dials") };

export default (ctx: Ctx) => appearancePane(ctx, settings, slots);

export const actions = { save: saveSetting };
