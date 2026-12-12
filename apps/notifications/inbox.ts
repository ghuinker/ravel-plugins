import { html } from "@ravel/html.ts";
import { screen } from "@ravel/ui/base.ts";
import { group, row } from "@ravel/ui/list.ts";
import { icon } from "@ravel/ui/icons.ts";
import { largeTitle } from "@ravel/ui/phone.ts";
import { userZone } from "@app/settings/api.ts";
import { type LogRow, inbox } from "./db.ts";
import { logAge } from "./view.ts";

export const inboxRows = (rows: LogRow[]) => {
  const now = Date.now();
  const zone = userZone();
  return rows.map((entry) => html`<a href="${entry.path || "/notifications"}" class="block no-underline">${row({
    title: entry.title,
    sub: entry.body || undefined,
    unread: entry.read_at === null,
    trail: logAge(entry.at, now, zone),
  })}</a>`);
};

export default () => {
  const rows = inbox(300);
  return screen({
    kind: "desktop", bg: "wash", inline: true,
    children: html`
    <section class="space-y-5">
      <span data-back-to="/" hidden></span>
      <div class="max-md:pr-14">${largeTitle("Notifications", { sub: "Everything sent to you lands here, whatever your push settings." })}</div>
      ${rows.length ? group(inboxRows(rows)) : html`<p class="px-1 text-[var(--ui-mute)]">${icon("bell", "", 16)} Nothing yet.</p>`}
    </section>`,
  });
};
