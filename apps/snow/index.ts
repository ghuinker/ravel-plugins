import { bar } from "@ravel/nav.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { component } from "@ravel/component.ts";
import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { job, live } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { kebab, backTo } from "@app/design-system/api.ts";
import { listResorts, resortBySlug, type Resort as ResortRow } from "./db.ts";
import { resortPage } from "./detail.ts";
import { skiHistory } from "./garmin.ts";
import { upcomingTrips } from "./trips.ts";
import { checklistSection } from "./checklist.ts";
import { overview } from "./overview.ts";
import { snapshot } from "./snapshot.ts";
import { agoText } from "./text.ts";
import { alerts, pin, refresh, remove } from "./actions.ts";
import { tick } from "./checklist.ts";

const REFRESH_JOB = "snow-refresh";
const busy = async () => (await job.runs(REFRESH_JOB, 3)).some((run) => run.state === "running");

const pageMenu = (ctx: Ctx, key: string, resort?: ResortRow) => kebab(key, [
  { label: "Refresh now", icon: "↻", run: action(ctx, "refresh", { id: String(resort?.id ?? 0) }) },
  ...(resort ? [{ label: resort.alerts ? "Turn powder alerts off" : "Turn powder alerts on", icon: "bell", run: action(ctx, "alerts", { id: String(resort.id), on: resort.alerts ? "0" : "1" }) }] : []),
  { label: "Ask AI", icon: "sparkles", run: `ravelAsk(el, 'snow', '${resort?.slug ?? "all"}')` },
  ...(resort ? [{ rule: true } as const, { label: "Remove resort", icon: "trash", run: action(ctx, "remove", { id: String(resort.id) }), danger: true }] : []),
]);

export default async (ctx: Ctx) => {
  const trips = upcomingTrips();
  const snaps = listResorts().map((resort) => snapshot(resort, Date.now(), trips));
  const newest = Math.max(0, ...snaps.map((snap) => snap.resort.fetched_at));
  return html`${styles(import.meta.resolve("./snow.css"))}
    ${bar({ title: "Snow", nativeTitle: true, toolbar: [pageMenu(ctx, "snow-page")] })}
    <div class="sn-wrap ask-item" ${live(ctx)}>
      <h1 class="sr-only ask-title">Snow</h1>
      <p class="px-1 text-sm t-muted">${(await busy()) ? "Updating…" : newest ? `Updated ${agoText(newest)}` : "Not updated yet"}</p>
      ${overview(ctx, snaps, trips, snaps[0]?.today ?? "")}
      ${checklistSection(ctx)}
    </div>
    ${await clientScript(import.meta.resolve("./snow.client.ts"), {}, { always: true })}`;
};

export const Resort = component(async (ctx: Ctx) => {
  const resort = resortBySlug(ctx.params.slug ?? "");
  if (!resort) return html`${styles(import.meta.resolve("./snow.css"))}<div class="sn-wrap"><a class="text-sm t-accent" href="/snow">‹ Snow</a><p class="t-widget p-6 text-center t-muted">That resort isn't in your list.</p></div>`;
  const snap = snapshot(resort);
  const status = (await busy()) ? "Updating…" : resort.error ? `Some data didn't load (${resort.error})` : `Updated ${agoText(resort.fetched_at)}`;
  return html`${styles(import.meta.resolve("./snow.css"))}
    ${bar({ title: resort.name, nativeTitle: true, swipeBack: false, toolbar: [pageMenu(ctx, "snow-resort", resort)] })}
    <div class="sn-wrap ask-item" ${live(ctx)}>${backTo("/snow")}
      <h1 class="sr-only ask-title">${resort.name}</h1>
      ${snap.ready ? html`${resortPage(snap, skiHistory(resort))}${await clientScript(import.meta.resolve("./snow.client.ts"), {}, { always: true })}` : html`<p class="t-widget p-6 text-center t-muted">${(await busy()) ? "Fetching the forecast…" : "No forecast yet. Use Refresh now in the ⋮ menu."}</p>`}
      <p class="px-4 text-sm t-muted">${resort.region} · ${status}</p>
    </div>`;
});

export const actions = { alerts, pin, refresh, remove, tick };
