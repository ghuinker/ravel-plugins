import { parsePhrase } from "@ravel/date_phrase.ts";

/** How far ahead a dated task counts as upcoming; one dated later waits in Someday (see `SOON_DAYS`). */
export const UPCOMING_DAYS = 7;

/** A task dated within this many days sits at the top of Someday; one dated later sits at the bottom, below the undated ones. */
export const SOON_DAYS = 14;

const BANG = /(^|\s)!+(?=\s|$)/;

/** Task text with a date, a repeat and a "!" (priority 2) taken off it. */
export function parseTask(text: string, now: string) {
  const bang = BANG.test(text);
  const { text: body, due, soft, repeat } = parsePhrase(bang ? text.replace(new RegExp(BANG, "g"), " ") : text, now);
  return { body, due, soft, repeat, priority: bang ? 2 : null };
}
