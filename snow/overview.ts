// The Snow page: a big "up next" over the trip's own map, your season in numbers, the storm tracker across every resort, then a map card per resort ranked for the weekend.
import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { button } from "@ravel/ui/controls.ts";
import { emptyState } from "@ravel/ui/onboard.ts";
import type { Ctx } from "@ravel/types.ts";
import { menu } from "@ravel/ui/menu.ts";
import { ASK_WHERE, card, linkRow, rowGroup, sect } from "./ui.ts";
import { addDays } from "@ravel/date.ts";
import { inches } from "./charts.ts";
import { skiHistory, type SkiDay, type SkiHistory } from "./garmin.ts";
import type { Resort } from "./db.ts";
import { runMap, runMapSvg } from "./runs.ts";
import { intensityFor, scenery } from "./scenery.ts";
import type { Snapshot } from "./snapshot.ts";
import { seasonStart, vsBaseline } from "./stats.ts";
import { daysUntil, type Trip } from "./trips.ts";
import { cap, feelsFor, tripDates, verdict, WEEKDAY_SHORT, type Html } from "./parts.ts";

const NEAR_DAYS = 10;
const STORM_DAYS = 8;
const STORM_FULL_IN = 6;
const BARS_SHOWN = 8;
const MONTH_SHORT = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

/** How good the coming weekend looks at a resort, for ordering: the best day's rank, snow, open lifts, less a penalty for a gale. */
export function score(snap: Snapshot): number {
  if (!snap.ready || !snap.weekend) return -1;
  const best = Math.max(0, ...snap.weekend.days.map((day) => day.rank));
  const open = snap.lifts.length ? snap.lifts.filter((lift) => lift.open).length / snap.lifts.length : 0;
  return best * 10 + snap.weekend.snow * 3 + open * 5 - Math.max(0, snap.weekend.gust - 30) / 5;
}

/** The big number on the hero: days to go, "Today", or which day of the trip it is. */
export function countdown(trip: Trip, today: string): { big: string; unit: string } {
  const days = daysUntil(trip, today);
  if (days > 0) return { big: String(days), unit: days === 1 ? "day to go" : "days to go" };
  const length = daysUntil({ ...trip, start: trip.end }, trip.start) + 1;
  const day = -days + 1;
  return days === 0 && length === 1 ? { big: "Today", unit: "" } : { big: `Day ${day}`, unit: `of ${length}` };
}

/** The trip menu: point the event at another resort, or ask the assistant (for a resort that isn't followed yet). */
function tripMenu(ctx: Ctx, trip: Trip, resorts: Resort[]) {
  return menu({ key: "snow-trip", title: trip.title, options: [
    ...resorts.filter((resort) => resort.id !== trip.resort?.id).map((resort) => ({ label: `It's ${resort.name}`, icon: "repeat" as const, run: action(ctx, "pin", { id: String(resort.id), uid: trip.uids[0] }) })),
    { label: "Ask AI", icon: "sparkle" as const, run: `ravelAsk(el, 'snow', 'all', '${ASK_WHERE}')` },
  ] });
}

const flakes = (inchesOfSnow: number) => html`<div class="sn-scenery" aria-hidden="true"><canvas class="sn-flakes" data-intensity="${intensityFor(inchesOfSnow)}" data-init="snowFall.start(el)"></canvas></div>`;

/** The resort's own map as a picture, or ridges when it has none. */
function mapPicture(resort: Resort, snap: Snapshot | undefined, aspect = 2.6): Html {
  const map = snap ? runMap(resort.id, snap.lots) : null;
  return map ? html`<div class="sn-pic" aria-hidden="true">${runMapSvg(map, true, aspect)}</div>` : html`<div class="sn-pic sn-pic-plain sn-grad">${scenery(0)}</div>`;
}

/** Up next: the calendar trip (or, with none, the best bet for the weekend) over its own map, with the countdown and how skiing looks. */
function hero(ctx: Ctx, root: string, trip: Trip | null, best: Snapshot | undefined, snaps: Snapshot[], resorts: Resort[], today: string): Html {
  const snap = trip ? snaps.find((entry) => entry.resort.id === trip.resort?.id) : best;
  const resort = snap?.resort ?? null;
  const near = snap?.ready && (!trip || daysUntil(trip, today) <= NEAR_DAYS);
  const line = snap && near ? verdict(snap) : null;
  const note = trip && !trip.resort ? "Not a resort you follow yet. Ask the assistant to add it." : trip && !snap?.ready ? "Fetching the forecast…" : line ? `${line.title}${line.sub ? ` · ${line.sub}` : ""}` : `The forecast opens ${NEAR_DAYS} days before`;
  const count = trip ? countdown(trip, today) : null;
  const rain = snap ? Math.max(snap.totals.next24, snap.totals.last24) : 0;
  return html`<section class="sn-next ask-item">
    ${resort ? mapPicture(resort, snap, 2) : html`<div class="sn-pic sn-pic-plain sn-grad">${scenery(0)}</div>`}
    <div class="sn-shade"></div>
    ${rain >= 0.3 ? flakes(rain) : ""}
    ${trip && ctx.client !== "ios" ? html`<span class="sn-menu sn-next-menu">${tripMenu(ctx, trip, resorts)}</span>` : ""}
    <div class="sn-nextbody">
      <span class="sn-rating"><span>${trip ? "Up next" : "Best bet this weekend"}</span></span>
      ${count ? html`<div class="sn-count"><span class="sn-count-n">${count.big}</span>${count.unit ? html`<span class="sn-count-u">${count.unit}</span>` : ""}</div>` : ""}
      <h2 class="sn-nextname ask-title">${resort ? html`<a class="sn-stretch" href="${root}/${resort.slug}" data-on:click="ravel.haptic('tap')">${resort.name}</a>` : trip?.title ?? "Snow"}</h2>
      <p class="sn-nexttext">${trip ? `${tripDates(trip.start, trip.end)}${trip.resort && trip.title !== trip.resort.name ? ` · ${trip.title}` : ""}` : "Where the weekend looks best"}</p>
      <p class="sn-nextsub">${note}</p>
    </div>
  </section>`;
}

