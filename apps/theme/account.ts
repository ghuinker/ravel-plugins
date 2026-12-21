import { ref } from "@ravel/slot.ts";
import { themeAccount } from "@ravel/ui/theme_account.ts";

export const { sections, actions } = themeAccount(ref(import.meta, "./account"));
