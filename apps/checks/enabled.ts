import { state } from "@app/settings/api.ts";

const store = state(import.meta);

/** Whether pages show checks. Off is stored as "0"; anything else, including nothing, is on. */
export const checksOn = (): boolean => store.get("show") !== "0";

export const setChecksOn = (on: boolean) => store.set("show", on ? "1" : "0");
