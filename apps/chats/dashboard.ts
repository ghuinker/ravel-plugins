import { action } from "@ravel/action.ts";
import { readChat } from "@ravel/chat.ts";
import { dateIn } from "@ravel/date.ts";
import { html } from "@ravel/html.ts";
import type { ChatRow } from "@ravel/chats.ts";
import { minutesLabel, money, plural } from "@ravel/chats/format.ts";
import { k } from "@ravel/ui/base.ts";
import { openChat } from "@ravel/ui/chats_list.ts";
import { barRow, panel, statRow } from "@ravel/ui/data.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { heatGrid, heatLevel, weekCounts } from "./heat.ts";

const TOP_APPS = 6;
const MAX_POP_ROWS = 6;

const countUp = (value: number, places = 0, prefix = "") =>
  html`<span data-init="convView.count(el)" data-count="${Number(value.toFixed(places))}" data-places="${places}" data-prefix="${prefix}">${prefix}${value.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}</span>`;

function delta(now: number, before: number) {
  const change = now - before;
  return change === 0 ? "same as last week" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)} vs last week`;
}

const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });

const shade = (level: number) => (level === 0 ? "var(--ui-chip)" : `color-mix(in srgb, var(--ui-accent) ${25 + level * 18}%, var(--ui-chip))`);

const cache = new Map<string, { updatedAt: string; daily: Record<string, number> }>();

/** Messages the owner sent in a chat, per day in the owner's zone. */
export function dailySent(row: Pick<ChatRow, "id" | "updatedAt">, zone: string): Record<string, number> {
  const hit = cache.get(row.id);
  if (hit?.updatedAt === row.updatedAt) return hit.daily;
  const daily: Record<string, number> = {};
  for (const entry of readChat(row.id)) {
    if (entry.role !== "you") continue;
    const day = dateIn(Date.parse(entry.at), zone);
    daily[day] = (daily[day] ?? 0) + 1;
  }
  cache.set(row.id, { updatedAt: row.updatedAt, daily });
  return daily;
}

/** Twelve weeks of messages sent, one square a day. Tapping a day opens a menu of the chats you wrote in (a sheet on a phone, a popover on a computer); picking one opens it. */
export function heatmap(rows: ChatRow[], zone: string, now = Date.now()) {
  const daily: Record<string, number> = {};
  const chatsOn = new Map<string, { row: ChatRow; count: number }[]>();
  for (const row of rows) {
    for (const [day, count] of Object.entries(dailySent(row, zone))) {
      daily[day] = (daily[day] ?? 0) + count;
      chatsOn.set(day, [...(chatsOn.get(day) ?? []), { row, count }]);
    }
  }
  const days = heatGrid(daily, dateIn(now, zone)).flat();
  const max = Math.max(0, ...days.map((cell) => cell?.count ?? 0));
  const cells = days.map((cell) => {
    if (!cell) return html`<i></i>`;
    const level = heatLevel(cell.count, max);
    const square = html`<span class="block size-[16px] rounded-[4px]" style="background:${shade(level)}" title="${shortDay(cell.day)}: ${plural(cell.count, "message")}"></span>`;
    const chats = (chatsOn.get(cell.day) ?? []).sort((a, b) => b.count - a.count);
    if (!chats.length) return square;
    const options: MenuOption[] = [
      ...chats.slice(0, MAX_POP_ROWS).map(({ row: chat, count }): MenuOption => ({
        label: html`<span class="flex w-full items-center gap-3"><span class="min-w-0 flex-1 truncate">${chat.title}</span><span class="${k.faint}">${count}</span></span>`,
        run: openChat(chat.id),
      })),
      ...(chats.length > MAX_POP_ROWS ? [{ heading: `+${chats.length - MAX_POP_ROWS} more` } as MenuOption] : []),
    ];
    return menu({ key: `hm-${cell.day}`, title: shortDay(cell.day), label: `${shortDay(cell.day)}: ${plural(cell.count, "message")}`, trigger: square, options });
  });
  return html`<div class="grid w-fit gap-[3px]" role="img" aria-label="Messages you sent in the last 12 weeks" style="grid-template-rows:repeat(7,16px);grid-auto-flow:column;grid-auto-columns:16px">${cells}</div>`;
}

/** Totals, the heatmap, and the one ⋮ menu for the page. */
export function hero(rows: ChatRow[], zone: string, name: string, now = Date.now()) {
  const { thisWeek, lastWeek } = weekCounts(rows.map((row) => row.startedAt), now);
  const sent = rows.reduce((sum, row) => sum + row.sent, 0);
  const minutes = rows.reduce((sum, row) => sum + row.activeMinutes, 0);
  const cost = rows.reduce((sum, row) => sum + row.costUsd, 0);
  const options: MenuOption[] = [
    { label: "Refresh", icon: "repeat", run: action(name, "refresh") },
    { label: "Ask AI", icon: "sparkle", run: "ravelAsk(el, 'chats', 'page')" },
  ];
  return panel({
    head: "Your chats",
    sub: `${plural(rows.length, "chat")} so far, ${plural(thisWeek, "chat")} this week`,
    trail: menu({ key: "conv-page", title: "Chats", label: "Chats options", options }),
    children: html`
      <div class="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        ${statRow([
          { label: "This week", value: countUp(thisWeek), sub: delta(thisWeek, lastWeek) },
          { label: "Messages sent", value: countUp(sent), sub: `across ${plural(rows.length, "chat")}` },
          { label: "Time together", value: minutesLabel(minutes), sub: "active, not idle" },
          { label: "Spent", value: countUp(cost, 2, "$"), sub: cost ? `${money(cost / Math.max(1, rows.length))} a chat` : "nothing logged" },
        ], { cols: 2 })}
        <div class="min-w-0 overflow-x-auto"><div class="mb-2 ${k.small} ${k.mute}">Last 12 weeks</div>${heatmap(rows, zone, now)}</div>
      </div>`,
  });
}

/** Shown beside the list while no chat is picked: which apps the chats changed most. */
export function appsAside(rows: ChatRow[]) {
  const counts = new Map<string, number>();
  for (const row of rows) for (const app of row.touched) counts.set(app, (counts.get(app) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP_APPS);
  const widest = top[0]?.[1] ?? 1;
  return html`
    <div data-show="$sel === ''">
      ${panel({
        head: "Most changed",
        children: html`
          ${top.length ? top.map(([app, chats]) => barRow({ label: app, value: plural(chats, "chat"), share: chats / widest })) : html`<p class="${k.small} ${k.mute}">Chats that edit the site will show up here.</p>`}
          <p class="mt-3 ${k.tiny} ${k.mute}">Pick a chat to see its details here.</p>`,
      })}
    </div>`;
}