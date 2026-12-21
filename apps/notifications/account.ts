import { ref } from "@ravel/slot.ts";
import { inboxSection, markShown } from "@ravel/ui/notifications.ts";

export const actions = { markShown };

export const sections = [inboxSection(ref(import.meta, "./account"))];
