import { html } from "@ravel/html.ts";
import { component } from "@ravel/component.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { homeCard, type HomeCard } from "@ravel/ui/homecards.ts";
import { appFolder } from "@ravel/db.ts";
import { pluginPath } from "@ravel/plugins.ts";
import { listResorts } from "./db.ts";
import { inches } from "./charts.ts";
import { countdown, score } from "./overview.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { runMap, runMapSvg } from "./runs.ts";
import { intensityFor } from "./scenery.ts";
import { tripDates, verdict } from "./parts.ts";
import { snapshot } from "./snapshot.ts";
import { daysUntil, upcomingTrips } from "./trips.ts";

/** The Snow card on Home: the next ski trip (or the best bet for the weekend) over its map, then each resort's snow. */
async function snowCard(index: number) {
  const root = await pluginPath(import.meta);
  const trips = upcomingTrips();
  const snaps = listResorts().map((resort) => snapshot(resort, Date.now(), trips)).sort((a, b) => score(b) - score(a));
  if (!snaps.length) return homeCard(index, "Snow", html`<p class="h2-empty m-0 text-[13px] text-[var(--ui-mute)]">No resorts followed yet.</p>`, { href: root });
  const today = snaps[0].today;
  const trip = trips.find((entry) => entry.resort && daysUntil(entry, today) >= 0 && snaps.some((snap) => snap.resort.id === entry.resort?.id)) ?? null;
  const lead = trip ? snaps.find((snap) => snap.resort.id === trip.resort?.id)! : snaps[0];
  const line = lead.ready ? verdict(lead) : null;
  const map = runMap(lead.resort.id, lead.lots);
  const rain = Math.max(lead.totals.next24, lead.totals.last24);
  const count = trip ? countdown(trip, today) : null;
  const sub = trip ? tripDates(trip.start, trip.end) : "Where the weekend looks best";
  return html`${styles(import.meta.resolve("./snow.css"))}<section class="h2-card sn-hc" style="--i:${index}">
    ${map ? html`<div class="sn-pic" aria-hidden="true">${runMapSvg(map, true, 1.6)}</div>` : html`<div class="sn-pic sn-pic-plain sn-grad"></div>`}
    <div class="sn-shade"></div>
    ${rain >= 0.3 ? html`<div class="sn-scenery" aria-hidden="true"><canvas class="sn-flakes" data-intensity="${intensityFor(rain)}" data-init="snowFall.start(el)"></canvas></div>` : ""}
    <a class="sn-hc-main" href="${root}/${lead.resort.slug}" data-on:click="ravel.haptic('tap')">
      <span class="sn-rating"><span>${trip ? "Up next" : "Best bet this weekend"}</span></span>
      ${count ? html`<span class="sn-count"><span class="sn-count-n">${count.big}</span>${count.unit ? html`<span class="sn-count-u">${count.unit}</span>` : ""}</span>` : ""}
      <span class="sn-nextname">${lead.resort.name}</span>
      <span class="sn-nexttext">${sub}</span>
      ${line ? html`<span class="sn-nextsub">${line.title}</span>` : ""}
    </a>
    <div class="sn-hc-tiles">
      ${snaps.slice(0, 3).map((snap) => html`<a class="sn-hc-tile" href="${root}/${snap.resort.slug}" data-on:click="ravel.haptic('tap')">
        <b>${snap.resort.name}</b>
        <span class="sn-hc-nums"><span><em>${snap.ready ? inches(snap.totals.last24) : "–"}</em> last 24h</span><span><em>${snap.ready ? inches(snap.totals.next24) : "–"}</em> next 24h</span></span>
      </a>`)}
    </div>
  </section>${await clientScript(import.meta.resolve("./snow.client.ts"), {}, { always: true })}`;
}

export const Snow = component((ctx: Ctx) => snowCard(Number(ctx.props.i ?? 0)));

/** The Snow card on Home (`plugs.home` in `app.ts`). */
export const cards: HomeCard[] = [{ id: appFolder(import.meta)!, order: 85, size: 4, render: (_ctx, index) => slot(ref(import.meta, "./home.Snow"), { i: String(index) }, { skeleton: html`<div class="h2-card"></div>` }) }];