const kFeet = (feet: number) => (feet >= 10_000 ? `${Math.round(feet / 1000)}k` : feet >= 1000 ? `${(feet / 1000).toFixed(1)}k` : String(feet));

/** Your season in four numbers (this season against last), and a bar for each of your last ski days. */
function season(histories: { resort: Resort; history: SkiHistory }[], today: string): Html | "" {
  const all = histories.flatMap(({ resort, history }) => history.days.map((day): SkiDay & { resort: string } => ({ ...day, resort: resort.name })));
  if (!all.length) return "";
  const start = seasonStart(today), last = seasonStart(addDays(start, -1));
  const inSeason = (from: string, to: string) => all.filter((day) => day.day >= from && day.day < to);
  const now = inSeason(start, "9999"), before = inSeason(last, start);
  const sum = (days: SkiDay[]) => days.reduce((total, day) => total + day.verticalFt, 0);
  const runs = histories.reduce((total, { history }) => total + history.runs.skied, 0), runsAll = histories.reduce((total, { history }) => total + history.runs.total, 0);
  const lifts = histories.reduce((total, { history }) => total + history.lifts.skied, 0), liftsAll = histories.reduce((total, { history }) => total + history.lifts.total, 0);
  const tiles = [
    { n: String(now.length), label: now.length === 1 ? "day this season" : "days this season", sub: `${before.length} last season` },
    { n: kFeet(sum(now)), label: "ft vertical", sub: `${kFeet(sum(before))} last season` },
    { n: String(runs), label: "runs skied", sub: `of ${runsAll} mapped` },
    { n: String(lifts), label: "lifts ridden", sub: `of ${liftsAll} mapped` },
  ];
  const recent = [...all].sort((a, b) => a.day.localeCompare(b.day)).slice(-BARS_SHOWN);
  const tallest = Math.max(1, ...recent.map((day) => day.verticalFt));
  return sect("Your season", html`<div class="sn-season">
    <div class="sn-tiles">${tiles.map((tile) => html`<div class="sn-tile"><b class="sn-tile-n">${tile.n}</b><span class="sn-tile-l">${tile.label}</span>${tile.sub ? html`<span class="sn-tile-s sn-mute">${tile.sub}</span>` : ""}</div>`)}</div>
    <div class="sn-vbars" role="list">${recent.map((day, index) => html`<div class="sn-vbar ${day.day >= start ? "sn-vbar-now" : ""} ${index > 0 && day.day >= start && recent[index - 1].day < start ? "sn-vbar-gap" : ""}" role="listitem" aria-label="${day.resort}, ${day.day}">
      <span class="sn-vbar-v">${kFeet(day.verticalFt)}</span><span class="sn-vbar-bar" style="height:${Math.max(6, Math.round(day.verticalFt / tallest * 100))}%"></span><span class="sn-vbar-d sn-mute">${MONTH_SHORT.format(new Date(`${day.day}T12:00:00Z`))} ${Number(day.day.slice(8))}</span></div>`)}</div>
  </div>`);
}

/** Snowfall for the next eight days at every resort, one shaded cell a day; your trip days are outlined. */
function storm(snaps: Snapshot[], today: string): Html | "" {
  const ready = snaps.filter((snap) => snap.ready);
  if (!ready.length) return "";
  const days = Array.from({ length: STORM_DAYS }, (_, index) => addDays(today, index));
  return sect("Storm tracker", html`<div class="sn-storm">
    <div class="sn-storm-head">${days.map((day, index) => html`<span class="${index === 0 ? "sn-today" : ""}">${index === 0 ? "Now" : WEEKDAY_SHORT.format(new Date(`${day}T12:00:00Z`))}<b>${Number(day.slice(8))}</b></span>`)}</div>
    ${ready.map((snap) => {
      const trip = snap.nextTrip;
      return html`<div class="sn-storm-name">${snap.resort.name}</div>
      <div class="sn-storm-row">${days.map((day) => {
        const snow = snap.days.find((row) => row.day === day)?.snow_in ?? 0;
        const mine = trip && day >= trip.start && day <= trip.end;
        return html`<span class="sn-cellx ${mine ? "sn-mine" : ""} ${snow >= STORM_FULL_IN * 0.4 ? "sn-heavy" : ""}" style="--a:${Math.min(1, Math.sqrt(snow / STORM_FULL_IN)).toFixed(2)}">${snow >= 0.5 ? (Math.round(snow * 10) / 10) : html`<i>–</i>`}</span>`;
      })}</div>`;
    })}
  </div>`, { note: "inches a day" });
}

