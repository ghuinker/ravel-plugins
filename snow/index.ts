import { bar, barButton, barMenu } from "@ravel/nav.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { component } from "@ravel/component.ts";
import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { job, live } from "@ravel/job.ts";
import { pluginPath } from "@ravel/plugins.ts";
import { dateIn } from "@ravel/date.ts";
import { userZone } from "@ravel/settings.ts";
import type { Ctx } from "@ravel/types.ts";
import { screen } from "@ravel/ui/base.ts";
import { menu } from "@ravel/ui/menu.ts";
import { ASK_WHERE, emptyCard } from "./ui.ts";
import { listResorts, resortBySlug, type Resort as ResortRow } from "./db.ts";
import { resortPage } from "./detail.ts";
import { skiHistory } from "./garmin.ts";
import { upcomingTrips, type Trip } from "./trips.ts";
import { overview } from "./overview.ts";
import { snapshot } from "./snapshot.ts";
import { agoText } from "./text.ts";
import { alerts, pin, refresh, remove } from "./actions.ts";
import { refreshIfStale, REFRESH_JOB } from "./stale.ts";

const busy = async () => (await job.runs(REFRESH_JOB, 3)).some((run) => run.state === "running");

// One list of actions, drawn as a native bar menu in the iOS app and as a RavelUI menu in a browser. lead items are the full-screen map's modes (iOS only).
const pageMenu = (ctx: Ctx, key: string, resort?: ResortRow, trip?: Trip | null, resorts: ResortRow[] = [], lead: Parameters<typeof barMenu>[1][] = []) => {
  const pins = trip ? resorts.filter((other) => other.id !== trip.resort?.id).map((other) => ({ label: `It's ${other.name}`, icon: "map-pin", web: "repeat" as const, run: action(ctx, "pin", { id: String(other.id), uid: trip.uids[0] }) })) : [];
  const items = [
    ...pins,
    { label: "Refresh now", icon: "arrow-path", web: "repeat" as const, run: action(ctx, "refresh", { id: String(resort?.id ?? 0) }) },
    ...(resort ? [{ label: resort.alerts ? "Turn powder alerts off" : "Turn powder alerts on", icon: "bell", web: "bell" as const, run: action(ctx, "alerts", { id: String(resort.id), on: resort.alerts ? "0" : "1" }) }] : []),
    { label: "Ask AI", icon: "sparkles", web: "sparkle" as const, run: `ravelAsk(${ctx.client === "ios" ? "document.querySelector('.ask-item')" : "el"}, 'snow', '${resort?.slug ?? "all"}', '${ASK_WHERE}')` },
    ...(resort ? [{ label: "Remove resort", icon: "trash", web: "trash" as const, run: action(ctx, "remove", { id: String(resort.id) }), destructive: true }] : []),
  ];
  if (ctx.client === "ios") return barMenu({ label: "More", icon: "ellipsis-horizontal" }, ...lead, ...items.map((item) => ({ label: item.label, icon: item.icon, on: item.run, destructive: (item as { destructive?: boolean }).destructive })));
  const last = items.length - (resort ? 1 : 0);
  return menu({ key, title: resort?.name ?? "Snow", options: [
    ...items.slice(0, last).map((item) => ({ label: item.label, icon: item.web, run: item.run })),
    ...(resort ? [{ rule: true } as const, { label: "Remove resort", icon: "trash" as const, run: items[last].run, danger: true }] : []),
  ] });
};

const page = (children: unknown) => screen({ kind: "desktop", inline: true, bg: "wash", children: children as never });

export default async (ctx: Ctx) => {
  const trips = upcomingTrips();
  const snaps = listResorts().map((resort) => snapshot(resort, Date.now(), trips));
  const newest = Math.max(0, ...snaps.map((snap) => snap.resort.fetched_at));
  await refreshIfStale(newest);
  const root = await pluginPath(import.meta);
  return html`${styles(import.meta.resolve("./snow.css"))}
    <div class="${ctx.client === "ios" ? "" : "sn-topbar"}">${bar({ toolbar: [pageMenu(ctx, "snow-page", undefined, trips[0] ?? null, snaps.map((snap) => snap.resort))] })}</div>
    ${page(html`<div class="sn-wrap ask-item" data-bleed ${live(ctx)}>
      <h1 class="sr-only ask-title">Snow</h1>
      ${overview(ctx, root, snaps, trips, snaps[0]?.today ?? dateIn(Date.now(), userZone()))}
      <p class="px-1 text-sm sn-mute">${(await busy()) ? "Updating…" : newest ? `Updated ${agoText(newest)}` : "Not updated yet"}</p>
    </div>`)}
    ${await clientScript(import.meta.resolve("./snow.client.ts"), {}, { always: true })}`;
};

export const Resort = component(async (ctx: Ctx) => {
  const resort = resortBySlug(ctx.params.slug ?? "");
  const root = await pluginPath(import.meta);
  if (!resort) return html`${styles(import.meta.resolve("./snow.css"))}${page(html`<div class="sn-wrap"><a class="text-sm sn-accent" href="${root}">‹ Snow</a>${emptyCard({ title: "That resort isn't in your list", icon: "snow" })}</div>`)}`;
  const snap = snapshot(resort);
  await refreshIfStale(resort.fetched_at);
  const status = (await busy()) ? "Updating…" : resort.error ? `Some data didn't load (${resort.error})` : `Updated ${agoText(resort.fetched_at)}`;
  const ios = ctx.client === "ios";
  return html`${styles(import.meta.resolve("./snow.css"))}
    ${bar(ios
      ? { back: false, swipeBack: false, tabBar: "!$snmap",
          leading: [barButton({ label: "Back", icon: "chevron-left", on: "ravel.close()", show: "!$snmap" }), barButton({ label: "Close map", icon: "x-mark", on: "snowMap.close()", show: "$snmap" })],
          toolbar: [
            barButton({ label: "Show where I am", icon: "map-pin", on: "snowMap.locate()", show: "$snmap" }),
            pageMenu(ctx, "snow-resort", resort, undefined, [], [
              { label: "Today's runs", icon: "map", on: "snowMap.mode('today')", checked: "$snmode === 'today'", show: "$snmap && $snhas" },
              { label: "Where I've skied", icon: "map", on: "snowMap.mode('skied')", checked: "$snmode === 'skied'", show: "$snmap && $snhas" },
            ]),
          ] }
      : { title: resort.name, swipeBack: false, toolbar: [pageMenu(ctx, "snow-resort", resort)] })}
    ${page(html`<div class="sn-wrap ask-item" data-bleed ${ios ? "data-native-map" : ""} data-signals="{snmap: false, snmode: 'today', snhas: false}" ${live(ctx)}>
      <input type="checkbox" hidden data-bind:snmap><input type="checkbox" hidden data-bind:snhas><input type="text" hidden data-bind:snmode><span data-back-to="${root}" hidden></span>
      <h1 class="sr-only ask-title">${resort.name}</h1>
      ${snap.ready ? html`${resortPage(snap, skiHistory(resort), ios)}${await clientScript(import.meta.resolve("./snow.client.ts"), {}, { always: true })}` : emptyCard({ title: (await busy()) ? "Fetching the forecast…" : "No forecast yet", text: (await busy()) ? undefined : "Use Refresh now in the ⋮ menu.", icon: "snow" })}
      <p class="px-4 text-sm sn-mute">${resort.region} · ${status}</p>
    </div>`)}`;
});

export const actions = { alerts, pin, refresh, remove };