/** One resort: its map, how skiing looks, and the numbers that decide it. */
function resortCard(root: string, snap: Snapshot, rank: number, history: SkiHistory): Html {
  const { resort } = snap;
  const line = verdict(snap);
  const feels = feelsFor(snap);
  const share = resort.runs_open !== null && resort.runs_total ? resort.runs_open / resort.runs_total : null;
  const open = snap.lifts.filter((lift) => lift.open).length;
  const skied = history.runs.total ? Math.round(history.runs.skied / history.runs.total * 100) : 0;
  const stats = snap.ready ? [
    { n: feels === null ? "–" : `${feels}°`, l: snap.fit && feels !== null ? `${vsBaseline(feels, snap.fit.feels)} baseline` : "feels like" },
    { n: snap.weekend && snap.weekend.snow >= 0.5 ? inches(snap.weekend.snow) : "–", l: "this weekend" },
    snap.lifts.length ? { n: `${open}/${snap.lifts.length}`, l: "lifts open" } : { n: resort.runs_open !== null && resort.runs_total ? `${resort.runs_open}/${resort.runs_total}` : "–", l: "runs open" },
  ] : [];
  return html`<article class="sn-card sn-rcard ask-item">
    ${mapPicture(resort, snap)}
    <div class="sn-rchips">${rank === 0 && score(snap) > 10 ? html`<span class="sn-chip sn-chip-on">Best bet</span>` : ""}${snap.nextTrip ? html`<span class="sn-chip">Trip ${tripDates(snap.nextTrip.start, snap.nextTrip.end)}</span>` : ""}</div>
    <div class="sn-rbody">
      <h3 class="sn-rname ask-title"><a class="sn-stretch" href="${root}/${resort.slug}" data-on:click="ravel.haptic('tap')">${resort.name}</a></h3>
      <p class="sn-rline">${snap.ready ? cap(line.title) : resort.error ? "Couldn't load the forecast yet." : "Fetching the forecast…"}</p>
      ${stats.length ? html`<div class="sn-rstats">${stats.map((stat) => html`<div><b>${stat.n}</b><span class="sn-mute">${stat.l}</span></div>`)}</div>` : ""}
      ${share !== null ? html`<div class="sn-rbar"><span style="width:${share > 0 ? Math.max(3, Math.round(share * 100)) : 0}%"></span></div><p class="sn-rsub sn-mute">${resort.runs_open} of ${resort.runs_total} runs open${skied ? ` · you've skied ${skied}% of it` : ""}</p>` : skied ? html`<p class="sn-rsub sn-mute">You've skied ${skied}% of it</p>` : ""}
    </div>
  </article>`;
}

const addResortButton = html`<button type="button" class="cursor-pointer border-0 bg-transparent p-0" data-on:click__stop="ravel.haptic('tap'); ravelChat.ask('Add a ski resort to Snow: ')">${button({ kind: "primary", label: "Add a resort" })}</button>`;
const noResorts = () => card(emptyState({ icon: "snow", title: "No resorts yet", text: "Name a mountain you ski and the assistant adds its forecast and snowpack.", actions: addResortButton }));

export function overview(ctx: Ctx, root: string, snaps: Snapshot[], trips: Trip[], today: string): Html {
  const resorts = snaps.map((snap) => snap.resort);
  const ordered = [...snaps].sort((a, b) => score(b) - score(a));
  const histories = new Map(snaps.map((snap) => [snap.resort.id, skiHistory(snap.resort)]));
  const next = trips[0] ?? null;
  const more = snaps.length ? trips.slice(1, 5) : trips.slice(0, 4);
  return html`${snaps.length ? hero(ctx, root, next, ordered[0], snaps, resorts, today) : ""}
    <div class="sn-over ${snaps.length ? "sn-over-sheet" : ""}">
      ${season(snaps.map((snap) => ({ resort: snap.resort, history: histories.get(snap.resort.id)! })), today)}
      ${storm(snaps, today)}
      ${snaps.length ? sect("Where to ski", html`<div class="sn-rcards">${ordered.map((snap, index) => resortCard(root, snap, index, histories.get(snap.resort.id)!))}</div>`, { note: "this weekend" }) : noResorts()}
      ${more.length ? sect("Coming up", rowGroup(more.map((trip) => linkRow({ href: trip.resort ? `${root}/${trip.resort.slug}` : root, title: trip.resort?.name ?? trip.title, note: tripDates(trip.start, trip.end), value: `${Math.max(0, daysUntil(trip, today))} days` })))) : ""}
    </div>`;
}
